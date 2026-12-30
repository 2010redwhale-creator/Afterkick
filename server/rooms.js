import { wallFrame, stepMatch, packControls, readControls, cleanInput, handleActions, formations, advance, blankInput, newGame } from '../public/engine.js';

const lifetime = 30 * 60_000;
const offline = 7_000;
const symbols = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codePattern = /^[A-HJ-NP-Z2-9]{6}$/;
const channels = ['home', 'away'];
const respond = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message, status) => respond({ error: message }, status);

function roomState(name, now) {
  return {
    shape: ["4-3-3","4-3-3"], names: [name, null], ready: [false, false], seen: [now, 0],
    keys: [blankInput(), blankInput()], last: now, game: null
  };
}

function roomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => symbols[byte & 31]).join('');
}

function view(code, side, s, now, token, version, compact, session, known, sharedPlayers=false) {
  const extra={};
  let game=s.game;
  if(game && s.sim) {
    const {id,frame,queue,covered}=s.sim;
    extra.timeline={id,frame,wall:wallFrame(now),covered,keys:s.keys.map(packControls),
      changes:Object.entries(queue[1-side]).map(([f,k])=>[Number(f),packControls(k)])};
    if(known===id+'/'+frame && !game.done) game=undefined;
    if(session) extra.accepted=s.controllers?.[side]?.session===session?s.controllers[side].seq:0;
  }
  if(compact && game) {
    // Keep common fields at the front and omit absent trailing fields.
    let columns=[...new Set(game.p.flatMap(player=>Object.keys(player)))];
    // Idle timers and flags often match across all twenty outfield players.
    // Send them once. Leave mixed or absent values in the ordinary rows.
    if(sharedPlayers) {
      const first=game.p[0],defaults={};
      columns=columns.filter(key=>{
        const v=first[key];
        if(v==null || typeof v==='object' || !game.p.every(player=>player[key]===v)) return true;
        defaults[key]=typeof v==='number'?Math.round(v*10000)/10000:v;
        return false;
      });
      extra.playerDefaults=defaults;
    }
    const players=game.p.map(player=>{
      const row=columns.map(key=>{
        const v=player[key];
        return typeof v==='number' ? Math.round(v*10000)/10000 : v;
      });
      while(row.length && row.at(-1)===undefined) row.pop();
      return row;
    });
    game={...game,p:players};
    extra.columns=columns;
    const opponent=s.keys[1-side];
    extra.remote=now-s.seen[1-side]>750?{move:0,stick:null}:
      {move:opponent.move,stick:opponent.stick||null,tactic:opponent.tactic||0};
    if(session) extra.accepted=s.controllers?.[side]?.session===session?s.controllers[side].seq:0;
    extra.remotePulse=opponent.pulse||0;
    extra.serverTime=s.last;
    extra.age=Math.max(0,now-s.last);
  }
  return respond({
    code, side, token, pair:s.pair, names: s.names, ready: s.ready, game, version, ...extra,
    away: s.names[1] && now - s.seen[1] >= offline,
    home: now - s.seen[0] >= offline
  });
}

// Commands describe changes to held controls. A packet also covers unchanged
// frames up to its head, so an idle player does not delay the entire match.
function readBatch(data,now) {
  const batch=data.timeline,wall=wallFrame(now);
  if(!batch || !Number.isSafeInteger(batch.head) || batch.head>wall+8 ||
      batch.head<wall-90 || !Array.isArray(batch.changes) || batch.changes.length>36) return null;
  const changes=[];
  let previous=batch.head-91;
  for(const row of batch.changes) {
    if(!Array.isArray(row)) return null;
    const [frame,values]=row;
    if(!Number.isSafeInteger(frame) || frame<=previous || frame>batch.head) return null;
    const keys=readControls(values);
    if(!keys) return null;
    changes.push([frame,keys]);
    previous=frame;
  }
  return {head:batch.head,changes};
}

