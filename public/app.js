import {GoalReplay} from './replay.js';
import {connectPeer} from './peer.js';
import { FixedMatch, Prediction, unpack } from './network.js';
import { bindTouch } from './touch.js';
import { readControls, GOAL_PAUSE, GOAL_LIVE, netWave, DISPLAY_SCALE, BOOT_LENGTH, BOOT_WIDTH, cameraSpan, DISPLAY_BALL_RADIUS, VIEW_TILT, PITCH_MARGIN, CENTRE_RADIUS, MARKING, projectedHeight, tricks, challengePose, trapPose, aerialPoint, aerialChance, volleyChance, headingChallenge, onWing, targetPlan, defensiveTarget, WIDTH, HEIGHT, GOAL, MATCH_MS, KEY, advance, blankInput, botInput, newGame } from './engine.js';

const $ = id => document.getElementById(id);
const input = blankInput();
const bot = blankInput();
const codeBox = $('code');
const cameraChoice=$('camera-view');
try {
  const saved=localStorage.getItem('afterkick.cameraView');
  if(['close','normal','wide'].includes(saved)) cameraChoice.value=saved;
} catch {}
cameraChoice.onchange=()=>{
  try { localStorage.setItem('afterkick.cameraView',cameraChoice.value); } catch {}
  cameraChoice.blur();
};
const urlCode = new URL(location.href).searchParams.get('room')?.toUpperCase();
if (urlCode && /^[A-HJ-NP-Z2-9]{6}$/.test(urlCode)) {
  codeBox.value = urlCode;
  $('lobby-title').textContent = '친구의 경기 참가';
  $('lobby-info').textContent = '닉네임을 입력하고 참가를 누르세요.';
}
try { $('name').value = localStorage.getItem('afterkick.name') || ''; } catch {}
let room = null;
let practice = false;
let game = null;
let busy = false;
let link=null;
let timer = 0;
let errors = 0;
let shape = '4-3-3';
let toastTimer = 0;
let prediction=new Prediction();
let lastDraw = performance.now();
let display = null;


const cheer = new Audio('/goal.mp3');
cheer.preload = 'none';
let soundOn = false;
let scoring = false;
const replay=new GoalReplay();
const reel=$('goal-reel'),skip=$('skip-replay');
function skipReplay(){
  if(reel.hidden || skip.hidden || !game?.finish) return;
  input.skipGoal=game.score[0]+game.score[1];
  flushInput();
}
skip.onclick=skipReplay;
$('sound').onclick = () => {
  soundOn = !soundOn;
  $('sound').setAttribute('aria-pressed',String(soundOn));
  $('sound').textContent = soundOn ? '함성 켜짐' : '함성 꺼짐';
  if(soundOn) {
    cheer.currentTime=0;
    cheer.play().catch(()=>toast('함성 효과음을 재생할 수 없습니다.'));
  } else cheer.pause();
};

const mark = (label, problem = false) => {
  $('connection').classList.toggle('problem', problem);
  $('connection').lastElementChild.textContent = label;
};

function errorAt(id, message = '') {
  $(id).textContent = message;
  $(id).hidden = !message;
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2600);
}

async function request(action, fields) {
  const response = await fetch(action==='signal'?'/api/peer':'/api/room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
    signal: AbortSignal.timeout(action==='sync' && fields.session ? 1500 : 6000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || '서버에 연결할 수 없습니다.'), { status: response.status });
  return data;
}

function inviteLink() {
  return new URL('/?room=' + room.code, location.href).href;
}

async function share() {
  if (!room) return;
  try {
    await navigator.clipboard.writeText(inviteLink());
    toast('초대 링크를 복사했습니다.');
  } catch {
    const field = $('invite-url');
    if (field.offsetWidth) {
      field.focus();
      field.select();
      if (document.execCommand('copy')) return toast('초대 링크를 복사했습니다.');
    }
    window.prompt('이 주소를 친구에게 보내세요.', inviteLink());
  }
}

const board = $('board').getContext('2d');
function lineup() {
  const ctx=board;
  ctx.clearRect(0,0,840,501);
  const grass=ctx.createLinearGradient(0,0,0,501);
  grass.addColorStop(0,'#124b40');
  grass.addColorStop(1,'#0e332c');
  ctx.fillStyle=grass;
  ctx.fillRect(0,0,840,501);
  for(let x=20;x<820;x+=160) {
    ctx.fillStyle='#ffffff07';
    ctx.fillRect(x,18,80,465);
  }
  ctx.strokeStyle='#8adcb46b';
  ctx.lineWidth=2;
  ctx.strokeRect(20,18,800,465);
  ctx.strokeRect(20,116,119,269);
  ctx.strokeRect(701,116,119,269);
  ctx.beginPath();
  ctx.moveTo(420,18);ctx.lineTo(420,483);
  ctx.stroke();
  ctx.beginPath();ctx.arc(420,250,73,0,Math.PI*2);ctx.stroke();
  const roster=newGame([shape]).p.filter((_,i)=>!(i%2));
  roster.push({role:'GK',number:1,x:90,y:340});
  for(const p of roster) {
    const x=60+(p.x-90)*1.68, y=26+p.y*.62;
    ctx.fillStyle=p.role==='GK'?'#ffd455':'#60e4ff';
    ctx.beginPath();ctx.arc(x,y,26,0,Math.PI*2);ctx.fill();
    ctx.textAlign='center';ctx.font='900 26px Arial';ctx.fillStyle='#0d2529';
    ctx.fillText(p.number,x,y+9);
    ctx.fillStyle='white';ctx.font='bold 20px Arial';
    ctx.fillText(p.role,x,y+49);
  }
}
const buttons=document.querySelectorAll('.formations button');
buttons.forEach(button=>button.onclick=()=>{
  shape=button.textContent;
  buttons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  lineup();
});
lineup();
$('keys-help').onclick=()=>{
  resetKeys();
  document.body.classList.toggle('show-keys');
};
$('close-help').onclick=()=>document.body.classList.remove('show-keys');
$('tactic-pad').onclick=()=>{
  input.tactic=(input.tactic||0)===1?-1:(input.tactic||0)+1;
  flushInput();
};

function showArena() {
  document.body.classList.remove('show-keys');
  document.body.classList.add('in-match');
  $('lobby').hidden = true;
  $('arena').hidden = false;
  $('invite').hidden = practice;
  $('arena').scrollIntoView({ block: 'nearest' });
  document.activeElement?.blur();
}

