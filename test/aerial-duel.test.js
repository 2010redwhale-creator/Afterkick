import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,newGame,aerialPoint,WIDTH,KEY} from '../public/engine.js';

function cross(y,side,action='kick',interval=10,challenge=false,control='selected') {
  const g=newGame(),other=1-side;
  const x=v=>side?WIDTH-v:v;
  g.pause=g.shield=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:x(i%2===side?350:1020),y:i%2===side?40+i*27:70+i*3}));
  Object.assign(g.p[18+side],{x:x(904),y:80});
  Object.assign(g.b,{x:x(910),y:80,holder:18+side,last:side});
  Object.assign(g.p[16+side],{x:x(909),y:340});
  Object.assign(g.p[2+other],{x:x(970),y});
  const inputs=[blankInput(),blankInput()];
  Object.assign(inputs[side],{lob:1,power:.5});
  advance(g,inputs,50);
  assert.ok(g.b.cross);
  assert.equal(g.selected[other],2+other);
  if(control==='elsewhere'){
    g.selected[other]=18+other;
    g.switchUntil=[0,0];
    g.switchUntil[other]=g.left-2000;
  }
  if(control==='bot')g.botLevel=3;
  const drop=aerialPoint(g.b);
  assert.ok(Math.abs(drop.y-340)<.01);
  if(action)inputs[side][action]=1;
  if(challenge)inputs[other].pass=1;
  let jumped=false;
  for(let n=0;n<155 && !g.b.header;n++){
    advance(g,inputs,interval);
    if(g.p[16+side].jump && g.p[2+other].jump)jumped=true;
  }
  assert.ok(g.b.header);
  assert.equal(g.b.buffer,null);
  return {g,jumped};
}

for(const side of [0,1]){
  test('AI gets to a central cross before the shot, side '+side,()=>{
    const {g,jumped}=cross(340,side,'kick',10,false,'elsewhere');
    assert.ok(jumped);
    assert.equal(g.b.last,1-side);
    assert.equal(g.shots[side],0);
  });
  test('attacker beats an unselected marker, side '+side,()=>{
    const {g,jumped}=cross(345,side,'kick',1000/30,false,'elsewhere');
    assert.ok(jumped);
    assert.equal(g.shots[side],1);
    assert.equal(g.b.last,side);
    assert.ok(g.b.vz<0);
  });
  test('selecting the same marker wins the close duel, side '+side,()=>{
    const {g,jumped}=cross(345,side,'kick',1000/30);
    assert.ok(jumped);
    assert.equal(g.b.last,1-side);
    assert.equal(g.shots[side],0);
  });
  test('the goal-side marker clears a close duel on online ticks, side '+side,()=>{
    const {g,jumped}=cross(332,side,'kick',1000/30);
    assert.ok(jumped);
    assert.equal(g.b.last,1-side);
    assert.equal(g.shots[side],0);
  });
  test('a timed defensive pass clears a tight cross on online ticks, side '+side,()=>{
    const {g,jumped}=cross(side?340:336,side,'kick',1000/30,true);
    assert.ok(jumped);
    assert.equal(g.b.last,1-side);
    assert.ok((side?1:-1)*g.b.vx>100 && g.b.vz>0);
  });
  test('defender attacks the cross and heads it away side '+side,()=>{
    const {g,jumped}=cross(320,side);
    assert.ok(jumped);
    assert.equal(g.shots[side],0);
    assert.equal(g.b.last,1-side);
    assert.ok(g.b.vz>0 && (side?1:-1)*g.b.vx>0);
  });
}

test('practice bot receives no cursor advantage',()=>{
  const {g}=cross(345,0,'kick',1000/30,false,'bot');
  assert.equal(g.b.last,0);
});

test('no automatic shot when a player challenges without a queued kick',()=>{
  const {g,jumped}=cross(340,0,null);
  assert.ok(jumped);
  assert.equal(g.shots[0],0);
});

