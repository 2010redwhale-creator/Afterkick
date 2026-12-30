import {ACTIONS,advance,GRAVITY,MATCH_HZ,stepMatch,sameControls,packControls,readControls,cleanInput} from './engine.js';

// The wire format shares column names between the 20 players. Numeric
// rounding only applies on the wire, never to the authoritative simulation.
export function unpack(reply) {
  if(reply.columns && reply.game) {
    const names=reply.columns;
    reply.game.p=reply.game.p.map(row=>{
      const player={...reply.playerDefaults};
      for(let n=0;n<row.length;n++) if(row[n]!==null) player[names[n]]=row[n];
      return player;
    });
  }
  return reply;
}

// Rebuild a short local prediction from each authoritative frame. Changes
// made while the request was in flight are replayed at their original times.
export class Prediction {
  constructor() {
    this.history=[];
    this.remoteHistory=[];
    this.frame=null;
    this.time=0;
  }
  receive(keys,now) {
    if(!this.frame || keys.pulse<=this.confirmed || keys.pulse<=(this.remoteHistory.at(-1)?.keys.pulse||0)) return;
    this.remoteHistory.push({keys,time:now});
    if(this.remoteHistory.length>48) this.remoteHistory.shift();
    this.keys[1-this.side]=keys;
  }
  record(input,now) {
    const last=this.history.at(-1);
    // Coalesce high-frequency stick samples, keeping discrete actions intact.
    if(last && now-last.time<10 && ACTIONS.every(key=>last.input[key]===input[key]))
      this.history.pop();
    this.history.push({time:now,input:{...input}});
    while(this.history.length>64 || this.history[0].time<now-800) this.history.shift();
  }
  reset(reply,sent,now,ack) {
    const g=reply.game;
    this.frame=null;
    if(!g || g.pause || g.done || reply.home || reply.away || !reply.remote) {
      this.remoteHistory.length=0;
      this.history.length=0;
      return;
    }
    this.side=reply.side;
    this.frame=typeof structuredClone==='function'?structuredClone(g):JSON.parse(JSON.stringify(g));
    this.keys=g.used.map(key=>({...key}));
    this.keys[1-this.side]={...this.keys[1-this.side],...reply.remote};
    this.confirmed=reply.remotePulse||0;
    this.remoteHistory=this.remoteHistory.filter(event=>event.keys.pulse>this.confirmed && now-event.time<600);
    const age=reply.age||0;
    let base=sent-age;
    if(Number.isFinite(reply.serverTime)) {
      // Map server ticks to the local animation clock. Delayed packets
      // must not shift the whole timeline by their round-trip time.
      const rtt=now-sent;
      const sample=(sent+now)/2-age-reply.serverTime;
      if(this.offset===undefined || Math.abs(sample-this.offset)>1500) {
        this.best=rtt;
        this.offset=sample;
      } else {
        this.best=Math.min(rtt,this.best+1);
        if(rtt<=this.best+18) this.offset+=(sample-this.offset)*.12;
      }
      base=reply.serverTime+this.offset;
    }
    this.time=Math.min(now,Math.max(now-400,base));
    // Bridge short stalls, but never run past the server's stale-input window.
    this.limit=this.time+750;
    this.history=this.history.filter(change=>change.time>sent);
    // Replay both controllers in order, never applying a new turn to
    // the part of the simulation before that input arrived.
    const timeline=this.remoteHistory.length
      ? [...this.history,...this.remoteHistory].sort((a,b)=>a.time-b.time)
      : this.history;
    for(const change of timeline) {
      this.tick(change.time,ack);
      if(change.keys) this.keys[1-this.side]=change.keys;
      else ack=change.input;
    }
    this.tick(now,ack);
  }
  tick(now,input) {
    if(!this.frame) return null;
    const end=Math.min(this.limit,now);
    if(end>this.time) {
      this.keys[this.side]=input;
      advance(this.frame,this.keys,end-this.time);
      this.time=end;
    }
    return this.frame;
  }
}

