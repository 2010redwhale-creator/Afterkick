import { KEY, tricks } from './engine.js';

const gestures = {
  sprint:{tap:'feint',up:'heel',left:'roulette',down:'drag',right:'elastico'},
  pass: {
    tap:  {action:'pass', label:'패스'},
    up:   {action:'lob', label:'로빙 패스'},
    left: {action:'pass', driven:true, label:'강한 패스'},
    down: {action:'pass', combo:true, label:'패스 후 침투'},
    right:{action:'lob', driven:true, label:'드리븐 로빙 패스'}
  },
  through: {
    tap:  {action:'through', label:'스루패스'},
    up:   {action:'through', combo:true, label:'로빙 스루'},
    down: {action:'run', label:'침투 요청'}
  },
  shoot: {
    tap:  {action:'kick', label:'슛'},
    up:   {action:'kick', shot:'chip', label:'칩슛'},
    left: {action:'kick', shot:'fake', label:'슛페이크'},
    down: {action:'kick', finesse:true, label:'감아차기'},
    right:{action:'kick', shot:'power', label:'파워슛'}
  }
};
const labels = {
  pass:['변경','패스'], through:['협력 수비','스루패스'],
  shoot:['슬라이딩','슛'], sprint:['질주·몸싸움','질주·개인기']
};

