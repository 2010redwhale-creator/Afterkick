import { netWave, DISPLAY_SCALE, BOOT_LENGTH, BOOT_WIDTH, BOOT_HEIGHT, WIDTH, HEIGHT, PITCH_MARGIN, cameraSpan, VIEW_TILT, playerHeight, skillPose, challengePose, trapPose, aerialPoint, GOAL, BAR, DISPLAY_BALL_RADIUS, POST, GRAVITY } from './engine.js';
import * as T from './three.js';

const cyan = 0x37dfff;
const coral = 0xff423a;
const lime = 0xcbff52;
const white = 0xfaffff;
const cube = new T.BoxGeometry();
const sphere = new T.SphereGeometry(1, 10, 7);
const tube = new T.CylinderGeometry(.93,1,1,10);
const jersey = new T.CylinderGeometry(1,.78,1,12);
const disc = new T.CircleGeometry(1,16);
const cloth = new Map();

// Normalized heel-to-toe sections. Keep the sole flat and the toe lower
// than the instep. All 44 boots share this geometry and one draw call.
function bootGeometry(){
  const sections=[
    [0,0,.46,.46],[.045,.33,.04,.84],[.18,.42,0,1],
    [.34,.41,0,.97],[.54,.435,0,.74],[.72,.5,.01,.57],
    [.88,.43,.045,.51],[.97,.24,.12,.39],[1,0,.25,.25]
  ];
  const vertices=[],indices=[],count=12;
  sections.forEach(([along,halfWidth,base,top],i)=>{
    for(let j=0;j<count;j++){
      const angle=j*2*Math.PI/count;
      const height=Math.max(0,(Math.sin(angle)+.52)/1.52);
      vertices.push(halfWidth*Math.cos(angle),base+height*(top-base),along-.24);
      if(i===0)continue;
      const a=(i-1)*count+j,b=(i-1)*count+(j+1)%count;
      indices.push(a,b,a+count,b,b+count,a+count);
    }
  });
  const shape=new T.BufferGeometry();
  shape.name='boot';
  shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}
const shoe=bootGeometry();
const calf=new T.CylinderGeometry(1,.66,1,10);

function mesh(parent, geometry, color, x, y, z, w, h, depth) {
  if (!cloth.has(color)) cloth.set(color, new T.MeshLambertMaterial({color}));
  const item = new T.Mesh(geometry, cloth.get(color));
  item.position.set(x, y, z);
  item.scale.set(w, h, depth);
  parent.add(item);
  return item;
}

function joint(parent, x, y, z) {
  const pivot = new T.Group();
  pivot.position.set(x, y, z);
  parent.add(pivot);
  return pivot;
}

function shadow(parent, radius) {
  const item = new T.Mesh(new T.CircleGeometry(radius, 20),
    new T.MeshBasicMaterial({color:0x031e10, transparent:true, opacity:.43, depthWrite:false}));
  item.rotation.x = -Math.PI / 2;
  item.scale.y = .64;
  item.position.y = .24;
  parent.add(item);
  return item;
}

