import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,newGame,KEY,WIDTH,HEIGHT,GOAL,BAR,BALL_RADIUS,GRAVITY} from '../public/engine.js';

function lane(){
  const game=newGame();
  game.pause=game.shield=0;
  const p=game.p[18],b=game.b;
  p.x=300;b.x=305;
  for(let i=0;i<20;i++) if(i!==18) Object.assign(game.p[i],{x:930,y:28*i+30});
  const step=(move,ms=16,order={})=>advance(game,[{...blankInput(),move,...order},blankInput()],ms);
  return {game,p,b,step,gap:()=>Math.hypot(p.x-b.x,p.y-b.y)};
}
const run=KEY.right|KEY.sprint;
test('pitch, ball, goal and gravity share one scale',()=>{
  assert.deepEqual([WIDTH,HEIGHT,GOAL,BAR,GRAVITY],[1050,680,73.2,24.4,98.1]);
  assert.ok(Math.abs(BALL_RADIUS*2*Math.PI-7)<1e-8);
});
for(const dt of [8,16,33,48]){
  test('touch, roll and recovery at '+dt+' ms per frame',()=>{
    const results=[];
    for(const move of [KEY.right|KEY.jockey,KEY.right,run]){
      const {step,b,p,gap}=lane();
      let touches=0,age=Infinity,largest=0,fast=false,slow=false;
      for(let t=0;t<2400;t+=dt){
        step(move,dt);
        assert.equal(b.holder,18);
        largest=Math.max(largest,gap());
        if(p.touchAge<age) touches++;
        age=p.touchAge;
        if(b.vx>p.vx+7) fast=true;
        if(b.vx<p.vx-7) slow=true;
      }
      if(move===run) assert.ok(fast && slow && touches>=3);
      results.push({touches,largest});
    }
    const [close,jog,sprint]=results;
    assert.ok(sprint.largest>11 && sprint.largest<16);
    assert.ok(sprint.largest>jog.largest && jog.largest>close.largest);
    assert.ok(close.touches>jog.touches && jog.touches>sprint.touches);
  });
}
test('release, reverse and close control recover the next touch without warping',()=>{
  for(const input of [0,KEY.left,KEY.right|KEY.jockey]){
    const {step,b,gap,p}=lane();
    step(run,240);
    assert.ok(gap()>10);
    const x=b.x;
    step(input);
    assert.ok(b.x>x);
    for(let j=0;j<50;j++){
      const oldX=b.x;
      step(input);
      assert.ok(Math.abs(oldX-b.x)<2.6);
    }
    if(!input) assert.equal(b.vx,0);
    if(input===KEY.left) assert.ok(b.x<p.x && b.vx<0);
    assert.ok(gap()<(input===KEY.left?9:7.2));
  }
});
test('a kick ordered between touches waits until the runner reaches the ball',()=>{
  const {step,b,game,p,gap}=lane();
  step(run,240);
  const order={kick:1,intent:'attack',power:.6,aim:KEY.right};
  step(run,16,order);
  assert.ok(gap()>7.2 && b.pending && b.holder===18);
  for(let i=0;i<45 && b.holder>=0;i++) step(run,10,order);
  assert.equal(b.holder,-1);
  assert.equal(game.shots[0],1);
  assert.ok(b.x>p.x && b.x-p.x<7.3 && b.vx>255);
});
test('opponent can get to a sprint touch first',()=>{
  const {game,step,b}=lane();
  step(run,180);
  Object.assign(game.p[19],{x:b.x+12,y:b.y,fx:-1,fy:0});
  for(let j=0;j<20 && b.holder===18;j++)
    advance(game,[{...blankInput(),move:run},{...blankInput(),move:KEY.press}],10);
  assert.notEqual(b.holder,18);
});

test('ground dribbling varies cadence without lifting the ball',()=>{
  for(const move of [KEY.right|KEY.jockey,KEY.right,run]){
    const {step,p,b}=lane(),touches=new Set();
    for(let i=0;i<260;i++){
      step(move,10);
      if(p.touchAge===0) touches.add(p.touchSpan);
      assert.equal(b.z,0);
      assert.equal(b.vz,0);
    }
    assert.ok(touches.size>=3);
    for(const direction of [0,KEY.left,KEY.up|KEY.sprint]) for(let i=0;i<35;i++){
      step(direction,10);
      assert.equal(b.z,0);
      assert.equal(b.vz,0);
    }
  }
});

test('a sharp reversal brakes the incoming roll before the next push',()=>{
  const {p,b,step}=lane();
  step(run,240);
  let braked=false;
  for(let n=0;n<95;n++){
    step(KEY.left,10);
    if(p.softTouch>0 && b.vx>0 && b.vx<15) braked=true;
  }
  assert.ok(braked);
  assert.ok(b.vx<0 && b.holder===18);
});