test('only one covering defender pursues the loose touch',()=>{
  const g=newGame();
  g.pause=0;
  Object.assign(g.b,{x:500,y:340,vx:54,vy:26,vz:30,holder:-1,target:-1,spill:true,elapsed:0});
  Object.assign(g.p[3],{x:532,y:355});
  Object.assign(g.p[5],{x:540,y:360});
  advance(g,[blankInput(),blankInput()],16);
  assert.deepEqual(g.p.flatMap((p,i)=>p.contesting?[i]:[]),[3]);
  assert.ok(g.p[3].vx<0 && g.p[3].vy<0);
});

test('a defensive tap queues a jump instead of a ground tackle',()=>{
  const g=newGame();
  g.pause=g.shield=0;
  Object.assign(g.b,{x:500,y:340,z:28,vx:100,vy:0,vz:-10,elapsed:.8,flight:1.13,
    holder:-1,last:0,target:14,aerial:true,cross:true,destination:{x:530,y:340}});
  const point=aerialPoint(g.b);
  Object.assign(g.p[19],{x:point.x+16,y:340});
  const input=[blankInput(),{...blankInput(),intent:'defend',kick:1}];
  advance(g,input,16);
  assert.equal(g.b.challenger,19);
  assert.equal(g.p[19].tackle,0);
  advance(g,input,200);
  assert.ok(g.p[19].jump>0);
});

function highPass(){
  const g=newGame();
  g.pause=g.shield=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:100+i*30,y:60}));
  Object.assign(g.b,{x:400,y:340,z:30,vx:165,vy:0,vz:16,elapsed:.4,flight:1.3,
    holder:-1,last:0,target:14,aerial:true,destination:{x:560,y:340}});
  return g;
}

test('switch to the drop before a defensive tap, skipping a sliding player',()=>{
  const g=highPass(),point=aerialPoint(g.b);
  Object.assign(g.p[19],{x:405,y:340});
  Object.assign(g.p[3],{x:point.x,y:340,slide:.4});
  Object.assign(g.p[5],{x:point.x+20,y:340});
  advance(g,[blankInput(),{...blankInput(),intent:'defend',kick:1}],16);
  assert.equal(g.selected[1],5);
  assert.equal(g.b.challenger,5);
  assert.ok(g.p[5].contesting && g.p[5].vx<0);
  assert.equal(g.p[5].tackle,0);
});

test('a stranded receiver can be replaced without switching to an offside teammate',()=>{
  const g=highPass(),point=aerialPoint(g.b);
  Object.assign(g.p[12],{x:point.x,y:340});
  Object.assign(g.p[16],{x:point.x+12,y:340});
  g.b.airOffside=[12];
  advance(g,[blankInput(),blankInput()],16);
  assert.equal(g.selected[0],16);
  assert.equal(g.b.target,16);
});

test('pass at the drop commits the selected defender instead of switching',()=>{
  const g=highPass(),point=aerialPoint(g.b);
  Object.assign(g.p[3],{x:point.x,y:340});
  Object.assign(g.p[5],{x:point.x+20,y:340});
  const controls=[blankInput(),{...blankInput(),intent:'defend',pass:1,preferred:5}];
  advance(g,controls,80);
  assert.equal(g.selected[1],3);
  assert.equal(g.b.challenger,3);
  assert.ok(g.p[3].contesting);
  for(let n=0;n<100&&!g.b.header;n++) advance(g,controls,10);
  assert.equal(g.b.header,true);
  assert.equal(g.b.last,1);
  assert.ok(g.p[3].heading>0);
});

test('a high loose ball switches both teams toward the first bounce',()=>{
  const g=highPass();
  Object.assign(g.b,{aerial:false,target:-1,flight:0,vx:120,vz:1,destination:null});
  Object.assign(g.p[4],{x:485,y:332});
  Object.assign(g.p[7],{x:485,y:352});
  advance(g,[blankInput(),blankInput()],16);
  assert.deepEqual(g.selected,[4,7]);
});

test('automatic drop selection leaves the assigned helper under AI control',()=>{
  const g=highPass(),point=aerialPoint(g.b);
  Object.assign(g.p[3],{x:point.x,y:point.y});
  g.support[1]=3;
  advance(g,[blankInput(),{...blankInput(),move:KEY.support}],16);
  assert.equal(g.support[1],3);
  assert.notEqual(g.selected[1],3);
});
