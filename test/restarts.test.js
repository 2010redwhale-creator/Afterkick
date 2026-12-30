import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,WIDTH,HEIGHT,MATCH_MS,GOAL_PAUSE,CENTRE_RADIUS,targetPlan} from '../public/engine.js';

function match(){
  const g=newGame(),keys=[blankInput(),blankInput()];
  const tick=ms=>{for(;ms>0;ms-=500) advance(g,keys,Math.min(ms,500))};
  return {g,keys,tick};
}
test('only the kickoff team can release the ball and start the clock',()=>{
  const {g,keys,tick}=match();
  tick(2200);
  keys[1].lob++;keys[1].move=KEY.press;
  tick(1200);
  assert.equal(g.setPiece,'킥오프');
  assert.equal(g.left,MATCH_MS);
  assert.equal(g.b.holder,18);
  for(const p of g.p.filter((_,i)=>i%2)) assert.ok(Math.hypot(p.x-WIDTH/2,p.y-HEIGHT/2)>=CENTRE_RADIUS);
  keys[0].pass++;
  tick(16);
  assert.equal(g.setPiece,'');
  assert.ok(g.left<MATCH_MS && g.b.vx<0);
});
test('halftime switches ends, shots and restart team, then the conceding team kicks off',()=>{
  const {g,keys,tick}=match();
  g.pause=0;g.left=MATCH_MS/2+10;g.score=[2,1];
  tick(10);
  assert.ok(g.break);
  tick(4000);
  assert.equal(g.half,2);
  assert.equal(g.b.holder,19);
  assert.equal(g.setPiece,'킥오프');
  assert.ok(g.gx[0]>g.gx[1]);
  assert.equal(targetPlan(g,19,'kick',keys[1]).x,WIDTH);
  tick(5100);
  assert.equal(g.setPiece,'');
  Object.assign(g.b,{holder:-1,x:WIDTH-1,y:HEIGHT/2,z:0,vx:200,vy:0,vz:0,curl:0});
  tick(10);
  assert.deepEqual(g.score,[2,2]);
  tick(GOAL_PAUSE);
  assert.equal(g.b.holder,18);
  keys[0].pass++;
  g.left=10;tick(16);
  assert.ok(g.done);
});
test('leg-first slide awards a protected direct free kick',()=>{
  const {g,keys,tick}=match();
  g.pause=g.shield=0;
  g.p[19].x=g.p[18].x-28;
  Object.assign(keys[1],{lob:1,move:KEY.right,intent:'defend'});
  tick(500);
  assert.equal(g.setPiece,'프리킥');
  assert.deepEqual(g.fouls,[0,1]);
  for(const p of g.p.filter((_,i)=>i%2)) assert.ok(Math.hypot(p.x-g.b.x,p.y-g.b.y)>=CENTRE_RADIUS);
  tick(940);
  keys[0].kick++;
  tick(16);
  assert.equal(g.shots[0],1);
});
for(const sign of [-1,1]) test('throw from touchline '+sign,()=>{
  const {g,keys,tick}=match();
  g.pause=0;
  const y=sign<0?0:HEIGHT;
  Object.assign(g.b,{holder:-1,x:450,y:y-sign,vx:50,vy:sign*100,last:1});
  tick(16);
  assert.equal(g.setPiece,'스로인');
  assert.equal(g.b.last,0);
  assert.ok(Math.abs(g.b.x-450.5)<.01);
  assert.equal(g.b.y,y);
  assert.ok(g.b.z>15);
  tick(940);
  keys[0].pass++;
  tick(16);
  assert.ok(g.b.vy*sign<0);
  assert.equal(g.b.offside,-1);
  assert.equal(g.setPiece,'');
});

test('halftime restores 40 percent of missing stamina for both sides once',()=>{
  const {g,tick}=match();
  g.pause=0;g.left=MATCH_MS/2+1;
  tick(1);
  assert.ok(g.break);
  g.p[0].energy=.5;g.p[1].energy=.25;g.p[2].energy=1;
  tick(4000);
  assert.equal(g.half,2);
  assert.deepEqual(g.p.slice(0,3).map(p=>p.energy),[.7,.55,1]);
  g.goal=1;g.pause=GOAL_PAUSE;
  tick(GOAL_PAUSE);
  assert.equal(g.p[0].energy,.7);
});
