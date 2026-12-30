// The pitch and the vertical axis both use ten simulation units per metre.
export const WIDTH=1050;
const unit=WIDTH/105;
export const HEIGHT=68*unit, GOAL=7.32*unit, BAR=2.44*unit, POST=.06*unit;
// IFAB Law 2 specifies circumference (68–70 cm). Use the upper end for visibility.
export const BALL_RADIUS=.70*unit/(2*Math.PI);
// Shared visual adjustment only. Match physics stays in pitch units.
export const DISPLAY_SCALE=1.03;
export const DISPLAY_BALL_RADIUS=BALL_RADIUS*1.357*DISPLAY_SCALE;
export const PITCH_MARGIN=6*unit, CENTRE_RADIUS=9.15*unit, MARKING=.12*unit;
// Centre each XI on the mean from CIES Weekly Post 201, including the keeper.
const heights=[1.77,1.83,1.87,1.79,1.81,1.77,1.83,1.87,1.79,1.81,1.91];
const correction=1.821-heights.reduce((sum,h)=>sum+h,0)/heights.length;
export const playerHeight=index=>unit*(heights[index>>1]+correction);
// At midfield the visible standing silhouette spans about 9.6% of the
// centre-circle diameter. The mesh includes the front boot and hair in
// projection. The flat fallback draws the silhouette directly.
export const projectedHeight=index=>playerHeight(index)*(.096*2*CENTRE_RADIUS/(1.821*unit));
// Model assumption: 27.1 cm heel to toe, plus 1.1 cm for the shell and sole.
export const BOOT_LENGTH=.282*unit, BOOT_WIDTH=.106*unit, BOOT_HEIGHT=.092*unit;
// Both renderers use the same world dimensions. Zoom changes only the camera.
export const VIEW_SPAN=WIDTH*.397/(1120/660);
export function cameraSpan(width=1120,height=660,mode='normal'){
  const pixels=Math.max(1,Math.min(height,width*660/1120));
  const compact=Math.max(0,Math.min(1,(600-pixels)/370));
  const framing=mode==='close'?.84:mode==='wide'?1.12:1;
  return VIEW_SPAN*(1-.2*compact)*framing;
}
export const VIEW_TILT=25*Math.PI/180;
export const GRAVITY=98.1, MATCH_MS=180000;
const reachBall=7.2;
export const KEY = {up:1, down:2, left:4, right:8, sprint:16, press:32, support:64, keeper:128, jockey:256, duel:512};
export const ACTIONS = ['kick','pass','through','lob','run','skill','hard'];
export const blankInput = () => ({skipGoal:0,move:0,kick:0,pass:0,through:0,lob:0,run:0,skill:0,hard:0,power:0,finesse:false,combo:false,aim:0});
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const dist = (p,q) => Math.hypot(p.x-q.x,p.y-q.y);
const mid = HEIGHT/2;
const attack = (game,side) => (side ^ Number(game?.half===2)) ? -1 : 1;
const localX = (game,side,x) => attack(game,side)<0 ? WIDTH-x : x;
const backs = [['LB',220,92],['CB',186,258],['CB',186,422],['RB',220,588]];
export const formations = {
  '4-3-3':[...backs,['CM',378,196],['CDM',306,340],['CM',378,484],['LW',476,87],['RW',476,593],['ST',496,340]],
  '4-4-2':[...backs,['LM',378,85],['CM',341,255],['CM',341,425],['RM',378,595],['ST',476,427],['ST',476,253]],
  '4-2-3-1':[...backs,['CDM',312,237],['CDM',312,443],['LAM',410,111],['RAM',410,569],['CAM',413,340],['ST',490,340]]
};
const numbers = [3,4,5,2,8,6,10,11,7,9];
const squads = [Array.from({length:10},(_,i)=>i*2),Array.from({length:10},(_,i)=>i*2+1)];
const nearest = (game,side,point,skip=-1) => {
  let best = -1, gap = Infinity;
  for (const i of squads[side]) {
    if (i===skip) continue;
    const d = dist(game.p[i],point);
    if(d<gap) {best=i;gap=d;}
  }
  return best;
};

function kickoff(game,side) {
  game.p = Array.from({length:20},(_,i)=>{
    const team=i&1;
    const slot=i>>1;
    const [role,x,y] = formations[game.shape[team]][slot];
    return {x:localX(game,team,x),y:attack(game,team)<0?HEIGHT-y:y,role,number:numbers[slot],vx:0,vy:0,
      fx:attack(game,team),fy:0,energy:game.p?.[i]?.energy??1,cool:0,run:0,slide:0,kicking:0};
  });
  game.g=[mid,mid];
  game.gx=[0,1].map(t=>localX(game,t,20));
  game.dive=[0,0];
  game.highSave=[0,0];
  game.selected=[18,19];
  game.support=[-1,-1];
  const taker=game.p[18+side];
  taker.x=WIDTH/2-attack(game,side)*5.2;
  taker.y=mid;
  for(const i of squads[1-side]) {
    const p=game.p[i];
    if(Math.abs(p.y-mid)<93) p.x=localX(game,1-side,Math.min(localX(game,1-side,p.x),430));
  }
  game.b={x:WIDTH/2,y:mid,z:0,vx:0,vy:0,vz:0,holder:18+side,last:side,loose:0,curl:0,target:-1};
  game.shield=.65;
  game.wall=game.block=null;
  game.runner=-1;
  game.restart='';
  game.setPiece='';
}

export function newGame(shapes=[]) {
  const game={shape:[0,1].map(i=>Object.hasOwn(formations,shapes[i])?shapes[i]:'4-3-3'),
    half:1,fouls:[0,0],score:[0,0],left:MATCH_MS,pause:2200,goal:-1,done:false,used:[blankInput(),blankInput()],
    shots:[0,0],passes:[0,0],control:[0,0],tactic:[0,0]};
  kickoff(game,0);
  return game;
}

// The server and the local player use the same bounded analog input.
export function stickVector(value) {
  if (!Array.isArray(value) || value.length!==2 || !value.every(Number.isFinite)) return null;
  const length=Math.hypot(...value);
  if (length<.08 || length>1.01) return null;
  return value;
}

function direction(move,stick) {
  if (stick) {
    const length=Math.hypot(...stick);
    if(length>0) return [stick[0]/length,stick[1]/length];
  }
  const x=Number(!!(move&KEY.right))-Number(!!(move&KEY.left));
  const y=Number(!!(move&KEY.down))-Number(!!(move&KEY.up));
  const length=Math.hypot(x,y)||1;
  return [x/length,y/length];
}

// Countdown clocks are part of the room snapshot. The renderer and contact
// solver sample the same plant, extension and recovery curves.
const SLIDE=.92, POKE=.54;
function smooth(a,b,t) {
  const u=clamp((t-a)/(b-a),0,1);
  return u*u*(3-2*u);
}
export function trapPose(p) {
  const t=clamp((p.trap||0)/.22,0,1);
  const prep=p.prep||0;
  const chest=prep>0?prep:p.trapKind==='chest'?smooth(0,.83,t):0;
  const thigh=prep<0?-prep:p.trapKind==='thigh'?smooth(0,.88,t):0;
  const foot=chest || thigh?0:Math.sin(t*Math.PI);
  return {chest,thigh,foot};
}

export function challengePose(p,lag=0) {
  const sliding=p.slide>0;
  const t=lag+(sliding ? SLIDE-p.slide : POKE-(p.tackle||0));
  const down=sliding ? smooth(0,.21,t)*(1-smooth(.54,SLIDE,t)) : 0;
  const reach=sliding ? smooth(.055,.22,t)*(1-smooth(.43,.68,t))
    : smooth(.04,.17,t)*(1-smooth(.22,.46,t));
  const load=sliding ? smooth(0,.09,t)*(1-smooth(.09,.23,t))
    : smooth(0,.08,t)*(1-smooth(.09,.18,t));
  const rise=sliding ? smooth(.46,.66,t)*(1-smooth(.66,SLIDE,t)) : 0;
  return {down,reach,load,rise};
}

function startChallenge(p,b,input,slide,hard=false,automatic=false) {
  if(p.slide || p.tackle || p.cool || p.stumble) return;
  const [ax,ay]=direction(input.move,input.stick);
  const gap=dist(p,b);
  const lead=slide ? .13 : .075;
  const dx=b.x-p.x+b.vx*lead,dy=b.y-p.y+b.vy*lead;
  const len=Math.hypot(dx,dy);
  if(slide && (ax||ay)) {p.fx=ax;p.fy=ay;}
  else if(len && gap<58) {p.fx=dx/len;p.fy=dy/len;}
  p.foot=(b.x-p.x)*p.fy-(b.y-p.y)*p.fx<0 ? -1 : 1;
  p.hit=false;
  p.feint=0;
  p.autoTackle=automatic;
  p.hard=hard;
  p.cool=slide ? 1.18 : hard ? .99 : .67;
  if(slide) {
    p.slide=SLIDE;
    p.launch=clamp(104+.42*(p.vx*p.fx+p.vy*p.fy),84,148);
  } else p.tackle=POKE;
}

function movePlayer(p,dx,dy,pace,dt,accel=receiveAccel) {
  const blend=1-Math.exp(-dt*(dx||dy?13:22));
  if(p.slide>0) {
    dx=p.fx; dy=p.fy;
    const t=SLIDE-p.slide;
    pace=(p.launch||104)*smooth(0,.09,t)*(1-smooth(.10,.57,t));
  } else if(p.tackle>.19) {
    dx=p.fx;dy=p.fy;
    pace=p.hit?0:(p.hard?105:62)*challengePose(p).reach;
  } else if(p.stumble>0) {
    pace*=1-.78*smooth(0,.34,p.stumble);
  }
  // Brake before a hard change of direction, especially at sprint speed.
  const speed=Math.hypot(p.vx,p.vy);
  if(speed>35 && !p.slide && !p.tackle) {
    const alignment=clamp((dx*p.vx+dy*p.vy)/speed,-1,1);
    pace*=1-.32*(1-alignment)*Math.min(speed/100,1);
  }
  let gain=blend;
  if(p.balance && !p.tackle && !p.slide) {
    const lean=Math.min(1,Math.hypot(p.balance.x,p.balance.y));
    // An off-centre runner has less traction to accelerate or cut.
    pace*=1-.31*lean;
    gain*=1-.45*lean;
  }
  if((p.run>0 || p.receiving) && !p.slide && !p.tackle && !p.feint) {
    // Limit acceleration, with more traction available when braking.
    const delta=Math.hypot(dx*pace-p.vx,dy*pace-p.vy);
    const acceleration=p.receiving || p.breakaway>0 ? (pace>speed?accel:420) : (pace>speed?61:93);
    gain=Math.min(gain,acceleration*dt/Math.max(.001,delta));
  }
  p.vx+=(dx*pace-p.vx)*gain;
  p.vy+=(dy*pace-p.vy)*gain;
  if(dx||dy) {
    const heading=Math.atan2(p.fy,p.fx);
    const angle=Math.atan2(p.fx*dy-p.fy*dx,p.fx*dx+p.fy*dy);
    const limit=dt*(23-7*Math.min(1,speed/110));
    const next=heading+clamp(angle,-limit,limit);
    p.fx=Math.cos(next);p.fy=Math.sin(next);
  }
  p.release=Math.max(0,(p.release||0)-dt);
  p.trap=Math.max(0,(p.trap||0)-dt);
  p.x=clamp(p.x+p.vx*dt,4,WIDTH-4);
  p.y=clamp(p.y+p.vy*dt,4,HEIGHT-4);
  p.cool=Math.max(0,p.cool-dt);
  if(p.skillRest) p.skillRest=Math.max(0,p.skillRest-dt);
  p.run=Math.max(0,p.run-dt);
  if(p.breakaway>0) p.breakaway=Math.max(0,p.breakaway-dt);
  p.slide=Math.max(0,p.slide-dt);
  p.kicking=Math.max(0,p.kicking-dt);
  if(!p.kicking && p.volley) delete p.volley;
  if(!p.kicking && p.turnKick) delete p.turnKick;
}

function chase(p,x,y,pace,dt,brakingRate=4) {
  const dx=x-p.x,dy=y-p.y;
  const d=Math.hypot(dx,dy);
  if(d<2) movePlayer(p,0,0,0,dt);
  else movePlayer(p,dx/d,dy/d,Math.min(pace,d*brakingRate),dt);
}

function collect(game,i) {
  const side=i&1;
  const b=game.b;
  if(b.holder>=0 && b.holder!==i) {
    const previous=game.p[b.holder];
    previous.touchAge=null;previous.feint=previous.fake=0;
  }
  if(b.last!==side) game.selected[1-side]=nearest(game,1-side,b);
  const receiver=game.p[i];
  receiver.trap=b.holder<0 ? .22 : 0;
  receiver.touchAge=null;
  delete receiver.pivot;
  receiver.softTouch=0;
  receiver.trapKind=null;
  receiver.prep=0;
  receiver.settle=receiver.recoverTouch=0;
  b.pending=null;b.directThrow=false;b.spill=false;
  b.vx=receiver.vx;b.vy=receiver.vy;
  b.holder=i;b.last=side;b.target=-1;
  b.z=0;b.vz=0;b.curl=0;
  game.selected[side]=i;
  receiver.run=receiver.breakaway=0;
  b.driven=false;b.aerial=false;b.cross=false;b.header=false;
  game.shield=.29;
  b.offside=-1;
  b.destination=null;
  b.buffer=null;
}

const dragRate=.36, airDrag=.24, turf=18;
const travel=(seconds,rate=dragRate)=>-Math.expm1(-rate*seconds)/rate;

// Integrate to the exact turf impact time so restitution is independent
// of the display frame rate. The match clock and field use scaled units.
function freeFlight(b,dt) {
  const airborne=b.z>0 || b.vz>0;
  const rate=airborne?airDrag:dragRate;
  const impact=airborne ? (b.vz+Math.sqrt(b.vz*b.vz+2*GRAVITY*b.z))/GRAVITY : Infinity;
  const step=Math.min(dt,impact);
  if(!airborne) {
    // Integrate dv/dt = -turf - dragRate*v only until the ball stops.
    const speed=Math.hypot(b.vx,b.vy);
    if(!speed) return;
    const stop=Math.log1p(speed*dragRate/turf)/dragRate;
    const t=Math.min(step,stop);
    const roll=travel(t);
    const distance=(speed*roll-turf*(t-roll)/dragRate)/speed;
    b.x+=b.vx*distance;b.y+=b.vy*distance;
    const ratio=t===stop?0:Math.max(0,1-(dragRate+turf/speed)*roll);
    b.vx*=ratio;b.vy*=ratio;
    return;
  }
  const distance=travel(step,rate), damping=Math.exp(-rate*step);
  b.x+=b.vx*distance;b.y+=b.vy*distance;
  b.vx*=damping;b.vy*=damping;
  b.z=Math.max(0,b.z+b.vz*step-GRAVITY*.5*step*step);
  b.vz-=GRAVITY*step;
  if(impact<=dt) {
    const fall=-b.vz;
    b.z=0;
    b.vz=fall>24?fall*(b.holder>=0?.22:clamp(.54-fall*.001,.29,.52)):0;
    const skid=clamp(1-fall*.0012,.72,.98);
    b.vx*=skid;b.vy*=skid;
    if(dt>step) freeFlight(b,dt-step);
  }
}

function defenderLine(game,side) {
  const defenders = squads[1-side].map(j=>localX(game,side,game.p[j].x));
  defenders.push(localX(game,side,game.gx[1-side]));
  defenders.sort((a,b)=>b-a);
  return Math.max(WIDTH/2,localX(game,side,game.b.x),defenders[1]);
}

const receiveAccel=285;
// Use the same acceleration and sustainable pace in the pass planner and chase.
const throughAccel=230;
const throughPace=p=>75+16*clamp(p.energy,0,1);
const sprintPace=p=>79+20*clamp(p.energy,0,1);
const runPace=p=>70+17*clamp(p.energy,0,1);
// A tap lasts about 165 ms on the 540 ms pass gauge. Fade into the
// charged targeting model so a small timing change won't skip a teammate.
function tapWeight(action,input) {
  if(input.driven || (action==='through' && input.combo)) return 0;
  return action==='pass' || action==='through' ? 1-smooth(.31,.46,input.power) : 0;
}