function commitFrames(s,side,now,keys,batch) {
  const sim=s.sim,wall=wallFrame(now),queue=sim.queue[side];
  const active=s.seen.every(t=>now-t<offline);
  s.seen[side]=Math.max(s.seen[side],now);
  s.last=Math.max(now,s.last);
  if(!active || wall-sim.frame>90) {
    sim.frame=wall;
    sim.queue=[{},{}];
    sim.covered=[wall,wall];
    s.keys=s.keys.map(k=>({...k,move:0,stick:null}));
    return;
  }
  if(keys) {
    const covered=sim.covered[side];
    const head=batch?.head??wall;
    // Repeated batches fill holes without rewriting a previously accepted
    // turn. Late actions are carried by the cumulative action counters.
    for(const [frame,command] of batch?.changes||[]) {
      if(frame>covered && frame>sim.frame) queue[frame]=command;
    }
    if(head>=covered) queue[Math.max(sim.frame+1,head)]=keys;
    sim.covered[side]=Math.max(covered,head);
  }
  const through=Math.min(wall,Math.max(wall-8,Math.min(...sim.covered)));
  while(sim.frame<through) {
    const frame=++sim.frame;
    for(let i=0;i<2;i++) {
      const change=sim.queue[i][frame];
      if(change) {
        s.keys[i]=change;
        delete sim.queue[i][frame];
      }
      // Expire at the simulated frame, not retroactively at packet arrival.
      if(frame>wallFrame(s.seen[i]+750)) s.keys[i]={...s.keys[i],move:0,stick:null};
    }
    stepMatch(s.game,s.keys);
  }
}

function applyEvent(state,side,now,keys,batch) {
  if(state.sim && state.game) return commitFrames(state,side,now,keys,batch);
  now=Math.max(state.last,now);
  const bothActive = state.seen.every(seen => now - seen < offline);
  if (state.game && bothActive) {
    const active = state.keys.map((input, i) => now - state.seen[i] > 750 ? { ...input, move: 0, stick: null } : input);
    advance(state.game, active, now - state.last);
  }
  state.seen[side] = Math.max(now, state.seen[side]);
  state.last=now;
  if(keys) {
    state.keys[side]=keys;
    if(bothActive && state.game && !state.game.pause && !state.game.done)
      handleActions(state.game,side,keys);
  }
}

// Store commands in database arrival order. An older packet from the same
// controller cannot rewind movement or cause a second kick.
function replayEvents(state) {
  for(const [side,time,keys,session,seq,batch] of state.events||[]) {
    state.controllers??=[null,null];
    const prev=state.controllers[side];
    if(prev && prev.session===session && prev.seq>=seq) continue;
    state.controllers[side]={session,seq};
    applyEvent(state,side,time,keys,batch);
  }
  delete state.events;
}

// A checkpoint replaces only the prefix that was replayed. Appends during
// the save stay in the tail. A newer checkpoint or lobby change invalidates it.
function checkpoint(db,row,state,count) {
  const paths=Array(count).fill("'$[0]'").join(',');
  return db.prepare(`UPDATE rooms SET state=json_set(?, '$.events',
    json_remove(json_extract(state,'$.events'),${paths}))
    WHERE code=? AND home=? AND version-json_array_length(state,'$.events')=?`)
    .bind(JSON.stringify(state),row.code,row.home,row.version-count).run();
}

// Between authoritative snapshots relay the newest accepted opponent input.
// Read only the authenticated room's checkpoint and its bounded event tail.
// A relay never consumes events, commits frames or advances a client's ack.
function relayInput(state,side,now) {
  const other=1-side;
  let remote=state.keys[other],previous=state.controllers?.[other];
  for(const command of Object.values(state.sim.queue[other])) {
    if(command.pulse>remote.pulse) remote=command;
  }
  let seen=state.seen[other];
  for(const [team,time,keys,session,seq] of state.events||[]) {
    if(team!==other || (session===previous?.session && seq<=previous.seq)) continue;
    previous={session,seq};
    seen=Math.max(seen,time);
    remote=keys;
  }
  if(now-seen>750) return null;
  return respond({relay:state.sim.id,remote:packControls(remote)});
}

async function liveSync(data,code,db,now,ctx) {
  const keys=cleanInput(data.input);
  let row;
  if(keys) {
    // One authenticated atomic statement, even for simultaneous inputs.
    const event=JSON.stringify([0,now,keys,data.session,data.seq,readBatch(data,now)]);
    row=await db.prepare(`UPDATE rooms SET
      state=json_insert(json_insert(state,'$.events',json('[]')),'$.events[#]',
        json_set(?,'$[0]',CASE WHEN home=? THEN 0 ELSE 1 END)),
      version=version+1, expires=?
      WHERE code=? AND expires>=? AND (home=? OR away=?)
        AND json_array_length(state,'$.game.p')=20
        AND coalesce(json_array_length(state,'$.events'),0)<24
      RETURNING *`).bind(event,data.token,now+lifetime,code,now,data.token,data.token).first();
  } else {
    row=await db.prepare('SELECT * FROM rooms WHERE code=? AND expires>=? AND (home=? OR away=?)')
      .bind(code,now,data.token,data.token).first();
  }
  if(!row) return null;
  const state=JSON.parse(row.state);
  if(!state.game || state.game.p?.length!==20) return null;
  const side=row.home===data.token?0:1;
  const count=state.events?.length||0;
  const last=state.last;
  if(keys && state.sim && data.relay===state.sim.id && !state.game.done &&
      !state.game.pause && count<5 && now-last<200) {
    const update=relayInput(state,side,now);
    if(update) return update;
  }
  replayEvents(state);
  if(keys && (count>=4 || (count && state.last-last>=220))) {
    const save=checkpoint(db,row,state,count);
    if(ctx?.waitUntil) ctx.waitUntil(save.catch(error=>console.error('checkpoint',error)));
    else await save;
  }
  // Read-only polls project from the last command without taking a write lock.
  if(!state.sim && now>state.last && state.seen.every(seen=>now-seen<offline)) {
    const inputs=state.keys.map((k,i)=>now-state.seen[i]>750?{...k,move:0,stick:null}:k);
    advance(state.game,inputs,now-state.last);
    state.last=now;
  }
  return view(code,side,state,now,undefined,row.version,true,data.session,data.known,data.sharedPlayers===true);
}

