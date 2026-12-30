import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,newGame,blankInput,WIDTH,KEY,formations} from '../public/engine.js';

function setup(side,half,shape) {
  const g=newGame([shape,shape]);
  g.pause=0;
  g.half=half;
  const dir=(side^Number(half===2))?-1:1;
  const set=(i,x,y,vx=0)=>Object.assign(g.p[i],{x:dir===1?x:WIDTH-x,y:dir===1?y:680-y,vx:vx*dir});
  const other=1-side;
  for(let n=0;n<20;n++) set(n,800,28+n*30);
  set(18+other,390,340);
  set(18+side,420,340);
  set(2+side,270,272);
  set(4+side,270,409);
  set(14+other,245,280,-80);
  set(16+other,245,395,-78);
  Object.assign(g.b,{x:g.p[18+other].x-5*dir,y:340,last:other,holder:18+other});
  return {g,dir,set,other};
}
for(const shape of Object.keys(formations)) {
  test(shape+' centre backs split two runs and recover toward goal in either half',()=>{
    for(const side of [0,1]) for(const half of [1,2]) {
      const {g,dir,other}=setup(side,half,shape);
      advance(g,[blankInput(),blankInput()],16);
      for(const [i,j] of [[2,14],[4,16]]) {
        const marker=g.p[i+side];
        assert.equal(marker.mark,j+other);
        assert.ok(marker.vx*dir<0);
      }
      const marks=g.p.filter(p=>p.mark>=0).map(p=>p.mark);
      assert.equal(new Set(marks).size,marks.length);
      assert.equal(g.p[18+side].vx,0);
    }
  });
}
test('second defender only joins a nearby selected defender on support command',()=>{
  for(const support of [false,true]){
    const {g,set}=setup(0,1);
    set(10,355,340);
    advance(g,[{...blankInput(),move:support?KEY.support:0},blankInput()],16);
    assert.equal(g.p[10].pressure,support);
    if(support) assert.ok(g.p[10].vx>0);
  }
});
test('one defender closes the inside shoulder when the user is far away',()=>{
  const {g,set}=setup(0,1);
  set(18,500,400);
  set(10,310,340);
  set(19,390,340);
  g.p[19].vy=50;
  advance(g,[blankInput(),blankInput()],16);
  assert.ok(g.p[10].vx>0 && g.p[10].vy>0);
  assert.equal(g.p[10].mark,-1);
  assert.equal(g.p[18].vx,0);
});

test('switch takes over the supporting defender and passes pressure to a teammate',()=>{
  for(const side of [0,1]) for(const half of [1,2]){
    const {g,set}=setup(side,half);
    set(10+side,405,340);
    set(12+side,354,340);
    const inputs=[blankInput(),blankInput()];
    inputs[side].move=KEY.support|KEY.keeper;
    advance(g,inputs,16);
    assert.ok(g.p[10+side].pressure);
    assert.equal(g.support[side],10+side);
    inputs[side].pass++;
    advance(g,inputs,16);
    assert.equal(g.selected[side],10+side);
    assert.ok(!g.p[10+side].pressure && g.p[12+side].pressure);
    assert.equal(g.support[side],12+side);
    inputs[side].move=0;
    advance(g,inputs,16);
    assert.equal(g.support[side],-1);
  }
});

test('support stays with the same defender when another teammate gets closer',()=>{
  for(const side of [0,1]) for(const half of [1,2]){
    const {g,set}=setup(side,half);
    const inputs=[blankInput(),blankInput()],keys=inputs[side];
    const original=set(10+side,352,340);
    set(12+side,310,340);
    keys.move=KEY.support;
    advance(g,inputs,16);
    assert.equal(g.support[side],10+side);
    set(12+side,366,340);
    original.stumble=.16;
    advance(g,inputs,180);
    assert.equal(g.support[side],10+side);
    keys.pass++;
    advance(g,inputs,16);
    assert.equal(g.selected[side],10+side);
    assert.equal(g.support[side],12+side);
    keys.move=0;
    advance(g,inputs,16);
    assert.equal(g.support[side],-1);
    set(14+side,374,356);
    keys.move=KEY.support;
    advance(g,inputs,16);
    assert.equal(g.support[side],14+side);
  }
});

test('a loose ball does not automatically take over the supporting defender',()=>{
  const {g,set}=setup(0,1);
  set(18,180,340);
  set(10,350,340);
  const inputs=[{...blankInput(),move:KEY.support},blankInput()];
  advance(g,inputs,16);
  Object.assign(g.b,{holder:-1,last:1,loose:0,x:385,y:340,vx:0,vy:0,elapsed:0});
  advance(g,inputs,16);
  assert.equal(g.selected[0],18);
  assert.equal(g.support[0],10);
});

test('wide pressure starts early and the cutback runner stays marked at the byline',()=>{
  for(const side of [0,1]) for(const half of [1,2]){
    const {g,set,other,dir}=setup(side,half);
    const winger=set(18+other,32,85);
    Object.assign(g.b,{x:winger.x,y:winger.y});
    set(18+side,455,345);
    set(10+side,168,110);
    set(2+side,115,300);
    set(14+other,172,310);
    advance(g,[blankInput(),blankInput()],16);
    assert.ok(g.p[10+side].vx*dir<0 && g.p[10+side].vy*dir<0);
    assert.equal(g.p[2+side].mark,14+other);
    assert.ok(g.p[2+side].vx*dir>0);
  }
});