// Choose a point the runner can actually reach before the ball arrives.
function passRoute(game,side,p,mate,dir,action,input,line,axis) {
  const through = action==='through';
  const loft = action==='lob' || (through && input.combo);
  const power = input.power;
  const initial = dist(p,mate);
  if(through) {
    // Project the meeting point from the receiver, with room for a run.
    const [ax,ay]=axis||direction(input.aim,input.aimStick);
    const depth=localX(game,side,mate.x);
    const space=WIDTH-18-depth;
    const desired=Math.min(40+power*78+(loft?10:0),32+initial*.36);
    const fullLead=line-depth<desired ? clamp(line-depth+27,desired,desired+22) : desired;
    const shortLead=Math.min(fullLead,14+initial*.24+power*18,8+initial*.26);
    // Even a tap should send the runner beyond their starting position.
    // Leave the aerial arc and deliberate back passes at their original depth.
    const advance=!loft && (!axis || ax*dir>0);
    const extra=advance ? Math.min(26,initial*.13+power*9) : 0;
    const lead=fullLead+extra+(shortLead-fullLead)*tapWeight(action,input);
    const forward=clamp(lead,0,Math.max(0,space));
    const lateral=ay*.48+clamp(mate.vy/240,-.18,.18);
    let best=null, lowest=Infinity;
    for(const [scale,offset] of [[1,0],[1,-.38],[1,.38],[.68,0],[.68,-.38],[.68,.38]]) {
      const x=axis ? clamp(mate.x+ax*lead*scale,9,WIDTH-9) : mate.x+dir*forward*scale;
      const y=clamp(mate.y+(axis?ay*scale:lateral+offset)*lead,14,HEIGHT-14);
      const run=Math.hypot(x-mate.x,y-mate.y);
      const length=Math.hypot(x-p.x,y-p.y);
      // Allow for acceleration, then meet the runner in stride.
      const forwardSpeed=clamp((mate.vx*(x-mate.x)+mate.vy*(y-mate.y))/Math.max(1,run),-throughPace(mate),throughPace(mate));
      const pace=throughPace(mate);
      const peak=Math.min(pace,Math.sqrt(forwardSpeed**2+2*throughAccel*run));
      const accelerationTime=(peak-forwardSpeed)/throughAccel;
      const remaining=Math.max(0,run-(forwardSpeed+peak)*accelerationTime*.5);
      const turn=Math.abs(mate.vx*(y-mate.y)-mate.vy*(x-mate.x))/Math.max(1,run);
      const flight=Math.max(accelerationTime+remaining/pace+turn/650+.045,length/(loft?230:255),loft ? .86 : .23);
      const route={x,y,flight,loft,through:true};
      if(axis) return route;
      const cost=laneRisk(game,side,p,route)+Math.abs(offset)*.62+(1-scale)*.65;
      if(cost<lowest) {
        lowest=cost;
        best=route;
        if(cost===0) break;
      }
    }
    return best;
  }
  const driven=action==='pass' && input.driven;
  const timeScale=loft ? (input.driven ? .95 : 1.30) : 1;
  const pace=loft ? 218 : driven ? 300 : 210;
  const seconds=clamp(initial/(pace+power*(loft?110:65)),loft ? .58 : driven ? .13 : .18,2.25)*timeScale;
  const predicted = Math.min(.6,seconds*.63);
  const runX=(mate.run>0 ? dir*(mate.breakaway>0?sprintPace(mate):runPace(mate)) : mate.vx)*predicted;
  const runY=mate.vy*predicted;
  const scale = Math.min(1,Math.max(0,(seconds-.09)*91)/Math.max(1,Math.hypot(runX,runY)));
  // Ordinary lofts invite the receiver toward the ball. Preserve explicit
  // runs, but don't extrapolate an idle formation adjustment for half a second.
  const approach=loft && !(mate.run>0);
  const inertia=approach?Math.min(.12,predicted)*smooth(12,65,Math.hypot(mate.vx,mate.vy)):0;
  const meet=approach?Math.min(30,initial*.20,seconds*33)*(input.driven ? .78 : 1):0;
  const x=clamp(mate.x+(approach?mate.vx*inertia:runX*scale)+(p.x-mate.x)*meet/(initial||1),9,WIDTH-9);
  const y=clamp(mate.y+(approach?mate.vy*inertia:runY*scale)+(p.y-mate.y)*meet/(initial||1),9,HEIGHT-9);
  const length = Math.hypot(x-p.x,y-p.y);
  const rate=loft?airDrag:dragRate;
  const cap=loft ? (input.driven?385:315) : driven?395:335;
  let flight=Math.max(seconds,-Math.log(Math.max(.08,1-rate*length/cap))/rate);
  if(!loft) {
    // A short tap is weighted to the feet. Charging through the ball removes
    // the automatic speed reduction that would otherwise protect a close target.
    const origin=game.p[game.b.holder]===p?game.b:p;
    const weight=1-smooth(52,100,initial);
    const firm=driven ? 205+power*50+90*smooth(.4,.9,power) : 75+power*205;
    flight+=weight*(Math.max(.032,Math.hypot(x-origin.x,y-origin.y)/firm)-flight);
  }
  // A loft to a teammate arrives above the turf. A lead pass into space
  // still lands out in front of the runner.
  if(loft && !through) {
    // Keep the chosen trap height while moving the meeting point closer.
    const span=approach?initial:length;
    const arrival=input.driven ? 1.6+2*smooth(90,240,span)
      : 3+5*smooth(55,125,span)+5*smooth(135,215,span);
    return {x,y,flight,loft,arrival};
  }
  return {x,y,flight,loft};
}

// Invert the same rolling resistance used by freeFlight. A weak kick
// still cannot exceed its speed cap, even with a distant target selected.
function passSpeed(length,flight,loft,input,through) {
  const roll=travel(flight,loft?airDrag:dragRate);
  const cap=loft?(input.driven?385:315):(input.driven?215:through?230:145)+input.power*150;
  const loss=loft?0:turf*(flight-roll)/dragRate;
  return Math.min(cap,(length+loss)/roll);
}

// Project the actual kick, including speed caps, rolling friction and bounces.
// A short ball needs the receiver to come back instead of waiting at the marker.
function receivePass(p,b,dt) {
  const through=b.destination.through;
  const pace=through?throughPace(p):runPace(p);
  const left=Math.max(0,b.flight-b.elapsed);
  const volley=volleyOrder(b.buffer) && lowDelivery(b);
  if(b.destination.arrival && left>0 && (!b.buffer || volley)) {
    const {x,y}=b.destination;
    const gap=Math.hypot(p.x-x,p.y-y);
    // Start on release and pace the approach to meet the descending ball.
    // Shorten the last stride rather than waiting flat-footed at the marker.
    if(gap<.6) movePlayer(p,0,0,0,dt);
    else {
      const speed=Math.min(pace,gap*9,Math.max(26,gap/Math.max(.08,left-.12)));
      movePlayer(p,(x-p.x)/gap,(y-p.y)/gap,speed,dt);
    }
    if(!volley && left<.24 && gap<14) {
      const height=b.destination.arrival;
      p.prep=smooth(.24,.035,left)*(height>=10.5?1:height>=4.5?-1:0);
      p.trapFoot=Math.sign((b.x-p.x)*p.fy-(b.y-p.y)*p.fx)||p.touchFoot||1;
    }
    // Square the shoulders to the pass before cushioning it.
    if(!volley && left<.32 && gap<13) {
      const angle=Math.atan2(p.fy,p.fx);
      const delta=Math.atan2(p.fy*b.vx-p.fx*b.vy,-p.fx*b.vx-p.fy*b.vy);
      const facing=angle+clamp(delta,-14*dt,14*dt);
      p.fx=Math.cos(facing);p.fy=Math.sin(facing);
    }
    return;
  }
  const point={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz};
  // Cut diagonally onto a through ball before the planned end of its roll.
  // Keep most of the lead on short taps and let lofts clear the defence.
  const meetEarly=through && !b.aerial ? Math.min(.16,b.flight*.18,
    Math.min(29,b.flight*35)/Math.max(1,Math.hypot(b.vx,b.vy))) : 0;
  let time=Math.max(.045,left-(through?meetEarly:b.aerial?0:.12));
  freeFlight(point,time);
  // If the pass falls short, meet it on its path. Keep tracking a missed touch.
  while(time<2.6 && (point.z>8 || dist(p,point)>pace*time+3)) {
    freeFlight(point,.045);
    time+=.045;
  }
  // When the ball is catching a runner from behind, carry the final stride
  // past the marker instead of braking or reversing a step before contact.
  const speedNow=Math.hypot(p.vx,p.vy);
  if(through && left<.14 && speedNow>52 && b.z<8) {
    const along=((b.x-p.x)*p.vx+(b.y-p.y)*p.vy)/speedNow;
    const closing=(b.vx*p.vx+b.vy*p.vy)/speedNow-speedNow;
    const across=Math.abs((b.x-p.x)*p.vy-(b.y-p.y)*p.vx)/speedNow;
    if(along<0 && across<5 && closing>0 && -along<reachBall+closing*.2)
      return movePlayer(p,p.vx/speedNow,p.vy/speedNow,speedNow,dt);
  }
  if(meetEarly && left<.38) {
    // Extend the stride only if the ball can overtake the runner.
    const speed=Math.hypot(b.vx,b.vy)||1;
    const stride=14*smooth(.98,1.4,speed/pace)*smooth(.38,.18,left)*smooth(21,10,dist(p,point));
    point.x+=b.vx/speed*stride;
    point.y+=b.vy/speed*stride;
  }
  const dx=point.x-p.x,dy=point.y-p.y;
  const gap=Math.hypot(dx,dy);
  if(gap<.6) return movePlayer(p,0,0,0,dt);
  // Brake into a normal first touch. Sprint through a lead pass in stride.
  const leadTime=meetEarly ? .16-.085*smooth(.23,.45,b.elapsed) : .16;
  const speed=through ? Math.min(pace,gap/Math.max(.055,time-leadTime))
    : Math.min(pace,gap*9,Math.sqrt(660*gap));
  movePlayer(p,dx/gap,dy/gap,speed,dt,through?throughAccel:receiveAccel);
}

function laneRisk(game,side,p,route) {
  const origin=game.p[game.b.holder]===p?game.b:p;
  const dx=route.x-origin.x,dy=route.y-origin.y;
  const squared=dx*dx+dy*dy||1;
  const rate=route.loft?airDrag:dragRate;
  const roll=travel(route.flight,rate);
  let risk=0;
  for(const index of squads[1-side]) {
    const defender=game.p[index];
    const x=defender.x-origin.x,y=defender.y-origin.y;
    const fraction=clamp((x*dx+y*dy)/squared,0,1);
    // Predict how far the defender moves before the ball crosses their lane.
    const time=-Math.log1p(-rate*roll*fraction)/rate;
    const lead=Math.min(.55,time);
    const px=x+defender.vx*lead,py=y+defender.vy*lead;
    const along=clamp((px*dx+py*dy)/squared,0,1);
    if(route.loft){
      const t=-Math.log1p(-rate*roll*along)/rate;
      if(GRAVITY*.5*t*(route.flight-t)+(route.arrival||0)*t/route.flight>12)continue;
    }
    const clearance=Math.hypot(px-dx*along,py-dy*along);
    risk=Math.max(risk,clamp((30-clearance)/23,0,1));
  }
  return risk;
}

export function onWing(p,side,game) {
  return localX(game,side,p.x)>=WIDTH*2/3 && Math.abs(p.y-mid)>152;
}

// Find a reachable meeting point, not simply the closest player to the winger.
function crossPlan(game,i,input,dx,dy) {
  const p=game.p[i],side=i&1;
  const wing=Math.sign(p.y-mid);
  const line=defenderLine(game,side);
  const lane=clamp(input.power+.15*(-wing*dy)-.08*attack(game,side)*dx,0,1);
  const goalY=mid+wing*(1-2*lane)*85;
  const goalX=localX(game,side,WIDTH-95+35*attack(game,side)*dx);
  let best=null,highest=-Infinity;
  for(const j of squads[side]) {
    if(j===i) continue;
    const mate=game.p[j];
    const depth=localX(game,side,mate.x);
    if(depth<WIDTH-275 || Math.abs(mate.y-mid)>205) continue;
    const run=dist(mate,{x:goalX,y:goalY})||1;
    const flight=clamp(dist(p,mate)/247+.26,1.02,1.79)*(input.driven ? .79 : 1);
    const fraction=Math.min(1,(flight-.23)*86/run);
    const x=mate.x+(goalX-mate.x)*fraction;
    const y=mate.y+(goalY-mate.y)*fraction;
    if(localX(game,side,x)<WIDTH-165||Math.abs(y-mid)>165) continue;
    const offside=!game.setPiece&&depth>line+2;
    const space=dist(game.p[nearest(game,1-side,{x,y})],{x,y});
    const score=-run*.012+Math.min(space,55)*.021+(mate.role==='ST'?.32:0)
      -(offside?4:0)+(input.preferred===j?.32:0);
    if(score<=highest) continue;
    highest=score;
    const zone=(y-mid)*wing;
    best={x,y,flight,target:j,loft:true,cross:true,offside,risk:clamp(1-space/32,0,1),
      lane:zone>27?'가까운 쪽':zone< -27?'먼 쪽':'중앙'};
  }
  return best;
}

export function aerialChance(game,side) {
  const b=game.b;
  return b.aerial && b.holder<0 && b.target===game.selected[side] && b.last===side;
}

// Detect foot-height deliveries independently of the 19.5 dm header plane.
// A high cross stays a header until the ball drops below head height.
function lowDelivery(b) {
  if(b.destination?.arrival && b.destination.arrival<10.5) return true;
  if(b.z>=13 || aerialPoint(b)) return false;
  return b.z>1.3 || b.vz>17;
}

export function volleyChance(game,side) {
  const b=game.b,i=game.selected[side];
  if(b.last!==side || game.setPiece || b.hold) return false;
  if(b.holder===i) return b.z>1.3 && b.vz<0;
  return b.target===i && lowDelivery(b);
}

function volleyOrder(order) {
  return order?.action==='kick' && order.shot!=='fake';
}

function tryVolley(game,i,order) {
  const {b,p:players}=game,p=players[i];
  if(!volleyOrder(order) || b.vz>=0 || b.z<1.3 || b.z>10.5 ||
    p.slide || p.jump || p.stumble || p.tackle || dist(p,b)>reachBall) return false;
  const height=b.z;
  const quality=clamp(1-Math.abs(height-6)*.045-.12*smooth(45,95,-b.vz),.55,1);
  const foot=Math.sign((b.x-p.x)*p.fy-(b.y-p.y)*p.fx)||p.trapFoot||1;
  kick(game,i,'kick',order,{height,quality});
  p.volley=foot*height;
  p.trap=p.prep=p.settle=p.softTouch=0;
  p.trapKind=null;
  game.selected[i&1]=i;
  return true;
}

// Predict the descending crossing of head height using the air drag model.
export function aerialPoint(b) {
  if(!b.aerial || b.target<0 || b.holder>=0) return null;
  const disc=b.vz*b.vz+2*GRAVITY*(b.z-19.5);
  if(disc<0) return null;
  const time=(b.vz+Math.sqrt(disc))/GRAVITY;
  if(time<-.08) return null;
  const roll=travel(Math.max(0,time),airDrag);
  return {x:b.x+b.vx*roll,y:b.y+b.vy*roll,time};
}

// Intercept a high pass at head height. For lower lofts and clearances
// use the first bounce instead. Leave shots on goal to the keeper.
function dropPoint(b) {
  if(b.holder>=0 || b.hold || (!b.aerial && (b.target>=0 || b.flight>0))) return null;
  if(b.destination?.arrival && !b.buffer && b.elapsed<b.flight)
    return {x:b.destination.x,y:b.destination.y,time:b.flight-b.elapsed};
  const head=aerialPoint(b);
  if(head) return head;
  if(!b.aerial && b.z<9 && b.vz<43) return null;
  const time=(b.vz+Math.sqrt(b.vz*b.vz+2*GRAVITY*b.z))/GRAVITY;
  if(time<.04) return null;
  const roll=travel(time,airDrag);
  return {x:b.x+b.vx*roll,y:b.y+b.vy*roll,time};
}

function selectDrop(game) {
  const b=game.b,point=dropPoint(b);
  if(!point || point.time<0 || point.x<0 || point.x>WIDTH || point.y<0 || point.y>HEIGHT) return;
  for(const side of [0,1]) {
    if(game.left>(game.switchUntil?.[side]??Infinity)) continue;
    const attacking=side===b.last && b.target>=0;
    if(attacking) {
      // Keep a planned run or queued header intact. Only replace a stranded
      // receiver with a teammate who was onside at the instant of the pass.
      game.selected[side]=b.target;
      if(b.buffer || b.offside===b.target || b.destination?.through) continue;
      const p=game.p[b.target];
      if(!p.slide && !p.stumble && dist(p,point)<Math.min(40,12+point.time*sprintPace(p))) continue;
    }
    const current=game.selected[side];
    let best=-1,cost=Infinity;
    for(const i of squads[side]) {
      const p=game.p[i];
      if(p.slide || p.tackle || p.stumble || p.recoverTouch>0) continue;
      if(attacking && (i===b.destination?.passer || b.airOffside?.includes(i))) continue;
      const gap=dist(p,point);
      const closing=((point.x-p.x)*p.vx+(point.y-p.y)*p.vy)/(gap||1);
      const score=gap-closing*Math.min(.09,point.time)
        -(i===current && p.contesting?8:0)-(i===b.challenger?22:0);
      if(score<cost){best=i;cost=score;}
    }
    if(best<0 || (!attacking && best===game.support?.[side])) continue;
    if(attacking) {
      const p=game.p[best];
      const original=game.p[b.target];
      const reachable=!original.slide && !original.stumble &&
        dist(original,point)<12+point.time*sprintPace(original);
      if(dist(p,point)>(reachable?18:8+point.time*sprintPace(p))) continue;
      b.target=best;
    }
    game.selected[side]=best;
  }
}

function jumpForBall(p,point) {
  if(p.jump || p.slide || p.tackle || p.stumble || point.time>.27 || point.time<.035) return;
  if(dist(p,point)>7+point.time*90) return;
  p.jump=.55;
  p.energy=Math.max(0,p.energy-.022);
}

