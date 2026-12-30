import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance,blankInput,KEY,newGame} from '../public/engine.js';
import {bindTouch} from '../public/touch.js';

const hold=KEY.duel|KEY.press|KEY.sprint;
function duel(x,y=340) {
  const g=newGame();
  g.pause=g.shield=0;
  Object.assign(g.p[18],{x:500,y:340,fx:1,fy:0});
  Object.assign(g.b,{x:506,y:340});
  Object.assign(g.p[19],{x,y,fx:-1,fy:0});
  return {g,d:g.p[19],step:(ms,input)=>advance(g,[blankInput(),{...blankInput(),intent:'defend',...input}],ms)};
}

test('holding at the shoulder applies pressure without a tackle and releases cleanly',()=>{
  const {d,g,step}=duel(500,348);
  step(160,{move:hold});
  assert.ok(!d.tackle && !d.brace);
  step(110,{move:hold});
  assert.ok(!d.tackle && !d.slide && Math.abs(d.brace)>.1 && Math.abs(g.p[18].brace)>.1);
  assert.equal(g.b.holder,18);
  step(380,{move:0});
  assert.ok(!d.brace && !d.tackle);
});
test('pressure from a distance does not displace the carrier',()=>{
  const {g,d,step}=duel(565);
  step(250,{move:hold});
  assert.ok(!d.tackle && !d.brace && d.x<565);
  assert.equal(g.p[18].x,500);
});
test('hard standing tackle lunges farther and knocks the ball loose',()=>{
  const {d,g,step}=duel(528);
  step(10,{hard:1});
  assert.ok(d.hard && d.tackle && !d.slide && d.cool>.9);
  for(let n=0;n<32&&!d.hit;n++)step(10,{hard:1});
  assert.ok(d.hit && !d.slide);
  assert.equal(g.b.holder,-1);
  assert.ok(g.b.vx<-100);
});
test('tap uses a regular standing tackle',()=>{
  const {d,g,step}=duel(519);
  for(let n=0;n<32&&!d.hit;n++)step(10,{kick:1});
  assert.ok(d.hit && !d.hard && !d.slide);
  assert.equal(g.b.holder,19);
});

test('touch gestures emit exactly one tackle or none on hold and cancellation',t=>{
  const noop=()=>{};
  const elements={};
  const $=id=>elements[id]??={dataset:{control:id.split('-')[0]},classList:{toggle:noop,add:noop,remove:noop},
    getBoundingClientRect:()=>({width:80}),setPointerCapture:noop};
  globalThis.window={matchMedia:()=>({matches:true})};
  globalThis.document={addEventListener:noop,body:$('body')};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  let now=0,flags;
  t.mock.method(performance,'now',()=>now);
  const actions=[];
  const touch=bindTouch($,{ready:()=>true,move:(_,v)=>flags=v,defend:a=>actions.push(a)});
  touch.update(true,false);
  const button=$('sprint-pad');
  assert.equal(button.dataset.directions,'left');
  const point=x=>({pointerId:2,clientX:x,clientY:0,preventDefault:noop});
  for(const [ms,x,cancel] of [[330,0,false],[450,-48,false],[95,0,false],[80,-40,false],[40,-50,true]]){
    button.onpointerdown(point(0));
    assert.equal(flags,hold);
    now+=ms;
    button.onpointermove(point(x));
    if(cancel)button.onpointercancel(point(x));
    else button.onpointerup(point(x));
    button.onlostpointercapture(point(x));
    assert.equal(flags,0);
  }
  assert.deepEqual(actions,['kick','hard']);
});

test('taking over an AI defender while holding pressure cancels the pending poke',()=>{
  const {g,d,step}=duel(517);
  g.selected[1]=17;
  step(30,{move:KEY.support});
  assert.ok(d.tackle && d.autoTackle);
  g.selected[1]=19;
  step(16,{move:hold});
  assert.ok(!d.tackle && !d.cool && !d.hit);
  step(300,{move:hold});
  assert.ok(!d.tackle && !d.slide);
});

for(const dt of [8,16,33]){
  test('side impacts shift weight, trigger a recovery step and settle at '+dt+' ms',()=>{
    for(const side of [-1,1])for(const speed of [.45,1]){
      const {g,d,step}=duel(500,340+side*40);
      const carrier=g.p[18];
      let peak=0,planted=false;
      for(let t=0;t<1100;t+=dt){
        step(dt,{move:hold,stick:[0,-side*speed]});
        const w=carrier.balance;
        if(w) {
          peak=Math.max(peak,-side*w.y);
          if(w.step) planted=true;
        }
        assert.ok(!d.tackle && !d.slide);
      }
      assert.ok(peak>.2 && peak<=1);
      assert.equal(planted,speed===1);
      for(let t=0;t<1300;t+=dt) step(dt,{move:0});
      assert.ok(!carrier.balance && !d.balance && !d.tackle);
    }
  });
}

test('support tap and keeper swipe latch independently until cancelled or possession changes',t=>{
  const noop=()=>{},elements={};
  const $=id=>elements[id]??={dataset:{control:id.split('-')[0]},classList:{toggle:noop,add:noop,remove:noop},
    getBoundingClientRect:()=>({width:80}),setPointerCapture:noop,firstElementChild:{style:{}}};
  globalThis.window={matchMedia:()=>({matches:true})};
  globalThis.document={addEventListener:noop,body:$('body')};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  let flags;
  const touch=bindTouch($,{ready:()=>true,move:(_,v)=>flags=v,cancel:noop});
  touch.update(true,false);
  const button=$('through-pad');
  const point=y=>({pointerId:1,clientX:0,clientY:y,preventDefault:noop});
  function gesture(y,cancel=false) {
    button.onpointerdown(point(0));
    button.onpointermove(point(y));
    if(cancel) button.onpointercancel(point(y));
    else button.onpointerup(point(y));
    button.onlostpointercapture(point(y));
  }
  gesture(42,true);assert.equal(flags,0);
  gesture(42);assert.equal(flags,KEY.keeper);
  gesture(0);assert.equal(flags,KEY.keeper|KEY.support);
  gesture(42);assert.equal(flags,KEY.support);
  gesture(0);assert.equal(flags,0);
  gesture(0);touch.update(true,true);assert.equal(flags,0);
  touch.update(true,false);gesture(42);touch.clear();assert.equal(flags,0);
});
