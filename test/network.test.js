import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {rooms} from '../server/rooms.js';
import {Prediction,unpack} from '../public/network.js';
import {KEY,newGame,blankInput,advance} from '../public/engine.js';

function match(){
  const game=newGame();
  game.pause=0;
  return {game,side:0,remote:{move:0}};
}

test('local stick response begins within a frame and stops predicting on a long outage',()=>{
  const reply=match(),net=new Prediction(),keys=blankInput();
  net.reset(reply,0,110,keys);
  const original=structuredClone(reply.game);
  const start=net.frame.p[18].x;
  keys.move=KEY.right;
  net.record(keys,112);
  assert.ok(net.tick(126,keys).p[18].x>start);
  net.tick(1100,keys);
  const settled=structuredClone(net.frame);
  assert.deepEqual(net.tick(1900,keys),settled);
  assert.deepEqual(reply.game,original);
  net.reset({...reply,away:true},1900,1940,keys);
  assert.equal(net.tick(1960,keys),null);
});

test('a pending kick is replayed once across a delayed server frame',()=>{
  const reply=match(),net=new Prediction(),idle=blankInput();
  const keys={...idle,pass:1,aim:KEY.down,power:.35};
  net.record(keys,55);
  net.reset(reply,0,120,idle);
  assert.equal(net.frame.passes[0],1);
  advance(reply.game,[idle,blankInput()],55);
  advance(reply.game,[keys,blankInput()],8);
  net.reset(reply,63,175,keys);
  assert.equal(net.tick(200,keys).passes[0],1);
  assert.equal(reply.game.passes[0],1);
});

test('two clients share a recent frame without an extra database write',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){
    const stmt=db.prepare(sql);
    return {bind:(...args)=>({first:async()=>stmt.get(...args),run:async()=>({meta:stmt.run(...args)})})};
  }};
  let now=1800000000000;
  t.mock.method(Date,'now',()=>now);
  async function api(action,fields={}) {
    const res=await rooms(new Request('https://example.org/api/room',{method:'POST',body:JSON.stringify({action,...fields})}),DB);
    assert.equal(res.status,200);
    return res.json();
  }
  const {code,token}=await api('create'),a={code,token},b={code,token:(await api('join',{code})).token};
  await Promise.all([api('ready',a),api('ready',b)]);
  for(let k=0;k<12;k++){
    now+=200;
    await api('sync',a);
    await api('sync',b);
  }
  const input={...blankInput(),pass:1,aim:KEY.down,power:.44,move:KEY.down};
  const full=await api('sync',{...a,input});
  const packed=await api('sync',{...b,compact:true});
  assert.equal(full.version,packed.version);
  assert.equal(packed.serverTime,now);
  assert.equal(packed.remote.move,KEY.down);
  assert.ok(JSON.stringify(packed).length<JSON.stringify(full).length*.7);
  assert.ok(!JSON.stringify(packed).includes(token));
  const reply=unpack(packed);
  assert.equal(reply.game.passes[0],1);
  assert.deepEqual(reply.game.b,full.game.b);
  const net=new Prediction();
  net.reset(reply,0,150,blankInput());
  assert.equal(net.frame.passes[0],1);
  for(const [i,p] of reply.game.p.entries()) {
    assert.ok(Math.abs(p.x-full.game.p[i].x)<.001);
    assert.ok(Number.isFinite(net.frame.p[i].x));
  }
  const newer=await api('sync',{...b,compact:true,input:{...blankInput(),move:KEY.press}});
  assert.ok(newer.version>packed.version);
});

test('uneven server replies keep a continuous run moving without a catch-up jump',()=>{
  const {game}=match(),net=new Prediction(),keys={...blankInput(),move:KEY.right},other=blankInput();
  game.shield=0;
  Object.assign(game.p[18],{x:210,y:40});
  Object.assign(game.b,{x:210,y:40,holder:18});
  const delays=[64,80,64,432,80,112,64,560,64,64,240,80,96,80,96,80];
  let sent=0,next=0,x=210,server=0;
  for(let t=0;t<2400;t+=16){
    if(t===next){
      const mid=(t+sent)/2;
      while(server<mid){
        advance(game,[keys,other],8);
        server+=8;
      }
      net.reset({game,side:0,remote:other,serverTime:1800000000000+mid},sent,t,keys);
      sent=t;
      next+=delays.shift();
    }
    const p=net.tick(t,keys).p[18];
    if(t>=256) assert.ok(p.x-x>.2 && p.x-x<1.5,'unexpected step at '+t);
    x=p.x;
  }
});