function athlete(scene, index) {
  const root = joint(scene, 0, 0, 0);
  const hips=joint(root,0,22,0);
  const body=joint(hips,0,0,0);
  // Normalise the rig using the sole and crown in the standing pose.
  const hairHeight=1.63+(index%3)*.26;
  const crown=21.65+(22+hairHeight)*Math.cos(.09)+.15*Math.sin(.09);
  const rigScale=playerHeight(index)/crown;
  root.scale.setScalar(rigScale*DISPLAY_SCALE);
  const shade=mesh(root,disc,0x24472a,0,.21,0,7,4,1);
  shade.rotation.x=-Math.PI/2;
  const shirt = index<20 ? [cyan,coral][index%2] : [0xffda39,0xb68aff][index-20];
  const skin = [0xba7752,0xe4ae86,0x8d5337,0xd29165,0x965838,0xe9af84][index%6];
  const shorts = index % 2 ? 0xfff6e8 : 0x102542;
  mesh(body, jersey, shirt, 0, 8, 0, 5.7, 14.5, 3.55);
  mesh(body, tube, skin, 0, 16, 0, 2, 4, 2);
  mesh(body, tube, shorts, 0, 15, 0, 2.8, 1, 2.5);
  mesh(body, tube, shorts, 0, 1, 0, 5.6, 1.6, 3.6);
  const head=joint(body,0,16,0);
  mesh(head, sphere, skin, 0, 4, .36, 2.25, 3.15, 2.6);
  const hair=[0x241916,0x37221c,0x19171c,0x6e462a][index%4];
  mesh(head,sphere,hair,0,6,-.15,2.42,hairHeight,2.76);
  mesh(head,sphere,skin,0,3.7,2.79,.51,.65,.54);
  mesh(body,tube,white,0,14.7,0,3.2,.85,2.8);
  mesh(body,cube,shorts,0,8,-3.53,1.8,6.2,.55);
  mesh(body,cube,white,2.45,11,3.3,.95,1.55,.8);
  const boot=[0xffcf27,0xebfaff,0x201d2d,0xff632c][(index>>1)%4];
  mesh(hips, sphere, shorts, 0, .1, 0, 5.45, 4, 3.62);
  const limbs = [-1,1].map(sign => {
    const arm = joint(body, sign * 5, 13, 0);
    arm.rotation.z = sign * .25;
    mesh(arm, sphere, shirt, 0, -3, 0, 2.14, 4.3, 2.18);
    mesh(arm,tube,skin,0,-7,0,1.42,4,1.45);
    mesh(arm,tube,shorts,0,-5.8,0,1.94,1.25,1.94);
    mesh(body,cube,shorts,sign*4.72,8,0,.9,11,1.4);
    const elbow=joint(arm,0,-8.5,0);
    mesh(elbow,tube,skin,0,-3,0,1.21,7,1.25);
    mesh(elbow,sphere,skin,0,-6.6,0,1.19,1.9,1.23);
    const thigh = joint(hips, sign * 2.48, 0, 0);
    mesh(thigh, tube, shorts, 0, -4, 0, 2.52, 8.4, 2.7);
    mesh(thigh, sphere, skin, 0, -9, 0, 1.86, 3.4, 2.13);
    const shin = joint(thigh, 0, -10, 0);
    mesh(shin, calf, shirt, 0, -5.65, 0, 1.5, 8.85, 1.68);
    mesh(shin,tube,white,0,-3,0,1.53,1.1,1.7);
    const ankle=joint(shin,0,-10,0);
    mesh(ankle,shoe,boot,0,-1.76,0,BOOT_WIDTH/rigScale,BOOT_HEIGHT/rigScale,BOOT_LENGTH/rigScale);
    return {arm, elbow, thigh, shin, ankle, sign};
  });
  let phase = (index*.618034%1)*2*Math.PI;
  let stride = 0, driveLean=0, jockey=0;
  let strike=0,breath=index*2.4,sideStep=0,landing=0,lastJump=0;
  let previous, cradle=0, dive=0, speed=0, bank=0, lastKick=0, windup=0, dribble=0, crouch=0;
  return (point, dt, facing, charge, carrying, ball, wall) => {
    const dx = point.x - root.position.x;
    const dz = point.y - root.position.z;
    const distance=Math.hypot(dx,dz);
    const pace=previous && distance<15 ? Math.min(120,distance/dt) : 0;
    const acceleration=T.MathUtils.clamp((pace-speed)/36,-1,1);
    driveLean+=(acceleration-driveLean)*(1-Math.exp(-dt*9));
    speed+=(pace-speed)*(1-Math.exp(-dt*22));
    root.position.set(point.x, 0, point.y);
    const yaw = Math.atan2(facing.fx, facing.fy);
    dive+=((facing.dive||0)-dive)*(1-Math.exp(-dt*15));
    cradle+=((facing.hold?1:0)-cradle)*(1-Math.exp(-dt*22));
    const release=facing.hold ? 1-T.MathUtils.smoothstep(facing.hold,0,.19) : 0;
    const stretchSave=Math.abs(dive);
    const highSave=facing.highSave||0;
    // Keepers launch sideways toward the ball and land on the near hip.
    hips.rotation.z=dive*facing.fx*1.24;
    const delta = yaw - root.rotation.y;
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
    const turning=previous && distance<15;
    const yawStep=turn*(1-Math.exp(-dt*(facing.kicking?28:19)));
    root.rotation.y+=turning?T.MathUtils.clamp(yawStep,-dt*17,dt*17):turn;
    // Read the incoming pass with the head before squaring the shoulders.
    const look=Math.atan2(ball.x-point.x,ball.y-point.y)-root.rotation.y;
    const scan=Math.atan2(Math.sin(look),Math.cos(look));
    const focus=facing.receiving ? .87 : carrying ? .12 : .42;
    const glance=T.MathUtils.clamp(scan,-1.16,1.16)*focus;
    head.rotation.y+=(glance-head.rotation.y)*(1-Math.exp(-dt*10));
    const elevation=Math.atan2((ball.altitude||0)-16,Math.max(20,Math.hypot(ball.x-point.x,ball.y-point.y)));
    head.rotation.x+=(-Math.max(facing.receiving?-.7:0,elevation)*focus*.62-head.rotation.x)*(1-Math.exp(-dt*9));
    breath=(breath+dt*(2.6+1.5*(1-(facing.energy??1))))%(2*Math.PI);
    bank+=(Math.max(-1,Math.min(1,turn))*stride-bank)*(1-Math.exp(-dt*12));
    previous = true;
    stride+=(Math.min(1,speed/54)-stride)*(1-Math.exp(-dt*18));
    const sprint=T.MathUtils.smoothstep(speed,39,96);
    const contact=carrying && facing.touchAge!=null && facing.touchSpan>0;
    const touchTime=contact?facing.touchAge+(point.lag||0):0;
    const steps=contact && facing.touchSpan>.55 ? 1.5 : 1;
    const period=contact ? Math.max(.37,facing.touchSpan/steps) : .75-.32*Math.min(1,speed/97);
    phase+=dt*2*Math.PI/period*Math.min(1,speed/14);
    if(contact){
      const target=touchTime*2*Math.PI/period+(facing.touchFoot<0?Math.PI:0);
      const error=target-phase;
      // Keep dribble corrections smaller than the forward phase advance.
      const correction=Math.atan2(Math.sin(error),Math.cos(error))*(1-Math.exp(-dt*12));
      phase+=T.MathUtils.clamp(correction,-dt*6,dt*8);
    }
    phase%=Math.PI*2;
    const stance=T.MathUtils.clamp((6.1+1.25*sprint)/Math.max(1,speed*period),.16,.55);
    const kick=facing.kicking||0;
    if(kick>lastKick+.01) strike=.32;
    lastKick=kick;
    strike=Math.max(0,strike-dt);
    windup+=(charge-windup)*(1-Math.exp(-dt*(strike?40:14)));
    const twist=(facing.turnKick||0)*Math.sin(Math.PI*kick/.31);
    const sway=Math.abs(twist);
    const volley=facing.volley||0;
    const liftKick=volley ? Math.sin(Math.PI*(1-(kick/.31)**2)) : 0;
    const volleySide=Math.sign(volley);
    const followThrough=Math.sin(Math.PI*(1-(strike/.32)**2));
    const {chest,thigh:kneeLift,foot:trap}=trapPose(facing);
    const trapFoot=facing.trapFoot||1;
    const spill=facing.recoverTouch?trap:0;
    const ease=1-Math.exp(-dt*18);
    dribble+=((carrying?stride:0)-dribble)*ease;
    crouch+=((facing.pressure?1:0)-crouch)*ease;
    const touch=Math.cos(phase)*dribble;
    const {reach,down,load,rise}=challengePose(facing,point.lag);
    const foot=facing.foot||1;
    const tackle=facing.tackle ? reach : 0;
    const stumble=Math.sin(Math.PI*Math.max(0,(facing.stumble||0)-(point.lag||0))/(facing.stumbleTime||.39));
    const move=carrying && facing.feint>0?skillPose(facing,point.lag):null;
    const cut=move?.lean||0;
    const cycle=Math.cos(phase-Math.PI*stance);
    const air=Math.sin(phase-Math.PI*stance);
    hips.position.y=21.65+stride*(-2.05-.66*sprint+air*air*(1.53+.86*sprint))-trap*1.5;
    const brace=facing.brace||0;
    const w=facing.balance;
    const sy=Math.sin(root.rotation.y),cy=Math.cos(root.rotation.y);
    // Follow actual travel through a turn so the feet can plant sideways.
    const drift=turning?(dx*cy-dz*sy)/Math.max(.001,distance,dt*30):0;
    sideStep+=(drift-sideStep)*(1-Math.exp(-dt*16));
    const lateral=w?w.x*cy-w.y*sy:0;
    const forwardLean=w?w.x*sy+w.y*cy:0;
    const regain=w?.step ? Math.sin(Math.PI*Math.max(0,w.step-(point.lag||0))/.38) : 0;
    const close=facing.duelAge && ball && !facing.tackle && !facing.slide ?
      1-T.MathUtils.smoothstep(Math.hypot(point.x-ball.x,point.y-ball.y),10,23):0;
    jockey+=(close-jockey)*ease;
    const hard=facing.hard && facing.tackle ? reach : 0;
    const sliding=down;
    const phaseFake=facing.fake?1-facing.fake/.46:0;
    const fake=Math.sin(Math.PI*phaseFake);
    const jump=facing.jump?Math.sin(Math.PI*facing.jump/.55):0;
    if(lastJump>0 && !jump) landing=.21;
    lastJump=jump;
    landing=Math.max(0,landing-dt);
    const compress=Math.sin(Math.PI*landing/.21);
    const header=facing.heading?Math.sin(Math.PI*(facing.heading/.24)):0;
    hips.position.y+=highSave*5+jump*(wall?4:8+3*(facing.energy??1))-fake*2.4;
    body.rotation.x = .09 + stride * (.065+.14*sprint+.16*driveLean) - sliding*1.27 + fake*.18;
    body.rotation.y=Math.sin(phaseFake*Math.PI*2)*.57+air*stride*(.11+.07*sprint)+windup*.22-followThrough*.28;
    body.rotation.x+=jump*.32*Math.tanh((.32-(facing.jump||0))*20)+header*.43;
    body.rotation.z = -bank*.23+windup*.1-cycle*stride*.032;
    hips.position.y-=sliding*15+stretchSave*stretchSave*14+2*crouch+3.3*tackle+1.6*stumble;
    body.rotation.x+=.25*tackle+.36*stumble+.08*dribble+.1*crouch;
    body.rotation.y+=.32*tackle+.35*cut+.17*trapFoot*trap;
    body.rotation.z+=.22*stumble-.16*tackle-.24*cut-.08*touch;
    if(move) {
      hips.position.y-=move.wave*2.8;
      body.rotation.x+=move.wave*(facing.trick==='drag' ? .32 : .12);
      body.rotation.y+=facing.trick==='roulette' ? facing.cut*.44*Math.sin(move.t*2*Math.PI) : cut*.17;
    }
    // Drop the pelvis, brace on the trailing arm, then roll onto the bent knee.
    const weight=Math.max(down,reach,load,rise);
    const hipY=22-17*down-7*tackle-4*load-4*rise;
    hips.position.y+=(Math.max(4.4,hipY)-hips.position.y)*weight;
    if(weight>0) {
      body.rotation.x=body.rotation.x*(1-weight)-.96*down+.53*rise+.22*load+.14*tackle;
      body.rotation.z=foot*(.38*down-.23*tackle+.19*rise);
      body.rotation.y=foot*(.31*down+.52*tackle-.31*load);
    }
    // Shift the pelvis under the torso and widen the supporting stance.
    hips.position.x=1.95*lateral+.5*brace;
    hips.position.z=1.45*forwardLean+.85*chest;
    body.rotation.x-=.46*chest+.18*kneeLift;
    body.rotation.z+=trapFoot*.14*kneeLift;
    hips.position.y+=.6*chest-.9*kneeLift;
    body.rotation.z-=.21*brace+.46*lateral;
    body.rotation.x+=.43*forwardLean;
    hips.position.y-=regain*1.9+sway*1.2;
    body.rotation.y+=twist*.52+volleySide*liftKick*.42;
    body.rotation.z+=volleySide*liftKick*.36;
    body.rotation.x-=liftKick*.24;
    hips.position.y-=liftKick*1.1;
    body.rotation.x+=sway*.18;
    body.rotation.x+=.11*Math.abs(brace)+.24*hard;
    hips.position.y-=1.5*Math.abs(brace)+2.4*hard;
    shade.scale.x=6+down*3;
    shade.scale.y=3+down*8;
    const relaxed=(1-stride)*(1-weight)*(1-crouch)*(1-jump)*(1-stretchSave);
    const stanceSide=index%4<2?1:-1;
    const atBall=contact && ball && !move && !fake && !jump && !strike && !weight;
    const before=atBall && touchTime>facing.touchSpan*.5;
    const tapFoot=(facing.touchFoot||1)*(before && steps===1.5?-1:1);
    const until=before?Math.max(0,facing.touchSpan-touchTime):touchTime;
    const tap=atBall?1-T.MathUtils.smoothstep(until,0,before ? .105 : .077):0;
    const locomotion=stride*(1-weight)*(1-jump)*(1-stretchSave);
    const plant=Math.min(1,windup+followThrough)*(1-jump)*(1-weight);
    const brake=Math.max(0,-driveLean)*locomotion;
    const swivel=air*locomotion*(.065+.04*sprint);
    hips.rotation.y=(-swivel-.11*bank)*(1-tap);
    body.rotation.y+=swivel*1.65+.25*bank;
    hips.position.x+=(cycle*locomotion*.63-.82*bank)*(1-tap)-plant*.92;
    hips.position.y-=1.25*brake+1.85*compress+.65*plant;
    body.rotation.x+=.16*compress+.045*plant+.003*Math.sin(breath)*relaxed;
    body.position.y=.009*relaxed*Math.sin(breath);
    for (const {arm, elbow, thigh, shin, ankle, sign} of limbs) {
      const swing=-Math.sin(phase-Math.PI*stance+.08)*sign*stride;
      elbow.rotation.x=-.38-(.51+.39*sprint)*stride+.19*swing;
      ankle.rotation.x=-.06-.22*Math.max(0,-swing)+.17*swing;
      arm.rotation.x = swing * (.53+.41*sprint) - .08 + .16*sprint;
      thigh.rotation.x = -swing * .91 - .14;
      shin.rotation.x = .2 + Math.max(0, -swing) * .98;
      thigh.rotation.z=sign*(.14*crouch+.12*tackle)+.13*touch;
      thigh.rotation.x-=.25*crouch;
      shin.rotation.x+=.44*crouch;
      ankle.rotation.y=0;
      // Stagger the feet and counterbalance with the shoulders when waiting.
      const stagger=sign*stanceSide*relaxed;
      thigh.rotation.x+=.095*relaxed-.081*stagger;
      thigh.rotation.z+=sign*.051*relaxed;
      shin.rotation.x-=.11*relaxed;
      ankle.rotation.x+=.015*relaxed+.081*stagger;
      ankle.rotation.z=-sign*.051*relaxed;
      arm.rotation.x+=.14*relaxed+.14*stagger;
      arm.rotation.z=sign*(.25+fake*.71+jump*.89+windup*.32+followThrough*.45+Math.abs(bank)*.24);
      if(stride>.001 && !jump && !sliding) {
        // During support the foot travels backwards at the runner's speed.
        // During recovery the heel rises and the knee leads the next step.
        const t=(phase/(2*Math.PI)+(sign<0?.5:0)+1)%1;
        const u=Math.max(0,(t-stance)/(1-stance));
        const extent=Math.min(9.5,speed*period*stance*.5/root.scale.x);
        // Match toe-off and landing velocity to the planted foot. The heel
        // travels back before swinging forward under the raised knee.
        const slope=(1-stance)/stance;
        const sweep=u>0 ? u*u*(3-2*u)-slope*u*(1-u)*(1-2*u)/(1+10*u*(1-u)) : 1-t/stance;
        const step=extent*(2*sweep-1);
        const forward=step*(1-.72*jockey)*(1-.72*Math.abs(sideStep));
        const across=step*sideStep*.055*stride;
        thigh.rotation.z+=across;
        ankle.rotation.z-=across;
        const bend=Math.sin(Math.PI*u);
        const lift=bend*bend*(4.3+6.4*sprint)*(1.45-.97*u)*(1-.64*jockey);
        const legHeight=Math.max(4,hips.position.y-1.76-lift);
        // A slight knee bend on the return stroke avoids locking at full reach.
        const reachLimit=.998-.046*bend;
        const knee=2*Math.acos(Math.min(reachLimit,Math.hypot(forward,legHeight)/20));
        const hip=-Math.atan2(forward,legHeight)-knee*.5;
        thigh.rotation.x+=(hip-thigh.rotation.x)*stride;
        shin.rotation.x+=(knee-shin.rotation.x)*stride;
        ankle.rotation.x+=(-hip-knee+bend*(.98-.99*u+.18*sprint)-ankle.rotation.x)*stride;
      }
      if(!jump && !weight && (w || jockey)) {
        const plant=w?.foot===sign ? regain : 0;
        thigh.rotation.z+=sign*(.09*jockey+.23*plant)-lateral*.09;
        ankle.rotation.z-=thigh.rotation.z*.85;
        thigh.rotation.x-=plant*.19;
        shin.rotation.x+=plant*.38;
        ankle.rotation.x-=plant*.19;
        arm.rotation.z+=sign*(.52*regain+.22*Math.abs(lateral));
      }
      if(jump) {thigh.rotation.x=-jump*.6;shin.rotation.x=jump*1.13;}
      arm.rotation.z+=sign*(.4*tackle+.66*stumble+.15*crouch+.26*Math.abs(cut));
      if(stretchSave>.01) {
        arm.rotation.z+=(sign*2.94-arm.rotation.z)*stretchSave;
        arm.rotation.x-=stretchSave*.34;
        elbow.rotation.x*=1-stretchSave;
        shin.rotation.x+=stretchSave*(sign*dive>0?.63:.25);
      }
      if(sign*brace>0) {
        arm.rotation.z+=.52*brace;
        arm.rotation.x-=.38*Math.abs(brace);
        elbow.rotation.x-=.48*Math.abs(brace);
      }
      if(highSave>0) {
        arm.rotation.z+=(sign*2.85-arm.rotation.z)*highSave;
        arm.rotation.x+=(-.32-arm.rotation.x)*highSave;
        elbow.rotation.x*=1-highSave*.85;
      }
      if(cradle>.001) {
        arm.rotation.z+=(-sign*.19-arm.rotation.z)*cradle;
        arm.rotation.x+=(-.38-release*.82-arm.rotation.x)*cradle;
        elbow.rotation.x+=(-1.56+release*1.15-elbow.rotation.x)*cradle;
      }
      if(sign===1 && fake) {
        const swingBack=Math.sin(Math.PI*Math.min(1,phaseFake/.52));
        const check=Math.sin(Math.PI*Math.max(0,(phaseFake-.42)/.58));
        thigh.rotation.x=.92*swingBack-.96*check;
        shin.rotation.x=.18+1.18*swingBack+.43*check;
      } else if(!jump && !sliding) {
        const receive=sign===trapFoot?trap:0;
        const swingBack=sign===1?windup:0;
        const strikeThrough=!volley && sign===1?followThrough:0;
        const weight=Math.min(1,swingBack+strikeThrough+receive);
        thigh.rotation.x=thigh.rotation.x*(1-weight)+.7*swingBack-1.36*strikeThrough-.52*receive;
        shin.rotation.x=shin.rotation.x*(1-weight)+1.17*swingBack+.14*strikeThrough+(.36+.4*spill)*receive;
        ankle.rotation.y=-sign*receive*.65;
        arm.rotation.z+=sign*.46*spill;
      }
      if(volley) {
        arm.rotation.z+=sign*liftKick*.84;
        arm.rotation.x+=sign*volleySide*liftKick*.58;
        if(sign===volleySide) {
          const swing=1.02+Math.abs(volley)*.071;
          thigh.rotation.x+=(-swing-thigh.rotation.x)*liftKick;
          thigh.rotation.z+=sign*.24*liftKick;
          shin.rotation.x+=(.22-shin.rotation.x)*liftKick;
          ankle.rotation.x+=.43*liftKick;
        } else {
          thigh.rotation.x-=.19*liftKick;
          shin.rotation.x+=.35*liftKick;
        }
      }
      if(sign===-1 && plant) {
        thigh.rotation.x-=.16*plant;
        shin.rotation.x+=.32*plant;
        ankle.rotation.x-=.16*plant;
        arm.rotation.z-=.35*plant;
      }
      arm.rotation.x+=sign*locomotion*.12*Math.cos(phase-Math.PI*stance);
      arm.rotation.z+=sign*(.28*brake+.32*compress);
      thigh.rotation.x-=.22*compress;
      shin.rotation.x+=.44*compress;
      ankle.rotation.x-=.22*compress;
      if(sway) {
        // Open the arms to counter the torso, then step onto the support leg.
        arm.rotation.z+=sign*sway*.59;
        arm.rotation.x-=sign*twist*.72;
        if(sign===-1) {
          thigh.rotation.z+=twist*.23;
          thigh.rotation.x-=sway*.23;
          shin.rotation.x+=sway*.44;
          ankle.rotation.x-=sway*.21;
        }
      }
      if(chest || kneeLift) {
        arm.rotation.z+=sign*(.93*chest+.5*kneeLift);
        arm.rotation.x+=.32*chest-sign*trapFoot*.3*kneeLift;
        elbow.rotation.x-=.4*(chest+kneeLift);
        if(sign===trapFoot) {
          thigh.rotation.x+=(-1.48-thigh.rotation.x)*kneeLift;
          shin.rotation.x+=(1.63-shin.rotation.x)*kneeLift;
          thigh.rotation.z+=sign*.22*kneeLift;
          ankle.rotation.x+=.26*kneeLift;
        }
      }
      // Aim the toe at the surface of the rolling ball. Only the leg is
      // animated here. Physics owns the ball between discrete touches.
      if(tap>0 && sign===tapFoot){
        const sy=Math.sin(root.rotation.y),cy=Math.cos(root.rotation.y);
        const bx=ball.x-point.x,bz=ball.y-point.y;
        const along=bx*sy+bz*cy,across=bx*cy-bz*sy;
        const weight=tap*T.MathUtils.smoothstep(along,1,3)*
          (1-T.MathUtils.smoothstep(Math.abs(across),2.5,4.5));
        const toe=BOOT_LENGTH*.76*DISPLAY_SCALE;
        const reach=T.MathUtils.clamp(along-toe-DISPLAY_BALL_RADIUS*.77,0,3.85)/root.scale.x;
        const side=T.MathUtils.clamp((across+sign*toe*.15)/root.scale.x-sign*2.48,-3,3);
        const height=hips.position.y-1.76-.23/rigScale;
        const drop=Math.hypot(height,side);
        const knee=2*Math.acos(Math.min(1,Math.hypot(drop,reach)/20));
        const hip=-Math.atan2(reach,drop)-knee*.5;
        thigh.rotation.x+=(hip-thigh.rotation.x)*weight;
        thigh.rotation.z+=(Math.atan2(side,height)-thigh.rotation.z)*weight;
        shin.rotation.x+=(knee-shin.rotation.x)*weight;
        ankle.rotation.x+=(-hip-knee-ankle.rotation.x)*weight;
        ankle.rotation.y+=(-sign*.15-ankle.rotation.y)*weight;
      }
      if(move) {
        const contact=move.foot===sign;
        const strength=move.wave*(contact?1:.32);
        const heel=facing.trick==='heel';
        const roll=facing.trick==='roulette'||facing.trick==='drag';
        arm.rotation.z+=sign*move.wave*(roll ? .85 : .55);
        arm.rotation.x-=sign*cut*.42;
        const swingLeg=heel ? (move.t<.32 ? .39 : -1.02) : roll?-.98:-.64;
        thigh.rotation.x+=(swingLeg-thigh.rotation.x)*strength;
        thigh.rotation.z-=move.lean*strength*.55;
        shin.rotation.x+=((roll ? .93 : .51)-shin.rotation.x)*strength;
        ankle.rotation.y+=sign*strength*(roll ? .74 : -.6);
        ankle.rotation.x-=strength*(heel ? .45 : .18);
      }
      if(weight>0) {
        const front=sign===foot;
        // Solve the two 10-unit leg segments toward the boot contact point.
        const forward=front ? 19*reach+3*down-3*load+4*hard : -5*tackle+6*down-5*rise;
        const height=Math.max(1,hips.position.y-2);
        const knee=2*Math.acos(Math.min(1,Math.hypot(height,forward)/20));
        const angle=-Math.atan2(forward,height)-knee*.5;
        thigh.rotation.x+=(angle-thigh.rotation.x)*weight;
        thigh.rotation.z=sign*(front ? .04 : .36)*weight;
        shin.rotation.x+=(knee-shin.rotation.x)*weight;
        ankle.rotation.x=-(angle+knee)*weight-.38*down;
        ankle.rotation.y=sign*(front ? .24 : .68)*weight;
        const supportArm=front?0:down;
        arm.rotation.z=sign*(.25+(front ? .69 : 1.12)*weight-.76*supportArm);
        arm.rotation.x=arm.rotation.x*(1-weight)+(front ? -.45*down+.78*tackle : 1.48*supportArm-.89*tackle-.38*rise);
        elbow.rotation.x=-.44-.8*rise-.4*tackle+.24*supportArm;
      }
      if(wall) {
        arm.rotation.z=-sign*.19;
        arm.rotation.x=-.32;
        elbow.rotation.x=-.68;
      }
      if(facing.throwing || facing.release>0) {
        const lift=facing.throwing?1:facing.release/.34;
        arm.rotation.x=-.3-2.85*lift;
        arm.rotation.z=-sign*.19*lift;
        elbow.rotation.x=-.72*lift;
      }
    }
  };
}

