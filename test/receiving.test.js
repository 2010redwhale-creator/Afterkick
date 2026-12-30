import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame} from '../public/engine.js';

function pass(order,receiver) {
  const game=newGame();
  game.pause=game.shield=0;
  game.p.forEach((p,i)=>Object.assign(p,{x:i%2?945:80,y:24+i*31}));
  Object.assign(game.p[18],{x:400,y:300});
  Object.assign(game.b,{x:406,y:300});
  const runner=Object.assign(game.p[14],receiver);
  const inputs=[{...blankInput(),aim:KEY.right,power:.5,...order},blankInput()];
  advance(game,inputs,16);
  assert.equal(game.b.target,14);
  function finish() {
    for(let i=0;i<240 && game.b.holder<0;i++){
      assert.equal(game.b.target,14);
      advance(game,inputs,16);
    }
    assert.equal(game.b.holder,14);
    assert.ok(runner.trap>0);
    assert.ok(Math.hypot(game.b.x-runner.x,game.b.y-runner.y)<=7.2);
  }
  return {game,inputs,runner,finish};
}

for(const driven of [false,true]){
  test('moving teammate controls a lateral pass, driven='+driven,()=>{
    pass({pass:1,driven},{x:520,y:300,vy:65}).finish();
  });
}
test('receiver comes short for an underhit pass without losing selection',()=>{
  const {runner,finish}=pass({pass:1,power:.05},{x:650,y:300});
  finish();
  assert.ok(runner.x<620);
});
test('through ball triggers a sprint without holding sprint and is taken in stride',()=>{
  const {game,inputs,runner,finish}=pass({through:1,power:.48},{x:590,y:300});
  advance(game,inputs,300);
  assert.ok(runner.vx>70);
  finish();
  assert.ok(runner.vx>70 && runner.x>650);
});
test('runner changes direction for a lifted through pass',()=>{
  pass({through:1,combo:true},{x:520,y:355,vx:-60}).finish();
});
test('passer following a short lob does not take it back on the way up',()=>{
  pass({lob:1},{x:465,y:300,vx:-60}).finish();
});

function looseBall(side=0){
  const g=newGame(),dir=side?-1:1;
  g.pause=g.shield=0;
  g.p.forEach((p,i)=>Object.assign(p,{x:80+i*31,y:35}));
  const i=g.selected[side],p=g.p[i];
  Object.assign(p,{x:520-24*dir,y:350,fx:dir,fy:0,vx:62*dir});
  Object.assign(g.b,{x:520,y:340,vx:-85*dir,holder:-1,last:1-side,target:-1,elapsed:.5,flight:0});
  const inputs=[blankInput(),blankInput()];
  return {g,dir,i,p,inputs};
}

for(const side of [0,1]){
  test('controlled runner meets a rolling ball just outside the straight running lane, side '+side,()=>{
    for(const stick of [false,true]){
      const {g,dir,i,p,inputs}=looseBall(side);
      if(stick) inputs[side].stick=[dir,0];
      else inputs[side].move=side?KEY.left:KEY.right;
      for(let n=0;n<10 && g.b.holder<0;n++) advance(g,inputs,1000/30);
      assert.equal(g.b.holder,i);
      assert.ok(p.y<350);
      advance(g,inputs,220);
      assert.equal(g.b.holder,i);
    }
  });
}

test('an ineligible nearer teammate does not prevent the controlled player trapping a loose ball',()=>{
  const {g,i,p,inputs}=looseBall();
  Object.assign(g.b,{vx:0});
  Object.assign(p,{x:511,y:340,vx:0});
  Object.assign(g.p[14],{x:520,y:347.5});
  inputs[0].move=KEY.right;
  advance(g,inputs,10);
  assert.equal(g.b.holder,i);
  assert.equal(g.b.x,520);
});

test('running away, a high ball and a powerful shot do not gain extra trapping range',()=>{
  for(const condition of ['away','high','shot']){
    const {g,p,inputs}=looseBall();
    Object.assign(p,{x:511,y:340,vx:0});
    Object.assign(g.b,{vx:condition==='shot'?220:0,z:condition==='high'?6:0});
    inputs[0].move=condition==='away'?KEY.left:KEY.right;
    advance(g,inputs,5);
    assert.equal(g.b.holder,-1);
  }
});

test('runner cuts onto a diagonal through ball and takes it in stride',()=>{
  const {game,runner,finish}=pass({through:1,power:.48},{x:535,y:420});
  const end=game.b.destination.x;
  finish();
  assert.ok(runner.y<414 && runner.x>575 && runner.x<end-6);
  assert.ok(runner.vx>70);
});

test('through runs accelerate progressively and keep a sustainable pace to contact',()=>{
  for(const [x,y] of [[590,300],[535,420],[490,330]]) {
    const {game,runner,inputs}=pass({through:1,power:.48},{x,y});
    let speed=Math.hypot(runner.vx,runner.vy);
    assert.ok(speed>0 && speed<=.016*230+.001);
    for(let i=0;i<100 && game.b.holder<0;i++){
      advance(game,inputs,16);
      const next=Math.hypot(runner.vx,runner.vy);
      assert.ok(next-speed<=.016*230+.001 && next<=91);
      speed=next;
    }
    assert.equal(game.b.holder,14);
    assert.ok(speed>70);
  }
});
