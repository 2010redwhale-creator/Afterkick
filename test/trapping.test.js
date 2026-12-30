import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame,trapPose} from '../public/engine.js';

for(const dt of [10,1000/30]){
  for(const [distance,driven,kind] of [[120,true,'foot'],[120,false,'thigh'],[220,false,'chest']]){
    test('open loft uses '+kind+' and descends to the turf at '+dt+' ms',()=>{
      const game=newGame(),p=game.p[14],b=game.b;
      game.pause=game.shield=0;
      game.p.forEach((player,i)=>Object.assign(player,{x:i%2?945:80,y:24+i*31}));
      Object.assign(game.p[18],{x:400,y:300});
      Object.assign(b,{x:406,y:300});
      Object.assign(p,{x:400+distance,y:300});
      const inputs=[{...blankInput(),aim:KEY.right,power:.5,lob:1,driven},blankInput()];
      const step=()=>advance(game,inputs,dt);
      step();
      assert.equal(b.target,14);
      for(let t=0;t<3000 && b.holder<0;t+=dt) step();
      assert.equal(b.holder,14);
      assert.equal(p.trapKind,kind);
      const height=b.z;
      assert.ok(height>0 && b.vz<0);
      step();
      assert.ok(trapPose(p)[kind]>0);
      assert.ok(b.z>0 && b.z<height);
      for(let t=0;t<800;t+=dt) step();
      assert.equal(b.holder,14);
      assert.equal(b.z,0);
      assert.equal(b.vz,0);
    });
  }
}

test('a defender can head a contested loft away before the chest touch',()=>{
  for(const aim of [KEY.up,KEY.down]){
    const game=newGame();
    game.pause=0;
    const inputs=[{...blankInput(),lob:1,aim,move:aim,power:.23},blankInput()];
    advance(game,inputs,10);
    const b=game.b;
    for(let i=0;i<250 && b.holder<0 && !b.header;i++) advance(game,inputs,10);
    assert.equal(b.header,true);
    assert.equal(b.last,1);
    assert.equal(b.holder,-1);
  }
});