// Batch the articulated body parts by geometry to keep the draw count low on tablets.
function teamModels(scene) {
  const skeleton=new T.Group();
  const players=Array.from({length:22},(_,i)=>athlete(skeleton,i));
  const groups=new Map();
  skeleton.traverse(part=>{
    if(!part.isMesh) return;
    if(!groups.has(part.geometry)) groups.set(part.geometry,[]);
    groups.get(part.geometry).push(part);
  });
  const batches=[],visible=[];
  for(const [geometry,parts] of groups) {
    const batch=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),parts.length);
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.userData.players=visible;
    scene.add(batch);
    // Project the animated silhouettes along the key light in one draw per
    // geometry. Strict depth testing keeps overlapping shadows equally dark.
    let cast=null;
    if(geometry!==disc) {
      cast=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
        color:0x081e2a,transparent:true,opacity:.31,depthFunc:T.LessDepth,
        side:T.DoubleSide,forceSinglePass:true
      }),parts.length);
      cast.frustumCulled=false;
      cast.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(cast);
    }
    batches.push({parts,batch,cast});
  }
  const projection=new T.Matrix4().set(1,.62,0,0, 0,0,0,.14, 0,-.34,1,0, 0,0,0,1);
  const flat=new T.Matrix4();
  const frustum=new T.Frustum(),clip=new T.Matrix4();
  // Include a safety margin for a keeper dive, projected shadow and the
  // first strides after entering the frame during a quick camera pan.
  const bounds=new T.Sphere(new T.Vector3(),39);
  return (game,points,seconds,charging,charge,camera)=>{
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let count=0,changed=false;
    players.forEach((update,i)=>{
      const keeper=i>=20,point=points[keeper?i+1:i];
      bounds.center.set(point.x,10,point.y);
      if((!game.pause || game.finish) && !frustum.intersectsSphere(bounds)) return;
      if(visible[count]!==i) changed=true;
      visible[count++]=i;
      const player=keeper?{fx:game.gx[i-20]<WIDTH/2?1:-1,fy:0,dive:game.dive[i-20],highSave:game.highSave?.[i-20],hold:game.b.last===i-20?game.b.hold:0}:game.p[i];
      update(point,seconds,player,i===charging?charge:0,i===game.b.holder,points[20],(game.wall||game.block)?.ids.includes(i));
      skeleton.children[i].updateMatrixWorld(true);
    });
    visible.length=count;
    // All rigs have the same parts in traversal order. Pack visible rigs
    // into consecutive GPU slots, remapping kit colours only on roster changes.
    for(const {parts,batch,cast} of batches) {
      const stride=parts.length/players.length;
      let slot=0;
      for(const id of visible) {
        for(let j=0;j<stride;j++,slot++){
          const part=parts[id*stride+j];
          batch.setMatrixAt(slot,part.matrixWorld);
          if(changed) batch.setColorAt(slot,part.material.color);
          if(cast) cast.setMatrixAt(slot,flat.multiplyMatrices(projection,part.matrixWorld));
        }
      }
      if(changed && batch.instanceColor) batch.instanceColor.needsUpdate=true;
      batch.count=slot;
      batch.instanceMatrix.needsUpdate=true;
      if(cast) {
        cast.count=slot;
        cast.instanceMatrix.needsUpdate=true;
      }
    }
  };
}

