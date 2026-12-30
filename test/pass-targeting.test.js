import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,blankInput,KEY,targetPlan,handleActions,advance,WIDTH} from '../public/engine.js';

function setup(side=0,half=1) {
  const game=newGame();
  const dir=(side===0)===(half===1)?1:-1;
  const passer=18+side;
  game.pause=game.shield=0;
  game.half=half;
  game.gx=half===1?[20,WIDTH-20]:[WIDTH-20,20];
  const place=(index,forward,lateral,extra={})=>Object.assign(game.p[index],{
    x:WIDTH/2+dir*forward,y:340+lateral,fx:dir,fy:0,...extra
  });
  game.p.forEach((_,j)=>place(j,(j&1)===side?-260:400,22*j-200));
  place(passer,0,0);
  Object.assign(game.b,{holder:passer,last:side,x:WIDTH/2+dir*5,y:340});
  const input={...blankInput(),intent:'attack',aim:dir>0?KEY.right:KEY.left,power:.15,pass:1};
  const plan=(extra={},action='pass')=>targetPlan(game,passer,action,{...input,...extra});
  return {game,place,input,plan,dir};
}

for(const side of [0,1])for(const half of [1,2]){
  test('tap, charge and re-aim on side '+side+' half '+half,()=>{
    const {place,plan,dir}=setup(side,half);
    place(side,85,0);
    place(side+2,275,0);
    place(side+4,105,85);
    assert.equal(plan().target,side);
    assert.equal(plan({power:.85,preferred:side}).target,side+2);
    assert.equal(plan({aimStick:[dir*.75,.6],preferred:side}).target,side+4);
  });
}

test('stick jitter holds a close call but a closing defender breaks the lock',()=>{
  const {place,plan}=setup();
  place(0,150,-32);
  place(2,150,32);
  const slight={aimStick:[.99,.014],preferred:0};
  assert.equal(plan(slight).target,0);
  place(1,80,-36,{vy:50});
  assert.equal(plan(slight).target,2);
  place(1,80,-36,{vy:-50});
  assert.equal(plan(slight).target,0);
});

test('an onside option beats an offside preview in the same direction',()=>{
  const {place,game,plan}=setup();
  for(let j=1;j<20;j+=2)place(j,195,210);
  place(0,205,0);
  place(2,177,46);
  const route=plan({preferred:0,power:.55});
  assert.equal(route.target,2);
  assert.equal(route.offside,false);
});

test('the kick follows the preview from the ball, including diagonal moving targets',()=>{
  const {place,game,input,plan}=setup();
  place(0,110,82,{vy:32});
  game.b.y-=2;
  const route=plan();
  assert.equal(route.target,0);
  assert.ok(route.y>game.p[0].y);
  handleActions(game,0,{...input,preferred:route.target});
  const b=game.b;
  assert.equal(b.target,route.target);
  assert.ok(Math.abs((route.x-b.x)*b.vy-(route.y-b.y)*b.vx)<1e-6);
});

test('an empty sector sends the ball into space without selecting a player behind',()=>{
  const {game,input,plan}=setup();
  assert.equal(plan().target,-1);
  handleActions(game,0,{...input,combo:true});
  assert.equal(game.b.target,-1);
  assert.ok(game.b.vx>0);
  assert.equal(game.selected[0],18);
});

for(const action of ['pass','through']) {
  for(const side of [0,1]) for(const half of [1,2]) {
    test(action+' tap selects and reaches the nearby teammate, side '+side+' half '+half,()=>{
      const {game,place,plan,dir,input}=setup(side,half);
      const near=side+14,far=side+16;
      place(near,55,13);
      place(far,170,0,{run:2,breakaway:2,lane:340});
      for(const ms of [35,90,160]) {
        // Both kinds of taps favor a nearby teammate a little off the stick axis.
        assert.equal(plan({aimStick:[dir,0],power:ms/540,preferred:far},action).target,near);
        for(const aim of [{aim:0},{aim:input.aim},{aimStick:[dir*.9,.21]}]) {
          assert.equal(plan({...aim,power:ms/540,preferred:far},action).target,near);
        }
      }
      assert.equal(plan({power:.75,preferred:near},action).target,far);
      assert.equal(plan({aimStick:[dir,0],power:.75,preferred:near},action).target,far);
      const controls=[blankInput(),blankInput()];
      Object.assign(controls[side],{[action]:1,aim:input.aim,aimStick:[dir,0],power:90/540,preferred:far});
      advance(game,controls,1000/30);
      assert.equal(game.b.target,near);
      const lead=(game.b.destination.x-game.p[near].x)*dir;
      if(action==='through') assert.ok(lead>15 && lead<35);
      else assert.ok(Math.abs(lead)<3);
      for(let n=0;n<45 && game.b.holder<0;n++) advance(game,controls,1000/30);
      assert.equal(game.b.holder,near);
    });
  }
  test(action+' tap respects intentional diagonal aim and avoids a fallen player',()=>{
    const {place,plan}=setup();
    place(0,40,0);
    const diagonal=place(2,70,70);
    place(4,160,160);
    assert.equal(plan({aim:KEY.right|KEY.down},action).target,2);
    diagonal.slide=.4;
    assert.equal(plan({aim:KEY.right|KEY.down},action).target,4);
  });
}

