import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,botInput,challengePose,KEY,newGame} from '../public/engine.js';

function duel(gap,move=0){
  const game=newGame();
  game.pause=game.shield=0;
  game.b.x=game.p[18].x+6.6;
  const defender=game.p[19];
  Object.assign(defender,{x:game.b.x+gap,y:340});
  const inputs=[blankInput(),{...blankInput(),move,intent:'defend',lob:1}];
  return {game,defender,tick:ms=>advance(game,inputs,ms)};
}

test('a slide has a wind-up, boot contact, loose ball and recovery',()=>{
  const {game,defender,tick}=duel(35);
  tick(90);
  assert.equal(game.b.holder,18);
  assert.ok(challengePose(defender).load>.9);
  for(let frame=0;frame<35 && !defender.hit;frame++) tick(10);
  assert.ok(defender.hit);
  assert.ok(challengePose(defender).reach>.8);
  assert.ok(game.p[18].stumble>0);
  assert.equal(game.b.holder,-1);
  assert.ok(game.b.vx< -90 && game.b.vz>0);
  tick(230);
  assert.ok(defender.slide>.3);
  tick(490);
  assert.equal(defender.slide,0);
  assert.equal(challengePose(defender).down,0);
});

test('sliding away or from outside the reach of the boot misses',()=>{
  for(const [gap,move] of [[12,KEY.right],[62,KEY.left]]){
    const {game,defender,tick}=duel(gap,move);
    tick(500);
    assert.equal(game.b.holder,18);
    assert.equal(defender.hit,false);
    assert.ok(challengePose(defender).down>.9);
    tick(450);
    assert.equal(defender.slide,0);
  }
});

test('a descending ball loses bounce energy and horizontal speed on turf',()=>{
  function bounce(frame){
    const game=newGame();
    game.pause=0;
    const b=game.b;
    Object.assign(b,{x:300,y:38,vx:120,vy:0,z:10,vz:-80,holder:-1,loose:1});
    for(let t=0;t<200;t+=frame)advance(game,[blankInput(),blankInput()],frame);
    assert.ok(b.z>0 && b.z<10 && b.vz>0 && b.vz<50);
    assert.ok(b.vx>0 && b.vx<105);
    return b;
  }
  const a=bounce(5),b=bounce(40);
  for(const key of ['x','z','vx','vz']) assert.ok(Math.abs(a[key]-b[key])<1e-6);
});

test('opposing runners do not pass through each other or gain speed',()=>{
  const {game,defender}=duel(1.3);
  const other=game.p[18];
  other.vx=100;defender.vx=-100;
  game.shield=1;
  advance(game,[{...blankInput(),move:KEY.right},{...blankInput(),move:KEY.left}],16);
  assert.ok(defender.x-other.x>=7.39);
  assert.ok(Math.abs(defender.vx)<25 && Math.abs(other.vx)<25);
});

test('a nearby defender can time a tackle against a practice opponent',()=>{
  for(const slide of [false,true]){
    const game=newGame();
    game.pause=game.shield=0;
    Object.assign(game.b,{last:1,holder:19,x:530,y:340});
    Object.assign(game.p[19],{x:536.6,y:340});
    Object.assign(game.p[18],{x:slide?497:517,y:340});
    const bot=blankInput(),user=blankInput();
    for(let frame=0;frame<25;frame++){
      if(frame===1) Object.assign(user,{intent:'defend',[slide?'lob':'kick']:1});
      botInput(game,bot,16);
      advance(game,[user,bot],16);
    }
    assert.ok(game.p[18].hit);
    assert.equal(game.b.last,0);
    assert.equal(game.b.holder,slide?-1:18);
  }
});