function surface(scene, canvas, width, depth, x, y, z, rotation) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const plane = new T.Mesh(new T.PlaneGeometry(width, depth), new T.MeshBasicMaterial({map, side:T.DoubleSide}));
  plane.rotation.x = rotation;
  plane.position.set(x,y,z);
  scene.add(plane);
  return plane;
}

function stadium(scene, turf) {
  const nets=[];
  scene.background = new T.Color(0x142333);
  surface(scene,turf,WIDTH+2*PITCH_MARGIN,HEIGHT+2*PITCH_MARGIN,WIDTH/2,0,HEIGHT/2,-Math.PI/2);
  const board=document.createElement('canvas');
  board.width=2048;board.height=48;
  const ad=board.getContext('2d');
  ad.font='italic 900 30px sans-serif';
  for(let i=0;i<8;i++){
    ad.fillStyle=['#092433','#c8ff61','#06324a','#1e6980'][i%4];
    ad.fillRect(256*i,0,256,48);
    ad.fillStyle=i%4===1?'#132937':'#ffffff';
    ad.fillText('AFTERKICK',256*i+30,35);
  }
  surface(scene,board,1152,15,525,7.5,-24,0);
  for(const x of [-39,1089]){
    surface(scene,board,760,15,x,7.5,340,0).rotation.y=x<0?Math.PI/2:-Math.PI/2;
  }
  const crowd = document.createElement('canvas');
  crowd.width = 2048;
  crowd.height = 300;
  const ctx = crowd.getContext('2d');
  ctx.fillStyle = '#162533';
  ctx.fillRect(0,0,2048,300);
  const shirts = ['#385779','#325773','#abc4c5','#973535','#153347','#102530','#90adbd'];
  for (let row=0; row<23; row++) {
    for (let x=0; x<2048; x+=9) {
      if (x%256 < 16) continue;
      const y = row*12 + Math.random()*4;
      ctx.fillStyle = shirts[Math.floor(Math.random()*shirts.length)];
      ctx.fillRect(x,y,8,10);
      ctx.fillStyle = '#bd8c68';
      ctx.fillRect(x+2,y-4,4,5);
    }
  }
  ctx.fillStyle = '#102131';
  ctx.fillRect(0,267,2048,33);
  ctx.font = 'italic 900 20px sans-serif';
  for(let x=0;x<2048;x+=210) {
    ctx.fillStyle = x%420 ? '#cdff65' : '#f5fcff';
    ctx.fillText('AFTERKICK',x+32,291);
  }
  surface(scene,crowd,1540,235,525,94,-129,-.64);
  for (const x of [-127,1177]) {
    const stand = surface(scene,crowd,1230,235,x,94,340,-.64);
    stand.rotation.order = 'YXZ';
    stand.rotation.y = x<0 ? Math.PI/2 : -Math.PI/2;
  }
  for (const line of [0,WIDTH]) {
    const dir = line ? 1 : -1;
    const left=340-GOAL/2-POST,right=340+GOAL/2+POST,bar=BAR+POST;
    for(const z of [left,right]) {
      mesh(scene,cube,white,line,bar/2,z,POST*2,bar,POST*2);
      mesh(scene,cube,white,line+dir*11,bar,z,23,1,1);
    }
    mesh(scene,cube,white,line,bar,340,POST*2,POST*2,GOAL+4*POST);
    // Use a single square mesh for the back, sides and roof.
    const grid=[];
    const segment=(x,y,z,u,v,w)=>grid.push(line+dir*x,y,z,line+dir*u,v,w);
    for(let k=0;k<=24;k++){
      const z=left+(right-left)*k/24;
      for(let j=0;j<8;j++) segment(22,j*bar/8,z,22,(j+1)*bar/8,z);
      segment(0,bar,z,22,bar,z);
    }
    for(let k=0;k<=8;k++){
      const y=bar*k/8;
      for(let j=0;j<24;j++) segment(22,y,left+(right-left)*j/24,22,y,left+(right-left)*(j+1)/24);
      for(const z of [left,right]) segment(0,y,z,22,y,z);
    }
    for(let k=0;k<7;k++){
      const x=22*k/7;
      segment(x,bar,left,x,bar,right);
      for(const z of [left,right]) segment(x,0,z,x,bar,z);
    }
    const net=new T.BufferGeometry();
    net.setAttribute('position',new T.Float32BufferAttribute(grid,3));
    nets.push({dir,line,attr:net.attributes.position,rest:net.attributes.position.array.slice()});
    scene.add(new T.LineSegments(net,new T.LineBasicMaterial({color:white,transparent:true,opacity:.61})));
    for(const z of [left,right]) {
      mesh(scene,tube,white,line+dir*22,bar/2,z,.54,bar,.54);
      mesh(scene,cube,white,line+dir*11,.6,z,23,1.1,1.1);
    }
    const postShadow=new T.LineBasicMaterial({color:0x071926,transparent:true,opacity:.65});
    const frame=new T.BufferGeometry().setFromPoints([
      new T.Vector3(line,.2,left),new T.Vector3(line+16,.2,left-8.5),
      new T.Vector3(line+16,.2,right-8.5),new T.Vector3(line,.2,right)]);
    scene.add(new T.Line(frame,postShadow));
    for(const z of [0,HEIGHT]) {
      mesh(scene,cube,white,line,8,z,.65,16,.65);
      mesh(scene,cube,0xffbe0a,line+dir*3,14,z,6,4,.6);
    }
  }
  return finish=>{
    for(const net of nets) {
      const {dir,line,attr,rest}=net;
      const moving=finish?.dir===dir && finish.impact && finish.age<1.5;
      if(!moving && !net.active) continue;
      net.active=!!moving;
      for(let j=0;j<rest.length;j+=3){
        if(rest[j]!==line+22*dir) continue;
        attr.array[j]=rest[j]+(moving?dir*netWave(finish,rest[j+2],rest[j+1]):0);
      }
      attr.needsUpdate=true;
    }
  };
}

