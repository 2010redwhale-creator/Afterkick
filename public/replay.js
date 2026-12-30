import {GOAL_LIVE,GOAL_PAUSE} from './engine.js';

// Record what this device drew, including interpolated online movement.
// No video or replay history is sent with room updates.
export class GoalReplay {
  constructor(){this.reset()}
  reset(){
    this.frames=[];
    this.start=null;
    this.last=-Infinity;
    this.index=0;
  }
  sample(game,points,now){
    if(!game.finish && (this.start!==null || game.pause || game.done)) this.reset();
    if(!game.finish && (game.pause || game.done)) return null;
    const elapsed=game.finish?GOAL_PAUSE-game.pause:0;
    if(game.finish && this.start===null) {
      this.start=Math.max(this.last+1,now-elapsed);
    }
    // The match clock is stopped for goals. Use the goal timer to include
    // the full net motion even on displays that miss animation frames.
    if(game.finish) now=this.start+elapsed;
    if(!game.finish || elapsed<GOAL_LIVE){
      if(now-this.last>=30 || (game.finish && !this.frames.at(-1)?.game.finish)){
        this.last=now;
        const snapshot={...game,p:game.p.map(p=>({...p,balance:p.balance&&{...p.balance}})),
          g:[...game.g],gx:[...game.gx],dive:[...game.dive],highSave:[...game.highSave],
          selected:[...game.selected],b:{...game.b},finish:game.finish&&{...game.finish}};
        this.frames.push({time:now,game:snapshot,points:points.map(p=>({...p}))});
        while(this.frames.length>1 && this.frames[0].time<(this.start??now)-2500) this.frames.shift();
      }
      return null;
    }
    const frames=this.frames;
    if(frames.length<2) return null;
    const begin=Math.max(frames[0].time,this.start-2400);
    const end=Math.min(frames.at(-1).time,this.start+1080);
    const t=begin+(end-begin)*(elapsed-GOAL_LIVE)/(GOAL_PAUSE-GOAL_LIVE);
    while(this.index>0 && frames[this.index].time>t) this.index--;
    while(this.index<frames.length-2 && frames[this.index+1].time<t) this.index++;
    const a=frames[this.index],b=frames[this.index+1];
    const k=Math.max(0,Math.min(1,(t-a.time)/(b.time-a.time||1)));
    const pose=k<.5?a.game:b.game;
    const finish=pose.finish?{...pose.finish,age:Math.max(0,(t-this.start)/1000-pose.finish.hit)}:null;
    const draw=a.points.map((p,i)=>{
      const q=b.points[i];
      return {x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k,lag:0,
        altitude:i===20?p.altitude+(q.altitude-p.altitude)*k:undefined};
    });
    return {game:{...pose,finish,replay:true},points:draw};
  }
}
