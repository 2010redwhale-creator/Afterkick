import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {rooms} from '../server/rooms.js';
import {FixedMatch,unpack} from '../public/network.js';
import {newGame,blankInput,packControls,readControls,KEY} from '../public/engine.js';

function start(){
  const game=newGame(),keys=blankInput(),sim=new FixedMatch();
  game.pause=game.shield=0;
  Object.assign(game.p[18],{x:210,y:40});
  Object.assign(game.b,{x:210,y:40,holder:18});
  const timeline={id:'test',frame:0,wall:0,keys:[keys,keys].map(packControls),changes:[]};
  sim.reset({game,side:0,timeline},0,0,keys);
  return sim;
}

test('the same 30 Hz match runs on 30, 60 and 120 Hz displays',()=>{
  const keys={...blankInput(),move:KEY.right};
  const runs=[30,60,120].map(rate=>{
    const sim=start();
    for(let i=1;i<=rate;i++) sim.tick(i*1000/rate,keys);
    assert.equal(sim.index,30);
    return sim.frame;
  });
  assert.deepEqual(runs[0],runs[1]);
  assert.deepEqual(runs[1],runs[2]);
});

test('a long reply gap allows continuous dribbling, then bounds prediction on disconnect',()=>{
  const sim=start(),keys={...blankInput(),move:KEY.right};
  let display;
  for(let t=16;t<=1800;t+=16){
    const g=sim.tick(t,keys),objects=[...g.p,g.b];
    display??=objects.map(p=>({x:p.x,y:p.y}));
    const before=display[18].x;
    sim.draw(display,objects,t,16,160);
    if(t>=320) assert.ok(display[18].x-before>.1 && display[18].x-before<2);
  }
  sim.tick(3000,keys);
  const last=sim.index;
  sim.tick(6000,keys);
  assert.equal(sim.index,last);
});

test('dropped command batches are resent in order until their ticks are committed',()=>{
  const sim=start(),right={...blankInput(),move:KEY.right},left={...right,move:KEY.left};
  sim.packet(5,right);
  sim.packet(40,left);
  const packet=sim.packet(110,right);
  assert.deepEqual(packet.changes.map(([f,k])=>[f,k[0]]),[[1,KEY.right],[2,KEY.left]]);
  const keys=blankInput();
  sim.reset({game:newGame(),side:0,timeline:{id:'test',frame:2,wall:3,
    keys:[left,keys].map(packControls),changes:[]}},80,120,right);
  assert.ok(sim.packet(140,right).changes.every(([f])=>f>2));
});

async function roomFixture(t){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
  t.after(()=>db.close());
  const DB={prepare(sql){
    const stmt=db.prepare(sql);
    return {bind:(...args)=>({first:async()=>stmt.get(...args),run:async()=>({meta:stmt.run(...args)})})};
  }};
  let now=1800000000000;
  t.mock.method(Date,'now',()=>now);
  async function api(action,fields={}){
    const res=await rooms(new Request('https://test.example/api/room',{method:'POST',
      body:JSON.stringify({action,fixed:true,...fields})}),DB);
    assert.equal(res.status,200);
    return unpack(await res.json());
  }
  const {code,token}=await api('create');
  const home={code,token,compact:true,session:'h'};
  const away={...home,token:(await api('join',{code})).token,session:'a'};
  await api('ready',home);
  const kickoff=await api('ready',away);
  const base=kickoff.timeline.frame,id=kickoff.timeline.id;
  let seq=0;
  const idle=blankInput();
  const sync=(client,n,input=idle,changes=[],known)=>api('sync',{...client,input,seq:++seq,
    timeline:{head:base+n,changes},known});
  for(let i=3;i<=72;i+=3){
    now+=100;
    await sync(home,i);
    await sync(away,i);
  }
  return {home,away,base,id,sync,api,elapse:ms=>{now+=ms},seq:()=>++seq};
}

test('two clients share commits, skip unchanged snapshots and apply a delayed pass once',async t=>{
  const {home,away,base,id,sync,api,elapse,seq}=await roomFixture(t);
  const idle=blankInput(),pass={...idle,aim:KEY.down,pass:1,power:.45};
  elapse(100);
  const pending=await sync(home,75,pass,[[base+73,packControls(pass)]],id+'/'+(base+72));
  assert.equal(pending.game,undefined);
  assert.equal(pending.timeline.frame,base+72);
  const committed=await sync(away,75);
  const shared=await api('sync',{...away,seq:seq(),sharedPlayers:true});
  assert.ok(Object.keys(shared.playerDefaults).length>0);
  assert.deepEqual(shared.game.p,committed.game.p);
  assert.equal(committed.timeline.frame,base+75);
  assert.equal(committed.game.passes[0],1);
  elapse(100);
  await sync(home,78,pass,[[base+73,packControls(pass)]]);
  const next=await sync(away,78);
  assert.equal(next.game.passes[0],1);
  elapse(500);
  const grace=await sync(home,93,pass);
  assert.equal(grace.timeline.frame,base+85);
  assert.equal(grace.game.passes[0],1);
});

