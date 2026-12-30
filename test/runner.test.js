import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,targetPlan,WIDTH,packControls,readControls} from '../public/engine.js';

function setup(side=0,half=1) {
  const g=newGame(),i=18+side,dir=(side===0)===(half===1)?1:-1;
  g.pause=g.shield=0;
  g.half=half;
  const x=v=>dir>0?v:WIDTH-v;
  const place=(j,dx,dy)=>Object.assign(g.p[j+side],{x:x(500+dx),y:340+dy});
  g.p.forEach((p,j)=>Object.assign(p,{x:x(j%2===side?180:900),y:32+j*30}));
  place(18,0,0);
  Object.assign(g.b,{holder:i,last:side,x:x(505),y:340});
  const inputs=[blankInput(),blankInput()];
  const request=control=>{
    const input={...blankInput(),...control,run:inputs[side].run+1};
    const preview=targetPlan(g,i,'run',input);
    inputs[side]=readControls(packControls({...input,preferred:preview.target}));
    advance(g,inputs,1000/30);
    assert.equal(g.runner,preview.target);
    assert.equal(g.b.holder,i);
    return g.runner;
  };
  return {g,place,dir,request};
}

for(const side of [0,1]) for(const half of [1,2]){
  test('aim at current position across both halves, side '+side+' half '+half,()=>{
    const {place,dir,request}=setup(side,half);
    const runner=place(14,0,-112);
    place(16,145,-90);
    assert.equal(request({move:KEY.up,aim:KEY.up}),14+side);
    assert.ok(runner.vx*dir>4);
    assert.equal(request({aimStick:[dir*.8,-.55]}),16+side);
  });
}

test('stick cone rejects the wrong wing even with a stale preview',()=>{
  const {place,request}=setup();
  place(14,100,74);
  place(16,100,-120);
  assert.equal(request({aimStick:[1,0],preferred:14}),-1);
  place(14,100,68);
  assert.equal(request({aimStick:[1,0]}),14);
});

test('prefer aligned teammate, then a fresh runner on the next command',()=>{
  const {place,request}=setup();
  place(14,135,0);
  place(16,105,34);
  assert.equal(request({aim:KEY.right}),14);
  assert.equal(request({aim:KEY.right}),16);
});

test('skip an offside or downed teammate and prefer the open channel',()=>{
  const {g,place,request}=setup();
  place(14,410,0);
  place(16,145,0).slide=.3;
  place(12,145,32);
  place(10,145,-32);
  Object.assign(g.p[1],{x:745,y:355});
  assert.equal(request({aim:KEY.right}),10);
});

test('neutral command finds a forward runner',()=>{
  const {place,request}=setup();
  place(14,145,60);
  assert.equal(request({}),14);
});

test('aim wins even when the second choice has open space and a preview bonus',()=>{
  for(const control of [{aim:KEY.right},{aimStick:[1,0]}]){
    const {g,place,request}=setup();
    place(14,65,0);
    place(16,145,9);
    Object.assign(g.p[1],{x:665,y:353});
    assert.equal(request({...control,preferred:16}),14);
  }
});
