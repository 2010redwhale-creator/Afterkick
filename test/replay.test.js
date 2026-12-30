import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,advance,blankInput,packControls,readControls,netWave,GOAL_LIVE,GOAL_PAUSE,WIDTH,MATCH_MS} from '../public/engine.js';
import {GoalReplay} from '../public/replay.js';

function score(dir=1,speed=260,left=MATCH_MS){
  const g=newGame(),keys=[blankInput(),blankInput()];
  g.left=left;g.pause=0;
  if(left<MATCH_MS/2) g.half=2;
  Object.assign(g.b,{holder:-1,x:dir>0?WIDTH-.1:.1,y:340,z:9,vx:dir*speed,vy:0,vz:5});
  const advanceBy=ms=>{while(ms>0){const t=Math.min(ms,10);advance(g,keys,t);ms-=t;}};
  advanceBy(10);
  return {g,keys,advanceBy};
}
for(const dir of [-1,1])test('goal continues into the net and recoils on side '+dir,()=>{
  const {g,advanceBy}=score(dir);
  const clock=g.left;
  assert.equal(g.pause,GOAL_PAUSE);
  const depth=()=>dir*(g.b.x-g.finish.line);
  advanceBy(40);
  assert.ok(depth()>8 && depth()<20);
  advanceBy(130);
  const peak=depth();
  assert.ok(peak>23);
  assert.ok(netWave(g.finish,340,10)>3);
  assert.equal(netWave(g.finish,340,0),0);
  advanceBy(900);
  assert.ok(depth()>0 && depth()<peak);
  assert.equal(g.left,clock);
  assert.equal(g.score[0]+g.score[1],1);
  advanceBy(GOAL_PAUSE-1070);
  assert.equal(g.setPiece,'킥오프');
  assert.equal(g.finish,undefined);
  assert.equal(g.b.last,dir>0?1:0);
});
for(const side of [0,1])test('either player can skip after the live finish, side '+side,()=>{
  const {g,keys,advanceBy}=score();
  keys[side]=readControls(packControls({...blankInput(),skipGoal:1}));
  advanceBy(GOAL_LIVE);
  assert.ok(g.finish);
  advanceBy(30);
  assert.equal(g.setPiece,'킥오프');
  assert.deepEqual(g.score,[1,0]);
});
test('a last-tick goal plays before full time',()=>{
  const {g,advanceBy}=score(1,240,5);
  assert.ok(g.finish && !g.done);
  advanceBy(GOAL_PAUSE);
  assert.ok(g.done && !g.finish);
});
test('bounded local rewind interpolates shots, repeats the impact and leaves the live result alone',()=>{
  const r=new GoalReplay(),{g,advanceBy}=score();
  const sample=(state,t)=>r.sample(state,[...state.p,state.b].map(p=>({x:p.x,y:p.y,altitude:p.z})),t);
  const prior=newGame();prior.pause=0;
  for(let t=0;t<5000;t+=20){
    prior.b.x=WIDTH-(5000-t)*.12;
    sample(prior,t);
  }
  assert.ok(r.frames.length<85);
  let first,hit=false;
  for(let t=0;t<GOAL_PAUSE;t+=20){
    const clip=sample(g,t+5000);
    if(t<GOAL_LIVE) assert.equal(clip,null);
    if(clip) {
      first??=clip.points[20].x;
      if(clip.game.finish?.impact && clip.points[20].x>WIDTH+22) hit=true;
    }
    advanceBy(20);
  }
  assert.ok(first<WIDTH-200 && hit);
  assert.deepEqual(g.score,[1,0]);
  assert.equal(sample(g,11000),null);
});
