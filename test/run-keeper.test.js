import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,targetPlan,WIDTH} from '../public/engine.js';

function setup(side=0) {
  const g=newGame();
  g.pause=g.shield=0;
  const x=v=>side?WIDTH-v:v;
  g.p.forEach((p,i)=>Object.assign(p,{x:x(i%2===side?90:890),y:32+30*i}));
  Object.assign(g.p[18+side],{x:x(400),y:340});
  Object.assign(g.p[14+side],{x:x(525),y:340});
  Object.assign(g.b,{x:x(405),y:340,last:side,holder:18+side});
  return g;
}

for(const side of [0,1]) for(const combo of [true,false]) {
  test('commanded run accelerates from the first frame, combo '+combo+' side '+side,()=>{
    const g=setup(side),inputs=[blankInput(),blankInput()];
    const p=g.p[(combo?18:14)+side],dir=side?-1:1;
    Object.assign(inputs[side],{aim:side?KEY.left:KEY.right,power:.4,combo,[combo?'pass':'run']:1});
    advance(g,inputs,16);
    assert.ok(p.vx*dir>4);
    assert.equal(g.b.holder,combo?-1:18+side);
    advance(g,inputs,284);
    assert.ok(p.vx*dir>75);
  });
}

test('a free sprint pulls ahead of the dribbler',()=>{
  const g=setup(),inputs=[blankInput(),blankInput()];
  Object.assign(g.p[19],{x:400,y:500});
  inputs.forEach(input=>input.move=KEY.sprint|KEY.right);
  advance(g,inputs,500);
  advance(g,inputs,500);
  assert.equal(g.b.holder,18);
  assert.ok(g.p[19].x-g.p[18].x>10);
});

test('finesse penalty ramps in beyond 18 m',()=>{
  const g=setup();
  for(const range of [150,220,280]){
    g.p[18].x=WIDTH-range;g.b.x=g.p[18].x+5;
    const plan=targetPlan(g,18,'kick',{...blankInput(),aim:KEY.up,finesse:true,power:.5});
    if(range===150)assert.equal(plan.speed,251);
    else assert.ok(plan.speed<251 && plan.speed>=251*.965);
  }
});

function shot(side,speed) {
  const g=setup(side);
  const dir=side?-1:1;
  Object.assign(g.b,{x:g.gx[side]+6*dir,y:340,z:10,vx:-speed*dir,vy:0,vz:0,
    holder:-1,last:1-side,target:-1,elapsed:.4,flight:.6});
  return g;
}
for(const side of [0,1]) {
  test('keeper holds a central shot safely then distributes, side '+side,()=>{
    const g=shot(side,160),inputs=[blankInput(),blankInput()];
    advance(g,inputs,16);
    assert.equal(g.b.last,side);
    assert.ok(g.b.hold>0);
    advance(g,inputs,500);
    assert.equal(g.b.holder,-1);
    assert.ok(Math.abs(g.b.z-12)<.1);
    advance(g,inputs,380);
    const target=g.b.target;
    assert.ok(target>=0 && target%2===side);
    assert.equal(g.selected[side],target);
    for(let i=0;i<160 && g.b.holder<0;i++)advance(g,inputs,16);
    assert.equal(g.b.holder,target);
  });
  test('keeper parries a powerful shot away from centre, side '+side,()=>{
    const g=shot(side,310);
    advance(g,[blankInput(),blankInput()],16);
    assert.ok(!g.b.hold && g.b.vx*(side?-1:1)>0 && Math.abs(g.b.vy)>15);
  });
}

function keeperScene(side,half) {
  const g=newGame(),dir=(side===0)===(half===1)?1:-1;
  const x=d=>dir===1?d:WIDTH-d;
  g.pause=g.shield=0;
  g.half=half;
  g.gx[side]=x(20);
  g.gx[1-side]=x(WIDTH-20);
  g.p.forEach((p,i)=>Object.assign(p,{x:x(500+i*15),y:55+i*18}));
  Object.assign(g.b,{holder:-1,last:1-side,loose:.2,x:x(104),y:340,z:0,
    vx:-186*dir,vy:0,vz:0,elapsed:.4,flight:.78});
  return {g,x,dir,inputs:[blankInput(),blankInput()]};
}

