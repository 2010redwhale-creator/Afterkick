import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,formations} from '../public/engine.js';

function measure(shape, aim, driven) {
  const game=newGame([shape]);
  game.pause=0;
  // Compare trajectories in an open lane, without a defensive header.
  for(let i=1;i<20;i+=2) game.p[i].x=970;
  const inputs=[{...blankInput(),lob:1,aim,move:aim,power:.23,driven},blankInput()];
  advance(game,inputs,10);
  const b=game.b;
  const {flight,target}=b;
  assert.equal(b.driven,driven);
  assert.ok(b.vz>0);
  let peak=b.z;
  for(let frame=0;frame<250 && b.holder<0;frame++){
    advance(game,inputs,10);
    peak=Math.max(peak,b.z);
  }
  assert.equal(b.holder,target);
  assert.ok(game.p[target].trap>0);
  return {flight,peak,target};
}

for(const shape of Object.keys(formations)) {
  test(shape+' driven loft reaches the same winger faster with a lower apex',()=>{
    for(const aim of [KEY.up,KEY.down]){
      const normal=measure(shape,aim,false);
      const driven=measure(shape,aim,true);
      assert.equal(driven.target,normal.target);
      assert.ok(driven.flight<normal.flight*.8);
      assert.ok(driven.peak<normal.peak*.65);
    }
  });
}