for(const action of ['pass','through']) {
  test(action+' follows a rearward stick through release and reception on either end',()=>{
    for(const side of [0,1]) for(const half of [1,2]) for(const angle of [0,.74,1.15]){
      const {game,place,plan,dir}=setup(side,half);
      for(let j=side;j<18;j+=2) place(j,250,j*15-150);
      const x=-Math.cos(angle),y=Math.sin(angle);
      const mate=place(14+side,x*37,y*37);
      place(12+side,-110*Math.cos(angle+.32),110*Math.sin(angle+.32),{run:1});
      const aimStick=[x*dir,y],order={aimStick,power:.6,preferred:12+side};
      const route=plan(order,action);
      assert.equal(route.target,14+side);
      if(action==='through'){
        assert.ok((route.x-mate.x)*aimStick[0]+(route.y-mate.y)*y>20);
        assert.ok(Math.abs((route.x-mate.x)*y-(route.y-mate.y)*aimStick[0])<1e-6);
      }
      const keys=[blankInput(),blankInput()];
      Object.assign(keys[side],order,{[action]:1});
      advance(game,keys,16);
      assert.equal(game.b.target,route.target);
      assert.ok(game.b.vx*dir<0);
      for(let n=0;n<90 && game.b.holder<0;n++) advance(game,keys,16);
      assert.equal(game.b.holder,route.target);
    }
  });

  test(action+' uses charge to distinguish two players on the same backward ray',()=>{
    const {place,plan}=setup();
    place(0,-60,0);
    place(2,-235,0);
    assert.equal(plan({aimStick:[-1,0],power:.1},action).target,0);
    assert.equal(plan({aimStick:[-1,0],power:.7},action).target,2);
  });
}

test('through taps pick the closest teammate inside the lane in either direction',()=>{
  for(const sign of [1,-1]){
    const {place,plan}=setup();
    place(0,sign*48,27);
    place(2,sign*150,0,{run:2,breakaway:2});
    place(4,sign*22,30);
    const aimStick=[sign,0];
    assert.equal(plan({aimStick,power:.1,preferred:2},'through').target,0);
    assert.equal(plan({aimStick,power:.65,preferred:0},'through').target,2);
    assert.equal(plan({aimStick,power:.1,combo:true},'through').target,2);
    assert.equal(plan({aimStick,power:.1},'pass').target,0);
  }
});

test('neutral through tap leads the closest teammate even behind the passer',()=>{
  const {place,plan}=setup();
  const mate=place(0,-45,5);
  place(2,120,0,{run:2});
  const route=plan({aim:0,power:.13,preferred:2},'through');
  assert.equal(route.target,0);
  assert.ok(route.x<mate.x);
});

for(const action of ['pass','through']){
  test(action+' weighs four teammate positions against charge on a single stick bearing',()=>{
    for(const side of [0,1]) for(const half of [1,2]){
      const {place,plan,dir}=setup(side,half);
      // Keep the long through lane clear on both halves for the range sweep.
      for(let j=1-side;j<20;j+=2) place(j,490,22*j-200);
      place(side,60,18);
      place(side+2,145,-10);
      place(side+4,240,0);
      place(side+6,325,25);
      let preferred=side+4;
      for(const [power,slot] of [[.14,0],[.47,2],[.72,4],[.99,6]]){
        const route=plan({aimStick:[dir,0],power,preferred},action);
        assert.equal(route.target,side+slot);
        preferred=route.target;
      }
    }
  });

  test(action+' balances small differences in angle with range but respects a deliberate turn',()=>{
    const {place,plan}=setup();
    place(0,80,0);
    place(2,87,48);
    place(4,260,0);
    assert.equal(plan({aimStick:[.91,.41],power:.14,preferred:0},action).target,2);
    assert.equal(plan({aimStick:[1,0],power:.14,preferred:2},action).target,0);
    assert.equal(plan({aimStick:[1,0],power:.82,preferred:0},action).target,4);
  });
}

test('through lead follows the selected runner as they cut across the stick direction',()=>{
  const {place,plan}=setup();
  const runner=place(0,145,0,{vy:70});
  const down=plan({aimStick:[1,0],power:.48},'through');
  runner.vy=-70;
  const up=plan({aimStick:[1,0],power:.48},'through');
  assert.equal(down.target,0);
  assert.equal(up.target,0);
  assert.ok(down.y>runner.y+10 && up.y<runner.y-10);
});

test('square through balls lead into attacking space and are taken on the run',()=>{
  for(const side of [0,1]) for(const half of [1,2]) for(const power of [.13,.49]) {
    const {game,place,dir,plan}=setup(side,half);
    for(let j=side;j<18;j+=2) place(j,-250,-140);
    const mate=place(14+side,0,145),start=mate.x;
    const order={power,aimStick:[0,1]};
    const normal=plan(order,'pass'),through=plan(order,'through');
    assert.equal(normal.target,14+side);
    assert.equal(through.target,normal.target);
    assert.ok(Math.abs(normal.x-start)<1);
    assert.ok((through.x-start)*dir>(power<.2?50:85));
    const inputs=[blankInput(),blankInput()];
    Object.assign(inputs[side],order,{through:1});
    for(let n=0;n<70 && game.b.holder!==through.target;n++) advance(game,inputs,1000/30);
    assert.equal(game.b.holder,through.target);
    assert.ok((mate.x-start)*dir>(power<.2?35:65));
    assert.ok(mate.vx*dir>55);
  }
});
