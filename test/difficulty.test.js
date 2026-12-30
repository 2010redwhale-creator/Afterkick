import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,botInput,blankInput,KEY,newGame,WIDTH} from '../public/engine.js';

function field(level,range=300,half=1) {
  const g=newGame(['4-3-3','4-2-3-1']);
  g.pause=g.shield=0;g.botLevel=level;g.half=half;
  const x=v=>half===1?v:WIDTH-v;
  g.p.forEach((p,i)=>Object.assign(p,{x:x(i%2?810:45),y:25+i*29}));
  Object.assign(g.p[19],{x:x(range),y:340});
  Object.assign(g.b,{x:x(range-5),y:340,holder:19,last:1});
  return g;
}
test('five distinct shot ranges in either half',()=>{
  for(const half of [1,2]) for(let level=1;level<=5;level++){
    const shots=[];
    for(const range of [95,125,155,190,215]){
      const g=field(level,range,half),input=blankInput();
      botInput(g,input,900);
      shots.push(input.kick);
    }
    assert.deepEqual(shots,[1,2,3,4,5].map(n=>Number(n<=level)));
  }
});
test('introductory levels take more time to react to a turnover',()=>{
  for(const level of [1,2,3]){
    const g=field(level),input=blankInput();
    botInput(g,input,16);
    assert.equal(!!input.move,level===3);
    botInput(g,input,400);
    assert.equal(!!input.move,level!==1);
  }
});
test('extreme level uses a double press when the second defender is in range',()=>{
  for(const level of [3,4,5]){
    const g=field(level),input=blankInput();
    Object.assign(g.b,{holder:18,last:0,x:240,y:340});
    Object.assign(g.p[18],{x:235,y:340});
    Object.assign(g.p[3],{x:352,y:340});
    botInput(g,input,16);
    assert.equal(!!(input.move&KEY.support),level===5);
  }
});
test('upper levels play a through pass to an open forward',()=>{
  for(const level of [4,5]){
    const g=field(level,450),input=blankInput();
    Object.assign(g.p[15],{x:265,y:340});
    botInput(g,input,16);
    assert.equal(input.through,1);
    advance(g,[blankInput(),input],16);
    assert.equal(g.b.target,15);
    assert.ok(g.b.destination.through);
  }
});
test('normal level and an unset profile use the same match rules',()=>{
  const a=field(3),b=structuredClone(a);
  delete b.botLevel;
  const keys=[blankInput(),blankInput()];
  advance(a,keys,500);advance(b,keys,500);
  delete a.botLevel;
  assert.deepEqual(a,b);
});