function aimingGuide(scene) {
  const material = new T.MeshBasicMaterial({color:0xeaff8a,depthWrite:false});
  const landing = new T.Mesh(new T.RingGeometry(5.5,7,24),material);
  const receiver = new T.Mesh(new T.RingGeometry(10,11.4,32),material);
  const nextMarker = new T.Mesh(new T.ConeGeometry(3.4,5,4),
    new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.78}));
  nextMarker.rotation.z=Math.PI;
  receiver.rotation.x=landing.rotation.x=-Math.PI/2;
  const dots=new T.InstancedMesh(sphere,material,32);
  dots.frustumCulled=false;
  const transform=new T.Matrix4();
  const runArrow=new T.Mesh(new T.ConeGeometry(4.2,10,4),material);
  const dropRing=new T.Mesh(new T.RingGeometry(5.6,6.35,32),
    new T.MeshBasicMaterial({color:0xffdf83,transparent:true,opacity:.9,depthWrite:false}));
  dropRing.rotation.x=-Math.PI/2;
  scene.add(landing,receiver,dots,nextMarker,runArrow,dropRing);
  return (points,active,plan,next,ball,supporting)=>{
    const drop=aerialPoint(ball);
    dropRing.visible=!!drop && drop.time>0 && !plan;
    if(dropRing.visible) dropRing.position.set(drop.x,.27,drop.y);
    nextMarker.visible=next>=0;
    if(next>=0) {
      nextMarker.material.color.setHex(supporting?0x00ff79:0xffffff);
      nextMarker.material.opacity=supporting?1:.78;
      nextMarker.scale.setScalar(supporting?.92:1);
      nextMarker.position.set(points[next].x,playerHeight(next)*DISPLAY_SCALE+4.8,points[next].y);
    }
    receiver.visible=!!plan && plan.target>=0;
    runArrow.visible=!!plan?.through;
    landing.visible=dots.visible=!!plan;
    if(!plan) return;
    material.color.set(plan.color);
    landing.position.set(plan.x,1,plan.y);
    if(receiver.visible) {
      const mate=points[plan.target];
      receiver.position.set(mate.x,.65,mate.y);
      if(runArrow.visible) {
        const dx=plan.x-mate.x,dz=plan.y-mate.y;
        const length=Math.hypot(dx,dz);
        runArrow.visible=length>24;
        runArrow.position.set(mate.x+dx*.54,2,mate.y+dz*.54);
        runArrow.rotation.set(Math.PI/2,0,Math.atan2(-dx,dz));
      }
    }
    const dx=plan.x-active.x,dy=plan.y-active.y;
    dots.count=Math.min(32,Math.max(2,Math.floor(Math.hypot(dx,dy)/10)));
    for(let j=0;j<dots.count;j++) {
      const t=(j+1)/(dots.count+1);
      const drag=plan.loft||plan.lift ? .24 : .45;
      const progress=-Math.expm1(-drag*plan.flight*t)/-Math.expm1(-drag*plan.flight);
      const bend=(plan.bend||0)*Math.sin(Math.PI*t);
      const time=plan.flight*t;
      const height=plan.loft?GRAVITY*.5*plan.flight**2*t*(1-t)+(plan.cross?19.5:plan.arrival||0)*t:Math.max(0,(plan.lift||0)*time-GRAVITY*.5*time*time);
      transform.makeScale(1.2,1.2,1.2);
      transform.setPosition(active.x+dx*progress,1.6+height,active.y+dy*progress+bend);
      dots.setMatrixAt(j,transform);
    }
    dots.instanceMatrix.needsUpdate=true;
  };
}

