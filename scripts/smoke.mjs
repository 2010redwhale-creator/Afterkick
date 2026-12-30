import assert from 'node:assert/strict';
const base='http://localhost:8787';
assert.equal((await fetch(base)).status,200);
async function request(action,data={}) {
  const res=await fetch(base+'/api/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,fixed:true,direct:true,...data})});
  assert.equal(res.status,200,await res.clone().text());
  return res.json();
}
const {code,token}=await request('create');
const guest=await request('join',{code});
assert.equal(guest.side,1);
assert.ok(guest.pair);
await request('ready',{code,token});
const away=await request('ready',{code,token:guest.token});
const home=await request('sync',{code,token});
assert.ok(home.game && away.game && home.timeline.id===away.timeline.id);
await request('leave',{code,token});
console.log('Two players joined, started, synced and closed the same game.');