function apply(reply, token, sent=performance.now(), ack=input) {
  if (!room) return;
  unpack(reply);
  if(reply.timeline && !(prediction instanceof FixedMatch)) prediction=new FixedMatch();
  if(!reply.timeline && prediction instanceof FixedMatch) prediction=new Prediction();
  if(reply.timeline && !reply.game) {
    if(prediction.known!==reply.timeline.id+'/'+reply.timeline.frame) return;
    reply.game=game;
  }
  if(reply.pair!==link.peer?.pair) {
    link.peer?.close();
    link.peer=null;
    prediction.remoteHistory.length=0;
    if(reply.pair && $('direct').checked && typeof RTCPeerConnection==='function') {
      const {code,side,pair}=reply;
      link.peer=connectPeer(reply,fields=>request('signal',{code,side,pair,token,...fields}),
        keys=>prediction.receive(keys,performance.now()));
    }
  }
  const now=performance.now();
  prediction.reset(reply,sent,now,reply.timeline?input:ack);
  room = { ...reply, token };
  if (game?.selected?.length !== reply.game?.selected?.length) display = null;
  game = reply.game;
  if(!game || !game.score.some(Boolean)) input.skipGoal=0;

  if (!game) display = null;
  errors = 0;
  mark('서버 연결됨');
  renderHud();
}