test('display clock absorbs noisy sync timing without changing the simulation clock',()=>{
  const sim=start(),keys=blankInput();
  const display=[...sim.frame.p,sim.frame.b].map(p=>({x:p.x,y:p.y}));
  let previous;
  for(let i=1;i<=100;i++){
    const now=i*1000/120;
    if(i%5===0) sim.base+=i%10===0?2:-2;
    const g=sim.tick(now,keys);
    const before=structuredClone(g);
    sim.draw(display,[...g.p,g.b],now,1000/120,i%10<5?60:320);
    if(previous!==undefined) assert.ok(Math.abs(sim.playhead-previous-.25)<.011);
    assert.deepEqual(g,before);
    previous=sim.playhead;
  }
});

test('a curling loft moves horizontally and vertically between match ticks',()=>{
  const sim=start(),g=sim.frame;
  Object.assign(g.b,{holder:-1,x:440,y:340,z:14,vx:200,vy:0,vz:40,curl:28,elapsed:.1,flight:.9});
  const objects=[...g.p,g.b],display=objects.map(p=>({x:p.x,y:p.y}));
  const ball=display[20];
  for(const now of [8,16,24,32]){
    const z=ball.altitude??g.b.z,y=ball.y;
    sim.draw(display,objects,now,8,95);
    assert.ok(ball.altitude>z && ball.y>y);
    assert.ok(Math.abs(ball.x-440-now*.2)<.01);
  }
  assert.equal(g.b.z,14);
  g.pause=940;
  sim.draw(display,objects,32,0,95);
  assert.equal(ball.altitude,14);
});

test('remote ball and player use the same interpolation interval even at high latency',()=>{
  const sim=start(),g=sim.frame;
  const objects=[...g.p,g.b];
  Object.assign(g.b,{holder:19,z:0});
  g.p[19].y=g.b.y=320;
  const display=objects.map(p=>({x:p.x,y:p.y}));
  for(let f=0;f<8;f++){
    sim.index=f;
    g.p[19].x=440+f*2;g.b.x=g.p[19].x+5;
    sim.capture();
  }
  display[19].x=450;display[20].x=455;
  sim.draw(display,objects,245,16,240);
  assert.ok(Math.abs(display[20].x-display[19].x-5)<.01);
});

test('switching to a through runner absorbs the delayed pose without a speed burst',()=>{
  for(const hz of [30,60,120]){
    const sim=start(),g=sim.frame,dt=1000/hz;
    g.selected[0]=14;
    Object.assign(g.b,{holder:-1,target:14,destination:{through:true}});
    Object.assign(g.p[14],{vx:91,vy:0});
    const objects=[...g.p,g.b],display=objects.map(p=>({x:p.x,y:p.y}));
    const runner=display[14];
    runner.x-=7;
    const startX=runner.x;
    sim.draw(display,objects,0,dt,210);
    assert.ok(runner.x>startX && runner.x-startX<=102/hz+.001);
  }
});

test('heartbeat pulses do not repeat held inputs or hide discrete changes',()=>{
  const sim=start(),keys={...blankInput(),move:KEY.right,stick:[.8,.1]};
  for(let i=0;i<6;i++) {
    keys.pulse++;
    if(i===3) keys.pass++;
    if(i===4) keys.stick=[.8,.2];
    sim.packet(i*34,keys);
  }
  const {changes}=sim.packet(210,keys);
  assert.deepEqual(changes.map(([frame])=>frame),[1,4,5]);
});

test('an input relay reports the latest opponent command without committing it twice',async t=>{
  const {home,away,id,sync,elapse}=await roomFixture(t);
  elapse(100);
  const pass={...blankInput(),pass:1,power:.45,aim:KEY.down,pulse:2};
  await sync(home,75,pass);
  await sync(away,75);
  elapse(35);
  const first=await sync({...home,relay:id},76,{...pass,pulse:3,move:KEY.right});
  const second=await sync({...away,relay:id},76);
  assert.equal(first.relay,id);
  assert.equal(second.game,undefined);
  assert.equal(readControls(second.remote).move,KEY.right);
  assert.equal(readControls(second.remote).pulse,3);
  elapse(70);
  const full=await sync({...away,relay:'old-match'},78);
  assert.equal(full.timeline.id,id);
  assert.equal(full.game.passes[0],1);
});

test('a late checkpoint preserves movement during the valid portion of an input gap',async t=>{
  const {home,away,sync,elapse}=await roomFixture(t);
  const pass={...blankInput(),pass:1,power:.45,aim:KEY.down};
  const left={...blankInput(),move:KEY.left};
  elapse(100);
  await sync(home,75,pass);
  const start=await sync(away,75,left);
  const i=start.game.selected[1];
  elapse(900);
  const delayed=await sync(home,102,pass);
  assert.ok(delayed.game.p[i].x<start.game.p[i].x-25);
  elapse(500);
  const expired=await sync(home,117,pass);
  assert.equal(readControls(expired.timeline.keys[1]).move,0);
});