function headScore(game,i,b) {
  const p=game.p[i];
  if(p.slide || p.stumble || p.tackle) return -Infinity;
  const rise=Math.sin(Math.PI*(p.jump||0)/.55);
  const height=playerHeight(i)-1.1+rise*(3.2+1.4*p.energy);
  const gap=dist(p,b);
  const clearing=(i&1)!==b.last && p.jump>0 && (p.contesting || b.challenger===i);
  const attacking=b.cross && b.target===i && b.buffer?.i===i && p.jump>0;
  const controlled=clearing && game.selected[i&1]===i && !((i&1)===1 && game.botLevel);
  const reach=clearing ? ((b.cross ? .82:.4)+(controlled ? .68:0))*rise : attacking ? .18*rise : 0;
  if(gap>5.9+reach || b.z>height+1.2+reach || b.z<height-6.5) return -Infinity;
  const alignment=((b.x-p.x)*p.fx+(b.y-p.y)*p.fy)/(gap||1);
  const requested=b.challenger===i;
  const advantage=b.cross ? (requested?2.3:1.02) : (requested?1.35:.7);
  const clearance=clearing ? rise*(advantage+(controlled ? 1.15:0)) : 0;
  return 6-gap+clearance+(attacking ? .19*rise : 0)+.7*alignment+rise*1.65+p.energy*.65-.52*Math.abs(b.z-height)
    -1.5*Math.hypot(p.balance?.x||0,p.balance?.y||0);
}

function aerialContact(game) {
  const b=game.b;
  if(!b.aerial || b.target<0 || b.vz>=0 || b.z>22.8 || b.z<13) return false;
  const i=b.target,side=i&1,receiver=game.p[i];
  const order=b.buffer;
  const ready=order?.i===i && !(volleyOrder(order) && lowDelivery(b)) && ['kick','pass'].includes(order.action) && order.shot!=='fake';
  let defender=nearest(game,1-side,b),defenceScore=-Infinity;
  for(const j of squads[1-side]){
    const score=headScore(game,j,b);
    if(score>defenceScore){defender=j;defenceScore=score;}
  }
  const marker=game.p[defender],duel=dist(marker,b);
  const knockDown=b.cross && !order && duel<10 && receiver.jump>0;
  const attackScore=ready || knockDown ? headScore(game,i,b) : -Infinity;
  if(!Number.isFinite(Math.max(attackScore,defenceScore))) return false;
  const contested=Number.isFinite(Math.min(attackScore,defenceScore));
  if(contested) {
    const dx=receiver.x-marker.x,dy=receiver.y-marker.y;
    const gap=Math.hypot(dx,dy)||1;
    const won=attackScore>=defenceScore;
    shiftWeight(receiver,dx/gap,dy/gap,won?2:5);
    shiftWeight(marker,-dx/gap,-dy/gap,won?5:2);
  }
  if(defenceScore>attackScore) {
    const wing=Math.sign(b.y-mid)||Math.sign(b.vy)||1;
    const strength=clamp(.78+defenceScore*.045-(contested?(b.cross ? .07:.13):0),.58,1);
    Object.assign(b,{directThrow:false,vx:-attack(game,side)*180*strength,
      vy:wing*94*strength,vz:32+12*strength,aerial:false,target:-1,
      destination:null,buffer:null,last:1-side,loose:.17,offside:-1,
      header:true,cross:false,driven:false,elapsed:0,flight:0,spill:false});
    marker.heading=.24;
    game.selected[1-side]=defender;
    return true;
  }
  if(b.offside===i) {
    restart(game,1-side,b.x,b.y,'오프사이드');
    return true;
  }
  receiver.heading=.24;
  if(knockDown) {
    // Without a queued command, cushion a contested cross into nearby space.
    Object.assign(b,{vx:-attack(game,side)*37,vy:b.vy*.19,vz:-29,header:true,
      aerial:false,cross:false,driven:false,offside:-1,target:-1,destination:null,
      loose:.12,spill:true,elapsed:0,flight:0});
    return true;
  }
  const cross=b.cross;
  const height=b.z;
  const timing=clamp(1-Math.abs(height-19.5)/11,.35,1);
  const pressure=clamp(1-duel/23,0,1);
  kick(game,i,order.action,{...order,shot:'',finesse:false,combo:false,driven:false});
  receiver.jump=receiver.jump||.27;
  receiver.kicking=0;
  b.z=height;
  b.aerial=false;
  b.header=true;
  b.curl=0;
  const strike=order.action==='kick' ? (cross ? .77 : .72)*.985 : .79;
  const speedFactor=strike*(.85+.15*timing-.13*pressure);
  b.vx*=speedFactor;b.vy*=speedFactor;
  b.vz=order.action==='kick'? -10-order.power*16 : 8;
  return true;
}

// Aim at the player's current position, not the end of a hypothetical pass.
const runCone=Math.cos(35*Math.PI/180);
function runPlan(game,i,input) {
  const side=i&1,dir=attack(game,side),p=game.p[i];
  const [dx,dy]=direction(input.aim||input.move,input.aimStick||input.stick);
  const aimed=!!(dx||dy);
  const limit=Math.min(1010,defenderLine(game,side)-4);
  let best=null,highest=-Infinity,bestAim=-Infinity;
  for(const j of squads[side]) {
    const q=game.p[j];
    if(j===i || q.slide || q.stumble || q.tackle || q.jump || q.recoverTouch>0) continue;
    const gap=dist(p,q);
    if(gap<1) continue;
    const forward=(q.x-p.x)*dir;
    const dot=aimed?((q.x-p.x)*dx+(q.y-p.y)*dy)/gap:forward/gap;
    if(aimed && dot<runCone) continue;
    const room=limit-localX(game,side,q.x);
    if(room<3) continue;
    const lane=clamp(q.y+(q.y>mid?-42:42),35,HEIGHT-35);
    const length=Math.min(100,room);
    const x=q.x+dir*length,y=q.y+(lane-q.y)*length/room;
    const space=dist(game.p[nearest(game,1-side,{x,y})],{x,y});
    // Prefer a fresh runner on repeated commands. Within each group only
    // equal bearings use space, distance and the previous preview as ties.
    const alignment=aimed ? Math.round(dot*1e8)/1e8-(q.run>0?2:0) : 0;
    const score=(aimed?0:dot-1)-Math.abs(gap-145)*.0035+Math.min(space,50)*.012
      +Math.min(room,80)*.009+clamp(forward/180,-1,1)*.45
      -(q.run>0?2.6:0)+(input.preferred===j ? .18 : 0);
    if(alignment>bestAim || (alignment===bestAim && score>highest)) {
      bestAim=alignment;
      highest=score;
      best={target:j,x,y,lane,through:true,flight:length/100};
    }
  }
  return best||{target:-1};
}

// Preview and match simulation share the same aim, range and interception model.
export function targetPlan(game,i,action,input) {
  if(action==='run') return runPlan(game,i,input);
  const side=i&1,dir=attack(game,side),p=game.p[i];
  let [dx,dy]=direction(input.aim,input.aimStick);
  if(game.setPiece==='스로인') {
    const b=game.b,inward=b.y<mid?1:-1;
    const range=72+input.power*180;
    let best,highest=-Infinity;
    for(const j of squads[side]) {
      if(j===i) continue;
      const mate=game.p[j],gap=dist(mate,b)||1;
      const alignment=((mate.x-b.x)*dx+(mate.y-b.y)*(dy||(!dx?inward:0)))/gap;
      const score=alignment*3-Math.abs(gap-range)*.026+(input.preferred===j?.35:0);
      if(score<=highest) continue;
      highest=score;
      const scale=Math.min(1,range*1.25/gap);
      const x=clamp(b.x+(mate.x-b.x)*scale,6,WIDTH-6);
      const y=clamp(b.y+(mate.y-b.y)*scale,18,HEIGHT-18);
      best={target:j,x,y,flight:.55+Math.hypot(x-b.x,y-b.y)/310,loft:true};
    }
    return best;
  }
  if(action==='kick') {
    if (Math.abs(dy)<.16) dy=0;
    const range=WIDTH-localX(game,side,p.x);
    const offset=dy ? Math.sign(dy) : Math.sign(mid-game.g[1-side]) || (p.y>mid?-1:1);
    const crossGoal=Math.abs(p.y-mid);
    const distance=Math.hypot(range,crossGoal);
    const longCurl=input.finesse && !input.shot ? smooth(180,270,distance) : 0;
    const placement=(dy ? (dx ? 29 : 33) : 17)-1.35*longCurl;
    const overhit=Math.max(0,input.power-.88)*clamp(distance*.62,20,140);
    const y=mid+offset*(placement+overhit);
    const pace=input.shot==='chip'?145:input.shot==='power'?286:input.finesse?177:202;
    const speed=(pace+input.power*(input.shot==='chip'?83:input.shot==='power'?116:148))*(1-.035*longCurl);
    const rate=input.power>.12||input.shot==='chip'?airDrag:dragRate;
    const path=game.b.holder===i ? Math.hypot(localX(game,side,game.b.x)-WIDTH,y-game.b.y)
      : Math.hypot(range,y-p.y)-5;
    const flight=-Math.log(Math.max(.1,1-rate*Math.max(1,path)/speed))/rate;
    const bend=input.finesse ? offset*Math.min(38,flight*30)*(1-.08*longCurl) : 0;
    const chip=input.shot==='chip';
    // Solve the vertical flight equation for height at the goal line.
    const rise=clamp((input.power-.12)/.88,0,1);
    const height=34*rise**1.45;
    const loftSpeed=GRAVITY*.5*flight+height/Math.max(.18,flight);
    const lift=chip ? Math.min(118,GRAVITY*.5*flight+14/Math.max(.24,flight))
      : Math.min(42+135*input.power,loftSpeed*clamp(rise/.31,0,1));
    return {target:-1,x:localX(game,side,WIDTH),y,flight,bend,speed,lift,longCurl};
  }
  if(action==='lob' && game.setPiece!=='스로인' && onWing(p,side,game)) {
    const cross=crossPlan(game,i,input,dx,dy);
    if(cross) return cross;
  }
  const aimed=!!(dx||dy);
  if(!aimed) {dx=game.setPiece==='킥오프'?-dir:p.fx;dy=p.fy;}
  const long=action==='lob';
  const through=action==='through';
  const origin=game.b.holder===i?game.b:p;
  const tap=game.setPiece?0:tapWeight(action,input);
  const range=long ? 190+input.power*390
    : (through?24:18)+input.power*(230+90*input.power);
  const line=defenderLine(game,side);
  // Compare teammates in one pass. A small stick adjustment or a change in
  // charge must not exclude a player before we know their distance and run.
  let best,preferred,highest=-Infinity;
  for(const j of squads[side]) {
    if(j===i) continue;
    const mate=game.p[j];
    const gap=dist(p,mate)||1;
    const ux=(mate.x-p.x)/gap,uy=(mate.y-p.y)/gap;
    const alignment=ux*dx+uy*dy;
    if(!long && aimed && !game.setPiece && alignment<=0) continue;
    if(!long && (mate.slide || mate.stumble>.22 || mate.recoverTouch>0)) continue;

    // Lead from the teammate's position. A moving runner contributes their
    // own direction, while a stationary player can still receive a back pass.
    let axis=null;
    if(through && (aimed || tap>0)) {
      const steer=aimed ? .95-.32*tap : 0;
      const vx=mate.run>0 ? dir*throughPace(mate) : mate.vx;
      const vy=mate.vy;
      const carry=.32/Math.max(80,Math.hypot(vx,vy));
      // The stick picks the teammate. A square pass should split the defence
      // ahead of that player, not send them farther toward the touchline.
      const back=ux*dir<0 && (!aimed || dx*dir<-.2);
      const forward=!input.combo && !back;
      const x=forward ? dir+vx*carry : ux*(1-steer)+dx*steer+vx*carry;
      const y=forward ? (aimed?dy:uy)*.24+vy*carry : uy*(1-steer)+dy*steer+vy*carry;
      const length=Math.hypot(x,y)||1;
      axis=[x/length,y/length];
    }
    const route=passRoute(game,side,p,mate,dir,action,input,line,axis);
    const length=dist(origin,route)||1;
    const path=((route.x-origin.x)*dx+(route.y-origin.y)*dy)/length;
    const aim=long ? .78*alignment+.22*path : alignment;
    if(long && aimed && !game.setPiece && (aim<.5 || path<.35)) continue;
    const offside=(!game.setPiece || game.setPiece==='프리킥') && localX(game,side,mate.x)>line+2;
    const risk=laneRisk(game,side,p,route);
    const angle=Math.acos(clamp(aim,-1,1));
    let score;
    if(long) {
      const angleCost=aimed ? angle*(input.aimStick?5.2:4) : (1-aim)*1.9;
      score=(mate.run>0?.18:0)-angleCost-Math.abs(gap-range)*.011-risk*2.35
        -(offside?5:0)-(gap<20?2:0)-(mate.slide||mate.stumble>.22?4:0);
    } else {
      // Range is measured to the player, not the extra ground a through
      // ball travels. Stronger passes trade proximity for the requested range.
      const track=Math.acos(clamp(path,-1,1));
      const error=angle*.8+track*.2;
      const aimCost=aimed ? error*6.8+Math.max(0,angle-.65)*9 : (1-alignment)*1.9;
      const runBonus=mate.run>0 && dir*ux>0 ? (through?.35:.18) : 0;
      const charged=runBonus-aimCost-Math.abs(gap-range)*.019-risk*1.8-(gap<20?1:0);
      const tapAim=aimed ? angle*3.7+Math.max(0,angle-.5)*17 : (1-alignment)*.32;
      const short=-gap*.038-tapAim-risk*1.15-(gap<12?2:0);
      score=charged+(short-charged)*tap-(offside?7:0);
    }
    const candidate={...route,target:j,offside,risk};
    if(j===input.preferred && !offside) preferred={candidate,score};
    if(score>highest) {
      best=candidate;
      highest=score;
    }
  }
  if(!best){
    // No teammate in the aimed sector. Play into space along the input vector.
    const loft=long||!!(through&&input.combo);
    const flight=Math.max(loft?.86:.23,range/(loft?230:210));
    const route={x:origin.x+dx*range,y:origin.y+dy*range,flight,loft,target:-1,free:true};
    return {...route,risk:laneRisk(game,side,p,route)};
  }
  if(preferred && preferred.candidate.risk<=best.risk+.12) {
    // Stabilize small aiming jitters without pinning a short preview as
    // the gauge moves into a different teammate's range.
    const separation=Math.abs(dist(p,game.p[preferred.candidate.target])-dist(p,game.p[best.target]));
    const margin=long ? .28 : .28-.20*smooth(20,90,separation);
    if(highest-preferred.score<margin) return preferred.candidate;
  }
  return best;
}

// A fast pivot carries the planted foot and shoulders past the strike.
// Keep the error signed and deterministic for online prediction and replay.
function turnStrike(p,dx,dy,shot) {
  const speed=Math.hypot(p.vx,p.vy);
  const running=smooth(10,90,speed);
  const facing=p.fx*dx+p.fy*dy;
  const momentum=(p.vx*dx+p.vy*dy)/(speed||1);
  const twist=smooth(.18+.4*running,-.94,facing);
  const against=running*smooth(.5,-.95,momentum);
  const recent=smooth(.23,1,Math.abs(p.pivot||0));
  const load=clamp(Math.max(twist,against,recent)*(.68+.32*running)
    *(1+.15*(1-p.energy)),0,1);
  if(load<.01) return {dx,dy,force:1};
  const cross=p.fx*dy-p.fy*dx;
  const side=Math.sign(Math.abs(cross)>.06?cross:p.pivot||p.vx*dy-p.vy*dx)||p.touchFoot||1;
  const error=side*load*(shot ? .083 : .067);
  const cos=Math.cos(error),sin=Math.sin(error);
  p.turnKick=side*load;
  shiftWeight(p,-dy*side,dx*side,load*10);
  return {dx:dx*cos-dy*sin,dy:dy*cos+dx*sin,force:1-load*(shot ? .16 : .19)};
}

