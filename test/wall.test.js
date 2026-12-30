import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,restart,WIDTH,CENTRE_RADIUS} from '../public/engine.js';

function scene(side=0,half=1,range=190,y=340,label='프리킥'){
  const g=newGame(),inputs=[blankInput(),blankInput()];
  g.half=half;
  const goal=(side===0)===(half===1)?WIDTH:0;
  g.gx[side]=WIDTH-goal;g.gx[1-side]=goal;
  g.p.forEach((p,i)=>Object.assign(p,{x:350+i*10,y:100+i*17}));
  restart(g,side,Math.abs(goal-range),y,label);
  g.pause=0;
  return {g,inputs,tick:ms=>advance(g,inputs,ms)};
}
const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
for(const side of [0,1]) for(const half of [1,2]){
  test('wall slides across the line of fire, side '+side+' half '+half,()=>{
    const {g,inputs,tick}=scene(side,half,215,310);
    const ids=g.wall.ids;
    assert.equal(ids.length,4);
    const start=g.p[ids[0]].y;
    const other=g.p.find((p,i)=>(i&1)!==side && !ids.includes(i));
    Object.assign(other,{x:g.b.x,y:g.b.y});
    Object.assign(g.p[side],{x:g.p[ids[1]].x,y:g.p[ids[1]].y});
    inputs[1-side].move=KEY.down|KEY.press;
    for(let frame=0;frame<20;frame++){
      tick(40);
      g.p.forEach((p,i)=>{
        if((i&1)!==side) assert.ok(gap(p,g.b)>=CENTRE_RADIUS);
        else for(const j of ids) assert.ok(gap(p,g.p[j])>=10);
      });
    }
    assert.ok(g.p[ids[0]].y>start+10);
    inputs[1-side].stick=[0,-1];
    tick(500);
    assert.ok(g.p[ids[0]].y<start+10);
    inputs[side].pass++;
    tick(16);
    assert.equal(g.wall,null);
    assert.equal(g.block,null);
    assert.equal(g.setPiece,'');
  });
}
test('wall size depends on range and releases on a shot',()=>{
  for(const [distance,count] of [[190,4],[255,3],[345,2],[450,0]]){
    const {g,inputs,tick}=scene(0,1,distance);
    assert.equal(g.wall?.ids.length||0,count);
    Object.assign(inputs[0],{kick:1,power:.45});
    tick(500);
    assert.equal(g.wall,null);
    if(count>=3) {
      assert.equal(g.b.last,1);
      assert.ok(g.b.vx<0);
      assert.equal(g.block,null);
    }
  }
});
test('a curling free kick can bypass the jumping wall',()=>{
  const {g,inputs,tick}=scene();
  const ids=g.wall.ids;
  Object.assign(inputs[0],{kick:1,power:.68,aim:KEY.up,finesse:true});
  tick(210);
  assert.ok(ids.every(i=>g.p[i].jump>0));
  tick(300);
  assert.equal(g.b.last,0);
  assert.ok(g.b.x>WIDTH-90);
  tick(100);
  assert.equal(g.block,null);
});
for(const [label,range,y,d] of [['프리킥',480,4,91.5],['오프사이드',500,340,91.5],['스로인',500,0,20],['코너킥',9,10,91.5],['골킥',992,340,0]]) {
  test('protected restart '+label,()=>{
    const {g,inputs,tick}=scene(0,1,range,y,label);
    g.p.forEach((p,i)=>{if(i%2) Object.assign(p,{x:g.b.x,y:g.b.y});});
    restart(g,0,g.b.x,y,label);
    g.pause=0;
    inputs[1].move=KEY.press|KEY.sprint;
    tick(500);
    for(const p of g.p.filter((_,i)=>i%2)){
      assert.ok(gap(p,g.b)>=d);
      if(label==='코너킥') assert.ok(Math.hypot(WIDTH-p.x,p.y)>=101.5);
      if(label==='골킥') assert.ok(p.x>165||Math.abs(p.y-340)>201.6);
    }
  });
}

test('all eleven opponents stay clear of the penalty area until a goal kick',()=>{
  for(const side of [0,1]) for(const half of [1,2]) {
    const g=newGame(),other=1-side;
    const x=v=>(side===0)===(half===1)?v:WIDTH-v;
    g.half=half;
    const rivals=g.p.filter((_,i)=>i%2===other);
    rivals.forEach((p,i)=>Object.assign(p,{x:x(i===0?165:78),y:i===1?541.6:340}));
    g.gx[other]=x(60);g.g[other]=340;
    restart(g,side,x(58),340,'골킥');
    for(let t=0;t<10;t++){
      assert.equal(g.setPiece,'골킥');
      for(const p of rivals) {
        assert.ok(x(p.x)>=177 || Math.abs(p.y-340)>=213.59);
        assert.ok(rivals.every(q=>q===p || gap(q,p)>=10));
      }
      assert.ok(x(g.gx[other])>165);
      advance(g,[{...blankInput(),move:KEY.press|KEY.keeper},{...blankInput(),move:KEY.press|KEY.keeper}],500);
    }
  }
});
