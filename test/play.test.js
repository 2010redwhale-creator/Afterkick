import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,targetPlan,WIDTH} from '../public/engine.js';

function fixture(side=0){
  const g=newGame();
  g.pause=g.shield=0;
  const x=v=>side?WIDTH-v:v;
  const passer=18+side;
  for(const [i,p] of g.p.entries()) Object.assign(p,{x:x((i&1)===side?340:810),y:32+i*31});
  Object.assign(g.p[passer],{x:x(640),y:340});
  Object.assign(g.b,{x:x(647),y:340,holder:passer,last:side});
  g.selected[side]=passer;
  return g;
}

for(const side of [0,1]) {
  test('through pass leads an onside runner beyond the defensive line, side '+side,()=>{
    const x=v=>side?WIDTH-v:v;
    const g=fixture(side);
    const runner=g.p[14+side];
    Object.assign(runner,{x:x(780),y:340,run:1});
    for(let j=1-side;j<20;j+=2) g.p[j].y=j<10?130:530;
    const inputs=[blankInput(),blankInput()];
    const order=Object.assign(inputs[side],{through:1,aim:side?KEY.left:KEY.right,power:.48});
    const regular=targetPlan(g,18+side,'pass',order);
    const plan=targetPlan(g,18+side,'through',order);
    assert.equal(plan.target,14+side);
    assert.equal(regular.target,plan.target);
    assert.equal(plan.offside,false);
    assert.ok(x(plan.x)>x(regular.x)+45);
    assert.ok(x(plan.x)>810);
    advance(g,inputs,16);
    for(let n=0;n<140&&g.b.holder<0;n++) advance(g,inputs,16);
    assert.equal(g.b.holder,plan.target);
    assert.ok(x(runner.x)>810);
    assert.ok(Math.abs(runner.vx)>70);
  });
}
test('increasing charge increases launch speed and height at 15 metres',()=>{
  let lastSpeed=-1,lastHeight=-1;
  for(const power of [.05,.35,.55,.75,1]){
    const g=fixture();
    g.p[18].x=900;
    g.b.x=907;
    const inputs=[{...blankInput(),kick:1,power,aim:KEY.up},blankInput()];
    advance(g,inputs,5);
    const speed=Math.hypot(g.b.vx,g.b.vy);
    let peak=g.b.z;
    for(let n=0;n<120 && g.b.last===0 && !g.pause && g.b.x<1046;n++){
      advance(g,inputs,5);
      peak=Math.max(peak,g.b.z);
    }
    assert.ok(speed>lastSpeed && peak>lastHeight);
    if(power===.05) assert.equal(peak,0);
    if(power===1) assert.ok(peak>26);
    lastSpeed=speed;
    lastHeight=peak;
  }
});
test('a successful standing challenge plays both reactions and recovers',()=>{
  const g=fixture();
  Object.assign(g.p[19],{x:658,y:340});
  const inputs=[blankInput(),{...blankInput(),move:KEY.press}];
  advance(g,inputs,16);
  assert.equal(g.b.holder,18);
  advance(g,inputs,144);
  assert.equal(g.b.holder,19);
  assert.ok(g.p[19].tackle>0 && g.p[18].stumble>0);
  advance(g,inputs,420);
  assert.equal(g.p[19].tackle,0);
  assert.equal(g.p[18].stumble,0);
});