function kick(game,i,action,input,volley=null) {
  const b=game.b,p=game.p[i],side=i&1;
  if(action==='kick' && input.shot==='fake') {
    if(game.setPiece || p.fake>0) return;
    p.fake=.46;
    const [cutX,cutY]=direction(input.aim,input.aimStick);
    p.cutX=cutX;p.cutY=cutY;
    p.feint=0;
    p.kicking=0;
    p.fx=attack(game,side);
    p.fy=0;
    // A nearby keeper makes a small initial commitment before recovering.
    const keeperSide=1-side;
    if(Math.abs(game.gx[keeperSide]-p.x)<175 && Math.abs(p.y-mid)<100) {
      game.dive[keeperSide]=p.y<mid?.52:-.52;
    }
    return;
  }
  p.fake=0;p.feint=0;
  const throwing=game.setPiece==='스로인';
  if(throwing) action='lob';
  const plan=targetPlan(game,i,action,input);
  const {x,y,flight,target}=plan;
  // Strike from the actual contact point, including first-time passes.
  const length=Math.max(1,Math.hypot(x-b.x,y-b.y));
  const dx=(x-b.x)/length,dy=(y-b.y)/length;
  delete p.turnKick;
  delete p.volley;
  const strike=game.setPiece || p.heading>0 ? {dx,dy,force:1} : turnStrike(p,dx,dy,action==='kick');
  const speed=(plan.speed ?? passSpeed(length,flight,plan.loft,input,plan.through))*strike.force;
  p.fx=dx;p.fy=dy;
  delete p.pivot;
  p.touchAge=null;b.pending=null;
  p.kicking=throwing?0:.31;p.trap=0;
  p.throwing=false;
  p.release=throwing?.34:0;
  game.shield=0;
  if(game.wall && action==='kick') {
    game.block={ids:game.wall.ids,side};
    if(plan.lift>23) for(const j of game.block.ids) game.p[j].jump=.55;
  }
  game.wall=null;
  game.setPiece='';
  b.holder=-1;b.last=side;b.loose=Math.min(.105,flight*.47);
  // Keep the selected receiver, but allow the actual ball to miss the aim.
  b.vx=strike.dx*speed;b.vy=strike.dy*speed;
  b.challenger=-1;
  b.aerial=!!plan.loft && flight>.65;
  if(b.aerial && !throwing) {
    const line=defenderLine(game,side);
    b.airOffside=squads[side].filter(j=>localX(game,side,game.p[j].x)>line+2);
  } else delete b.airOffside;
  b.cross=!!plan.cross;
  b.header=false;
  b.z=0;b.vz=plan.loft?GRAVITY*.5*flight+(plan.cross?19.5:plan.arrival||0)/flight:0;
  b.directThrow=throwing;
  if(throwing) {
    b.z=playerHeight(i)+1;
    b.vz=GRAVITY*.5*flight-b.z/flight;
  }
  b.curl=plan.bend||0;
  b.longCurl=plan.longCurl||0;
  b.elapsed=0;b.flight=flight;
  if(plan.through && !plan.loft) {
    // The power cap can delay a long ground pass. Time the run against the
    // actual rolling ball so the runner does not turn back at the old marker.
    const distance=t=>speed*travel(t)-turf*(t-travel(t))/dragRate;
    if(distance(flight)<length-.01) {
      let lo=flight,hi=Math.min(flight+1.5,Math.log1p(speed*dragRate/turf)/dragRate);
      for(let n=0;n<10;n++) {
        const mid=(lo+hi)/2;
        if(distance(mid)<length) lo=mid;
        else hi=mid;
      }
      b.flight=Math.max(flight,hi);
    }
  }
  b.target=target;
  b.destination={x,y,through:!!plan.through,passer:i};
  if(plan.arrival) b.destination.arrival=plan.arrival;
  if(plan.loft && strike.force<1) {
    const roll=travel(flight,airDrag);
    b.destination.x=b.x+b.vx*roll;
    b.destination.y=b.y+b.vy*roll;
  }
  if(target>=0 && action==='pass' && !plan.loft) {
    const mate=game.p[target];
    // Remember which way the receiver was facing before automatic tracking.
    b.destination.back=clamp((mate.fx*p.fx+mate.fy*p.fy+1)*.5,0,1);
  }
  b.offside=plan.offside ? target : -1;
  b.buffer=null;
  b.driven=(action==='pass'||action==='lob') && !!input.driven;
  if(action==='kick') {
    game.shots[side]++;
    b.destination.shotRange=Math.hypot(WIDTH-localX(game,side,b.x),b.y-mid);
    b.vz=plan.lift*strike.force;
    if(volley) {
      // Preserve the airborne contact point. A clean instep strike redirects
      // the falling ball towards the chosen height at the goal plane.
      const pace=.8+.24*volley.quality;
      b.vx*=pace;b.vy*=pace;
      b.z=volley.height;
      const time=-Math.log(Math.max(.1,1-airDrag*length/(speed*pace)))/airDrag;
      const goalHeight=input.shot==='chip'?15:3+29*input.power**1.65;
      b.flight=time;
      b.vz=clamp(GRAVITY*.5*time+(goalHeight-b.z)/Math.max(.17,time),-32,90);
    }
  } else {
    if(input.combo && action==='pass') {
      p.run=p.breakaway=2.5;
      p.lane=clamp(p.y+(y>p.y?-32:32),38,HEIGHT-38);
    }
    if(target>=0) game.selected[side]=target;
    game.passes[side]++;
    if(b.aerial) selectDrop(game);
  }
}

// Manual switches use the current ball position, independently of movement.
export function defensiveTarget(game,side,move=0) {
  const current=game.selected[side],ball=game.b;
  const supporting=(move&KEY.support) && ball.last!==side;
  // Only a manual takeover frees the assigned helper for a new selection.
  const assigned=game.support?.[side]??-1;
  if(supporting && assigned>=0 && assigned!==current) return assigned;
  const depth=localX(game,side,ball.x);
  let cover=-1,closest=Infinity,other=-1,backup=Infinity;
  for(const i of squads[side]) {
    const p=game.p[i];
    if(i===current || p.slide>0 || p.stumble>.12 || p.tackle>.19) continue;
    const gap=dist(p,ball);
    if(localX(game,side,p.x)<=depth && gap<closest) {
      closest=gap;cover=i;
    }
    if(gap<backup) {backup=gap;other=i;}
  }
  if(supporting && other>=0) return other;
  if(cover>=0) return cover;
  // Don't abandon the last defender for a player far behind the attack.
  return backup<=Math.max(115,dist(game.p[current],ball)+65)?other:current;
}

export function headingChallenge(game,side) {
  const b=game.b;
  if(b.last===side || !b.aerial) return null;
  const point=aerialPoint(b);
  const p=game.p[game.selected[side]];
  return point && dist(p,point)<35+Math.max(0,point.time)*100 ? point : null;
}

export const tricks={
  feint:{name:'몸속임',duration:.34},
  heel:{name:'힐투힐',duration:.46},
  roulette:{name:'마르세유 턴',duration:.68},
  elastico:{name:'엘라스티코',duration:.5},
  drag:{name:'드래그백',duration:.58}
};

export function validTrick(value) {
  return typeof value==='string' && Object.hasOwn(tricks,value) ? value : 'feint';
}

// Local coordinates are fixed at the start of a move. The ball stays
// contestable along the same path that drives the player's footwork.
export function skillPose(p,lag=0) {
  const kind=validTrick(p.trick);
  const t=clamp(1-((p.feint||0)-lag)/tricks[kind].duration,0,1);
  const side=p.cut||1, wave=Math.sin(Math.PI*t);
  const pulse=(a,b,c)=>smooth(a,b,t)*(1-smooth(b,c,t));
  let forward=80,lateral=0,turn=0,ball=7,across=0,lean=0,foot=side;
  if(kind==='heel') {
    const back=pulse(0,.27,.52), burst=pulse(.28,.56,1);
    forward=44-32*back+90*smooth(.22,.46,t);
    ball=7-7.8*back+7*burst;
    across=side*2.7*(back-burst);
    foot=t<.32?side:-side;
    lean=side*(back-burst)*.5;
  } else if(kind==='roulette') {
    const spin=smooth(.06,.91,t);
    forward=57-39*wave+49*smooth(.61,.96,t);
    lateral=side*78*wave;
    turn=-side*Math.PI*2*spin;
    ball=7-10*wave;
    across=side*8*Math.sin(spin*Math.PI);
    foot=spin<.5?side:-side;
    lean=side*wave;
  } else if(kind==='drag') {
    const pull=smooth(.09,.59,t);
    turn=-side*Math.PI*smooth(.33,.92,t);
    forward=22-115*smooth(.12,.58,t);
    lateral=side*24*wave;
    ball=7-15*pull;
    across=side*5*wave;
    lean=-side*wave;
  } else {
    const elastic=kind==='elastico';
    const out=pulse(0,.28,.51), cut=pulse(.3,.62,1);
    forward=elastic?65+32*cut:84;
    lateral=side*(elastic?112*cut-44*out:82*cut-50*out);
    across=side*(elastic?10*cut-9*out:4*cut-2*out);
    lean=side*(cut-out);
    foot=elastic?-side:side;
  }
  return {forward,lateral,turn,ball,across,lean,foot,wave,t};
}

function startSkill(game,i,input){
  const p=game.p[i];
  if(game.b.holder!==i || game.setPiece || p.skillRest>0 || p.feint || p.fake ||
     p.slide || p.tackle || p.stumble) return;
  const rival=game.p[nearest(game,1-(i&1),p)];
  p.trick=validTrick(input.trick);
  p.feint=tricks[p.trick].duration;
  p.skillRest=p.feint+.42;
  p.axisX=p.fx;p.axisY=p.fy;
  // A lateral input chooses the exit lane. Otherwise evade the nearest marker.
  const [dx,dy]=direction(input.move,input.stick);
  const steer=dy*p.fx-dx*p.fy;
  const away=(rival.x-p.x)*p.fy-(rival.y-p.y)*p.fx;
  p.cut=Math.abs(steer)>.45?Math.sign(steer):away>=0?1:-1;
}

export function handleActions(game,side,input) {
  const i=game.selected[side],p=game.p[i],b=game.b;
  for(const action of ACTIONS) {
    const count=input[action]||0;
    if((game.used[side][action]||0)===count) continue;
    game.used[side][action]=count;
    if(b.hold) continue;
    if(action==='kick' || action==='hard' || action==='pass') {
      const point=headingChallenge(game,side);
      if(point) {
        b.challenger=i;
        jumpForBall(p,point);
        continue;
      }
    }
    if(action==='hard') {
      if(!game.setPiece && b.last!==side && dist(p,b)<30) startChallenge(p,b,input,false,true);
      continue;
    }
    if(game.setPiece && (b.holder!==i || action==='skill' || action==='run')) continue;
    if(b.holder===i && action!=='run' && input.intent!=='defend' && !game.setPiece &&
       !p.feint && (p.settle>0 || b.z>1 || dist(p,b)>reachBall)) {
      b.pending={action,aim:input.aim,aimStick:input.aimStick,move:input.move,stick:input.stick,
        power:input.power,combo:input.combo,shot:input.shot,finesse:input.finesse,
        driven:input.driven,preferred:input.preferred,trick:input.trick};
      continue;
    }
    if(action==='skill') {
      startSkill(game,i,input);
      continue;
    }
    if(action==='run') {
      if(b.holder===i || b.target===i) {
        const route=runPlan(game,i,input);
        game.runner=route.target;
        if(route.target<0) continue;
        const runner=game.p[route.target];
        runner.run=runner.breakaway=2.4;
        runner.lane=route.lane;
      }
      continue;
    }
    if(input.intent==='defend' || (!input.intent && b.holder!==i && b.target!==i)) {
      if(b.holder===i||b.target===i) continue;
      if(action==='pass') {
        const next=defensiveTarget(game,side,input.move);
        if(next!==i) {
          game.selected[side]=next;
          game.switchUntil??=[0,0];
          game.switchUntil[side]=game.left-500;
        }
      }
      if(action==='lob') startChallenge(p,b,input,true);
      if(action==='kick' && dist(p,b)<18) startChallenge(p,b,input,false);
    } else if(b.holder===i) {
      kick(game,i,action,input);
    } else if(b.target===i&&b.last===side) {
      b.buffer={i,action,preferred:input.preferred,aim:input.aim,aimStick:input.aimStick,
        power:input.power,combo:input.combo,finesse:input.finesse,driven:input.driven,shot:input.shot};
    }
  }
}
// Work in coordinates measured from our own goal. Reserve the pressing
// player first, then give each dangerous run one available marker.
function defence(game,side,selected,helper,input,shape) {
  const {p,b}=game,dir=attack(game,side);
  const pos=localX(game,side,b.x);
  const carrier=p[b.holder];
  const close=dist(p[selected],b)<54;
  const support=!!(input.move&KEY.support);
  const level=side===1?(game.botLevel||3):3;
  const wide=carrier && !game.setPiece && onWing(carrier,1-side,game);
  const wingPressure=wide && Math.abs(p[helper].y-mid)>110 && !p[helper].stumble && !p[helper].slide;
  const autoPress=level>=2 && carrier && !close && !(input.move&KEY.press) && dist(p[helper],b)<(wingPressure?170:132);
  const press=support || autoPress ? helper : -1;
  const marks=new Map();
  // Cover the dribbler's route to goal behind the first presser.
  if(level>=4 && carrier && pos<520) {
    const x=clamp(pos-(level===5?63:44),25,WIDTH-25);
    const y=clamp(b.y+carrier.vy*.32+(mid-b.y)*.09,25,HEIGHT-25);
    let best=-1,cost=level===5?220:155;
    for(const j of squads[side]) {
      if(j===selected || j===press || p[j].slide || p[j].stumble) continue;
      const gap=Math.hypot(localX(game,side,p[j].x)-x,p[j].y-y);
      if(gap<cost){best=j;cost=gap;}
    }
    if(best>=0) marks.set(best,{j:-1,x,y,urgent:true,zone:true});
  }
  // Send one uncommitted defender to the drop. Keep the others goal-side.
  const drop=aerialPoint(b);
  let contest=-1;
  if(drop || (b.spill && b.holder<0)) {
    const point=drop||{x:b.x+b.vx*.18,y:b.y+b.vy*.18};
    let cost=drop?Math.min(175,24+Math.max(0,drop.time)*104):106;
    for(const j of squads[side]){
      const d=p[j];
      if(d.slide || d.stumble || d.tackle || d.recoverTouch>0) continue;
      const requested=drop && b.challenger===j;
      if(!drop && !requested && j===selected && !(input.move&KEY.press) && dist(d,point)>10) continue;
      const gap=dist(d,point);
      const score=gap-(d.contesting?12:0)-(requested?25:0)-(drop && j===selected?12:0);
      if(score<cost){cost=score;contest=j;}
    }
    if(contest>=0) marks.set(contest,{j:b.target,x:localX(game,side,point.x),y:point.y,urgent:true});
  }
  const threats=[];
  for(const j of squads[1-side]) {
    if(j===b.holder) continue;
    const rival=p[j],depth=localX(game,side,rival.x);
    const running=dir*rival.vx < -32;
    const receiving=j===b.target;
    if(receiving && contest>=0) continue;
    // Keep central targets covered even when the winger reaches the byline.
    const box=(wide || b.cross) && depth<195 && Math.abs(rival.y-mid)<146;
    if(!box && !receiving && depth>Math.min(650,pos+112)) continue;
    const danger=depth-(box?70:0)+.38*Math.abs(rival.y-mid)-(running?65:0)-(receiving?220:0);
    threats.push({j,depth,running,receiving,box,danger});
  }
  threats.sort((a,b)=>a.danger-b.danger);
  for(const {j,depth,running,receiving,box} of threats) {
    const rival=p[j];
    const horizon=(receiving?.32:running?.25:.14)*(.4+.2*level);
    const x=clamp(depth+dir*rival.vx*horizon-(receiving?5:box?9:16),18,WIDTH-20);
    const y=rival.y+rival.vy*horizon+(box && wide?Math.sign(b.y-rival.y)*4:0);
    let best=-1,cost=receiving?205:box?184:running?155:110;
    for(const i of squads[side]) {
      if(i===selected || i===press || marks.has(i) || (i>>1)>=7) continue;
      const player=p[i];
      if(player.slide || player.stumble>.18) continue;
      const lane=shape[i>>1][2];
      const lateral=Math.abs(y-(dir>0?lane:HEIGHT-lane));
      const gap=Math.hypot(localX(game,side,player.x)-x,player.y-y);
      const score=gap+.22*lateral+(player.role==='CB' && Math.abs(y-mid)>185?48:0)
        -(player.mark===j?22:0);
      if(score<cost) {cost=score;best=i;}
    }
    if(best>=0) marks.set(best,{j,x,y,urgent:receiving||running||box,box});
  }
  // On a wide attack, reserve a spare central midfielder for the cutback.
  // A free centre back shades toward the far post instead of following the wing.
  if((carrier && pos<275 && Math.abs(b.y-mid)>146) || b.cross) {
    const wing=Math.sign((carrier?.y??b.y)-mid)||1;
    for(const [role,x,y] of [['mid',120,mid+wing*25],['back',56,mid-wing*39]]){
      let best=-1,cost=245;
      for(const i of squads[side]) {
        if(i===selected || i===press || marks.has(i) || p[i].slide) continue;
        if(role==='mid' ? !['CDM','CM'].includes(p[i].role) : p[i].role!=='CB') continue;
        const gap=Math.hypot(localX(game,side,p[i].x)-x,p[i].y-y);
        if(gap<cost){cost=gap;best=i;}
      }
      if(best>=0) marks.set(best,{j:-1,x,y,urgent:true,zone:true});
    }
  }
  for(const i of squads[side]) p[i].mark=marks.get(i)?.j??-1;
  return {press,marks,contest,drop};
}

function pressurePoint(game,side,player) {
  const {b,p}=game;
  const carrier=p[b.holder];
  const gap=dist(player,b);
  const level=side===1?(game.botLevel||3):3;
  const lead=clamp((gap-9)/240,0,carrier?.26:.17)*(.25*level+.25);
  // Do not follow every dribble touch. Close the inside shoulder, then engage.
  const motion=carrier||b;
  const cover=carrier?clamp((gap-13)/4,0,12):0;
  return {x:b.x+motion.vx*lead-attack(game,side)*cover,
    y:b.y+motion.vy*lead+clamp((mid-b.y)*.1,-cover*.5,cover*.5)};
}

