import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,blankInput,KEY,defensiveTarget,handleActions,advance} from '../public/engine.js';

function setup(side=0){
  const g=newGame();
  g.pause=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:50+i*24,y:40}));
  Object.assign(g.b,{holder:-1,last:1-side,x:500,y:340,loose:0});
  g.selected[side]=side;
  Object.assign(g.p[side],{x:500,y:440});
  Object.assign(g.p[2+side],{x:475,y:340});
  Object.assign(g.p[4+side],{x:530,y:340});
  return g;
}
for(const side of [0,1]) for(const half of [1,2]){
  test('switch uses ball and own goal regardless of aim, team '+side+' half '+half,()=>{
    const g=setup(side);
    g.half=half;
    const left=(side===0)===(half===1);
    const expected=(left?2:4)+side;
    const behind=(left?4:2)+side;
    // Even a closer teammate on the wrong side of the ball loses priority.
    g.p[behind].x=left?501:499;
    Object.assign(g.p[6+side],{x:left?450:550,y:340});
    for(const aim of [0,KEY.left,KEY.right,KEY.down,KEY.up]){
      assert.equal(defensiveTarget(g,side,aim),expected);
    }
    handleActions(g,side,{...blankInput(),intent:'defend',pass:1,preferred:behind,
      aimStick:[left?1:-1,0]});
    assert.equal(g.selected[side],expected);
  });
}
test('skip sliding defenders and use a nearby fallback when nobody covers goal',()=>{
  const g=setup();
  for(const p of g.p) if(p.y===40) p.x=610;
  g.p[2].slide=.4;
  assert.equal(defensiveTarget(g,0),4);
  g.p[4].stumble=.3;
  assert.equal(defensiveTarget(g,0),0);
});
test('ignore ball velocity and choose the closest covering teammate',()=>{
  const g=setup();
  g.b.vx=-400;
  g.p[6].x=460;g.p[6].y=340;
  assert.equal(defensiveTarget(g,0),2);
});
test('loose ball does not instantly undo a manual switch',()=>{
  const g=setup();
  g.p[0].y=350;
  g.p[2].x=395;
  g.p[4].x=610;
  const input={...blankInput(),intent:'defend',pass:1,aim:KEY.left};
  advance(g,[input,blankInput()],16);
  assert.equal(g.selected[0],2);
  input.pass++; input.aim=KEY.right;
  advance(g,[input,blankInput()],16);
  assert.equal(g.selected[0],0);
});