function startRoom(reply, token = reply.token) {
  practice = false;
  room = reply;
  link={requests:new Set(),lastSnapshot:-Infinity,lastSteer:-Infinity,id:crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-'),seq:0,writes:0,lastInput:-Infinity,writing:false,dirty:false,rtt:0,start:0,ack:null};
  prediction=new Prediction();
  Object.assign(input,blankInput(),reply.game?.used[reply.side],{move:0,stick:null,pulse:0});
  try { sessionStorage.setItem('afterkick:' + reply.code, token); } catch {}
  history.replaceState(null, '', '?room=' + reply.code);
  codeBox.value = reply.code;
  $('invite-url').value = inviteLink();
  errorAt('match-error');
  showArena();
  apply(reply, token);
  schedule();
}

async function connect(action) {
  if (busy) return;
  const code = codeBox.value.trim().toUpperCase();
  if (action === 'join' && !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    errorAt('lobby-error', '방 코드를 여섯 글자로 입력해 주세요.');
    codeBox.focus();
    return;
  }
  errorAt('lobby-error');
  const name = $('name').value;
  let token;
  try {
    localStorage.setItem('afterkick.name', name);
    token = sessionStorage.getItem('afterkick:' + code) || undefined;
  } catch {}
  busy = true;
  for (const id of ['create', 'join', 'practice']) $(id).disabled = true;
  mark('연결 중');
  try {
    const reply = await request(action, { name, code, token, shape, fixed:true, direct:$('direct').checked && typeof RTCPeerConnection==='function' });
    startRoom(reply, reply.token || token);
  } catch (error) {
    errorAt('lobby-error', error.status ? error.message : '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    mark('연결 확인 필요', true);
  } finally {
    busy = false;
    for (const id of ['create', 'join', 'practice']) $(id).disabled = false;
  }
}

// Live inputs carry the full control state and an increasing sequence.
// Allow a second input through without waiting for the first round trip.
function flushInput() {
  if(!room) return;
  prediction.record(input,performance.now());
  if(prediction instanceof FixedMatch) {
    link.dirty=true;
    input.pulse++;
    link.peer?.send(input);
    schedule();
    return;
  }
  if(link.writing || link.writes>=2) {
    link.dirty=true;
    input.pulse++;
    link.peer?.send(input);
  }
  else send('sync');
}

function schedule() {
  clearTimeout(timer);
  if(!room || link.writing) return;
  if(prediction instanceof FixedMatch && game && !game.done){
    const now=performance.now();
    const direct=link.peer?.open && now-link.peer.lastReceived<450;
    const urgent=link.dirty && !errors;
    if(link.requests.size>=3) return;
    // Keep one slot for a fresh command or a probe past two stalled reads.
    const probe=link.requests.size>=2 && !urgent;
    const cadence=errors?Math.min(500,errors*100):probe?210:
      direct?(urgent?80:125):(urgent?33:62);
    timer=setTimeout(()=>send('sync'),Math.max(1,cadence-(now-link.start)));
    return;
  }
  if(link.writes>=2) return;
  if(link.dirty && !errors) {
    link.dirty=false;
    send('sync');
    return;
  }
  const live=game && !game.done;
  // One backup poll can bypass a stalled read. Inputs always have priority.
  if(link.requests.size>=2 || (link.requests.size && (!live || errors))) return;
  const cadence=link.requests.size?Math.max(65,Math.min(165,link.rtt*.65)):55;
  const interval=live?Math.max(4,cadence-(performance.now()-link.start)):540;
  timer=setTimeout(()=>send('sync'),errors?Math.min(180*errors,1500):interval);
}

function send(action) {
  if(!room) return;
  const session=link;
  clearTimeout(timer);
  const fixed=prediction instanceof FixedMatch && action==='sync' && game && !game.done;
  if(session.writing || session.writes>=(fixed?3:2) || (action==='ready' && session.writes)) {
    if(action==='ready') session.ready=true;
    else session.dirty=true;
    return;
  }
  const {code,token}=room;
  const keys={...input};
  const live=action==='sync' && game && !game.done;
  const sent=performance.now();
  const encoded=JSON.stringify(keys);
  const changed=fixed || action==='sync' && (encoded!==session.ack || (live && sent-session.lastInput>=260));
  if(!changed && action==='sync' && session.requests.size>=2) return;
  const write=changed || action==='ready';
  const seq=++session.seq;
  session.writing=write && !live;
  if(write) session.writes++;
  if(changed) {
    if(live) {
      keys.pulse=++input.pulse;
      session.peer?.send(keys);
    }
    session.lastInput=sent;
    session.ack=JSON.stringify(keys);
    session.inputSeq=seq;
  }
  session.start=sent;
  if(action==='ready') $('ready').disabled=true;
  if(fixed) session.dirty=false;
  const batch=fixed?{timeline:prediction.packet(sent,keys),known:prediction.known,sharedPlayers:true}:{};
  if(fixed) {
    // Never let a stream of inputs postpone a full state correction.
    const direct=session.peer?.open && sent-session.peer.lastReceived<450;
    if(!direct && !errors && !game.pause && prediction.frame &&
        sent-session.lastSnapshot<120 && session.requests.size<2)
      batch.relay=prediction.id;
    else session.lastSnapshot=sent;
  }
  const task=request(action,{code,token,...batch,compact:true,session:live?session.id:undefined,seq,input:changed?keys:undefined});
  session.requests.add(task);
  if(live || !write) schedule();
  task.then(reply=>{
    if(link!==session || seq<session.appliedSeq) return;
    if(reply.relay) {
      const keys=readControls(reply.remote);
      if(keys && prediction instanceof FixedMatch && reply.relay===prediction.id)
        prediction.receive(keys,performance.now());
      return;
    }
    // Keep reconciling while the stick moves continuously. Later local
    // inputs are replayed by Prediction until their own response arrives.
    if(!changed && action==='sync' && (seq<session.inputSeq || reply.accepted<session.inputSeq)) return;
    if((reply.version??0)<(room.version??0)) return;
    if(fixed && reply.timeline && room.timeline?.id===reply.timeline.id &&
        (reply.timeline.frame<room.timeline.frame || (!reply.game && prediction.known!==reply.timeline.id+'/'+reply.timeline.frame))) return;
    session.appliedSeq=seq;
    const elapsed=performance.now()-sent;
    session.rtt=session.rtt?session.rtt*.8+elapsed*.2:elapsed;
    errorAt('match-error');
    apply(reply,token,sent,keys);
  }).catch(error=>{
    if(link!==session || (!fixed && seq<session.inputSeq) || seq<session.appliedSeq) return;
    if(error.status===403 || error.status===404) return leave(false,error.message);
    if(changed) session.ack=null;
    // A failed optional relay must not hide the controls or cancel a kick.
    if(batch.relay) {session.lastSnapshot=-Infinity;return;}
    errors++;
    if(errors>=2) {
      mark('다시 연결 중',true);
      errorAt('match-error','서버와 다시 연결하고 있습니다.');
      renderHud();
    }
  }).finally(()=>{
    session.requests.delete(task);
    if(link!==session) return;
    if(write) { session.writes--; session.writing=false; }
    if(session.ready && !session.writes) {
      session.ready=false;
      send('ready');
    } else schedule();
  });
}

function leave(notify = true, message = '') {
  const previous = room;
  const session=link;
  session?.peer?.close();
  link=null;
  prediction=new Prediction();
  room = null;
  clearTimeout(timer);
  if (previous && notify) {
    Promise.allSettled([...session.requests]).then(() => request('leave', { code: previous.code, token: previous.token })).catch(() => {});
    try { sessionStorage.removeItem('afterkick:' + previous.code); } catch {}
  }
  practice = false;
  game = null;
  cheer.pause();
  scoring=false;
  replay.reset();reel.hidden=true;
  display = null;
  errors = 0;
  resetKeys();
  history.replaceState(null, '', '/');
  $('lobby-title').textContent = '경기 대기실';
  $('lobby-info').textContent = '방을 만들거나 친구의 방에 참가하세요.';
  $('lobby').hidden = false;
  $('arena').hidden = true;
  document.body.classList.remove('in-match','show-keys');
  mark('1대1 온라인 축구');
  errorAt('lobby-error', message);
}

const difficultyNames=['입문','쉬움','보통','어려움','극악'];
const difficultyTips=['여유롭게 조작 연습','느슨한 압박과 짧은 패스','균형 잡힌 공수 전환','빠른 역습과 침투 패스','협력 압박과 빠른 판단, 정교한 슈팅'];
let difficulty=3;
function chooseDifficulty(level) {
  if(!Number.isInteger(level) || level<1 || level>5) return;
  difficulty=level;
  for(let n=1;n<=5;n++) $('level-'+n).setAttribute('aria-pressed',String(n===level));
  setText('level-info',level+'단계 · '+difficultyTips[level-1]);
}
for(let n=1;n<=5;n++) $('level-'+n).addEventListener('click',()=>{
  chooseDifficulty(n);
  try {localStorage.setItem('afterkick.difficulty',String(n));} catch {}
});
try {chooseDifficulty(Number(localStorage.getItem('afterkick.difficulty')));} catch {}

function startPractice() {
  practice = true;
  game = newGame([shape,'4-2-3-1']);
  game.botLevel=difficulty;
  display = null;
  input.tactic = 0;
  Object.assign(input, blankInput());
  Object.assign(bot, blankInput(), {wait:0,pressureMs:0,scan:0,reaction:0,owner:null,shot:'',combo:false,driven:false,preferred:-1});
  resetKeys();
  errorAt('match-error');
  showArena();
  mark('컴퓨터 · '+difficultyNames[difficulty-1]);
  renderHud();
}

const keys = new Map([
  ['ArrowUp', KEY.up], ['ArrowDown', KEY.down], ['ArrowLeft', KEY.left], ['ArrowRight', KEY.right],
  ['KeyE', KEY.sprint|KEY.duel], ['KeyD', KEY.press|KEY.duel], ['KeyQ', 0], ['KeyC', KEY.jockey]
]);
const actionKeys = new Map([['KeyS','pass'],['KeyA','lob'],['KeyW','through'],['KeyD','kick']]);
const skillKeys=new Map([['Space','feint'],['KeyI','heel'],['KeyJ','roulette'],['KeyK','drag'],['KeyL','elastico']]);
const held = new Set();
let charging=null;
let touchFlags=0,defendStart=null;
const touch=bindTouch($,{
  ready:canPlay,
  move(vector,flags) {
    const turn=vector && input.stick && Math.hypot(vector[0]-input.stick[0],vector[1]-input.stick[1]);
    const notify=touchFlags!==flags || !!input.stick!==!!vector || turn>.24;
    input.stick=vector;
    touchFlags=flags;
    syncKeys();
    if(notify) flushInput();
    else if(room && turn) {
      const now=performance.now();
      prediction.record(input,now);
      // Small analog turns can arrive between two server checkpoints.
      if(prediction instanceof FixedMatch && link.peer?.open && now-link.lastSteer>=1000/30) {
        link.lastSteer=now;
        input.pulse++;
        link.peer.send(input);
      }
    }
  },
  start(id,entry) {
    charging={pointer:id,start:performance.now(),aim:input.move&15,aimStick:input.stick,...entry};
  },
  change(id,entry) {
    if(charging?.pointer!==id) return;
    const {start,aim,aimStick}=charging;
    charging={pointer:id,start,aim,aimStick,...entry};
  },
  release(id) {
    if(charging?.pointer===id) commitKick();
  },
  cancel(id) {
    if(charging?.pointer!==undefined && (id===undefined||id===charging.pointer)) charging=null;
  },
  defend(action) {
    input.preferred=-1;
    input.intent='defend';
    input.aim=input.move&15;
    input.aimStick=input.stick;
    input[action]++;
    flushInput();
  },
  skill:performSkill
});

function performSkill(trick) {
  const live=controlState();
  if(!canPlay()||charging||live.setPiece||live.b.holder!==live.selected[room?.side??0]) return;
  input.trick=trick;
  input.skill++;
  flushInput();
}

function resetKeys() {
  held.clear();
  defendStart=null;
  input.move=0;
  charging=null;
  touch.clear();
}
function syncKeys() {
  input.move=[...held].reduce((mask,key)=>mask|(keys.get(key)||0),touchFlags);
  if(charging && input.stick) {
    const old=charging.aimStick;
    const [x,y]=input.stick;
    if(!old || old[0]*x+old[1]*y<.985*Math.hypot(...old)*Math.hypot(x,y)) charging.preview=null;
    charging.aimStick=input.stick;
  }
  if(charging && (input.move&15) && charging.aim!==(input.move&15)) {
    if(!input.stick) charging.aimStick=null;
    charging.aim=input.move&15;
    charging.preview=null;
  }
}
function keyCode(event) {
  if(event.code && event.code!=='Unidentified') return event.code;
  if(event.key===' ') return 'Space';
  return /^[edqwsaczijkl]$/i.test(event.key)?'Key'+event.key.toUpperCase():event.key;
}
function canPlay() {
  return game && !game.done && !game.pause && errors<2
    && !(room && (room.side===0?room.away:room.home));
}
// Use the pose the player sees for touches and targeting, while score and
// restarts stay tied to the authoritative match.
function controlState(){
  return prediction instanceof FixedMatch && prediction.frame || game;
}
function airControl(state,side) {
  if(volleyChance(state,side)) return '발리';
  return aerialChance(state,side)||headingChallenge(state,side)?'헤딩':'';
}
function possession() {
  const side=room?.side??0;
  const live=controlState(),i=live.selected[side];
  return live.b.holder===i || live.b.target===i;
}
function aimInput(now) {
  const side=room?.side??0;
  const live=controlState();
  const cross=charging.action==='lob'&&onWing(live.p[live.selected[side]],side,live);
  const duration=charging.shot==='power'?820:cross?800:charging.action==='kick'?660:540;
  return {
    power:Math.max(0,Math.min(1,(now-charging.start)/duration)),
    aim:charging.aim,
    preferred:charging.preview??-1,
    aimStick:charging.aimStick||null,
    driven:!!charging.driven,
    shot:charging.shot||'',
    combo:charging.combo||held.has('KeyQ'),
    finesse:charging.finesse||held.has('KeyZ')
  };
}
let emptyRunUntil=0;
function selectRunner(live,selected) {
  const target=targetPlan(live,selected,'run',input).target;
  emptyRunUntil=target<0 ? performance.now()+650 : 0;
  return target;
}
function commitKick() {
  if(charging && canPlay() && possession()) {
    Object.assign(input,aimInput(performance.now()),{intent:'attack'});
    const live=controlState(),selected=live.selected[room?.side??0];
    input.preferred=charging.action==='run' ? selectRunner(live,selected) : charging.shot==='fake' ? -1 :
      targetPlan(live,selected,charging.action,input).target;
    input[charging.action]++;
    flushInput();
  }
  charging=null;
}
window.addEventListener('keydown',event=>{
  if((!room&&!practice)||event.metaKey||event.ctrlKey||event.altKey||event.target.closest?.('input,select')) return;
  const key=keyCode(event);
  if(game?.finish){
    if(key==='Space'||key==='Enter'||key==='Escape'){
      event.preventDefault();
      if(!event.repeat) skipReplay();
    }
    return;
  }
  if(['Digit1','Digit2','Digit3'].includes(key)) {
    input.tactic=Number(key.slice(-1))-2;
    return;
  }
  if(skillKeys.has(key)){
    event.preventDefault();
    if(!event.repeat) performSkill(skillKeys.get(key));
    return;
  }
  if(!keys.has(key)&&!actionKeys.has(key)&&key!=='KeyZ') return;
  event.preventDefault();
  if(event.repeat||held.has(key)) return;
  held.add(key);
  syncKeys();
  if(!canPlay()) return;
  if(!possession() && (key==='KeyQ'||key==='KeyW')) {
    touch.toggleDefence(key==='KeyQ'?KEY.support:KEY.keeper);
    return;
  }
  if(key==='KeyQ'&&possession()&&!charging) {
    input.aim=input.move&15;
    input.aimStick=input.stick;
    const live=controlState();
    input.preferred=-1;
    input.preferred=selectRunner(live,live.selected[room?.side??0]);
    input.run++;
    flushInput();
  }
  if(!actionKeys.has(key)) {
    if(keys.has(key) && !(key==='KeyQ' && possession())) flushInput();
    return;
  }
  if(possession()) {
    charging={key,action:actionKeys.get(key),start:performance.now(),aim:input.move&15,
      combo:held.has('KeyQ'),finesse:held.has('KeyZ')};
  } else if(key==='KeyD') {
    defendStart=performance.now();
    flushInput();
  } else if(key==='KeyA'||key==='KeyS') {
    input.aim=input.move&15;
    input.preferred=-1;
    input.intent='defend';
    input.aimStick=input.stick;
    input[actionKeys.get(key)]++;
    flushInput();
  }
});
window.addEventListener('keyup',event=>{
  const key=keyCode(event);
  if(held.delete(key)) {
    const previous=input.move;
    syncKeys();
    if(previous!==input.move && canPlay()) flushInput();
  }
  if(key==='KeyD' && defendStart!==null) {
    if(canPlay() && !possession() && performance.now()-defendStart<200) {
      input.intent='defend';
      input.kick++;
      flushInput();
    }
    defendStart=null;
  }
  if(charging?.key===key) commitKick();
});
window.addEventListener('blur', resetKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetKeys();
  else if (room && errors) send('sync');
});

$('create').addEventListener('click', () => connect('create'));
$('lobby-form').addEventListener('submit', event => { event.preventDefault(); connect('join'); });
$('practice').addEventListener('click', startPractice);
$('invite').addEventListener('click', share);
$('copy').addEventListener('click', share);
$('exit').addEventListener('click', () => leave());
$('brand').addEventListener('click', event => { if (room || practice) { event.preventDefault(); leave(); } });
$('ready').addEventListener('click', () => {
  $('ready').blur();
  if (practice) startPractice();
  else send('ready');
});

function setText(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}

function renderHud() {
  const names = practice ? [$('name').value.trim() || '나', 'AI '+difficultyNames[game.botLevel-1]] : room.names;
  const side = room?.side ?? 0;
  setText('home-name', names[0] + (side === 0 ? ' (나)' : ''));
  setText('away-name', names[1] ? names[1] + (side === 1 ? ' (나)' : '') : '원정');
  setText('home-score', String(game?.score[0] || 0));
  setText('away-score', String(game?.score[1] || 0));
  const second=game?.half===2;
  const seconds=Math.ceil(((game?.left??MATCH_MS)-(second?0:MATCH_MS/2))/1000);
  const right=second===!!side;
  setText('period',game?.done?'종료':game?.break?'HT':(second?'후반':'전반')+(right?' →':' ←'));
  setText('clock', Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
  $('stamina-fill').style.transform = 'scaleX(' + (game?.p[game.selected[side]].energy ?? 1) + ')';

  const offline = room && (room.side === 0 ? room.away : room.home);
  const wait = !game || game.done || offline || errors >= 2;
  touch.update(!wait&&!game?.finish,!wait&&possession(),!wait&&airControl(controlState(),side),game?.pause || controlState()?.b.last===side);
  $('match-panel').hidden = !wait;
  $('room-share').hidden = !room || !!names[1];
  $('ready').hidden = !practice && (!names[1] || offline || errors >= 2 || (game && !game.done));
  $('ready').disabled = !!room?.ready[side];
  $('radar').hidden = wait;
  $('player-info').hidden = wait;
  if (game) {
    const live=controlState(),p=live.p[live.selected[side]];
    setText('tactic-pad',['수비','균형','공격'][(input.tactic||0)+1]);
    setText('current', p.number+'  '+p.role);
    setText('formation',game.shape[side]+'  ·  '+['수비','균형','공격'][(input.tactic||0)+1]);
  }
  const goal=!!game && game.goal>=0;
  if(goal && !scoring && soundOn) {
    cheer.currentTime=0;
    cheer.play().catch(()=>{});
  }
  scoring=goal;
  $('restart-tip').hidden=wait||!game?.setPiece||!!game?.pause;
  if(!$('restart-tip').hidden) {
    const mine=game.b.last===side;
    const free=game.setPiece==='프리킥';
    const hint=touch.enabled?(free?'슛 / 패스':'방향 + 패스'):(free?'D 슛 / S 패스':'방향키 + S');
    const wall=game.wall ? game.wall.ids.length+'인 벽' : '';
    const advice=mine?hint:wall?wall+' 이동 ↕':game.setPiece==='스로인'?'2m':game.setPiece==='골킥'?'페널티 구역 밖':'9.15m';
    setText('restart-tip',(mine?'우리 팀 ':'상대 팀 ')+game.setPiece+' · '+advice+' · '+Math.ceil(game.setTime)+'초');
  }
  const event = !wait && !goal && game?.pause > 0;
  $('event').hidden = !event;

  if (wait) {
    setText('match-kicker', practice ? 'AI · '+difficultyNames[game.botLevel-1] : 'ROOM ' + room.code);
    if (errors >= 2 || offline) {
      setText('match-title', errors >= 2 ? '다시 연결 중' : '친구의 연결이 끊겼습니다');
      setText('match-info', '연결이 돌아오면 경기가 이어집니다.');
    } else if (game?.done) {
      const [home, away] = game.score;
      setText('match-title', home === away ? '무승부' : ((home > away) === (side === 0) ? '승리!' : '경기 종료'));
      setText('match-info', names[0] + ' ' + home + ' : ' + away + ' ' + names[1]);
      const homeShare=Math.round(game.control[0]*100/(game.control[0]+game.control[1]||1));
      setText('match-info',home+'  :  '+away+'   ·   슈팅 '+game.shots.join(' / ')+'   ·   파울 '+(game.fouls||[0,0]).join(' / ')+'   ·   점유율 '+homeShare+'% / '+(100-homeShare)+'%');
      setText('ready', room?.ready[side] ? '친구 준비 대기 중' : '다시 경기하기');
    } else {
      setText('match-title', names[1] ? '경기 준비' : '친구를 기다리는 중');
      setText('match-info', names[1] ? (room.ready[1 - side] ? '친구가 준비를 마쳤습니다.' : '두 선수가 준비하면 경기가 시작됩니다.') : '아래 링크를 친구에게 보내 주세요.');
      setText('ready', room?.ready[side] ? '친구 준비 대기 중' : '준비 완료');
    }
  }
  if (event) setText('event', game.break ? '하프타임 · 진영 교대' : game.restart || String(Math.ceil(game.pause/1000)));
}

const canvas = $('pitch');
let context;
const backdrop = document.createElement('canvas');
const turfWidth=WIDTH+2*PITCH_MARGIN,turfHeight=HEIGHT+2*PITCH_MARGIN;
backdrop.width=turfWidth*2;backdrop.height=turfHeight*2;
const pitch=backdrop.getContext('2d');
const offsetX=PITCH_MARGIN,offsetY=PITCH_MARGIN;
const palette=['#5af0ff','#ff776b'];
pitch.scale(2,2);
pitch.translate(offsetX,offsetY);
pitch.fillStyle='#21483a';
pitch.fillRect(-offsetX,-offsetY,turfWidth,turfHeight);
// Bake the mowing pattern, worn grass and roof shade once, in pitch space.
const daylight=pitch.createLinearGradient(0,0,145,HEIGHT);
for(const [stop,color] of [[0,'#296944'],[.37,'#438f46'],[.74,'#388647'],[1,'#25633e']])
  daylight.addColorStop(stop,color);
pitch.fillStyle=daylight;
pitch.fillRect(0,0,WIDTH,HEIGHT);
for(let strip=0;strip<14;strip++){
  pitch.fillStyle=strip%2?'#bbdf681a':'#062c261a';
  pitch.fillRect(strip*75,0,75,HEIGHT);
}
for(let lane=0;lane<10;lane++){
  pitch.fillStyle=lane%2?'#95c28b09':'#123d2509';
  pitch.fillRect(0,lane*68,WIDTH,68);
}
let seed=977;
function grain(){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return seed/4294967296;
}
for(let i=0;i<235000;i++){
  pitch.fillStyle=i%2?'#e6ffa324':'#0b2e1e39';
  pitch.fillRect(grain()*WIDTH,grain()*HEIGHT,.5+grain(),.6+grain()*2);
}
for(const end of [0,WIDTH]){
  for(let i=0;i<4300;i++){
    const depth=grain()**2*65;
    pitch.fillStyle=i%2?'#c5a76633':'#43371c1f';
    pitch.fillRect(end?end-depth:depth,340+(grain()+grain()-1)*82,1+grain()*3,1);
  }
}
const shade=pitch.createLinearGradient(0,0,-13,93);
shade.addColorStop(0,'#071c2d69');shade.addColorStop(.88,'#071d332d');shade.addColorStop(1,'#14253e00');
pitch.fillStyle=shade;pitch.fillRect(0,0,WIDTH,100);
pitch.lineWidth=MARKING;
pitch.strokeStyle='#ffffffd9';
pitch.fillStyle='white';
pitch.strokeRect(0,0,WIDTH,HEIGHT);
pitch.beginPath();pitch.moveTo(525,0);pitch.lineTo(525,HEIGHT);pitch.stroke();
function arc(x,y,r,start=0,end=2*Math.PI){
  pitch.beginPath();pitch.arc(x,y,r,start,end);pitch.stroke();
}
arc(WIDTH/2,HEIGHT/2,CENTRE_RADIUS);arc(WIDTH/2,HEIGHT/2,MARKING);
for(const x of [0,WIDTH]) {
  pitch.save();pitch.translate(x,0);if(x) pitch.scale(-1,1);
  for(const length of [165,55]){
    pitch.strokeRect(0,(HEIGHT-GOAL)/2-length,length,GOAL+2*length);
  }
  arc(110,HEIGHT/2,MARKING);arc(110,HEIGHT/2,CENTRE_RADIUS,-.925,.925);
  arc(0,0,10,0,Math.PI/2);arc(0,680,10,-Math.PI/2,0);
  pitch.restore();
}
const radar=$('radar').getContext('2d');
function minimap(points,side,selected,plan) {
  radar.clearRect(0,0,360,230);
  radar.strokeStyle='#ffffff88';radar.lineWidth=2;
  radar.strokeRect(5,5,350,220);
  radar.strokeRect(5,50,55,130);radar.strokeRect(300,50,55,130);
  radar.beginPath();radar.arc(180,115,30,0,Math.PI*2);radar.stroke();
  radar.fillRect(179,5,1,220);
  points.forEach((point,i)=>{
    const ball=i===20;
    radar.fillStyle=ball?'#ffffff':i===selected?'#cbff58':palette[(i>20?i-1:i)&1];
    radar.beginPath();
    radar.arc(5+point.x/3,5+point.y*220/680,ball?5:i===selected?7:5,0,Math.PI*2);
    radar.fill();
  });
  if(plan) {
    radar.strokeStyle=plan.color;
    radar.lineWidth=3;
    const start=points[plan.origin];
    radar.beginPath();
    radar.moveTo(5+start.x/3,5+start.y*220/680);
    radar.lineTo(5+plan.x/3,5+plan.y*220/680);
    radar.stroke();
    radar.beginPath();
    radar.arc(5+plan.x/3,5+plan.y*220/680,9,0,Math.PI*2);
    radar.stroke();
  }
}
let draw3D;
const screen = canvas.cloneNode(false);
import('./view.js').then(({ createView }) => {
  draw3D = createView(screen, backdrop);
  canvas.replaceWith(screen);
  screen.addEventListener('webglcontextlost', () => {
    draw3D = null;
    screen.replaceWith(canvas);
  });
}).catch(() => {
  $('match-hint').textContent = '이 브라우저에서는 2D 모드로 진행합니다.';
});
const idle = newGame();

function circle(x, y, r, color, outline = '', line = 1) {
  context.beginPath();
  context.arc(x, y, r, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
  if (outline) {
    context.lineWidth = line;
    context.strokeStyle = outline;
    context.stroke();
  }
}

let mapX=WIDTH/2,mapY=HEIGHT/2;
const ground=Math.sin(VIEW_TILT),vertical=Math.cos(VIEW_TILT);
const gait=new Float32Array(22);
function drawPlayer(p,x,y,i,selected,dt,supporting) {
  const keeper=i>=20,side=i&1;
  const {reach,down,load}=challengePose(p);
  const color=keeper?(side?'#ffbd72':'#b6acff'):palette[side];
  const fx=p.fx||0,fy=p.fy||0;
  const height=projectedHeight(i);
  const speed=Math.hypot(p.vx||0,p.vy||0);
  const stride=Math.min(1,speed/54);
  gait[i]=(gait[i]+dt*(.005+.00009*speed))%(Math.PI*2);
  const step=p.touchAge==null?Math.sin(gait[i]):
    Math.cos(2*Math.PI*p.touchAge/p.touchSpan)*(p.touchFoot||1);
  const {chest,thigh}=trapPose(p);
  const twist=(p.turnKick||0)*Math.sin(Math.PI*(p.kicking||0)/.31);
  const kick=p.kicking && !p.volley?Math.sin(Math.PI*(1-(p.kicking/.31)**2)):0;
  const jump=p.jump?Math.sin(Math.PI*p.jump/.55)*4:0;
  const hip=y-height*(.46-.32*down-.09*load)+Math.abs(twist)-jump+stride*.36*Math.cos(gait[i]*2);
  const shoulder=hip-height*(.34-.18*down)+(p.balance?.y||0)*3*ground;
  const bodyX=x-fx*(down*6+chest*2.8)+fy*(p.brace||0)*1.5+(p.balance?.x||0)*3;
  const shorts=side?'#f0f5fa':'#0c2348';
  function segment(ax,ay,bx,by,width,ink){
    context.lineWidth=width;context.strokeStyle=ink;context.lineCap='round';
    context.beginPath();context.moveTo(ax,ay);context.lineTo(bx,by);context.stroke();
  }
  context.beginPath();
  context.ellipse(x+1,y+.4,3.6,1.45,0,0,Math.PI*2);
  context.fillStyle='#00151177';context.fill();
  if(selected){
    context.beginPath();context.ellipse(x,y,4.65,4.65*ground,0,0,Math.PI*2);
    context.lineWidth=.55;context.strokeStyle='#dbff92';context.stroke();
  }
  for(const foot of [-1,1]){
    const forward=foot===(p.foot||1)&&reach?reach*(down||p.hard?10:8):foot*step*stride*3.4*(1-kick)+(foot===1?4*kick:0);
    const swing=foot===Math.sign(p.volley)?Math.sin(Math.PI*(1-(p.kicking/.31)**2)):0;
    const lift=jump+kick*(foot===1?2.6:0)+swing*Math.abs(p.volley||0)+(foot===p.trapFoot?thigh*3.8:0);
    const ex=x+fx*(forward+lift-jump)+fy*foot*1.25,ey=y+(fy*(forward+lift-jump)-fx*foot*1.25)*ground-.5-lift;

    const kneeX=(x+ex)/2+fx*stride, kneeY=(hip+ey)/2-(lift-jump)*.68;
    segment(x,hip,kneeX,kneeY,1.95,shorts);
    segment(kneeX,kneeY,ex,ey,1.1,color);
    const toe=BOOT_LENGTH-BOOT_WIDTH;
    segment(ex,ey,ex+fx*toe,ey+fy*toe*ground,BOOT_WIDTH,'#152130');
    const arm=bodyX+foot*((2.4+chest*2.1+Math.abs(twist)*2.3)*fy-2*fx*stride*step);
    segment(bodyX,shoulder,arm,shoulder+3.7-foot*twist*2,1.55,color);
    segment(arm,shoulder+3.7-foot*twist*2,arm+fx*.8,shoulder+5.4-foot*twist*2,1.2,'#b57e59');
  }
  segment(x,hip,bodyX,shoulder,4.05,color);
  segment(x-1.1,hip,x+1.1,hip,2.3,shorts);
  const crown=shoulder-height*.2;
  circle(bodyX,crown+1.44,1.03,'#bf906b');
  circle(bodyX,crown+.97,.97,'#271c18');
  if(selected || supporting){
    context.fillStyle=supporting?'#00ff79':'#dbff92';context.beginPath();
    const half=supporting?1.56:2;
    context.moveTo(x-half,y-height-4-half);context.lineTo(x+half,y-height-4-half);
    context.lineTo(x,y-height-4+half);context.fill();
  }
}

function placeGauge(x,y) {
  const gauge=$('power-gauge');
  gauge.style.left='clamp(56px,'+(100*x)+'%,calc(100% - 56px))';
  gauge.style.top='clamp(18px,calc('+(100*y)+'% - 3px),100%)';
}

function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.max(0,Math.min(50, now - lastDraw));
  lastDraw = now;
  if (!room && !practice) return;
  if (charging && (!canPlay()||!possession())) charging=null;
  if (practice && game && !game.done && !document.hidden) {
    botInput(game, bot, dt);
    advance(game, [input, bot], dt);
    renderHud();
  }

  // Keep the authoritative score and restarts separate from local playback.
  const before=prediction.time;
  const frame=room && (canPlay() || (game?.finish && prediction instanceof FixedMatch && errors<2))
    ?prediction.tick(now,input):null;
  let s=frame || game || idle;
  const side=room?.side??0;
  const ballIndex=s.p.length;
  const objects=[...s.p,s.b,...s.g.map((y,i)=>({x:s.gx[i],y,vx:0,vy:0}))];
  if(!display) display=objects.map(p=>({x:p.x,y:p.y}));
  // A reset between animation frames has already advanced the simulation,
  // but the displayed positions still need the full frame of movement.
  const step=frame && (prediction.time>before || now<=prediction.limit)?dt*.001:0;
  let points=frame && prediction instanceof FixedMatch
    ? prediction.draw(display,objects,now,dt,link.rtt)
    : display.map((p,i)=>{
    const target=objects[i];
    p.lag=0;
    if(i===ballIndex) p.altitude=target.z;
    p.x+=target.vx*step;
    p.y+=target.vy*step;
    const gap=Math.hypot(p.x-target.x,p.y-target.y);
    const local=i===s.selected[side] || i===ballIndex;
    const ease=practice || gap>90 ? 1 : 1-Math.exp(-dt/(local?55:78));
    p.x+=(target.x-p.x)*ease;
    p.y+=(target.y-p.y)*ease;
    return p;
  });
  if(s.finish) {
    // The goal animation is already sampled from the shared match clock.
    points[ballIndex].x=s.b.x;points[ballIndex].y=s.b.y;
    points[ballIndex].altitude=s.b.z;
  }
  const clip=replay.sample(s,points,practice?-s.left:now);
  const showing=!!s.finish && $('match-panel').hidden;
  reel.hidden=!showing;
  if(showing){
    const playing=s.pause<=GOAL_PAUSE-GOAL_LIVE;
    skip.hidden=!playing;
    setText('reel-label',playing?'리플레이':'GOAL!');
    reel.classList.toggle('playing',playing);
    if(clip) {s=clip.game;points=clip.points;}
  }
  const selected=s.selected[side];
  const preview=charging&&canPlay()&&possession()?aimInput(now):null;
  const showPower=preview && !charging.cancelled && charging.shot!=='fake' && charging.action!=='run';
  const charge=showPower?preview.power:0;
  const volley=volleyChance(s,side);
  const aerial=!volley && aerialChance(s,side);
  const challenge=headingChallenge(s,side);
  if(frame && prediction instanceof FixedMatch) touch.update(!showing,possession(),airControl(s,side),s.pause || s.b.last===side);
  $('power-gauge').hidden=!showPower;
  if(showPower) {
    $('power-fill').style.transform='scaleX('+charge+')';
    const level=charge>.88?'#ff7959':charge>.66?'#ffdb64':'#c9ff69';
    $('power-fill').style.backgroundColor=level;
    setText('power-value',Math.round(charge*100)+'%');
  }
  let plan=null;
  let label='';
  if(preview && (charging.cancelled || charging.shot==='fake')) {
    label=charging.label;
  } else if(preview) {
    const action=s.setPiece==='스로인'?'lob':charging.action;
    plan=targetPlan(s,selected,action,preview);
    charging.preview=plan.target;
    plan.origin=s.b.holder===selected?ballIndex:selected;
    const warning=plan.free?'빈 공간':plan.offside?'오프사이드':plan.risk>.68?'차단 위험':'';
    const name=charging.label||{pass:preview.combo?'패스 후 침투':'패스',through:preview.combo?'로빙 스루':'스루패스',
      lob:'로빙 패스',kick:preview.finesse?'감아차기':'슛'}[action];
    const receiver=plan.target>=0?s.p[plan.target]:null;
    const title=s.setPiece==='스로인'?'스로인':plan.cross?(preview.driven?'드리븐 크로스 · ':'크로스 · ')+plan.lane:volley&&action==='kick'?'발리 슛':aerial&&action==='kick'?'헤딩 슛':aerial&&action==='pass'?'헤딩 패스':name;
    label=[title,receiver?receiver.number+'번 '+receiver.role:'',warning].filter(Boolean).join(' · ');
    if(action==='run' && !receiver) {
      label='이 방향에 침투할 선수 없음';
      plan=null;
    } else plan.color=warning?'#ffb13b':plan.through?'#75efff':'#eaff8a';
  } else if(s.b.spill && s.b.holder<0 && s.b.elapsed<.5) {
    label='세컨드 볼';
  } else if(challenge) {
    label=s.b.challenger===selected?'헤딩 경합 대기':touch.enabled?'헤딩 경합 · 헤딩 또는 질주 탭':'헤딩 경합 · S 또는 D';
  } else if(s.b.hold) {
    label=s.b.last===side?'골키퍼 캐칭 · 자동 배급':'상대 골키퍼 캐칭';
  } else if(canPlay() && s.b.buffer && s.b.last===side) {
    const play=volley && s.b.buffer.action==='kick'?'발리':aerial?'헤딩':'원터치';
    label=play+(s.b.buffer.action==='kick'?' 슛 대기':' 패스 대기');
  } else if(canPlay() && volley) {
    label=s.b.pending?.action==='kick'?'발리 슛 대기':touch.enabled?'발리 슛 · 슛 버튼':'발리 슛 · D';
  } else if(canPlay() && aerial) {
    label=touch.enabled?'헤딩  ·  슛 또는 패스':'헤딩  ·  D 슛 / S 패스';
  }
  const carrier=s.p[selected];
  const onBall=canPlay() && s.b.holder===selected;
  const remaining=onBall?Math.max(0,(carrier.skillRest||0)):0;
  if(!label && onBall && !s.setPiece) {
    if(touch.skillLabel) label=touch.skillLabel;
    else if(carrier.feint>0) label=tricks[carrier.trick]?.name||'몸속임';
    if(remaining>0 && !(carrier.feint>0)) label='개인기 대기 '+remaining.toFixed(1)+'초';
  }
  if(!label && canPlay() && !possession()) {
    if(touch.skillLabel) label=touch.skillLabel;
    else if(carrier.tackle) label=carrier.hard?'하드 태클':'태클';
    else if(carrier.duelAge && Math.abs(carrier.brace)>.1) label='몸싸움';
    else if(!touch.enabled && !s.setPiece) {
      if(input.move&KEY.support) label='협력 수비';
      if(input.move&KEY.keeper) label=label?'협력 수비 · GK 전진':'GK 전진';
    }
  }
  const runner=s.p[s.runner];
  const markRun=onBall && !s.setPiece && !plan && (s.runner&1)===side && runner?.run>1.7;
  if(!label && onBall && !s.setPiece) {
    if(now<emptyRunUntil) label='이 방향에 침투할 선수 없음';
    else if(markRun) label=runner.number+'번 '+runner.role+' 침투';
  }
  $('aim-info').hidden=!label;
  if(label) setText('aim-label',label);
  $('restart-tip').style.visibility=label?'hidden':'';
  const defending=canPlay() && !showing && !possession() && !s.setPiece;
  const helper=defending && (input.move&KEY.support) && s.b.last!==side && !s.b.hold
    ? s.support?.[side]??-1 : -1;
  const candidate=helper>=0 ? helper : defending && !challenge ? defensiveTarget(s,side) : -1;
  const next=markRun?s.runner:candidate===selected?-1:candidate;
  minimap(points,side,selected,plan);
  if (draw3D) {
    const head=draw3D(s,points,side,dt,charge,plan,next,cameraChoice.value,helper>=0 && next===helper);
    if(showPower && head) placeGauge((1+head.x)/2,(1-head.y)/2);
    return;
  }
  context ||= canvas.getContext('2d');
  // Project the ground and upright silhouettes with the same camera tilt.
  const b=points[ballIndex],active=points[selected];
  const follow=clip?1:1-Math.exp(-dt/110);
  const span=cameraSpan(window.innerWidth,window.innerHeight,cameraChoice.value)*(clip ? .66 : 1);
  const scale=660/span;
  const halfWidth=560/scale,halfHeight=330/(scale*ground);
  const xTarget=Math.max(halfWidth-offsetX,Math.min(WIDTH+offsetX-halfWidth,b.x));
  const yTarget=Math.max(halfHeight-offsetY,Math.min(HEIGHT+offsetY-halfHeight,b.y));
  mapX+=(xTarget-mapX)*follow;mapY+=(yTarget-mapY)*follow;
  mapX=Math.max(b.x-.8*halfWidth,Math.min(b.x+.8*halfWidth,mapX));
  mapY=Math.max(b.y-.8*halfHeight,Math.min(b.y+.8*halfHeight,mapY));
  const tx=560-mapX*scale,ty=330-mapY*scale*ground;
  context.setTransform(1,0,0,1,0,0);
  context.fillStyle='#21483a';context.fillRect(0,0,1120,660);
  context.save();
  context.setTransform(scale,0,0,scale*ground,tx,ty);
  context.drawImage(backdrop,-offsetX,-offsetY,turfWidth,turfHeight);
  context.strokeStyle='#fff';context.lineWidth=MARKING;
  for(const x of [-22,WIDTH]) context.strokeRect(x,(HEIGHT-GOAL)/2,22,GOAL);
  if(s.finish?.impact){
    const f=s.finish;
    context.beginPath();
    for(let j=0;j<=24;j++){
      const lateral=HEIGHT/2+GOAL*(j/24-.5);
      const depth=22+netWave(f,lateral,f.impact.z);
      context.lineTo(f.line+f.dir*depth,lateral);
    }
    context.stroke();
  }
  if(plan) {
    context.strokeStyle=plan.color;context.lineWidth=.85;
    context.beginPath();
    context.moveTo(points[plan.origin].x,points[plan.origin].y);context.lineTo(plan.x,plan.y);
    context.stroke();
    circle(plan.x,plan.y,4,'transparent',plan.color,1);
    if(plan.target>=0) circle(points[plan.target].x,points[plan.target].y,6,'transparent',plan.color,1);
  }
  const order=Array.from({length:22},(_,i)=>i);
  const point=i=>points[i<20?i:i+1];
  order.sort((i,j)=>point(i).y-point(j).y);
  const bodyScale=scale*DISPLAY_SCALE;
  for(const i of order){
    const loc=point(i);
    context.setTransform(bodyScale,0,0,bodyScale,tx+loc.x*scale,ty+loc.y*ground*scale);
    drawPlayer(s.p[i]||{fx:s.gx[i-20]<WIDTH/2?1:-1,fy:0},0,0,i,!showing&&i===selected,dt,i===helper);
  }
  context.setTransform(scale,0,0,scale,tx,ty);
  if(next>=0 && next!==helper) circle(points[next].x,points[next].y*ground-21*DISPLAY_SCALE,1.55,'#ffffff');
  if(showPower) placeGauge((active.x*scale+tx)/1120,((active.y*ground-24*DISPLAY_SCALE)*scale+ty)/660);
  const radius=DISPLAY_BALL_RADIUS;
  const drop=aerialPoint(s.b);
  if(drop && drop.time>0 && !plan) circle(drop.x,drop.y*ground,6,'transparent','#ffdf83',.8);
  const y=b.y*ground-((b.altitude??s.b.z)+radius)*vertical;
  circle(b.x+.55,b.y*ground+.3,radius*1.1,'#082e1e82');
  circle(b.x,y,radius,'#fffdf1');
  circle(b.x,y,radius*.32,'#243846');
  context.restore();
}
requestAnimationFrame(draw);

if (urlCode) {
  try {
    if (sessionStorage.getItem('afterkick:' + urlCode)) connect('join');
  } catch {}
}