// Bend the last stride toward the interception point, never the ball toward
// the player. Ignore a deliberate run away from the ball and fast shots.
function meetBall(p,b,dx,dy,pace,dt) {
  if(b.holder>=0 || b.hold || b.z>5 || p.recoverTouch || p.stumble ||
     p.slide || p.tackle || (b.loose && b.destination?.passer!=null)) return false;
  const x=b.x-p.x,y=b.y-p.y,gap=Math.hypot(x,y);
  if(gap>32 || gap<.01 || Math.hypot(b.vx,b.vy)>185) return false;
  const align=(x*dx+y*dy)/gap;
  if(align<.18) return false;
  const closing=Math.max(0,-(x*b.vx+y*b.vy)/gap);
  const lead=clamp((gap-6)/(pace+closing),0,.14);
  const tx=x+b.vx*lead,ty=y+b.vy*lead;
  const len=Math.hypot(tx,ty)||1;
  const assist=.88*(1-smooth(14,32,gap))*smooth(.18,.68,align);
  const ux=dx*(1-assist)+tx/len*assist,uy=dy*(1-assist)+ty/len*assist;
  const norm=Math.hypot(ux,uy)||1;
  movePlayer(p,ux/norm,uy/norm,pace,dt);
  return true;
}

function teamStep(game,side,input,dt) {
  const b=game.b,selected=game.selected[side];
  const attacking=b.last===side;
  const pos=localX(game,side,b.x);
  const helper=!attacking && (input.move&KEY.support)
    ? defensiveTarget(game,side,input.move) : nearest(game,side,b,selected);
  const [dx,dy]=direction(input.move,input.stick);
  const teamShape=formations[game.shape[side]];
  const press=!!(input.move&KEY.press);
  const cover=attacking?null:defence(game,side,selected,helper,input,teamShape);
  game.support??=[-1,-1];
  game.support[side]=cover && (input.move&KEY.support) && cover.press!==selected
    ? cover.press : -1;
  const level=side===1?(game.botLevel||3):3;
  const strength=input.stick ? Math.min(1,Math.hypot(...input.stick)) : 1;
  const hasRun=attacking && squads[side].some(i=>game.p[i].run>0);
  const runLimit=hasRun && !game.setPiece ? defenderLine(game,side)-4 : WIDTH;
  for(const i of squads[side]) {
    const p=game.p[i];
    const active=i===selected;
    if(attacking && p.mark>=0) p.mark=-1;
    if(p.prep) p.prep=0;
    if(p.heading) p.heading=Math.max(0,p.heading-dt);
    if(p.recoverTouch) p.recoverTouch=Math.max(0,p.recoverTouch-dt);
    if(p.settle) p.settle=Math.max(0,p.settle-dt);
    if(p.softTouch) p.softTouch=Math.max(0,p.softTouch-dt);
    p.jump=Math.max(0,(p.jump||0)-dt);
    if(game.block?.ids.includes(i)) continue;
    p.tackle=Math.max(0,(p.tackle||0)-dt);
    p.stumble=Math.max(0,(p.stumble||0)-dt);
    p.contesting=cover?.contest===i;
    const drop=p.contesting ? cover.drop :
      b.target===i && (b.buffer || b.cross) && !(volleyOrder(b.buffer) && lowDelivery(b)) ? aerialPoint(b) : null;
    if(drop && (p.contesting || b.buffer || dist(game.p[nearest(game,1-side,drop)],drop)<26))
      jumpForBall(p,drop);
    const loose=!b.hold && b.holder<0 && b.target<0;
    const challenge=!b.hold && ((active&&press&&(!attacking||loose))||cover?.press===i);
    const receiving=i===b.target;
    p.receiving=receiving;
    const duelling=active && !attacking && !!(input.move&KEY.duel);
    // A switch can hand control to a defender already winding up an AI poke.
    if(duelling && p.autoTackle && p.tackle) {
      p.tackle=0;
      if(!p.hit) p.cool=0;
      p.autoTackle=false;
    }
    p.duelAge=duelling?Math.min(.2,(p.duelAge||0)+dt):0;
    p.pressure=challenge && dist(p,b)<45;
    if(!duelling && (!active || challenge) && !attacking && b.holder>=0 && !game.shield &&
        dist(p,b)<(challenge?9+2*level:Math.min(7,level*2+1))) {
      startChallenge(p,b,input,false,false,true);
    }
    if(b.holder!==i) {p.feint=0;p.fake=0;}
    if(p.fake>0) {
      p.fake=Math.max(0,p.fake-dt);
      if(p.fake>.23) movePlayer(p,0,0,0,dt);
      else if(dx||dy) movePlayer(p,dx,dy,101*strength,dt);
      else movePlayer(p,p.cutX,p.cutY,59,dt);
    } else if(p.feint>0) {
      p.feint=Math.max(0,p.feint-dt);
      const {forward,lateral,turn}=skillPose(p);
      const x=p.axisX??p.fx,y=p.axisY??p.fy;
      const speed=Math.hypot(forward,lateral)||1;
      movePlayer(p,(x*forward-y*lateral)/speed,(y*forward+x*lateral)/speed,speed,dt);
      p.fx=x*Math.cos(turn)-y*Math.sin(turn);
      p.fy=y*Math.cos(turn)+x*Math.sin(turn);
    } else if(p.contesting && (!active || ((press || drop) && !dx && !dy))) {
      const mark=cover.marks.get(i);
      const tx=localX(game,side,mark.x);
      // Brake later on a cross so the AI arrives before the header.
      const autoCross=b.cross && (!active || (side===1 && game.botLevel));
      chase(p,tx,mark.y,sprintPace(p),dt,autoCross?5.1:4);
      p.energy=Math.max(0,p.energy-.09*dt);
    } else if(receiving && b.destination) {
      p.energy=Math.max(0,p.energy-.09*dt);
      if(drop && drop.time>-.06) chase(p,drop.x,drop.y,sprintPace(p),dt);
      else receivePass(p,b,dt);
    } else if(active && i===b.holder && !game.setPiece) {
      // A button is usually released after the carrier has already turned.
      // Retain the rotation briefly, then let a planted player settle.
      const fx=p.fx,fy=p.fy;
      runWithBall(p,b,input,dx,dy,strength,dt);
      const turn=Math.atan2(fx*p.fy-fy*p.fx,fx*p.fx+fy*p.fy);
      const pivot=clamp((p.pivot||0)*Math.exp(-dt*6)+turn/1.95,-1,1);
      if(Math.abs(pivot)>.01) p.pivot=pivot;
      else delete p.pivot;
    } else if(active&&(dx||dy)) {
      const sprint=(input.move&KEY.sprint)&&p.energy>.04;
      const pace=input.move&KEY.jockey?43:sprint?99:69;
      p.energy=clamp(p.energy+(sprint?-.117:.045)*dt,0,1);
      if(!meetBall(p,b,dx,dy,pace*strength,dt))
        movePlayer(p,dx,dy,pace*strength,dt);
    } else if(challenge || (loose&&active&&dist(p,b)<85)) {
      const point=duelling && b.holder>=0 ? game.p[b.holder] : pressurePoint(game,side,p);
      chase(p,point.x,point.y,level===1?56:level===2?96:sprintPace(p),dt);
    } else if(attacking && b.destination?.arrival && b.destination.passer===i &&
              b.elapsed<b.flight && dist(p,b.destination)<32 && !p.run) {
      // Leave room for a teammate checking back to a short loft.
      movePlayer(p,0,0,0,dt);
    } else if(active) {
      movePlayer(p,0,0,0,dt);
      p.energy=Math.min(1,p.energy+.08*dt);
    } else {
      const [,base,lane]=teamShape[i>>1];
      const depth=(base-185)/315;
      const anchor=pos*.65+base*.95-195+(attacking?80:-45)+game.tactic[side]*58;
      let x=clamp(anchor,54+depth*167,640+depth*362);
      let y=(attack(game,side)<0?HEIGHT-lane:lane)+(b.y-mid)*.2;
      if(attacking && b.holder>=0 && onWing(game.p[b.holder],side,game) && (i>>1)>=7) {
        const wing=Math.sign(b.y-mid);
        const laneSide=lane<mid?-1:1;
        const central=p.role==='ST' || p.role==='CAM';
        const destination=central?mid+wing*34:mid+laneSide*86;
        x=Math.min(defenderLine(game,side)-5,central?966:927);
        y=destination;
      }
      let recovery=false;
      if(cover) {
        y+=(mid-y)*.22;
        const mark=cover.marks.get(i);
        if(mark) {
          // Hold the line against a stationary forward, track a live run tightly.
          const weight=Math.min(1,(mark.urgent?.96:.69)+(level-3)*.11);
          x=mark.zone || mark.box?mark.x:x+clamp(mark.x-x,-175,mark.urgent?120:58)*weight;
          y+=(mark.y-y)*weight;
          recovery=mark.urgent && Math.hypot(localX(game,side,p.x)-x,p.y-y)>13;
        } else if(p.role==='CB') {
          x=Math.min(x,Math.max(32,pos-38));
          y+=(mid-y)*.24;
        }
        if(i<14 && localX(game,side,p.x)>x+55) recovery=true;
      }
      if(attacking && p.run>0) {
        x=Math.min(1010,Math.max(localX(game,side,p.x),runLimit));
        y=p.lane??p.y;
      }
      const sprinting=recovery || (attacking && p.run>0);
      chase(p,localX(game,side,x),clamp(y,27,HEIGHT-27),recovery || p.breakaway>0?sprintPace(p):sprinting?runPace(p):69,dt);
      p.energy=clamp(p.energy+(sprinting && Math.hypot(p.vx,p.vy)>65?-.11:.052)*dt,0,1);
    }
  }
}

// Both teams move before resolving tackles. Only the extended boot wins
// the ball. Sliding pokes it loose and commits the defender to getting up.
function challengeContact(game) {
  const b=game.b;
  if(b.z>5 || b.loose>0 || (b.holder>=0 && game.shield>0)) return;
  let best=-1, closest=Infinity;
  for(let i=0;i<game.p.length;i++) {
    const p=game.p[i];
    if(b.holder>=0 && (i&1)===b.last) continue;
    const dx=b.x-p.x,dy=b.y-p.y;
    // An exposed touch can also run directly into a planted boot before
    // the tackling leg extends. A defender on the ground cannot trap it.
    const active=game.selected[i&1]===i;
    if(b.holder>=0 && (active || !p.duelAge) && !p.slide && !p.stumble && !p.recoverTouch && !p.tackle &&
       dx*dx+dy*dy<(active?36:9) && dist(game.p[b.holder],b)>reachBall) {
      collect(game,i);
      return;
    }
    if(!(p.slide||p.tackle) || p.hit) continue;
    const {reach}=challengePose(p);
    if(reach<.50) continue;
    const depth=dx*p.fx+dy*p.fy;
    const across=dx*p.fy-dy*p.fx;
    const length=(p.slide?10:p.hard?10.3:8.1)*reach;
    const gap=Math.hypot(depth-length,across-p.foot*1.25);
    if(depth>0 && gap<(p.slide||p.hard?4.1:3.55) && gap<closest) {
      closest=gap;best=i;
    }
  }
  // A sliding boot must reach the ball before the carrier's legs.
  if(b.holder>=0) {
    const carrier=game.p[b.holder];
    for(const j of squads[1-b.last]) {
      const d=game.p[j];
      if(!d.slide || d.hit || j===best) continue;
      const reach=challengePose(d).reach;
      if(reach<.45) continue;
      const x=carrier.x-d.x,y=carrier.y-d.y;
      const along=x*d.fx+y*d.fy;
      if(along>0 && along<10*reach+3.6 && Math.abs(x*d.fy-y*d.fx)<4.3) {
        game.fouls??=[0,0];
        game.fouls[j&1]++;
        restart(game,b.last,carrier.x,carrier.y,'프리킥');
        return;
      }
    }
  }
  if(best<0) return;
  const p=game.p[best],side=best&1;
  b.directThrow=false;
  p.hit=true;
  if(b.holder>=0) {
    const victim=game.p[b.holder];
    victim.feint=0;victim.fake=0;victim.touchAge=null;b.pending=null;
    victim.stumbleTime=p.slide || p.hard ? .49 : .39;
    victim.stumble=victim.stumbleTime;
    victim.vx*=.46;victim.vy*=.46;
  }
  if(!p.slide && !p.hard && closest<3.5 && Math.hypot(b.vx,b.vy)<155) {
    collect(game,best);
    return;
  }
  const force=clamp((p.hard?112:81)+.53*Math.hypot(p.vx,p.vy)+.13*Math.hypot(b.vx,b.vy),90,184);
  const glance=(b.vx*p.fy-b.vy*p.fx)*.32+21*p.foot;
  Object.assign(b,{holder:-1,last:side,target:-1,destination:null,buffer:null,
    offside:-1,loose:.15,elapsed:0,flight:0,curl:0,header:false,cross:false,
    driven:false,aerial:false,vz:p.slide?39:20,
    vx:p.fx*force+p.fy*glance,vy:p.fy*force-p.fx*glance});
  game.selected[1-side]=nearest(game,1-side,b);
}

// Horizontal centre-of-mass offset relative to the feet, in world axes.
// A damped spring returns the trunk over the supporting foot after contact.
function shiftWeight(p,nx,ny,impulse) {
  const w=p.balance??={x:0,y:0,vx:0,vy:0,step:0};
  const stability=.77+.23*p.energy-.15*Math.min(1,Math.hypot(p.vx,p.vy)/99);
  w.vx+=nx*impulse/stability;
  w.vy+=ny*impulse/stability;
}

function recoverBalance(p,dt) {
  const w=p.balance;
  if(!w) return;
  w.vx-=(105*w.x+12*w.vx)*dt;
  w.vy-=(105*w.y+12*w.vy)*dt;
  w.x+=w.vx*dt;
  w.y+=w.vy*dt;
  const lean=Math.hypot(w.x,w.y);
  w.step=Math.max(0,w.step-dt);
  if(lean>.41 && !w.step) {
    // Plant a wider foot under the displaced weight and regain control.
    w.step=.38;
    w.foot=Math.sign(w.x*p.fy-w.y*p.fx)||1;
    w.vx*=.4;w.vy*=.4;
    p.vx+=w.x*13;p.vy+=w.y*13;
  }
  if(lean>1) {w.x/=lean;w.y/=lean;}
  if(!w.step && lean<.006 && Math.hypot(w.vx,w.vy)<.06) delete p.balance;
}

function jostle(game,dt) {
  const b=game.b;
  for(const p of game.p) {
    if(p.brace) p.brace=Math.abs(p.brace)<.01?0:p.brace*Math.exp(-dt*16);
    if(p.balance) recoverBalance(p,dt);
  }
  if(b.holder<0 || game.shield || b.z>5) return;
  const i=game.selected[1-b.last],d=game.p[i],carrier=game.p[b.holder];
  if(!(d.duelAge>=.2) || d.slide || d.tackle || d.stumble) return;
  const gap=dist(d,carrier);
  if(gap>10 || gap<.01) return;
  const nx=(carrier.x-d.x)/gap,ny=(carrier.y-d.y)/gap;
  const behind=nx*carrier.fx+ny*carrier.fy;
  const closing=(d.vx-carrier.vx)*nx+(d.vy-carrier.vy)*ny;
  if(closing < -24) return;
  const force=clamp((10-gap)/2.6,0,1)*(.68+.32*d.energy);
  const lean=Math.sign(nx*carrier.fy-ny*carrier.fx)||1;
  const impact=!d.brace ? clamp(closing,0,95)*.13*smooth(20,75,closing) : 0;
  d.brace=force*(Math.sign(nx*d.fy-ny*d.fx)||lean);
  carrier.brace=-force*lean;
  d.energy=Math.max(0,d.energy-.14*dt);
  const leverage=clamp(1-behind,0,1);
  const resistance=force*dt;
  const shove=leverage*resistance*125;
  // The defender braces for contact. Both players absorb the impact.
  shiftWeight(carrier,nx,ny,(impact+resistance*34)*(.35+.65*leverage));
  shiftWeight(d,-nx,-ny,impact*.62+resistance*18);
  carrier.vx+=nx*shove-carrier.vx*resistance*2.6;
  carrier.vy+=ny*shove-carrier.vy*resistance*2.6;
  d.vx-=nx*shove;
  d.vy-=ny*shove;
  if(behind<.45 && dist(d,b)<reachBall && dist(d,b)+.6<dist(carrier,b)) collect(game,i);
}

function separate(players) {
  for(let i=0;i<players.length;i++) {
    const a=players[i];
    for(let j=i+1;j<players.length;j++) {
      const b=players[j],dx=b.x-a.x,dy=b.y-a.y;
      if(Math.abs(dx)>7.4||Math.abs(dy)>7.4) continue;
      const gap=Math.hypot(dx,dy);
      if(gap>=7.4) continue;
      const nx=gap?dx/gap:1,ny=gap?dy/gap:0;
      const push=(7.4-gap)/2;
      a.x-=nx*push;a.y-=ny*push;
      b.x+=nx*push;b.y+=ny*push;
      // Inelastic shoulder contact preserves tangential momentum.
      const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
      if(closing<=0) continue;
      const impulse=closing*.55;
      a.vx-=nx*impulse;a.vy-=ny*impulse;
      b.vx+=nx*impulse;b.vy+=ny*impulse;
    }
  }
}

