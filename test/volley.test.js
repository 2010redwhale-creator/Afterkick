import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,volleyChance,WIDTH} from '../public/engine.js';

function setup(side,driven,dt,distance=120) {
  const g=newGame(),inputs=[blankInput(),blankInput()],dir=side?-1:1;
  const x=v=>side?WIDTH-v:v;
  g.pause=g.shield=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:x((i&1)===side?80:985),y:24+i*31}));
  const kicker=18+side,receiver=14+side;
  Object.assign(g.p[kicker],{x:x(810-distance),y:340});
  Object.assign(g.b,{x:x(816-distance),y:340,holder:kicker,last:side});
  Object.assign(g.p[receiver],{x:x(810),y:340});
  g.selected[side]=kicker;
  const input=inputs[side];
  Object.assign(input,{aim:side?KEY.left:KEY.right,power:.5,lob:1,driven});
  const step=()=>advance(g,inputs,dt);
  step();
  assert.equal(g.b.target,receiver);
  const shoot=power=>{
    input.kick++;input.power=power;
    for(let t=0;t<2400&&!g.shots[side];t+=dt) step();
    assert.equal(g.shots[side],1);
    assert.equal(g.b.holder,-1);
    assert.equal(g.b.buffer,null);
    assert.ok(g.b.vx*dir>0);
  };
  return {g,b:g.b,p:g.p[receiver],step,shoot};
}

for(const side of [0,1]) for(const driven of [false,true]) for(const dt of [10,1000/30]) {
  test('first-time volley, side '+side+' driven '+driven+' dt '+dt,()=>{
    const {g,b,p,step,shoot}=setup(side,driven,dt);
    assert.ok(volleyChance(g,side));
    assert.ok(!volleyChance(g,1-side));
    shoot(.55);
    assert.ok(Math.abs(p.volley)>=1.3 && Math.abs(p.volley)<=10.5);
    assert.ok(b.z>1 && !b.header && !p.trap && !p.jump);
    assert.equal(b.pending,null);
    for(let t=0;t<400;t+=dt) step();
    assert.equal(g.shots[side],1);
    assert.ok(!p.volley);
  });
}

test('high ball can be headed early or volleyed after a chest touch',()=>{
  const early=setup(0,false,10,220);
  assert.ok(!volleyChance(early.g,0));
  early.shoot(.48);
  assert.ok(early.b.header && !early.p.volley);
  const late=setup(0,false,10,220);
  for(let n=0;n<200 && late.b.holder<0;n++) late.step();
  assert.equal(late.p.trapKind,'chest');
  assert.ok(volleyChance(late.g,0));
  late.shoot(.48);
  assert.ok(late.p.volley && !late.b.header && late.b.z>1);
});

test('volley charge increases launch speed and goal-line height',()=>{
  const heights=[];
  let last=0;
  for(const power of [.18,.5,.76]){
    const {b,shoot}=setup(0,false,10);
    shoot(power);
    const speed=Math.hypot(b.vx,b.vy);
    assert.ok(speed>last);
    last=speed;
    heights.push(b.z+b.vz*b.flight-49.05*b.flight**2);
  }
  assert.ok(heights[0]<heights[1] && heights[1]<heights[2]);
});