// Emit small grass fragments from the hip as it skids. Each fragment
// stays in world space after release, even when the player changes direction.
function grassClippings(scene) {
  const bits=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),96);
  bits.frustumCulled=false;
  const pool=Array.from({length:96},(_,i)=>{
    bits.setColorAt(i,new T.Color([0x8fb548,0x30592a,0x947138][i%3]));
    return {age:1};
  });
  bits.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(bits);
  const item=new T.Object3D();
  let cursor=0;
  const emitted=new Float32Array(20);
  return (game,points,dt)=>{
    for(let i=0;i<20;i++){
      const p=game.p[i],pos=points[i];
      const remain=p.slide-(pos.lag||0);
      if(remain<.39||remain>.76) continue;
      emitted[i]+=dt*48;
      while(emitted[i]>=1){
        emitted[i]--;
        const bit=pool[cursor++%pool.length];
        const side=Math.random()*44-22;
        bit.age=0;
        bit.x=pos.x;bit.z=pos.y;
        bit.dx=side*p.fy-p.fx*21;bit.dz=-side*p.fx-p.fy*21;
        bit.lift=25+Math.random()*25;
      }
    }
    bits.count=0;
    for(const bit of pool){
      if(bit.age>.46) continue;
      const t=bit.age+=dt,y=t*(bit.lift-118*t);
      if(y<0) {bit.age=1;continue;}
      item.position.set(bit.x+bit.dx*t,y,bit.z+bit.dz*t);
      item.rotation.set(21*t,bit.dx,12*t);
      item.scale.set(.62,.33,1.55);
      item.updateMatrix();
      bits.setMatrixAt(bits.count++,item.matrix);
    }
    bits.visible=bits.count>0;
    if(bits.visible) bits.instanceMatrix.needsUpdate=true;
  };
}