// Each client advances its own clock. Replies replace a numbered checkpoint,
// never the current render time. Missing commands remain in the next packet.
export class FixedMatch {
  constructor(){
    this.history=new Map();
    this.remoteHistory=[];
    this.poses=[];
    this.delay=1.5;
    this.frame=null;
  }
  cursor(now){return (now-this.base)*MATCH_HZ/1000}
  record(input,now){
    if(!this.frame || now>this.limit) return;
    // Finish the preceding interval using the old controls before a turn.
    this.tick(now);
    const f=this.index+1;
    this.history.set(f,cleanInput({...input}));
  }
  receive(keys,now){
    if(!this.frame || keys.pulse<=this.remote.pulse || now>this.limit) return;
    this.remoteHistory.push({frame:this.index+1,keys});
    this.remoteHistory=this.remoteHistory.slice(-48);
    this.remote=keys;
  }
  packet(now,keys){
    this.tick(now);
    const head=this.index+1;
    this.history.set(head,cleanInput({...keys}));
    const changes=[];
    let held;
    for(const [f,k] of [...this.history].sort((a,b)=>a[0]-b[0])) {
      if(f<=this.confirmed || f<head-89 || f>=head) continue;
      if(!sameControls(held,k)) changes.push([f,packControls(k)]);
      held=k;
    }
    return {head,changes:changes.slice(-32)};
  }
  reset(reply,sent,now,input){
    const t=reply.timeline,rtt=now-sent;
    const fresh=this.id!==t.id || now>this.limit || t.wall-this.index>90;
    if(fresh) {
      this.history.clear();
      this.remoteHistory.length=0;
      this.poses.length=0;
      this.playhead=undefined;
      this.base=now-Math.min(400,rtt/2)-t.wall*1000/MATCH_HZ;
      this.id=t.id;
      this.index=t.frame;
      this.known=null;
    } else {
      const drift=t.wall-this.cursor(now-rtt/2);
      if(Math.abs(drift)>20) this.base-=drift*1000/MATCH_HZ;
      else if(rtt<350) this.base-=Math.max(-2,Math.min(2,drift*2));
    }
    this.limit=now+2400;
    this.side=reply.side;
    this.confirmed=t.frame;
    this.known=t.id+'/'+t.frame;
    for(const f of this.history.keys()) if(f<=t.frame) this.history.delete(f);
    const remote=1-this.side;
    const signature=JSON.stringify([this.known,t.changes,t.keys[remote]]);
    if(this.signature===signature && this.frame && !fresh && !reply.home && !reply.away) return;
    this.signature=signature;
    if(reply.home || reply.away || reply.game.done){
      this.frame=null;
      this.poses.length=0;
      this.playhead=undefined;
      return;
    }
    const target=Math.max(t.frame,this.index);
    this.index=t.frame;
    this.frame=typeof structuredClone==='function'?structuredClone(reply.game):JSON.parse(JSON.stringify(reply.game));
    this.remote=readControls(t.keys[remote]);
    this.local=readControls(t.keys[this.side]);
    this.pending=new Map(t.changes.map(([f,values])=>[f,readControls(values)]));
    const pulse=Math.max(this.remote.pulse,...Array.from(this.pending.values(),v=>v.pulse));
    this.remoteHistory=this.remoteHistory.filter(c=>c.keys.pulse>pulse && c.frame>t.frame-15);
    for(const c of this.remoteHistory) this.pending.set(Math.max(t.frame+1,c.frame),c.keys);
    this.capture();
    while(this.index<target) this.next(input);
    this.tick(now,input);
  }
  capture(){
    const g=this.frame;
    // Reuse eight snapshots even during multi-tick reconciliation.
    const slot=this.index%8;
    const pose=this.poses[slot]??={xy:new Float64Array(46)};
    pose.frame=this.index;
    pose.z=g.b.z;
    let n=0;
    for(const p of g.p) {pose.xy[n++]=p.x;pose.xy[n++]=p.y;}
    pose.xy[n++]=g.b.x;pose.xy[n++]=g.b.y;
    for(let i=0;i<2;i++) {pose.xy[n++]=g.gx[i];pose.xy[n++]=g.g[i];}
  }
  next(input){
    const f=++this.index;
    if(!this.history.has(f)) this.history.set(f,input?cleanInput({...input}):this.local);
    this.local=this.history.get(f);
    const other=this.pending.get(f);
    if(other && other.pulse>=this.remote.pulse) this.remote=other;
    stepMatch(this.frame,this.side?[this.remote,this.local]:[this.local,this.remote]);
    this.capture();
  }
  tick(now,input){
    if(!this.frame) return null;
    const end=Math.min(this.limit,now);
    const target=Math.floor(this.cursor(end));
    if(target-this.index>90) return this.frame;
    while(this.index<target) this.next(input);
    return this.frame;
  }
  // Keep the display clock continuous when a reply adjusts base between
  // animation frames. Only the simulation clock schedules controls.
  draw(display,objects,now,dt,rtt){
    const seconds=dt/1000;
    const desired=Math.max(1,Math.min(2.5,(rtt||0)/75));
    this.delay+=Math.max(-seconds*.6,Math.min(seconds*.6,desired-this.delay));
    const live=Math.min(this.index+1,this.cursor(Math.min(now,this.limit)));
    const expected=this.playhead+seconds*MATCH_HZ;
    const drift=live-expected;
    const slew=seconds*MATCH_HZ*.04;
    this.playhead=!Number.isFinite(drift) || Math.abs(drift)>1.5 || now>=this.limit
      ? live : Math.min(this.index+1.25,expected+Math.max(-slew,Math.min(slew,drift*.12)));
    const selected=this.frame.selected[this.side];
    const ball=this.frame.b;
    const stopped=this.frame.pause || this.frame.done || this.frame.setPiece;
    const localEase=1-Math.exp(-seconds*16),remoteEase=1-Math.exp(-seconds*8);
    for(let i=0;i<display.length;i++){
      const p=display[i],target=objects[i];
      // Keep a dribbler and their ball on the same timeline at both ends.
      const local=i===selected || (i===20 && (ball.holder<0 || ball.holder===selected));
      const pos=this.playhead-(local?0:this.delay),f=Math.floor(pos);
      const a=this.poses[f%8],b=this.poses[(f+1)%8],j=i*2;
      let x=target.x,y=target.y,speed=Math.hypot(target.vx,target.vy);
      if(i===20) p.altitude=target.z;
      if(!stopped && a?.frame===f && b?.frame===f+1 && Math.hypot(a.xy[j]-x,a.xy[j+1]-y)<30){
        const dx=b.xy[j]-a.xy[j],dy=b.xy[j+1]-a.xy[j+1];
        x=a.xy[j]+dx*(pos-f);
        y=a.xy[j+1]+dy*(pos-f);
        speed=Math.hypot(dx,dy)*MATCH_HZ;
        if(i===20) p.altitude=a.z+(b.z-a.z)*(pos-f);
      } else if(!stopped) {
        const lead=Math.max(0,pos-this.index)/MATCH_HZ;
        if(i===20 && !target.hold) {
          p.altitude=Math.max(0,target.z+target.vz*lead-GRAVITY*lead*lead*.5);
          // Include the changing lateral offset of a curling shot.
          if(target.curl && target.flight) {
            const angle=Math.PI/target.flight;
            y+=target.curl*(Math.sin(Math.min(Math.PI,(target.elapsed+lead)*angle))
              -Math.sin(Math.min(Math.PI,target.elapsed*angle)));
          }
        }
        x+=target.vx*lead;
        y+=target.vy*lead;
      }
      const dx=x-p.x,dy=y-p.y,gap=Math.hypot(dx,dy);
      // The receiver switches from delayed teammate poses to the local clock.
      // Spread that time difference over several strides instead of one burst.
      const catching=i===ball.target && ball.destination?.through && !stopped;
      const travel=catching ? Math.min(102,speed+Math.min(18,gap*9))*seconds
        : speed*seconds*1.15+gap*(local?localEase:remoteEase);
      const fraction=gap>65 || gap<=travel ? 1 : travel/gap;
      p.x+=dx*fraction;
      p.y+=dy*fraction;
      p.lag=0;
    }
    return display;
  }
}
