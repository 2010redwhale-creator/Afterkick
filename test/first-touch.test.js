import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,WIDTH} from '../public/engine.js';

function play({side=0,dt=16,power=1,distance=30,driven=false,face=1,move=0,pressure=false}={}) {
  const g=newGame(),dir=side?-1:1;
  const x=n=>side?WIDTH-n:n;
  g.pause=g.shield=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:x(i%2===side?80:945),y:24+31*i}));
  const passer=18+side,receiver=14+side;
  Object.assign(g.p[passer],{x:x(400),y:300});
  Object.assign(g.b,{x:x(406),y:300,holder:passer,last:side});
  const p=g.p[receiver];
  Object.assign(p,{x:x(400+distance),y:300,fx:dir*face,fy:0});
  if(pressure) Object.assign(g.p[19-side],{x:p.x,y:311});
  const inputs=[blankInput(),blankInput()];
  Object.assign(inputs[side],{pass:1,aim:side?KEY.left:KEY.right,power,driven,move});
  advance(g,inputs,dt);
  const launch=Math.abs(g.b.vx);
  for(let t=0;t<1500 && g.b.target===receiver;t+=dt)advance(g,inputs,dt);
  return {g,p,b:g.b,inputs,launch,receiver};
}
for(const side of [0,1]) for(const dt of [8,16,33]) {
  test('close pass force affects the first touch, side '+side+' at '+dt+' ms',()=>{
    const tap=play({side,dt,power:.15});
    assert.equal(tap.b.holder,tap.receiver);
    assert.ok(!tap.p.settle);
    const firm=play({side,dt,power:.7});
    assert.equal(firm.b.holder,firm.receiver);
    assert.ok(firm.p.settle>0 && firm.g.shield<.2);
    const hard=play({side,dt});
    assert.ok(hard.launch>tap.launch*2);
    assert.equal(hard.b.holder,-1);
    assert.ok(hard.p.recoverTouch>0 && hard.b.vz>0 && hard.b.vx*(side?-1:1)<0);
    assert.ok(!hard.b.buffer && !hard.b.destination);
    advance(hard.g,hard.inputs,65);
    assert.notEqual(hard.b.holder,hard.receiver);
    assert.ok(hard.b.z>0);
  });
}
test('receiving with space and facing the passer improves control',()=>{
  const open=play({face:-1,power:.85});
  assert.equal(open.b.holder,open.receiver);
  const pressed=play({face:-1,power:.85,pressure:true});
  assert.ok(pressed.p.recoverTouch>0);
  assert.ok(play({power:.85}).p.recoverTouch>0);
  assert.equal(play({distance:125}).b.holder,14);
});
test('a heavy touch is immediately contestable by another player',()=>{
  const {g,b,inputs}=play({driven:true});
  assert.equal(b.holder,-1);
  Object.assign(g.p[19],{x:b.x-4,y:b.y});
  advance(g,inputs,12);
  assert.equal(b.holder,19);
});
test('sprinting into a close driven pass reduces control',()=>{
  const normal=play({driven:true,power:.4});
  assert.equal(normal.b.holder,14);
  assert.ok(play({driven:true,power:.4,move:KEY.sprint|KEY.right}).p.recoverTouch>0);
});
test('a fast pass glances off a defender while a square block can stick',()=>{
  for(const y of [340,345.7]){
    const g=newGame();
    g.pause=0;
    g.p.forEach((p,i)=>Object.assign(p,{x:100+30*i,y:40}));
    g.selected[1]=1;
    Object.assign(g.p[1],{x:506,y});
    Object.assign(g.b,{holder:-1,x:500,y:340,vx:310,vy:0,elapsed:.15,flight:.5,
      target:14,destination:{x:650,y:340,back:0},last:0});
    advance(g,[blankInput(),blankInput()],12);
    assert.equal(g.b.holder,y===340?1:-1);
    if(y!==340)assert.ok(g.b.vy<0 && g.b.vx>0 && g.b.last===1);
  }
});

test('an overhit three metre pass rises clear of the boots and stays loose',()=>{
  const {g,b,inputs}=play({power:1});
  let peak=0;
  for(let t=0;t<320;t+=16){
    advance(g,inputs,16);
    peak=Math.max(peak,b.z);
    assert.equal(b.holder,-1);
  }
  assert.ok(peak>4 && peak<11);
});

test('a controlled reception preserves momentum and close control cushions it',()=>{
  const normal=play({distance:125,power:.8});
  const soft=play({distance:125,power:.8,move:KEY.jockey});
  const residual=({p,b})=>Math.hypot(p.vx-b.vx,p.vy-b.vy);
  assert.ok(residual(normal)>residual(soft) && residual(soft)>0);
  assert.equal(normal.b.vz,0);
  assert.equal(soft.b.vz,0);
});

test('a dropping ball keeps its height when first cushioned',()=>{
  const g=newGame(),inputs=[blankInput(),blankInput()];
  g.pause=g.shield=0;
  Object.assign(g.p[18],{x:500,y:340});
  Object.assign(g.b,{holder:-1,x:495,y:340,z:6,vx:70,vy:0,vz:-35,
    target:18,destination:{x:500,y:340},flight:1,elapsed:.95,last:0});
  advance(g,inputs,10);
  assert.equal(g.b.holder,18);
  assert.ok(g.b.z>5 && g.b.vz<0 && g.b.vz> -35);
  const z=g.b.z;
  advance(g,inputs,40);
  assert.ok(g.b.z>0 && g.b.z<z);
});