function football(scene) {
  // A continuous spherical surface with twelve dark panels. No raised patches.
  const geo=new T.IcosahedronGeometry(DISPLAY_BALL_RADIUS,9);
  const ico=new T.IcosahedronGeometry(1,0).attributes.position;
  const normals=[];
  for(let i=0;i<ico.count;i++){
    const n=new T.Vector3().fromBufferAttribute(ico,i);
    if(!normals.some(v=>v.dot(n)>.999)) normals.push(n);
  }
  const pos=geo.attributes.position;
  const colors=new Float32Array(pos.count*3);
  const v=new T.Vector3();
  for(let i=0;i<pos.count;i++) {
    v.fromBufferAttribute(pos,i).normalize();
    let closest=0;
    for(const n of normals) closest=Math.max(closest,n.dot(v));
    const c=closest>.966?0x102839:0xfffef4;
    new T.Color(c).toArray(colors,i*3);
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  const ball=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,emissive:0x323431}));
  // If a defender obscures the ball, reveal only the hidden pixels.
  const glimpse=new T.Mesh(geo,new T.MeshBasicMaterial({
    color:0xfffee6,transparent:true,opacity:.54,depthWrite:false,depthFunc:T.GreaterDepth
  }));
  glimpse.renderOrder=3;
  ball.add(glimpse);
  scene.add(ball);
  return ball;
}