export async function rooms(request, db, ctx) {
  if (request.method !== 'POST') return fail('허용되지 않는 요청입니다.', 405);
  // Limit request size without allowing arbitrarily large bodies.
  const reader = request.body?.getReader();
  const signal=new URL(request.url).pathname==='/api/peer';
  const bytes = new Uint8Array(signal?12288:8192);
  let size = 0;
  let data;
  try {
    if (!reader) throw new Error('Missing request body');
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (size + next.value.length > bytes.length) {
        await reader.cancel();
        return fail('요청이 너무 깁니다.', 413);
      }
      bytes.set(next.value, size);
      size += next.value.length;
    }
    data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
    if (!data || typeof data !== 'object') throw new Error('Invalid payload');
  } catch {
    return fail('잘못된 요청입니다.', 400);
  }

  if(!signal && size>2048 && !data.timeline) return fail('요청이 너무 깁니다.',413);
  const name = String(data.name ?? '').trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 12);
  const shape = typeof data.shape === 'string' && Object.hasOwn(formations,data.shape) ? data.shape : '4-3-3';
  const now = Date.now();
  if(signal) return exchangeSignal(data,db,now);
  if (data.action === 'create') {
    await db.prepare('DELETE FROM rooms WHERE expires < ?').bind(now).run();
    const token = crypto.randomUUID();
    const state = roomState(name || '홈 선수', now);
    state.shape[0] = shape;
    state.fixed=[data.fixed===true,false];
    state.direct=[data.direct===true,false];
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = roomCode();
      const result = await db.prepare('INSERT OR IGNORE INTO rooms(code, home, state, expires) VALUES (?, ?, ?, ?)')
        .bind(code, token, JSON.stringify(state), now + lifetime).run();
      if (result.meta.changes) return view(code, 0, state, now, token);
    }
    return fail('방을 만들지 못했습니다. 다시 시도해 주세요.', 503);
  }

  const code = typeof data.code === 'string' ? data.code.toUpperCase() : '';
  if (!codePattern.test(code)) return fail('방 코드 여섯 글자를 확인해 주세요.', 400);
  if (!['sync', 'join', 'ready', 'leave'].includes(data.action)) return fail('잘못된 요청입니다.', 400);

  const sequenced=data.action==='sync' && data.compact===true && typeof data.token==='string' &&
     typeof data.session==='string' && /^[a-zA-Z0-9-]{1,48}$/.test(data.session) &&
     Number.isSafeInteger(data.seq) && data.seq>0;
  if(sequenced) {
    const reply=await liveSync(data,code,db,now,ctx);
    if(reply) return reply;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await db.prepare('SELECT * FROM rooms WHERE code = ? AND expires >= ?').bind(code, now).first();
    if (!row) return fail('방을 찾을 수 없습니다. 새 초대 링크를 받아 주세요.', 404);
    const state = JSON.parse(row.state);
    replayEvents(state);
    // An unfinished match from an earlier release can return to the lobby.
    state.shape ||= ['4-3-3','4-3-3'];
    if (state.game && state.game.p?.length !== 20) {
      state.game = null;
      state.ready = [false, false];
      state.keys = [blankInput(), blankInput()];
    }
    let side = channels.findIndex(channel => typeof data.token === 'string' && row[channel] === data.token);
    let token;
    let guest = row.away;

    if (side < 0) {
      if (data.action !== 'join') return fail('이 방의 참가 정보를 확인할 수 없습니다.', 403);
      if (row.away && now - state.seen[1] < offline) return fail('이 방에는 이미 두 명이 있습니다.', 409);
      side = 1;
      token = crypto.randomUUID();
      guest = token;
      state.shape[1] = shape;
      state.names[1] = name || '원정 선수';
      state.ready = [false, false];
      state.game = null;
      state.keys = [blankInput(), blankInput()];
    }

    if(data.action==='join' || data.action==='leave') {
      state.fixed??=[false,false];
      state.fixed[side]=data.action==='join' && data.fixed===true;
      if(!state.fixed.every(Boolean) || !state.game) delete state.sim;
      state.direct??=[false,false];
      state.direct[side]=data.action==='join' && data.direct===true;
      state.pair=guest && state.direct.every(Boolean)?crypto.randomUUID():undefined;
      delete state.signals;
    }
    // A poll may race a command from either player. Reuse a fresh committed
    // frame rather than writing the same match back and causing another retry.
    if(data.action==='sync' && data.compact===true && !data.input &&
       now-state.last<65 && now-state.seen[side]<300) {
      return view(code,side,state,now,token,row.version,true);
    }
    if (data.action === 'leave') {
      if (side === 0) {
        const result = await db.prepare('DELETE FROM rooms WHERE code = ? AND home = ?').bind(code, row.home).run();
        return respond({ left: !!result.meta.changes });
      }
      guest = null;
      state.names[1] = null;
      state.seen[1] = 0;
      state.ready = [false, false];
      state.game = null;
      state.keys = [blankInput(), blankInput()];
    } else {
      const input=data.action==='sync'?cleanInput(data.input):null;
      if(sequenced && input) {
        // Fall back to a synchronous checkpoint if the queue filled up.
        state.events=[[side,now,input,data.session,data.seq,readBatch(data,now)]];
        replayEvents(state);
      } else applyEvent(state,side,now,input);
      if (data.action === 'ready' && (!state.game || state.game.done)) {
        state.ready[side] = true;
      }
      if (state.ready.every(Boolean) && state.seen.every(seen => now - seen < offline)) {
        state.game = newGame(state.shape);
        if(state.fixed?.every(Boolean)) {
          const frame=wallFrame(now);
          state.sim={id:crypto.randomUUID(),frame,queue:[{},{}],covered:[frame,frame]};
        }
        state.ready = [false, false];
      }
    }
    state.last = Math.max(now, state.last);
    const result = await db.prepare('UPDATE rooms SET away = ?, state = ?, version = version + 1, expires = ? WHERE code = ? AND version = ?')
      .bind(guest, JSON.stringify(state), now + lifetime, code, row.version).run();
    if (result.meta.changes) return data.action === 'leave' ? respond({ left: true }) : view(code, side, state, now, token,row.version+1,data.compact===true);
  }
  return fail('서버가 혼잡합니다. 잠시 후 다시 연결합니다.', 503);
}

