import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,newGame,KEY} from '../public/engine.js';
const inputs=()=>[blankInput(),blankInput()];
function field(){
  const g=newGame();
  g.pause=g.shield=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:i%2?900:110,y:30+30*i}));
  Object.assign(g.p[18],{x:520,y:340});
  return g;
}
test('rolling resistance stops a slow ball regardless of intended receiver or step size',()=>{
  function roll(target,dt){
    const g=field(); g.p[18].x=110;
    Object.assign(g.b,{holder:-1,target,flight:3,elapsed:0,vx:12});
    for(let i=0;i<1000;i+=dt) advance(g,inputs(),dt);
    assert.equal(g.b.vx,0);
    assert.ok(g.b.x>525 && g.b.x<530);
    return g.b.x;
  }
  assert.ok(Math.abs(roll(-1,10)-roll(14,125))<1e-8);
});
test('defender can block the first metre of a pass',()=>{
  const g=field();
  Object.assign(g.b,{holder:-1,target:14,flight:1,elapsed:0,vx:240,loose:.1});
  Object.assign(g.p[1],{x:534,y:340});
  advance(g,inputs(),16);
  assert.equal(g.b.holder,1);
});
test('run accelerates gradually and uses energy',()=>{
  const g=field(),p=g.p[14];
  Object.assign(p,{x:580,y:340,run:2});
  advance(g,inputs(),250);
  assert.ok(p.vx>0 && p.vx<16);
  for(let i=0;i<3;i++)advance(g,inputs(),500);
  assert.ok(p.vx>70 && p.vx<=87 && p.energy<1);
});
test('weak pass cannot acquire unlimited speed to reach a distant teammate',()=>{
  const g=field();
  Object.assign(g.p[18],{x:520,y:340});
  Object.assign(g.p[14],{x:850,y:340});
  advance(g,[{...blankInput(),pass:1,aim:KEY.right},blankInput()],10);
  assert.equal(g.b.target,14);
  assert.ok(g.b.vx>0 && g.b.vx<=145);
});
