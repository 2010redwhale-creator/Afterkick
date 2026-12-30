import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,tricks} from '../public/engine.js';

function run(trick,side=0,move=0) {
  const game=newGame();
  game.pause=game.shield=0;
  const i=18+side,dir=side?-1:1;
  Object.assign(game.p[19-side],{x:525+dir*190,y:340});
  const p=game.p[i];
  Object.assign(p,{x:525,y:340});
  Object.assign(game.b,{x:525+dir*7,last:side,holder:i});
  const inputs=[blankInput(),blankInput()];
  Object.assign(inputs[side],{skill:1,trick,move});
  const samples=[];
  for(let n=0;n<45;n++){
    advance(game,inputs,16);
    assert.equal(game.b.holder,i);
    assert.equal(game.shield,0);
    assert.ok(Number.isFinite(game.b.x+game.b.y+p.x+p.y));
    samples.push({x:(p.x-525)*dir,y:p.y-340,front:(game.b.x-p.x)*dir,across:game.b.y-p.y,heading:p.fx*dir});
  }
  return samples;
}

for(const side of [0,1]){
  test('skill paths follow the player facing on side '+side,()=>{
    const heel=run('heel',side);
    assert.ok(heel[7].front<2 && heel[16].front>10 && heel[30].x>35);
    const turn=run('roulette',side);
    assert.ok(turn[20].heading<-.9 && turn[42].heading>.95 && Math.abs(turn[42].y)>26);
    const elastic=run('elastico',side);
    assert.ok(elastic[8].across*elastic[19].across< -40);
    const drag=run('drag',side);
    assert.ok(drag[38].x< -20 && drag[38].heading<-.95);
    assert.ok(run('roulette',side,KEY.up)[35].y<0);
    assert.ok(run('roulette',side,KEY.down)[35].y>0);
  });
}
test('skill cannot spam, restart from held input or block a pass',()=>{
  const g=newGame();
  g.pause=0;
  const input={...blankInput(),skill:1,trick:'roulette'};
  const tick=ms=>advance(g,[input,blankInput()],ms);
  tick(100);
  input.skill++;input.trick='drag';
  tick(100);
  assert.equal(g.p[18].trick,'roulette');
  input.pass=1;
  tick(16);
  assert.equal(g.p[18].feint,0);
  assert.equal(g.passes[0],1);
  assert.equal(g.b.holder,-1);
  tick(500);
  assert.ok(!g.p.some(p=>p.feint));
});
test('legacy tap and unrecognized moves fall back to body feint',()=>{
  for(const trick of [undefined,'constructor','unlisted']){
    const g=newGame();g.pause=0;
    advance(g,[{...blankInput(),skill:1,trick},blankInput()],16);
    assert.equal(g.p[18].trick,'feint');
    assert.ok(g.p[18].feint<tricks.feint.duration);
  }
});