test('live commands append once, survive racing checkpoints and reject late controls',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
  let now=1800000000000,calls=0;
  t.mock.method(Date,'now',()=>now);
  const saves=[];
  const DB={prepare(sql) {
    const stmt=db.prepare(sql);
    return {bind:(...args)=>({
      first:async()=>{calls++;return stmt.get(...args)},
      run:async()=>{
        const run=()=>({meta:stmt.run(...args)});
        if(sql.includes('json_remove')) return new Promise(resolve=>saves.push(()=>resolve(run())));
        calls++;
        return run();
      }
    })};
  }};
  async function api(action,fields={},status=200) {
    const res=await rooms(new Request('https://example.org/api/room',{method:'POST',body:JSON.stringify({action,...fields})}),DB,{waitUntil(){}});
    assert.equal(res.status,status);
    return res.json();
  }
  const {code,token}=await api('create');
  const a={code,token,compact:true,session:'home'};
  const b={...a,token:(await api('join',{code})).token,session:'away'};
  await Promise.all([api('ready',a),api('ready',b)]);
  const sync=(client,seq,input)=>api('sync',{...client,seq,input});
  const idle=blankInput();
  for(let i=1;i<=12;i++){
    now+=200;
    calls=0;
    await Promise.all([sync(a,i,idle),sync(b,i,idle)]);
    assert.equal(calls,2);
    while(saves.length) saves.pop()();
  }
  const keys={...idle,move:KEY.right,pass:1,aim:KEY.down,power:.55};
  now+=250;
  const first=await sync(a,14,keys);
  assert.equal(first.game.passes[0],1);
  assert.equal(first.accepted,14);
  assert.ok(saves.length);
  now+=35;
  await sync(b,13,{...idle,move:KEY.left});
  saves.shift()();
  const stale=await sync(a,13,idle);
  assert.equal(stale.remote.move,KEY.left);
  assert.equal(stale.accepted,14);
  while(saves.length) saves.pop()();
  now+=35;
  const poll=await sync(b,15);
  assert.equal(poll.remote.move,KEY.right);
  assert.equal(poll.version,stale.version);
  assert.equal(poll.game.passes[0],1);
  assert.equal(poll.game.used[0].pass,1);
  await api('sync',{...b,token:'wrong',seq:16,input:keys},403);
  const legacy=await api('sync',{code,token});
  assert.equal(legacy.game.passes[0],1);
  assert.deepEqual(legacy.game.b,poll.game.b);
});

test('a direct pass survives an older snapshot, then yields to the confirmed action',()=>{
  const reply={...match(),side:1},net=new Prediction(),idle=blankInput();
  net.reset(reply,0,10,idle);
  const pass={...idle,pass:1,aim:KEY.down,power:.45,pulse:8};
  net.receive(pass,45);
  net.receive({...idle,pulse:7},48);
  assert.equal(net.tick(60,idle).passes[0],1);
  net.reset({...reply,remotePulse:6},20,75,idle);
  assert.equal(net.frame.passes[0],1);
  advance(reply.game,[pass,idle],16);
  net.reset({...reply,remotePulse:8},76,90,idle);
  assert.equal(net.remoteHistory.length,0);
  assert.equal(net.tick(106,idle).passes[0],1);
});

test('pairing requires both players and only the other participant can read the offer',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){
    const stmt=db.prepare(sql);
    return {bind:(...args)=>({first:async()=>stmt.get(...args),run:async()=>({meta:stmt.run(...args)})})};
  }};
  async function post(fields,status=200) {
    const path=fields.action?'room':'peer';
    const res=await rooms(new Request('https://example.org/api/'+path,{method:'POST',body:JSON.stringify(fields)}),DB);
    assert.equal(res.status,status);
    return res.json();
  }
  const home=await post({action:'create',direct:true}),code=home.code;
  const away=await post({action:'join',code,direct:true});
  const a={code,token:home.token,side:0,pair:away.pair};
  const b={...a,token:away.token,side:1};
  const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
  await post({...a,sdp});
  assert.equal((await post(a)).sdp,null);
  assert.equal((await post(b)).sdp,sdp);
  await post({...b,token:home.token},403);
  await post({...b,token:'invalid'},403);
  await post({...a,clear:true});
  assert.equal((await post(b)).sdp,null);
  const rejoin=await post({action:'join',code,token:away.token,direct:false});
  assert.equal(rejoin.pair,undefined);
  await post(a,403);
});