// Set-piece distances are measured from the stationary ball, in decimetres.
function arrangeWall(game,shift) {
  const {wall,b,p}=game;
  const {ids,nx,ny}=wall;
  const tx=-ny*Math.sign(nx),ty=Math.abs(nx);
  const slots=ids.map((i,n)=>{
    const offset=shift+7.5*(n-(ids.length-1)/2);
    return {x:b.x+nx*(CENTRE_RADIUS+.1)+tx*offset,y:b.y+ny*(CENTRE_RADIUS+.1)+ty*offset};
  });
  if(slots.some(q=>q.x<3||q.x>WIDTH-3||q.y<3||q.y>HEIGHT-3)) return false;
  wall.shift=shift;
  ids.forEach((i,n)=>{
    const q=slots[n],d=dist(q,b);
    Object.assign(p[i],q,{fx:(b.x-q.x)/d,fy:(b.y-q.y)/d});
  });
  return true;
}

// Leave space for the whole stance beyond the painted line, including
// the far keeper. Spread crowded attackers instead of stacking them.
function clearPenaltyArea(game) {
  const side=game.b.last,other=1-side;
  const edge=165+12,wide=165+GOAL/2+12;
  const inside=p=>localX(game,side,p.x)<edge && Math.abs(p.y-mid)<wide;
  if(inside({x:game.gx[other],y:game.g[other]})) {
    game.gx[other]=localX(game,other,12);
    game.g[other]=mid;
  }
  for(const i of squads[other]) {
    const p=game.p[i];
    if(!inside(p)) continue;
    const depth=localX(game,side,p.x);
    const lateral=wide-Math.abs(p.y-mid)<edge-depth;
    for(let step=0;step<=game.p.length*2;step++) {
      const x=localX(game,side,(lateral?depth:edge)+step*11);
      const y=lateral?mid+(Math.sign(p.y-mid)||1)*wide:p.y;
      if(game.p.some(q=>q!==p && Math.hypot(q.x-x,q.y-y)<10)) continue;
      p.x=x;p.y=y;
      break;
    }
  }
}

function protectRestart(game) {
  if(game.setPiece==='골킥') return clearPenaltyArea(game);
  const {b,p,wall,setPiece:label}=game;
  const ids=wall?.ids||[];
  const radius=label==='스로인'?20:CENTRE_RADIUS;
  // A corner is measured from the corner arc as well as from the ball.
  const corner=label==='코너킥'?{x:b.x<WIDTH/2?0:WIDTH,y:b.y<mid?0:HEIGHT}:null;
  for(let i=0;i<p.length;i++) {
    if(ids.includes(i)||i===b.holder) continue;
    const q=p[i],opponent=(i&1)!==b.last;
    const clear=spot=>ids.every(j=>dist(p[j],spot)>=(opponent||ids.length<3?7.4:10));
    const legal=spot=>clear(spot) && (!opponent || (dist(spot,b)>=radius &&
      (!corner || dist(spot,corner)>=CENTRE_RADIUS+10)));
    if(legal(q)) continue;
    const origin=opponent?b:q;
    const angle=Math.atan2(q.y-b.y,q.x-b.x);
    search: for(let r=opponent?radius+1:11;r<200;r+=9) {
      for(let n=0;n<72;n++){
        const a=angle+(n%2?-1:1)*Math.ceil(n/2)*Math.PI/36;
        const spot={x:origin.x+r*Math.cos(a),y:origin.y+r*Math.sin(a)};
        if(spot.x<4||spot.x>WIDTH-4||spot.y<4||spot.y>HEIGHT-4||!legal(spot)) continue;
        if(p.some(other=>other!==q && dist(other,spot)<7.4)) continue;
        Object.assign(q,spot);
        break search;
      }
    }
  }
}

function prepareRestart(game) {
  const {b,setPiece:label}=game,side=1-b.last;
  const goal=localX(game,side,0),range=Math.hypot(goal-b.x,mid-b.y);
  game.wall=game.block=null;
  // Cover the near side with the wall and leave the far side to the keeper.
  if(label==='프리킥' && range>=105 && range<=360) {
    const near=Math.sign(b.y-mid)||1;
    const dx=goal-b.x,dy=mid+near*23-b.y,d=Math.hypot(dx,dy);
    const count=range<235?4:range<300?3:2;
    const centre={x:b.x+CENTRE_RADIUS*dx/d,y:b.y+CENTRE_RADIUS*dy/d};
    const ids=[...squads[side]].sort((a,c)=>dist(game.p[a],centre)-dist(game.p[c],centre)).slice(0,count);
    game.wall={ids,nx:dx/d,ny:dy/d};
    if(!arrangeWall(game,0)) game.wall=null;
    else {
      game.gx[side]=localX(game,side,9);
      game.g[side]=mid-near*11;
    }
  }
  // Reset a rushing keeper. On a close free kick the goal line between
  // the posts is the legal exception to the minimum distance.
  if(label!=='골킥' && Math.hypot(game.gx[side]-b.x,game.g[side]-b.y)<CENTRE_RADIUS) {
    game.gx[side]=goal;
    game.g[side]=mid;
  }
  game.dive[side]=game.highSave[side]=0;
  protectRestart(game);
}

// Sweep the ball over a frame, including chest and head height. The wall
// holds for the strike only, then returns to normal open-play marking.
function wallContact(game,from) {
  const {b,block}=game;
  if(!block) return;
  if(b.last!==block.side || b.holder>=0 || b.elapsed>.58) {game.block=null;return;}
  const dx=b.x-from.x,dy=b.y-from.y;
  for(const i of block.ids) {
    const p=game.p[i];
    const t=clamp(((p.x-from.x)*dx+(p.y-from.y)*dy)/(dx*dx+dy*dy||1),0,1);
    const x=from.x+dx*t,y=from.y+dy*t,z=from.z+(b.z-from.z)*t;
    const lift=4*Math.sin(Math.PI*p.jump/.55);
    if(Math.hypot(x-p.x,y-p.y)>3.1+BALL_RADIUS || z+2*BALL_RADIUS<lift || z>playerHeight(i)+lift) continue;
    const speed=Math.hypot(b.vx,b.vy);
    Object.assign(b,{x,y,z,vx:-b.vx*.28,vy:b.vy*.24+(Math.sign(y-p.y)||1)*speed*.18,
      vz:Math.max(8,Math.abs(b.vz)*.32),last:i&1,loose:.14,elapsed:0,flight:0,
      curl:0,offside:-1,destination:null,buffer:null,target:-1,aerial:false});
    game.block=null;
    return;
  }
}

export function restart(game,side,x,y,label) {
  game.support=[-1,-1];
  const i=nearest(game,side,{x,y}),p=game.p[i];
  const throwing=label==='스로인';
  for(const q of game.p) {
    q.trap=q.prep=0;
    q.slide=q.tackle=q.stumble=q.feint=q.fake=q.jump=q.kicking=q.release=0;
    q.vx=q.vy=q.run=q.breakaway=0;
    q.duelAge=q.brace=q.settle=q.recoverTouch=q.heading=0;
    delete q.balance;delete q.turnKick;delete q.pivot;delete q.volley;
    q.throwing=false;
  }
  p.cool=0;p.throwing=throwing;
  p.fx=throwing?0:attack(game,side);p.fy=throwing?(y<mid?1:-1):0;
  p.x=clamp(x-p.fx*5,2,WIDTH-2);p.y=y-p.fy*2;
  Object.assign(game.b,{x,y,vx:0,vy:0});
  collect(game,i);
  if(throwing) game.b.z=playerHeight(i)+1;
  game.restart=label==='프리킥'?'파울':label;
  game.setPiece=label;
  prepareRestart(game);
  game.setTime=label==='프리킥'?7:5;
  game.shield=1;
  game.pause=940;
}

// Resolve the ball crossing the goal plane between simulation steps.
function rebound(game,previous) {
  const b=game.b;
  const line=b.x<0?0:WIDTH;
  const fraction=(line-previous.x)/(b.x-previous.x);
  if(!Number.isFinite(fraction)||fraction<0||fraction>1) return false;
  const y=previous.y+(b.y-previous.y)*fraction;
  const z=previous.z+(b.z-previous.z)*fraction+BALL_RADIUS;
  const edge=Math.abs(y-mid)-GOAL/2-POST;
  const post=Math.abs(edge)<BALL_RADIUS+POST && z<=BAR+POST;
  const bar=Math.abs(z-BAR-POST)<BALL_RADIUS+POST && edge<=0;
  if(!post&&!bar) return false;
  const normal=line===0?1:-1;
  const speed=Math.abs(b.vx);
  b.x=line+normal*(BALL_RADIUS+POST);
  b.vx=normal*speed*.64;
  if(post) b.vy=b.vy*.55+Math.sign(y-mid)*edge*speed*.22;
  if(bar) b.vz=b.vz*.4+(z-BAR-POST)*speed*.19;
  b.target=-1;b.buffer=null;b.curl=0;b.destination=null;b.offside=-1;
  b.loose=.07;
  return true;
}

// The score is final at the line. Keep the ball, keeper and outfielders
// moving during the follow-through without running another possession check.
export const GOAL_LIVE=1550,GOAL_PAUSE=5900;
function startFinish(game,right,y,z) {
  const b=game.b,dir=right?1:-1;
  const speed=clamp(Math.abs(b.vx),38,440);
  const depth=22-DISPLAY_BALL_RADIUS;
  const hit=depth/speed;
  game.finish={dir,hit,depth,speed,y,z,vy:b.vy,vz:b.vz,
    strength:clamp(speed*.043,3,15),line:right?WIDTH:0};
  game.pause=GOAL_PAUSE;
  Object.assign(b,{holder:-1,target:-1,aerial:false,hold:0,buffer:null,pending:null,
    x:right?WIDTH:0,y,z,vx:dir*speed,curl:0});
}

function followGoal(game,wait) {
  const {finish:f,b}=game;
  const t=(GOAL_PAUSE-game.pause+wait)*.001;
  const before=Math.min(t,f.hit),after=Math.max(0,t-f.hit);
  const stretch=f.strength*Math.sin(Math.min(Math.PI,after*14))*Math.exp(-after*4);
  const recoil=(1-Math.exp(-Math.max(0,after-.22)*4))*f.strength*.68;
  const x=f.line+f.dir*(before*f.speed+stretch-recoil);
  const edge=GOAL/2-DISPLAY_BALL_RADIUS;
  const y=mid+clamp(f.y-mid+f.vy*(before+.04*(1-Math.exp(-after*9))),-edge,edge);
  const top=BAR-2*DISPLAY_BALL_RADIUS;
  const h=clamp(f.z+before*(f.vz-GRAVITY*before/2),0,top);
  const up=clamp((f.vz-GRAVITY*f.hit)*.25,-16,6);
  const fall=(up+Math.sqrt(up*up+2*GRAVITY*h))/GRAVITY;
  const bounce=after-fall;
  const z=after<=fall?h+after*(up-GRAVITY*after/2)
    :bounce*((GRAVITY*fall-up)*.26-GRAVITY*bounce/2);
  b.vx=(x-b.x)*1000/wait;b.vy=(y-b.y)*1000/wait;
  b.x=x;b.y=y;b.z=clamp(z,0,top);b.vz=0;
  if(!f.impact && t>=f.hit) f.impact={y,z:h+DISPLAY_BALL_RADIUS};
  f.age=after;
  const dt=wait*.001,drag=Math.exp(-dt*4);
  for(const p of game.p){
    p.x=clamp(p.x+p.vx*(1-drag)/4,3,WIDTH-3);
    p.y=clamp(p.y+p.vy*(1-drag)/4,3,HEIGHT-3);
    p.vx*=drag;p.vy*=drag;
    for(const key of ['kicking','jump','heading','slide','tackle','trap','stumble'])
      if(p[key]) p[key]=Math.max(0,p[key]-dt);
    if(p.balance) recoverBalance(p,dt);
  }
  for(const j of [0,1]){
    game.g[j]+=game.dive[j]*12*(1-drag);
    game.dive[j]*=drag;
    game.highSave[j]*=drag;
  }
}

// Damped travelling wave through the net, pinned at the supports.
export function netWave(f,y,z) {
  if(!f?.impact || f.age>1.5) return 0;
  const d=Math.hypot(y-f.impact.y,z-f.impact.z);
  const t=f.age-d/210;
  if(t<=0) return 0;
  const edge=clamp((GOAL/2-Math.abs(y-mid))/5,0,1);
  const pin=edge*clamp(Math.min(z,BAR-z)/3,0,1);
  return pin*f.strength*Math.exp(-t*4-d/23)*Math.sin(t*14);
}

function boundary(game,previous) {
  const b=game.b;
  if(b.y<0||b.y>HEIGHT) {
    const y=b.y<0?0:HEIGHT;
    const t=clamp((y-previous.y)/((b.y-previous.y)||1),0,1);
    const crossing=previous.x+(b.x-previous.x)*t;
    if(crossing>=0 && crossing<=WIDTH) {
      restart(game,1-b.last,clamp(crossing,1,WIDTH-1),y,'스로인');
      return;
    }
  }
  if(b.x<0||b.x>WIDTH) {
    if(b.holder<0 && rebound(game,previous)) return;
    const right=Number(b.x>WIDTH);
    const defender=right^Number(game.half===2);
    const fraction=clamp(((right?WIDTH:0)-previous.x)/((b.x-previous.x)||1),0,1);
    const y=previous.y+(b.y-previous.y)*fraction;
    const z=previous.z+(b.z-previous.z)*fraction;
    if(!b.directThrow && Math.abs(y-mid)+BALL_RADIUS<GOAL/2 && z+2*BALL_RADIUS<BAR) {
      game.goal=1-defender;
      game.score[game.goal]++;
      startFinish(game,right,y,z);
    } else if(defender===b.last) {
      restart(game,1-defender,localX(game,defender,9),b.y<mid?10:HEIGHT-10,'코너킥');
    } else restart(game,defender,localX(game,defender,58),mid,'골킥');

  }
}

// Forecast the crossing of the keeper's plane using the same drag and
// curling arc as freeFlight. Re-evaluate as the keeper steps out or retreats.
function keeperRead(b,distance,speed) {
  const ratio=clamp(airDrag*Math.max(0,distance)/speed,0,.95);
  const time=-Math.log1p(-ratio)/airDrag;
  const arc=t=>Math.sin(Math.PI*clamp(t/b.flight,0,1));
  const bend=b.curl && b.flight ? b.curl*(arc(b.elapsed+time)-arc(b.elapsed)) : 0;
  return {time,y:b.y+b.vy*travel(time,airDrag)+bend,
    z:Math.max(0,b.z+b.vz*time-GRAVITY*time*time*.5)};
}