export function createView(canvas,turf,renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})) {
  // Limit the buffer on phones while keeping the same field of view.
  const camera = new T.PerspectiveCamera(13,1120/660,10,3500);
  let mode='normal',span;
  let baseRatio,ratio,elapsed=0,frames=0,fast=0;
  // Change only the 3D buffer, leaving the touch layer and camera intact.
  function adapt(dt) {
    elapsed+=dt;
    frames++;
    if(elapsed<1200) return;
    const average=elapsed/frames;
    elapsed=frames=0;
    fast=average<18.5?fast+1:0;
    let next=ratio;
    if(average>23) next=Math.max(.8,ratio-.18);
    else if(fast>=5) {
      next=Math.min(baseRatio,ratio+.09);
      fast=0;
    }
    if(next!==ratio) renderer.setPixelRatio(ratio=next);
  }
  function resize() {
    span=cameraSpan(window.innerWidth,window.innerHeight,mode);
    const width=Math.min(window.innerWidth||1120,(window.innerHeight||660)*1120/660);
    elapsed=frames=fast=0;
    baseRatio=ratio=Math.min(1.5,Math.max(.95,width*(window.devicePixelRatio||1)/1120));
    renderer.setPixelRatio(ratio);
    const aspect=Math.min(2.5,Math.max(1120/660,window.innerWidth/window.innerHeight||0));
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(Math.round(660*aspect),660,false);
  }
  resize();
  window.addEventListener?.('resize',resize);
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xf4fbff,0xa8c9bd,1.78));
  const key = new T.DirectionalLight(0xfff6e1,2.18);
  key.position.set(-403,650,221);
  scene.add(key);
  const ripple=stadium(scene,turf);
  let wasReplay=false;
  const animateTeam=teamModels(scene);
  const scatter=grassClippings(scene);
  const guide=aimingGuide(scene);
  const ball=football(scene);
  const spinAxis=new T.Vector3();
  const ballShadow=shadow(scene,DISPLAY_BALL_RADIUS);
  const marker=new T.Mesh(new T.ConeGeometry(2.25,3.3,4),new T.MeshBasicMaterial({color:lime}));
  marker.rotation.z = Math.PI;
  scene.add(marker);
  const head=new T.Vector3();
  const ring=new T.Mesh(new T.RingGeometry(3.55,3.91,32),
    new T.MeshBasicMaterial({color:lime,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;
  scene.add(ring);
  // A longer lens limits relative size changes from the near to far
  // touchline. Pan along the pitch without zooming on kicks or tackles.
  const lens=Math.tan(camera.fov*Math.PI/360);
  const rise=Math.sin(VIEW_TILT),back=Math.cos(VIEW_TILT);
  let focusX=WIDTH/2,focusZ=HEIGHT/2,altitude=0,leadX=0,leadZ=0;
  return (game,points,side,dt,charge,plan=null,next=-1,cameraMode='normal',supporting=false)=>{
    adapt(dt);
    if(mode!==cameraMode){
      mode=cameraMode;
      span=cameraSpan(window.innerWidth,window.innerHeight,mode);
    }
    const replay=!!game.replay,cut=replay!==wasReplay;
    wasReplay=replay;
    ripple(game.finish);
    marker.visible=ring.visible=!replay && !game.finish;
    const distance=span*(replay ? .63 : 1)/(2*lens);
    const nearDepth=span*.5/(rise+back*lens);
    const farDepth=span*.5/(rise-back*lens);
    const seconds=Math.max(.001,dt/1000);
    const active=points[game.selected[side]],b=points[20];
    const markerY=playerHeight(game.selected[side])*DISPLAY_SCALE+3.75;
    guide(points,points[plan?.origin]||active,plan,next,game.b,supporting);
    scatter(game,points,seconds);
    const dx=b.x-ball.position.x,dz=b.y-ball.position.z;
    const travel=Math.hypot(dx,dz);
    if(travel>.0001 && travel<35){
      spinAxis.set(dz,0,-dx).normalize();
      ball.rotateOnWorldAxis(spinAxis,travel/DISPLAY_BALL_RADIUS*(1-.76*T.MathUtils.smoothstep(game.b.z,.3,4)));
    }
    altitude=Math.max(0,b.altitude??game.b.z);
    ball.position.set(b.x,DISPLAY_BALL_RADIUS+altitude,b.y);
    ballShadow.position.set(b.x+altitude*.62,.22,b.y-altitude*.34);
    ballShadow.material.opacity=.7/(1+altitude*.045);
    ballShadow.scale.setScalar(1+Math.min(.65,altitude*.015));
    ring.position.set(active.x,.17,active.y);
    marker.position.set(active.x,markerY,active.y);
    const follow=replay?0:1-Math.exp(-seconds*7.5);
    const anticipation=1-Math.exp(-seconds*9);
    const carrier=game.p[game.b.holder];
    // Track the body during close control so each touch doesn't shake the camera.
    const vx=carrier?carrier.vx:game.b.vx,vy=carrier?carrier.vy:game.b.vy;
    leadX+=(T.MathUtils.clamp(vx*.22,-43,43)-leadX)*anticipation;
    const target=game.b.cross&&game.b.target>=0?game.b.destination:null;
    const shift=target?T.MathUtils.clamp((target.y-b.y)*.21,-52,52):0;
    leadZ+=(T.MathUtils.clamp(vy*.14,-21,21)+shift-leadZ)*anticipation;
    const centre=carrier?points[game.b.holder]:b;
    const halfWidth=span*camera.aspect/2;
    const insetX=Math.min(halfWidth*.74,WIDTH*.24);
    const targetX=T.MathUtils.clamp(centre.x+leadX,insetX,WIDTH-insetX);
    const targetZ=T.MathUtils.clamp(centre.y+leadZ,farDepth*.52,HEIGHT+PITCH_MARGIN-nearDepth);
    focusX+=(targetX-focusX)*follow;
    focusZ+=(targetZ-focusZ)*follow;
    // A restart can relocate the ball across the entire field.
    focusX=T.MathUtils.clamp(focusX,b.x-halfWidth*.78,b.x+halfWidth*.78);
    focusZ=T.MathUtils.clamp(focusZ,b.y-nearDepth*.77,b.y+farDepth*.7);
    if(replay) {
      const goalSide=b.x>WIDTH/2?1:-1;
      const framing=Math.min(55,span*camera.aspect*.13);
      const x=b.x-goalSide*framing;
      const k=cut?1:1-Math.exp(-seconds*12);
      focusX+=(x-focusX)*k;
      focusZ+=(b.y-focusZ)*k;
      focusX=T.MathUtils.clamp(focusX,b.x-halfWidth*.39,b.x+halfWidth*.39);
    } else if(cut) {focusX=targetX;focusZ=targetZ;}
    const yaw=replay?(b.x>WIDTH/2?-1:1)*.36:0;
    camera.position.set(focusX+distance*back*Math.sin(yaw),distance*rise,focusZ+distance*back*Math.cos(yaw));
    camera.lookAt(focusX,0,focusZ);
    animateTeam(game,points,seconds,game.selected[side],charge,camera);
    renderer.render(scene,camera);
    return head.set(active.x,markerY+3,active.y).project(camera);
  };
}
