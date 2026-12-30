import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,handleActions,KEY,newGame,targetPlan} from '../public/engine.js';

function setup(){
  const game=newGame(),p=game.p[18],b=game.b,mate=game.p[14];
  game.pause=game.shield=0;
  game.p.forEach((q,i)=>Object.assign(q,{x:i%2?970:80,y:30+i*30}));
  Object.assign(p,{x:590,y:340});
  Object.assign(b,{x:595,y:340});
  Object.assign(mate,{x:810,y:340});
  return {game,p,b,mate};
}

for(const dt of [10,1000/30]) for(const driven of [false,true]){
  test('receiver starts moving at release and meets a loft in stride, driven='+driven+' dt='+dt,()=>{
    const {game,b,mate}=setup();
    const start=mate.x,inputs=[{...blankInput(),lob:1,aim:KEY.right,power:.5,driven},blankInput()];
    advance(game,inputs,dt);
    assert.equal(b.target,14);
    assert.ok(mate.x<start && mate.vx<0);
    while(b.elapsed<.4 && b.holder<0) advance(game,inputs,dt);
    assert.ok(start-mate.x>8 && b.holder<0);
    for(let n=0;n<200 && b.holder<0;n++) advance(game,inputs,dt);
    assert.equal(b.holder,14);
    const distance=start-mate.x;
    assert.ok(driven ? distance>16 && distance<23 : distance>26 && distance<33);
    assert.ok(mate.fx<-.9);
    assert.ok(b.z>0);
  });
}
for(const driven of [false,true]) test('loft brings a drifting receiver back toward the ball, driven='+driven,()=>{
  const {game,b,mate}=setup();
  const start=mate.x;
  mate.vx=65;
  const inputs=[{...blankInput(),lob:1,aim:KEY.right,power:.5,driven},blankInput()];
  advance(game,inputs,300);
  assert.ok(mate.vx<0);
  for(let n=0;n<40 && b.holder<0;n++) advance(game,inputs,1000/30);
  assert.equal(b.holder,14);
  assert.ok(mate.x<start-10);
});
test('loft still leads a teammate who is already running',()=>{
  const {game,mate}=setup();
  mate.run=mate.breakaway=2;
  const route=targetPlan(game,18,'lob',{aim:KEY.right,power:.5});
  assert.ok(route.x>mate.x);
});

function strike(action,angle,speed=0){
  const state=setup(),{game,p,b}=state;
  const input={...blankInput(),aim:KEY.right,power:.6,[action]:1};
  const plan=targetPlan(game,18,action,input);
  const aim=Math.atan2(plan.y-b.y,plan.x-b.x);
  p.fx=Math.cos(aim+angle);p.fy=Math.sin(aim+angle);
  p.vx=p.fx*speed;p.vy=p.fy*speed;
  handleActions(game,0,input);
  const error=Math.atan2(b.vy,b.vx)-aim;
  return {...state,input,error,speed:Math.hypot(b.vx,b.vy)};
}

for(const action of ['pass','through','lob','kick']){
  test(action+' loses power and accuracy on a sharp pivot and recovers balance',()=>{
    const straight=strike(action,0,80),turn=strike(action,2.5),fast=strike(action,2.5,80);
    assert.ok(Math.abs(straight.error)<1e-8);
    assert.ok(!straight.p.balance);
    assert.ok(straight.speed>turn.speed && turn.speed>fast.speed);
    assert.ok(Math.abs(fast.error)>Math.abs(turn.error) && Math.abs(turn.error)>.01);
    assert.ok(strike(action,-2.5,80).error*fast.error<0);
    const {game,p,input}=fast;
    const keys=[input,blankInput()];
    advance(game,keys,130);
    assert.ok(p.turnKick && p.balance.step>0);
    advance(game,keys,500);
    assert.ok(!p.turnKick && !p.balance?.step);
  });
}
test('a recent turn matters at release and fades after planting the feet',()=>{
  const {game,p}=setup();
  Object.assign(p,{fx:-1,fy:0});
  const inputs=[{...blankInput(),move:KEY.right},blankInput()];
  advance(game,inputs,150);
  assert.ok(p.fx>.9 && Math.abs(p.pivot)>.5);
  const copy=structuredClone(game);
  const pass={...blankInput(),pass:1,aim:KEY.right,power:.6};
  // A touch pushed ahead may delay the strike until the boot catches up.
  const play=g=>{
    for(let n=0;n<30 && !g.passes[0];n++) advance(g,[pass,blankInput()],10);
    assert.equal(g.passes[0],1);
  };
  play(copy);
  assert.ok(copy.p[18].turnKick);
  advance(game,[blankInput(),blankInput()],500);
  play(game);
  assert.ok(!p.turnKick);
});