export function bindTouch($, handlers) {
  const stick=$('stick');
  const pad=$('touch-pad');
  const useTouch=navigator.maxTouchPoints>0 || window.matchMedia?.('(pointer: coarse)').matches;
  const buttons=Object.keys(labels).map(name=>$(name+'-pad'));
  let enabled=!!useTouch;
  let attacking=false;
  let running=false;
  let aerial=false;
  let axis=null;
  let toggles=0;
  const presses=new Map();

  // Safari may still synthesize zoom gestures across separate pointer targets.
  const guard = event => {
    if (!running || !enabled || document.body.classList.contains('show-keys') || !event.cancelable) return;
    if (event.type.startsWith('gesture') || event.touches?.length > 1 ||
        event.target.closest?.('#actions, #stick, #pitch')) event.preventDefault();
  };
  for (const type of ['gesturestart','gesturechange','gestureend','touchmove','touchend','dblclick']) {
    document.addEventListener(type,guard,{capture:true,passive:false});
  }

  function report() {
    let flags=toggles;
    for(const press of presses.values()) flags|=press.flags;
    handlers.move(axis?.vector||null,flags);
  }

  function clear() {
    toggles=0;
    axis=null;
    stick.firstElementChild.style.transform='';
    for(const press of presses.values()) press.button.classList.remove('pressed');
    presses.clear();
    handlers.cancel();
    report();
    drawLabels();
  }

  function mode() {
    document.body.classList.toggle('touch-mode',enabled);
    $('input-mode').textContent=enabled?'키보드로 전환':'터치로 전환';
    pad.hidden=!enabled||!running;
  }
  mode();
  $('input-mode').onclick=()=>{
    clear();
    enabled=!enabled;
    document.body.classList.remove('show-keys');
    mode();
  };

  function steer(event) {
    if(!axis||axis.id!==event.pointerId) return;
    const dx=event.clientX-axis.x,dy=event.clientY-axis.y;
    const length=Math.hypot(dx,dy);
    const factor=axis.radius/Math.max(axis.radius,length);
    stick.firstElementChild.style.transform='translate('+dx*factor+'px,'+dy*factor+'px)';
    const strength=Math.min(1,length/axis.radius);
    const travel=Math.max(0,(strength-.13)/.87);
    const speed=travel ? .09+.91*travel*(1.32-.32*travel) : 0;
    axis.vector=speed?[dx/length*speed,dy/length*speed]:null;
    report();
  }
  stick.onpointerdown=event=>{
    if(axis||!running) return;
    event.preventDefault();
    const rect=stick.getBoundingClientRect();
    axis={id:event.pointerId,x:rect.left+rect.width/2,y:rect.top+rect.height/2,radius:rect.width*.36};
    stick.setPointerCapture(event.pointerId);
    steer(event);
  };
  stick.onpointermove=steer;
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=event=>{
    if(axis?.id!==event.pointerId) return;
    axis=null;
    stick.firstElementChild.style.transform='';
    report();
  };

  function toggleDefence(flag) {
    if(!running || attacking || !handlers.ready()) return;
    toggles^=flag;
    report();
    drawLabels();
  }

  function drawLabels() {
    for(const button of buttons) {
      const name=button.dataset.control;
      const active=[...presses.values()].find(press=>press.button===button);
      const attack=active?.attack??attacking;
      const moves=attack?gestures[name]:null;
      button.dataset.directions=moves ? Object.keys(moves).filter(key=>key!=='tap').join(' ')
        : !attack&&name==='through'?'down':!attack&&name==='sprint'?'left':'';
      button.dataset.swipe=active?.invalid?'cancel':active?.direction||'';
      if(active && !attack && name==='sprint' && active.direction!=='left') button.dataset.swipe='tap';
      const airLabel=name===(attack?'shoot':'pass')?aerial:'';
      let label=active?.label||airLabel||labels[name][Number(attack)];
      if(name==='through') {
        const on=!attack && toggles;
        button.classList.toggle('latched',!!on);
        if(on && !active) label=on===KEY.support?'협력 ON':on===KEY.keeper?'GK ON':'협력+GK';
      }
      if(button.textContent!==label) button.textContent=label;
    }
  }

  function swipe(event) {
    const press=presses.get(event.pointerId);
    if(!press) return;
    // A sustained defensive hold cannot turn into a tackle on release.
    if(press.name==='sprint' && !press.attack && performance.now()-press.start>=200) {
      if(press.direction!=='tap') {
        press.direction='tap';
        press.label='';
        drawLabels();
      }
      return;
    }
    const dx=event.clientX-press.x,dy=event.clientY-press.y;
    const distance=Math.hypot(dx,dy);
    if(distance<press.threshold*.52) press.direction='tap';
    else if(distance>=press.threshold) {
      // Keep a chosen axis stable near the diagonal.
      const vertical=press.direction==='up'||press.direction==='down';
      const bias=press.direction==='tap'?1:vertical?.8:1.25;
      press.direction=Math.abs(dy)>Math.abs(dx)*bias?(dy<0?'up':'down'):(dx<0?'left':'right');
    }
    if(press.name==='sprint') {
      if(press.attack) {
        const label=press.direction==='tap'?'':tricks[gestures.sprint[press.direction]].name;
        if(label!==press.label) {
          press.label=label;
          drawLabels();
        }
      } else {
        const label=press.direction==='left'?'하드 태클':'질주·몸싸움';
        if(press.label!==label) {
          press.label=label;
          drawLabels();
        }
      }
      return;
    }
    if(press.charging) {
      const moves=gestures[press.name];
      const entry=moves[press.direction]||{label:'취소',cancelled:true};
      press.invalid=!!entry.cancelled;
      if(entry.label!==press.label) {
        press.label=entry.label;
        handlers.change(press.id,entry);
        drawLabels();
      }
    } else if(!press.attack&&press.name==='through') {
      const rush=press.direction==='down';
      press.label=rush?'GK 전진':'협력 수비';
      drawLabels();
    }
  }

  function finish(event,cancelled) {
    const press=presses.get(event.pointerId);
    if(!press) return;
    if(!cancelled) swipe(event);
    presses.delete(event.pointerId);
    press.button.classList.remove('pressed');
    if(!cancelled && !press.changedSide && !press.attack && press.name==='through' &&
        (press.direction==='tap'||press.direction==='down')) {
      toggleDefence(press.direction==='down'?KEY.keeper:KEY.support);
      return;
    }
    if(press.charging) {
      if(cancelled||press.invalid) handlers.cancel(press.id);
      else handlers.release(press.id);
    } else if(!cancelled && !press.changedSide && !press.attack && !attacking &&
        press.name==='sprint' && performance.now()-press.start<200) {
      if(press.direction==='left') handlers.defend('hard');
      else if(press.direction==='tap') handlers.defend('kick');
    } else if(!cancelled&&!press.changedSide&&press.attack&&press.name==='sprint' &&
        (press.direction!=='tap'||performance.now()-press.start<195)) {
      handlers.skill(gestures.sprint[press.direction]);
    }
    report();
    drawLabels();
  }

  for(const button of buttons) {
    const name=button.dataset.control;
    button.onpointerdown=event=>{
      event.preventDefault();
      if(!running||!handlers.ready()||[...presses.values()].some(p=>p.name===name)) return;
      const charging=attacking && name!=='sprint';
      if(charging&&[...presses.values()].some(p=>p.charging)) return;
      button.setPointerCapture(event.pointerId);
      const press={button,id:event.pointerId,name,x:event.clientX,y:event.clientY,
        attack:attacking,charging,start:performance.now(),direction:'tap',flags:0,
        threshold:Math.max(16,button.getBoundingClientRect().width*.31)};
      presses.set(press.id,press);
      button.classList.add('pressed');
      if(name==='sprint') {
        press.flags=KEY.sprint|(attacking?0:KEY.press|KEY.duel);
      }
      else if(charging) {
        press.label=gestures[name].tap.label;
        handlers.start(press.id,gestures[name].tap);
      } else if(name!=='through') handlers.defend(name==='pass'?'pass':'lob');
      report();
      drawLabels();
    };
    button.onpointermove=swipe;
    button.onpointerup=event=>finish(event,false);
    button.onpointercancel=button.onlostpointercapture=event=>finish(event,true);
  }
  pad.oncontextmenu=event=>event.preventDefault();
  return {
    clear,toggleDefence,
    get enabled(){return enabled;},
    get skillLabel(){
      for(const press of presses.values()) {
        if(press.name==='sprint' && (press.attack || press.direction==='left')) return press.label||'';
      }
      return '';
    },
    update(visible,attack,highBall=false,reset=false) {
      if(reset || attack) {
        if(toggles) {toggles=0;report();drawLabels();}
        for(const press of presses.values()) if(!press.attack && press.name==='through') press.changedSide=true;
      }
      if(visible===running && attack===attacking && aerial===highBall) return;
      aerial=highBall;
      running=visible;
      if(!running) clear();
      if(attack!==attacking) {
        for(const press of presses.values()) {
          if(press.name!=='sprint') continue;
          press.changedSide=true;
          press.attack=attack;
          press.direction='tap';
          press.label='';
          press.flags=KEY.sprint|(attack?0:KEY.press|KEY.duel);
          report();
        }
      }
      attacking=attack;
      pad.hidden=!running||!enabled;
      drawLabels();
    }
  };
}