function keeper(game,side,input,dt) {
  const b=game.b,dir=attack(game,side),opponent=b.last!==side;
  const level=side===1 ? game.botLevel||3 : 3;
  const rush=!!(input.move&KEY.keeper) && opponent;
  const gap=localX(game,side,b.x),depth=localX(game,side,game.gx[side]);
  const speed=-dir*b.vx,wide=b.y-mid;
  // Measure from the strike, not the ball's changing distance during flight.
  const range=b.destination?.shotRange||0;
  const shot=opponent && b.holder<0 && b.target<0 && speed>48 && (gap<320 || (range>0 && !b.header && !b.spill));
  const distanceBonus=shot && !b.header && !b.spill ? clamp((range-165)/175,0,1) : 0;
  // One extra physics step to read a redirected header. Clearances and
  // knock-downs have no shot flight and keep their normal handling.
  const headedShot=shot && b.header && b.flight>0 && !b.spill;
  const reaction=[0,.35,.24,.185,.165,.145][level]+(headedShot?1/60:0)-.065*distanceBonus;
  const read=shot && b.elapsed>=reaction ? keeperRead(b,gap-depth,speed) : null;
  const drop=opponent && b.aerial ? aerialPoint(b) : null;
  const claim=drop && drop.time>=0 && localX(game,side,drop.x)<74 &&
    localX(game,side,drop.x)>1 && Math.abs(drop.y-mid)<84 &&
    Math.hypot(drop.x-game.gx[side],drop.y-game.g[side])<9+drop.time*78;
  const through=opponent && b.target>=0 && b.destination?.through && !b.aerial && speed>0 &&
    localX(game,side,b.destination.x)<115 && Math.abs(b.destination.y-mid)<105 &&
    Math.hypot(game.gx[side]-b.destination.x,game.g[side]-b.destination.y)
      <dist(game.p[b.target],b.destination)*.88+6;
  const alone=opponent && b.holder>=0 && gap<165 && Math.abs(wide)<105 &&
    dist(game.p[nearest(game,side,b)],b)>24;
  let targetX=clamp(gap*.15,10,34),targetY=mid+clamp(wide*.26,-30,30);
  let pace=56,advancePace=56;
  if(shot) {
    // Hold depth on a drive. Backpedal under a descending chip.
    const retreat=read && ((read.z>22 && b.vz<0) || (b.curl && Math.abs(read.y-mid)>37));
    targetX=retreat?6:depth;
    advancePace=66;
    const cover=33+Math.min(6,depth*.13);
    const tracking=.687+level*.035+.033*smooth(.48,.85,b.elapsed)+.065*distanceBonus;
    targetY=read ? clamp(mid+(read.y-mid)*tracking,mid-cover,mid+cover) : game.g[side];
    pace=read ? 44+level*5 : 0;
  } else if(rush || claim || through) {
    const point=rush?b:claim?drop:b.destination;
    targetX=clamp(localX(game,side,point.x),8,rush?174:115);
    targetY=point.y;
    pace=advancePace=rush?94:83;
  } else if(alone) {
    // Cut the angle without chasing a wide forward out of the goalmouth.
    const closeDown=1-.62*smooth(25,105,Math.abs(wide));
    targetX=clamp(Math.min(gap,(35+(165-gap)*.21)*closeDown),9,54);
    targetY=mid+clamp(wide*targetX/Math.max(1,gap)+wide*.08,-38,38);
    pace=advancePace=77;
  }
  if(rush && shot) {
    targetX=clamp(gap,8,174);
    advancePace=94;
  }
  const recovering=Math.abs(game.dive[side])>.16 && !shot;
  game.gx[side]+=clamp(localX(game,side,targetX)-game.gx[side],-advancePace*dt,advancePace*dt);
  game.g[side]+=recovering ? game.dive[side]*74*dt : clamp(targetY-game.g[side],-pace*dt,pace*dt);
  game.dive[side]*=Math.exp(-dt*6);
  if(read && read.time<.21 && gap>=depth-4) {
    const stretch=clamp((targetY-game.g[side])/14,-1,1);
    if(Math.abs(stretch)>Math.abs(game.dive[side]))
      game.dive[side]+=clamp(stretch-game.dive[side],-dt*12,dt*12);
  }
  const offset=b.y-game.g[side];
  const extension=Math.abs(game.dive[side]);
  game.highSave??=[0,0];
  const inBox=gap<=165 && Math.abs(wide)<=201.6;
  const high=!inBox?0:claim ? clamp(1-drop.time/.32,0,1) :
    read && read.z>15 && gap>=depth-4 ? clamp(1-read.time/.25,0,1) : 0;
  game.highSave[side]=Math.max(high*(1-extension),game.highSave[side]-dt*5);
  const reach=shot?6.4+extension*4.5:claim?10:alone?9:7.5;
  // A keeper at full lateral stretch cannot simultaneously reach the bar.
  const sideways=Math.min(1,Math.abs(offset)/reach);
  const height=!inBox?9:claim?24:shot?20-extension*3.2-5.4*sideways**2:20.5;
  if(opponent && Math.hypot(b.x-game.gx[side],offset)<reach && b.z<height) {
    const impact=Math.hypot(b.vx,b.vy);
    const secure=inBox && b.holder<0 && Math.abs(offset)<(claim?9:7.8) && b.z<(claim?23:20.5) &&
      impact+.48*Math.abs(b.vz)+extension*52+Math.abs(offset)*4<(claim?266:215);
    b.directThrow=false;
    b.holder=-1;b.target=-1;b.last=side;b.loose=.18;
    b.buffer=null;b.offside=-1;b.destination=null;b.driven=false;
    b.pending=null;b.aerial=false;b.cross=false;b.header=false;b.curl=0;b.spill=false;
    if(secure) {
      Object.assign(b,{hold:.85,vx:0,vy:0,vz:0,loose:0,elapsed:0,flight:0});
      return;
    }
    // Push hard shots out toward the flank, away from central rebounds.
    const wing=Math.sign(Math.abs(wide)>6?wide:offset)||Math.sign(b.vy)||1;
    b.vx=dir*clamp(impact*.34,52,122);
    b.vy=wing*clamp(impact*.37+Math.abs(offset)*3,48,145);
    b.vz=18+extension*12;
  }
}

// Secure the ball at chest level, then distribute to an open teammate.
function keeperPossession(game,dt) {
  const b=game.b,side=b.last,dir=attack(game,side);
  game.control[side]+=dt;
  game.dive[side]*=Math.exp(-dt*9);
  if(game.highSave) game.highSave[side]=Math.max(0,game.highSave[side]-dt*5);
  const blend=1-Math.exp(-dt*22);
  b.x+=(game.gx[side]+dir*4-b.x)*blend;
  b.y+=(game.g[side]-b.y)*blend;
  b.z+=(12-b.z)*blend;
  b.hold=Math.max(0,b.hold-dt);
  if(b.hold) return;
  let best,cost=Infinity;
  for(const i of squads[side]){
    const p=game.p[i],length=dist(p,b);
    const flight=Math.max(.5,length/190);
    const route={x:p.x,y:p.y,flight,loft:true};
    const pressure=dist(p,game.p[nearest(game,1-side,p)]);
    const score=Math.abs(length-155)+laneRisk(game,side,b,route)*130+
      Math.max(0,48-pressure)*4+(dir*(p.x-b.x)<35?200:0)+(p.slide?300:0);
    if(score<cost) {cost=score;best={...route,i};}
  }
  const {x,y,i,flight}=best;
  const roll=travel(flight,airDrag);
  Object.assign(b,{vx:(x-b.x)/roll,vy:(y-b.y)/roll,vz:GRAVITY*.5*flight-b.z/flight,
    target:i,destination:{x,y},flight,elapsed:0,loose:.12,aerial:true,challenger:-1,airOffside:[]});
  game.selected[side]=i;
  selectDrop(game);
}

// Evaluate impact in the receiver's frame. Only a rushed or awkward
// touch spills loose. No random rolls, so both clients see the same result.
function firstTouch(game,i,input) {
  const b=game.b,p=game.p[i];
  if(b.target<0 || !b.destination) return 0;
  const rx=b.vx-p.vx,ry=b.vy-p.vy;
  const speed=Math.hypot(rx,ry);
  const nx=rx/(speed||1),ny=ry/(speed||1);
  const cut=clamp(((b.x-p.x)*ny-(b.y-p.y)*nx)/reachBall,-1,1);
  const rival=(i&1)!==b.last;
  // Estimate the instant the ball entered reach within this physics step.
  const depth=(p.x-b.x)*nx+(p.y-b.y)*ny;
  const entry=reachBall*Math.sqrt(Math.max(0,1-cut*cut));
  const arrival=b.elapsed-clamp((entry-depth)/Math.max(speed,1),0,1/60);
  const rush=1-smooth(.075,.34,arrival);
  const sideOffset=(b.x-p.x)*p.fy-(b.y-p.y)*p.fx;
  p.trapFoot=Math.sign(sideOffset)||p.touchFoot||1;
  const pressure=1-smooth(8,23,dist(p,game.p[nearest(game,1-(i&1),p)]));
  const fatigue=1-p.energy,lean=p.balance?Math.hypot(p.balance.x,p.balance.y):0;
  const pace=smooth(130,260,speed);
  const awkward=pressure*.23+lean*.32+fatigue*.16+Math.abs(cut)*.18;
  const [dx,dy]=direction(input.move,input.stick);
  const turn=Math.max(0,-dx*nx-dy*ny);
  const sprint=input.move&KEY.sprint?1:0;
  const cushion=(input.move&KEY.jockey) ? .22 : 0;
  let load;
  if(rival) {
    // A square interception can be trapped. A fast pass clipping a boot glances off.
    load=pace*(.14+Math.abs(cut)*1.13+lean*.3);
  } else if(b.destination.back!=null) {
    const blind=b.destination.back*rush;
    const prepared=b.buffer?.i===i ? .12 : 0;
    const short=1-smooth(.12,.32,arrival);
    load=pace*(rush*(.36+speed/570)+blind*.23+awkward+turn*.2+sprint*.14-cushion-prepared)
      +short*smooth(218,265,speed)*(.10+.19*b.destination.back);
  } else {
    // High dropping balls are harder to cushion when landing under pressure.
    const drop=smooth(24,76,-b.vz);
    load=drop*(.44+awkward+.18*sprint+.22*turn-cushion);
  }
  if(load<.36) return 0;
  if(load<.92) return (load-.36)/.56;
  const severity=clamp((load-.92)*1.6,0,1);
  const glance=rival?cut:clamp(cut*1.4+.24*p.trapFoot,-1,1);
  const along=rival?.08+.38*Math.abs(cut):-.18-.09*severity;
  const across=rival ? glance*.43 : (Math.sign(glance)||1)*(.18+.12*Math.abs(glance));
  const impulse=clamp(speed+Math.abs(b.vz)*.5,120,340);
  Object.assign(b,{vx:p.vx*.55+impulse*(along*nx+across*ny),
    vy:p.vy*.55+impulse*(along*ny-across*nx),vz:b.z>6?-12:30+severity*14,z:b.z,spill:true,
    holder:-1,target:-1,last:i&1,buffer:null,pending:null,destination:null,
    flight:0,elapsed:0,offside:-1,curl:0,loose:0,directThrow:false,
    driven:false,aerial:false,cross:false,header:false});
  game.selected[i&1]=i;
  game.shield=0;
  p.trap=.22;p.trapKind=b.z>=10.5?'chest':b.z>=4.5?'thigh':'foot';
  p.recoverTouch=.38+.16*severity;
  shiftWeight(p,nx,ny,2+severity*4);
  return -1;
}

// Possession marks the runner chasing the next touch. It does not constrain
// the ball's position. A long touch can be intercepted or run out of play.
function runWithBall(p,b,input,dx,dy,strength,dt) {
  if(p.trapKind && p.trapKind!=='foot' && (b.z>1 || p.settle>0)) {
    // Take a balancing step under a descending touch instead of sprinting
    // away before the ball is playable.
    const gap=dist(p,b);
    if(gap>5) chase(p,b.x+b.vx*.12,b.y+b.vy*.12,48,dt);
    else movePlayer(p,0,0,0,dt);
    p.drive=0;
    return;
  }
  const moving=dx||dy;
  const sprint=(input.move&KEY.sprint)&&p.energy>.04;
  const pace=(input.move&KEY.jockey ? 38 : sprint ? 86 : 60)*strength;
  const gap=dist(p,b);
  const ux=(b.x-p.x)/(gap||1),uy=(b.y-p.y)/(gap||1);
  const turn=dx*ux+dy*uy;
  const braking=p.touchAge!=null && pace<(p.lastPace||0)-12;
  const recover=gap>reachBall && (p.touchAge==null || !moving || braking || turn<.84 || b.pending || gap>14);
  p.energy=clamp(p.energy+(sprint && moving?-.117:.045)*dt,0,1);
  p.drive=moving?pace:0;
  p.driveX=dx;p.driveY=dy;
  if(recover) {
    const balance=Math.min(1,Math.hypot(p.balance?.x||0,p.balance?.y||0));
    const limit=108-14*(1-p.energy)-balance*16;
    movePlayer(p,ux,uy,Math.min(limit,Math.hypot(b.vx,b.vy)+42),dt);
  }
  else if(moving) {
    // Ease off on contact, then accelerate onto the rolling ball.
    const catchUp=p.touchAge==null?1:1-.28*(1-smooth(0,.16,p.touchAge));
    movePlayer(p,dx,dy,pace*catchUp,dt);
  } else movePlayer(p,0,0,0,dt);
}

function carry(game,p,b,dt) {
  if(p.feint || p.fake) {
    // A trick is a choreographed sequence of close inside/outside touches.
    const pose=p.feint?skillPose(p):null;
    const fx=pose?p.axisX??p.fx:p.fx,fy=pose?p.axisY??p.fy:p.fy;
    const along=pose?pose.ball:4.2+2.7*Math.cos(p.fake/.46*Math.PI*2);
    const across=pose?pose.across:0;
    const rate=-Math.expm1(-48*dt)/dt;
    b.vx=(p.x+fx*along-fy*across-b.x)*rate;
    b.vy=(p.y+fy*along+fx*across-b.y)*rate;
    b.x+=b.vx*dt;b.y+=b.vy*dt;
    b.z=b.vz=0;
    p.touchAge=null;p.drive=0;
    return;
  }
  if(p.touchAge!=null) p.touchAge+=dt;
  freeFlight(b,dt);
  const gap=dist(p,b);
  if(gap>19) {
    Object.assign(b,{holder:-1,target:-1,loose:.04,elapsed:0,flight:0,pending:null});
    p.touchAge=null;
    return;
  }
  if(b.pending && tryVolley(game,b.holder,b.pending)) return;
  if(gap>reachBall || p.settle>0 || b.z>1) return;
  if(p.trapKind && p.trapKind!=='foot') {
    p.trapKind='foot';
    p.trap=.18;
    b.z=b.vz=0;
    b.vx*=.55;b.vy*=.55;
    p.softTouch=.045;
  }
  if(b.pending){
    const order=b.pending;b.pending=null;
    if(order.action==='skill') startSkill(game,b.holder,order);
    else kick(game,b.holder,order.action,order);
    return;
  }
  if(p.softTouch>0) return;
  const speed=p.drive||0;
  const fx=p.driveX,fy=p.driveY;
  const ahead=(b.x-p.x)*fx+(b.y-p.y)*fy;
  if(speed<3){
    const roll=Math.hypot(b.vx,b.vy);
    if(roll>1){
      // A closing boot absorbs most of the roll; the sole finishes the stop.
      p.trap=.18;
      const residual=roll>28 ? .13 : 0;
      b.vx*=residual;b.vy*=residual;
      if(residual) {
        p.softTouch=.09;
      }
    }
    p.touchAge=null;
    return;
  }
  const turning=ahead<gap*.6;
  const caught=(ahead<3.4 || speed<(p.lastPace||0)-12) && p.touchAge>.11;
  if(p.touchAge!=null && p.touchAge<p.touchSpan && !caught && !turning) return;
  if(p.touchAge!=null && p.touchAge<.095) return;
  const sprint=clamp((speed-60)/26,0,1);
  // Brake with the sole before pushing a fast moving ball back the other way.
  const incoming=b.vx*fx+b.vy*fy;
  if(turning && incoming< -38 && p.touchAge!=null) {
    b.vx*=.12;b.vy*=.12;
    p.trap=.2;p.softTouch=.095;p.touchAge=null;
    return;
  }
  p.strideCount=((p.strideCount||0)+1)%12;
  const rhythm=Math.sin(p.strideCount*2.31+p.number*.73);
  const interval=turning ? .25 : clamp(.24+speed*.0038+.12*sprint,.28,.69)
    +rhythm*(.013+.028*sprint);
  const foot=turning ? Math.sign((b.x-p.x)*p.fy-(b.y-p.y)*p.fx)||1 :
    p.touchSpan>.55 ? -(p.touchFoot||1) : p.touchFoot||1;
  // A long touch takes three steps. Lead the opposite boot, which
  // will meet the rolling ball after the third step.
  const nextFoot=interval>.55 ? -foot : foot;
  // The foot meets a rolling ball at a slightly different angle each stride.
  // All variation comes from the simulated contact, never a random roll.
  const along=p.vx*fx+p.vy*fy;
  const sideSpeed=b.vx*fy-b.vy*fx;
  const cut=clamp(Math.abs(sideSpeed)/82,0,1);
  const lean=Math.hypot(p.balance?.x||0,p.balance?.y||0);
  const pressure=1-smooth(8,22,dist(p,game.p[nearest(game,1-b.last,p)]));
  const strain=clamp(.36*(1-p.energy)+.44*pressure+.55*lean+.42*cut,0,1);
  const close=smooth(38,64,speed);
  const lane=nextFoot*(turning?4.4:1.5+close*.36*rhythm+strain*.9);
  const run=speed*interval+(along-speed)*.065-speed*.018;
  const extra=close*(.75*rhythm+.58*sprint)+strain*(1.35+2.4*sprint);
  const forward=4.35+Math.max(0,run+extra);
  const dx=p.x+forward*fx+lane*fy-b.x;
  const dy=p.y+forward*fy-lane*fx-b.y;
  const d=Math.hypot(dx,dy)||1;
  const glide=travel(interval);
  const launch=Math.min(151,(d+turf*(interval-glide)/dragRate)/glide);
  const carryOver=clamp(.035+strain*.07,0,.12)*sideSpeed;
  b.vx=dx/d*launch+fy*carryOver;
  b.vy=dy/d*launch-fx*carryOver;
  b.z=b.vz=0;
  p.touchAge=0;p.touchSpan=interval;p.touchFoot=foot;p.lastPace=speed;
}