// Only the two authenticated players can exchange temporary SDP. The pairing
// changes whenever a participant joins again. No game state comes from SDP.
async function exchangeSignal(data,db,now) {
  const {code,token,pair,side,sdp}=data;
  if(typeof code!=='string'||!codePattern.test(code)||typeof token!=='string'||
     typeof pair!=='string'||(side!==0 && side!==1)) return fail('잘못된 연결 정보',400);
  const guard=`code=? AND ${channels[side]}=? AND expires>=? AND json_extract(state,'$.pair')=?`;
  const args=[code,token,now,pair];
  if(sdp!==undefined) {
    if(typeof sdp!=='string' || !sdp.startsWith('v=0') || !sdp.includes('m=application') ||
        /m=(audio|video)/.test(sdp)) return fail('잘못된 연결 정보',400);
    const result=await db.prepare(`UPDATE rooms SET state=json_set(state,'$.signals.p${side}',json(?)),
      version=version+1 WHERE ${guard}`).bind(JSON.stringify({sdp,until:now+20000}),...args).run();
    return result.meta.changes?respond({ok:true}):fail('연결 만료',403);
  }
  if(data.clear) {
    await db.prepare(`UPDATE rooms SET state=json_remove(state,'$.signals'),version=version+1
      WHERE ${guard} AND json_type(state,'$.signals') IS NOT NULL`).bind(...args).run();
    return respond({ok:true});
  }
  const row=await db.prepare(`SELECT json_extract(state,'$.signals.p${1-side}') AS signal
    FROM rooms WHERE ${guard}`).bind(...args).first();
  if(!row) return fail('연결 만료',403);
  const other=JSON.parse(row.signal||'null');
  return respond({sdp:other?.until>now?other.sdp:null});
}