for(const side of [0,1]) for(const half of [1,2]){
  const label=' side '+side+' half '+half;
  test('keeper challenges a central breakaway but stays home on a wide dribble'+label,()=>{
    for(const wide of [false,true]){
      const {g,x,inputs}=keeperScene(side,half);
      const holder=19-side,y=wide?480:340;
      Object.assign(g.p[holder],{x:x(115),y});
      Object.assign(g.b,{holder,x:x(110),y,vx:0});
      advance(g,inputs,380);
      const depth=x(g.gx[side]);
      assert.ok(wide?depth<25:depth>38);
    }
  });
  test('keeper takes a reachable cross at its predicted drop'+label,()=>{
    const {g,x,inputs}=keeperScene(side,half);
    Object.assign(g.b,{x:x(48),y:260,z:30,vx:0,vy:178,vz:0,cross:true,
      aerial:true,target:13-side,destination:{x:x(48),y:340}});
    advance(g,inputs,435);
    assert.ok(g.b.hold>0 && g.highSave[side]>.5);
    assert.equal(g.b.last,side);
    assert.equal(g.b.target,-1);
    assert.equal(g.b.cross,false);
  });
  test('keeper sweeps a through pass when ahead of the receiver'+label,()=>{
    const {g,x,inputs}=keeperScene(side,half);
    Object.assign(g.b,{target:13-side,destination:{x:x(75),y:340,through:true}});
    advance(g,inputs,350);
    assert.ok(g.b.hold>0);
    assert.ok(x(g.gx[side])>38);
  });
  test('keeper follows a fast diagonal strike and parries toward the wing'+label,()=>{
    const {g,x,dir,inputs}=keeperScene(side,half);
    Object.assign(g.b,{x:x(190),vx:-355*dir,vy:64,vz:14});
    advance(g,inputs,500);
    assert.equal(g.b.last,side);
    assert.ok(g.b.vy>80 && dir*g.b.vx>0 && !g.b.hold);
  });
}

test('a shot above the keeper is not caught from below',()=>{
  const {g,inputs}=keeperScene(0,1);
  Object.assign(g.b,{x:30,z:31,vz:-10,vx:-250});
  advance(g,inputs,60);
  assert.equal(g.b.last,1);
  assert.ok(!g.b.hold);
});

test('manual keeper rush still works and cannot catch outside the penalty area',()=>{
  const {g,inputs}=keeperScene(0,1);
  g.gx[0]=166;
  inputs[0].move=KEY.keeper;
  Object.assign(g.b,{x:174,z:5,vx:-80});
  advance(g,inputs,16);
  assert.ok(g.gx[0]>166);
  assert.equal(g.b.last,0);
  assert.ok(!g.b.hold);
});

test('keeper waits to read a fresh shot and then tracks its angle',()=>{
  const {g,inputs}=keeperScene(0,1);
  Object.assign(g.b,{x:190,y:340,vx:-260,vy:36,vz:15,elapsed:0});
  advance(g,inputs,100);
  assert.equal(g.g[0],340);
  advance(g,inputs,90);
  assert.ok(g.g[0]>340);
});

test('only a headed shot delays tracking by one physics step',()=>{
  for(const [header,flight,delay] of [[true,.78,true],[false,.78,false],[true,0,false]]) {
    const {g,inputs}=keeperScene(0,1);
    Object.assign(g.b,{header,flight,x:160,y:340,z:19,vx:-200,vy:32,vz:-17,elapsed:0});
    advance(g,inputs,200);
    assert.equal(g.g[0]===340,delay);
    advance(g,inputs,1000/60);
    assert.ok(g.g[0]>340);
  }
});

test('keeper reads longer shots earlier without speeding up header saves',()=>{
  function response(distance,header=false) {
    const {g,inputs}=keeperScene(0,1);
    Object.assign(g.b,{x:distance,y:340,vx:-260,vy:30,vz:25,elapsed:0,
      flight:distance/260,destination:{shotRange:distance},header});
    for(let ms=5;ms<=350;ms+=5){
      advance(g,inputs,5);
      if(g.g[0]!==340) return ms;
    }
    assert.fail('no lateral response');
  }
  const times=[160,250,340].map(d=>response(d));
  assert.ok(times[0]>times[1] && times[1]>times[2],times.join(','));
  assert.equal(response(160,true),response(300,true));
});

test('shot distance is fixed at contact in either attacking direction',()=>{
  for(const side of [0,1]){
    const g=setup(side),inputs=[blankInput(),blankInput()];
    inputs[side].kick++;
    advance(g,inputs,16);
    const range=g.b.destination.shotRange;
    assert.ok(Math.abs(range-(WIDTH-405))<10);
    advance(g,inputs,120);
    assert.equal(g.b.destination.shotRange,range);
  }
});