function step(game,inputs,dt) {
  const b=game.b;
  if(game.block && (b.holder>=0 || b.last!==game.block.side)) game.block=null;
  if(b.holder<0) selectDrop(game);
  if(game.setPiece && b.holder>=0) {
    const side=b.last;
    if(game.wall) {
      const defence=inputs[1-side];
      const [,vertical]=direction(defence.move,defence.stick);
      if(vertical && arrangeWall(game,clamp(game.wall.shift+vertical*dt*20,-17,17))) protectRestart(game);
    }
    handleActions(game,1-side,inputs[1-side]);
    handleActions(game,side,inputs[side]);
    if(game.setPiece) {
      game.setTime-=dt;
      if(game.setTime>0) return;
      kick(game,b.holder,'pass',{...blankInput(),power:.35,aim:game.setPiece==='킥오프'?(attack(game,side)>0?KEY.left:KEY.right):0});
    }
  }
  game.shield=Math.max(0,game.shield-dt);
  for(let side=0;side<2;side++) {
    game.tactic[side]=inputs[side].tactic||0;
    handleActions(game,side,inputs[side]);
    teamStep(game,side,inputs[side],dt);
  }
  jostle(game,dt);
  separate(game.p);
  if(b.spill && b.elapsed>1.1) b.spill=false;
  if(b.hold) return keeperPossession(game,dt);
  const before={x:b.x,y:b.y,z:b.z};
  if(b.holder>=0) {
    const p=game.p[b.holder];
    game.control[b.last]+=dt;
    carry(game,p,b,dt);
  } else {
    const previous=b.elapsed||0;
    b.elapsed=previous+dt;
    freeFlight(b,dt);
    if(b.curl && b.flight) {
      const arc=t=>Math.sin(Math.PI*Math.min(1,t/b.flight));
      b.y+=b.curl*(arc(b.elapsed)-arc(previous));
    }
    b.loose=Math.max(0,b.loose-dt);
  }
  wallContact(game,before);
  boundary(game,before);
  if(!game.pause) challengeContact(game);
  if(game.pause) return;
  keeper(game,0,inputs[0],dt);
  keeper(game,1,inputs[1],dt);
  if(b.holder>=0 || b.hold) return;
  if(aerialContact(game)) return;
  if(b.target>=0 && b.elapsed>b.flight+1.65) {
    b.target=-1;b.buffer=null;b.destination=null;
  }
  if(b.target<0 && b.loose===0 && !dropPoint(b)) {
    for(const side of [0,1]) {
      if(game.left>(game.switchUntil?.[side]??Infinity)) continue;
      const selected=game.p[game.selected[side]];
      const next=defensiveTarget(game,side);
      if(next!==game.support?.[side] && dist(selected,b)>dist(game.p[next],b)+85) game.selected[side]=next;
    }
  }
  const dropping=b.target>=0 && b.vz<0 && !b.cross && b.z<=15.5;
  if((b.z>8 && !dropping) || (b.loose && b.target<0)) return;
  let best=-1,gap=Infinity;
  const rolling=b.z<4 && Math.hypot(b.vx,b.vy)<185;
  for(let i=0;i<game.p.length;i++){
    const player=game.p[i],side=i&1;
    if(player.recoverTouch>0 || player.slide || player.stumble>.22 || (b.loose && side===b.last)) continue;
    if(b.target>=0 && b.destination?.passer===i && b.elapsed<b.flight*(b.destination.arrival?1:.75)) continue;
    const upper=dropping && b.z>8;
    if(upper && (i!==b.target || player.tackle || player.jump || player.stumble)) continue;
    const d=dist(player,b);
    if(upper && d>(b.z>=10.5?3.9:5.4)) continue;
    if(upper && b.z>=10.5 && player.fx*b.vx+player.fy*b.vy>35) continue;
    if(d>=gap || d>=10.6) continue;
    const relative=Math.hypot(b.vx-player.vx,b.vy-player.vy);
    const radius=b.target<0?6.8:side!==b.last ? (b.driven?6.6:7.6)
      : i===b.target ? reachBall : 6.8-clamp((relative-145)/65,0,2.4);
    // A controlled runner can stretch a foot for a low ball. Keep the
    // standard range for tackles, shots and non-selected teammates.
    let reach=radius;
    if(rolling && i===game.selected[side] && !player.tackle && !player.stumble){
      const [dx,dy]=direction(inputs[side].move,inputs[side].stick);
      const toward=(dx*(b.x-player.x)+dy*(b.y-player.y))/(d||1);
      const help=dx||dy?smooth(-.48,.4,toward):i===b.target?0:.55;
      reach+=3*help*(1-.55*smooth(165,270,relative));
    }
    if(d<reach) {best=i;gap=d;}
  }
  if(best>=0) {
    // A fast shot striking a defender obliquely tends to ricochet instead
    // of dropping dead at the defender's feet.
    const marker=game.p[best],speed=Math.hypot(b.vx,b.vy);
    if((best&1)!==b.last && b.target<0 && speed>185 && gap>0){
      const nx=(marker.x-b.x)/gap,ny=(marker.y-b.y)/gap;
      const impact=nx*b.vx+ny*b.vy;
      if(impact>0){
        b.vx=(b.vx-1.48*impact*nx)*.64;
        b.vy=(b.vy-1.48*impact*ny)*.64;
        b.vz=12+impact*.065;b.curl=0;b.loose=.115;
        b.directThrow=false;
        b.last=best&1;b.offside=-1;b.header=false;b.destination=null;
      }
      return;
    }
    if(b.offside===best) restart(game,1-(best&1),b.x,b.y,'오프사이드');
    else {
      const queued=b.buffer;
      if(queued?.i===best && tryVolley(game,best,queued)) return;
      const control=firstTouch(game,best,inputs[best&1]);
      if(control<0) return;
      const rx=b.vx-marker.vx,ry=b.vy-marker.vy;
      const height=b.z,vertical=b.vz;
      const body=vertical<0 && height>=4.5;
      const kind=body ? (height>=10.5?'chest':'thigh') : 'foot';
      collect(game,best);
      if(queued?.i===best && !body) kick(game,best,queued.action,queued);
      else {
        // A first touch redirects part of the incoming velocity. Let a
        // descending ball reach the grass instead of snapping it to zero.
        const cushion=!!(inputs[best&1].move&KEY.jockey);
        const force=smooth(55,220,Math.hypot(rx,ry));
        const drop=smooth(12,65,-vertical);
        marker.trapKind=kind;
        if(body) {
          // Keep the height and let gravity bring the ball down in front
          // of the player. Heavy or off-balance contacts travel farther.
          const chest=kind==='chest';
          const speed=Math.hypot(rx,ry)||1;
          const front=clamp(-(rx*marker.fx+ry*marker.fy)/speed,0,1);
          const spill=(cushion?.65:1)*(5+7*control+3*force);
          b.z=height;
          b.vz=Math.min(-4,vertical*(chest?.19:.32));
          b.vx=marker.vx*.68+spill*(front*marker.fx+(1-front)*rx/speed);
          b.vy=marker.vy*.68+spill*(front*marker.fy+(1-front)*ry/speed);
          // A rushed reception may strike the turf once before the next touch.
          const falling=(b.vz+Math.sqrt(b.vz*b.vz+2*GRAVITY*height))/GRAVITY;
          marker.settle=falling+(control>.32 && !cushion ? .14 : -.035);
          game.shield=.08;
          if(queued?.i===best) b.pending=queued;
        } else {
          const retained=(.045+.052*force+.10*control)*(cushion?.52:1);
          b.vx+=rx*retained;
          b.vy+=ry*retained;
          b.z=height;
          b.vz=height>0 ? Math.min(-4,vertical*.42) : 0;
          marker.softTouch=(.045+.063*force+.045*drop)*(cushion?.7:1);
          if(control>0) {
            marker.settle=.035+.10*control;
            game.shield=.19-.15*control;
          } else game.shield=.25-.10*force-.06*drop;
        }
      }
    }
  }
}

export function advance(game,inputs,ms) {
  if(game.done) return;
  let remaining=clamp(ms,0,500);
  if(game.pause) {
    if(game.finish && game.pause<=GOAL_PAUSE-GOAL_LIVE &&
       inputs.some(k=>k.skipGoal===game.score[0]+game.score[1])) game.pause=Math.min(game.pause,1);
    const wait=Math.min(game.pause,remaining);
    if(game.finish && wait>0) followGoal(game,wait);
    game.pause-=wait;remaining-=wait;
    if(game.pause) return;
    if(game.finish) {
      delete game.finish;
      if(game.left<=0) {game.goal=-1;game.done=true;return;}
      if(game.half===1 && game.left===MATCH_MS/2) {
        game.goal=-1;game.break=true;game.pause=4000;game.restart='하프타임';return;
      }
    }
    if(game.break) {
      game.break=false;
      game.half=2;
      for(const p of game.p) p.energy+=.40*(1-p.energy);
      kickoff(game,1);
    } else if(game.goal>=0) kickoff(game,1-game.goal);
    if(!game.setPiece) {
      game.setPiece='킥오프';
      game.setTime=5;
    }
    game.goal=-1;game.restart='';
    game.used=inputs.map(input=>({...input}));
  }
  while(remaining>.001&&!game.pause&&!game.done) {
    const end=game.half===1?MATCH_MS/2:0;
    const delta=Math.min(remaining,1000/60,game.left-end);
    step(game,inputs,delta/1000);
    if(!game.setPiece) game.left-=delta;
    remaining-=delta;
    if(game.left<=end+.001) {
      game.left=end;
      if(game.finish) return;
      game.setPiece='';
      if(end) {
        game.break=true;
        game.pause=4000;
        game.restart='하프타임';
      } else {game.done=true;game.pause=0;}
    }
  }
}

// Practice decisions use the same shot and pass commands as the player.
const profiles=[
  null,
  {delay:820,press:700,range:104,switchGap:95,wait:2250},
  {delay:190,press:275,range:140,switchGap:56,wait:1800},
  {delay:0,press:230,range:179,switchGap:28,wait:1420},
  {delay:0,press:135,range:200,switchGap:18,wait:800},
  {delay:0,press:65,range:225,switchGap:9,wait:460}
];

function botOutlet(game,i,level,pressure) {
  const p=game.p[i],dir=attack(game,1);
  let best=null,highest=pressure?-95:level===5?78:88;
  for(const j of squads[1]) {
    if(i===j) continue;
    const mate=game.p[j],gap=dist(mate,p);
    const gain=(mate.x-p.x)*dir;
    if(gap<38 || gap>320 || gain<(pressure?-175:-65) || mate.slide || mate.stumble) continue;
    const space=dist(mate,game.p[nearest(game,0,mate)]);
    if(space<(pressure?10:18)) continue;
    const through=gain>50 && (mate.run>0 || localX(game,0,mate.x)<310);
    const action=through?'through':'pass';
    const power=clamp((gap-(through?75:42))/300,.19,.86);
    const aimStick=[(mate.x-p.x)/gap,(mate.y-p.y)/gap];
    const plan=targetPlan(game,i,action,{power,aimStick,preferred:j});
    if(plan.target!==j || plan.offside || plan.risk>(pressure?.96:.78)) continue;
    const score=gain*.68+Math.min(65,space)-plan.risk*105
      -(Math.abs(mate.y-mid)-Math.abs(p.y-mid))*.24+(through?24:0);
    if(score>highest) {
      best={action,power,aimStick,preferred:j,driven:level===5&&!through&&gap>98};
      highest=score;
    }
  }
  return best;
}

export function botInput(game,input,dt) {
  if(game.pause||game.done) return;
  const level=game.botLevel||3,profile=profiles[level];
  const b=game.b,i=game.selected[1],p=game.p[i];
  const forward=attack(game,1)>0?KEY.right:KEY.left;
  input.wait=Math.max(0,(input.wait||0)-dt);
  input.scan=Math.max(0,(input.scan||0)-dt);
  input.move=0;
  input.aimStick=null;input.preferred=-1;input.driven=input.finesse=false;input.shot='';input.combo=false;
  if(b.hold) return;
  if(game.setPiece) {
    if(b.last===1 && game.setTime<3.9-profile.delay/1000) {
      if(game.wall && level>=3) {
        input.aim=game.g[0]<mid?KEY.down:KEY.up;
        input.finesse=true;input.power=.64;input.kick++;input.wait=550;
        return;
      }
      input.aim=game.setPiece==='킥오프'?(forward===KEY.left?KEY.right:KEY.left):0;
      if(level===2 && game.setPiece==='킥오프') input.aim|=KEY.up;
      input.power=.4;input.pass++;input.wait=level===2?360:700;
    }
    return;
  }
  if(input.owner!==b.last) {
    input.owner=b.last;
    input.reaction=profile.delay;
    input.scan=0;
  }
  input.reaction=Math.max(0,(input.reaction||0)-dt);
  if(input.reaction) return;
  const nearestRival=game.p[nearest(game,0,p)];
  const gap=dist(nearestRival,p);
  const pressed=b.holder===i && gap<34+(level-3)*7;
  input.pressureMs=pressed ? (input.pressureMs||0)+dt : 0;
  if(aerialChance(game,1) && b.cross && !b.buffer && level>=2) {
    input.kick++;input.aim=p.y<mid?KEY.down:KEY.up;input.power=.46;
  } else if(b.holder===i) {
    const range=localX(game,0,p.x),wide=Math.abs(p.y-mid);
    input.move=forward | (p.y>mid+35?KEY.up:p.y<mid-35?KEY.down:0);
    if(level>=4 && p.energy>.18 && gap>33 && range>110) input.move|=KEY.sprint;
    if(b.pending || (input.wait && (level<4 || range>profile.range))) return;
    const pressure=input.pressureMs>=profile.press;
    if(range<profile.range && wide<138) {
      input.kick++;
      input.power=[.43,.56,.34,.64][game.shots[1]%4];
      input.aim=game.shots[1]%3===0?forward:p.y<mid?KEY.down:KEY.up;
      if(level<=2) {
        input.power=level===1?.24:.36;
        if(level===1) input.aim=forward;
      } else if(level>=4) {
        input.aim=game.g[0]>mid?KEY.up:game.g[0]<mid?KEY.down:p.y<mid?KEY.down:KEY.up;
        input.power=level===5?.69:.63;
        if(range>125 && (level===5 || game.shots[1]%2===0)) input.shot='power';
      }
      input.wait=600;
    } else if(level>=4 && !input.scan) {
      input.scan=level===5?100:220;
      if(range<230 && wide>152 && targetPlan(game,i,'lob',{power:.52,aim:0}).cross) {
        input.lob++;input.aim=0;input.power=.52;input.wait=profile.wait;
        return;
      }
      const outlet=botOutlet(game,i,level,pressure);
      if(outlet) {
        input[outlet.action]++;input.aim=0;input.power=outlet.power;
        input.aimStick=outlet.aimStick;input.preferred=outlet.preferred;
        input.driven=outlet.driven;input.combo=level===5 && outlet.action==='pass';
        input.wait=profile.wait;
      } else if(pressure && !p.skillRest && !p.feint) {
        if((input.skill+input.lob)%2===0) {
          input.skill++;input.trick=level===5?'roulette':'feint';input.wait=550;
        } else {
          input.aim=forward|(p.y<mid?KEY.down:KEY.up);
          input.power=.43;input.lob++;input.wait=profile.wait;
        }
      }
    } else if(level<=3 && (pressure||wide>211)) {
      input.aim=forward|(p.y<mid?KEY.down:KEY.up);
      input.pass++;input.wait=profile.wait;
    }
  } else if(b.last===0||b.target<0) {
    if(dropPoint(b)) {input.move=KEY.press;return;}
    const point=pressurePoint(game,1,p);
    const best=nearest(game,1,point);
    if(best!==i && dist(p,point)>dist(game.p[best],point)+profile.switchGap) game.selected[1]=best;
    const defender=game.p[game.selected[1]];
    if(level>1 || dist(defender,b)<85) input.move=KEY.press;
    if(level>=4 && b.holder>=0 && dist(defender,b)<(level===5?86:48)) {
      const helper=nearest(game,1,b,game.selected[1]);
      if(dist(game.p[helper],b)<(level===5?145:86)) input.move|=KEY.support;
    }
  }
}

export function cleanInput(input) {
  if(!input || typeof input!=='object') return null;
  const { move, power, finesse } = input;
  input.skill ??= 0;
  input.hard ??= 0;
  if (Number.isSafeInteger(move) && move >= 0 && move < 1024
      && ACTIONS.every(action => Number.isSafeInteger(input[action]) && input[action] >= 0)) {
    return {
      skipGoal:Number.isSafeInteger(input.skipGoal)?input.skipGoal:0,
      pulse:Number.isSafeInteger(input.pulse) && input.pulse>0?input.pulse:0,
      aim: Number.isInteger(input.aim) ? input.aim & 15 : 0,
      stick: stickVector(input.stick),
      aimStick: stickVector(input.aimStick),
      trick: validTrick(input.trick),
      driven: input.driven===true,
      shot: ['chip','power','fake'].includes(input.shot) ? input.shot : '',
      combo: input.combo === true,
      preferred: Number.isInteger(input.preferred) ? input.preferred : -1,
      intent: ['attack','defend'].includes(input.intent) ? input.intent : '',
      tactic: [-1,0,1].includes(input.tactic) ? input.tactic : 0,
      move, power: Number.isFinite(power) ? Math.max(0, Math.min(1, power)) : 0, finesse: finesse === true,
      ...Object.fromEntries(ACTIONS.map(action => [action, input[action]]))
    };
  }
  return null;
}

// A fixed network tick covers two 60 Hz physics steps, regardless of when
// an HTTP request arrived or how often the device drew the pitch.
export const MATCH_HZ=30;
export const wallFrame=ms=>Math.floor(ms*MATCH_HZ/1000);
export function stepMatch(game,keys) {
  advance(game,keys,1000/MATCH_HZ);
}
const controls=['move','stick','aim','aimStick','power','finesse','combo','preferred','intent','tactic','shot','trick','driven','pulse',...ACTIONS];
// Pulse orders packets but does not change the simulated input.
export function sameControls(a,b) {
  if(a===b) return true;
  if(!a || a.skipGoal!==b.skipGoal) return false;
  for(const field of controls) {
    if(field==='pulse' || a[field]===b[field]) continue;
    if(field!=='stick' && field!=='aimStick') return false;
    if(a[field]?.[0]!==b[field]?.[0] || a[field]?.[1]!==b[field]?.[1]) return false;
  }
  return true;
}
export function packControls(keys) {
  const packed=controls.map(k=>keys[k]??null);
  if(keys.skipGoal) packed.push(keys.skipGoal);
  return packed;
}
export function readControls(values) {
  if(!Array.isArray(values) || (values.length!==controls.length && values.length!==controls.length+1)) return null;
  return cleanInput({...Object.fromEntries(controls.map((k,i)=>[k,values[i]])),skipGoal:values[controls.length]});
}
