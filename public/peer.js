import {cleanInput} from './engine.js';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// A lossy, unordered channel is sufficient: every message is a complete
// controller sample. The room server still receives and adjudicates all inputs.
export function connectPeer({side,pair},exchange,onInput,options={}) {
  let pc,channel,closed=false,received=0,ping=-Infinity,rtt=null;
  const connection={
    pair,lastReceived:-Infinity,
    get open(){return !closed && channel?.readyState==='open'},
    measure(now){
      if(!this.open) return null;
      if(now-ping>2000) {
        if(now-ping>4500) rtt=null;
        ping=now;
        try {channel.send('ping '+ping)} catch {close()}
      }
      return rtt;
    },
    send(keys){
      if(!this.open || channel.bufferedAmount>4096) return;
      try {channel.send(JSON.stringify(keys))} catch {close()}
    },
    close
  };
  function close(){
    if(closed) return;
    closed=true;
    channel?.close();
    pc?.close();
  }
  function attach(dc){
    if(closed || channel || dc.label!=='controls') return dc.close();
    channel=dc;
    dc.onclose=close;
    dc.onmessage=({data})=>{
      if(closed || typeof data!=='string' || data.length>1500) return;
      try {
        if(data.startsWith('ping ')) return dc.send('pong '+data.slice(5));
        if(data==='pong '+ping) {
          const sample=performance.now()-ping;
          rtt=rtt===null?sample:rtt*.6+sample*.4;
          return;
        }
        const keys=cleanInput(JSON.parse(data));
        if(!keys || keys.pulse<=received) return;
        received=keys.pulse;
        connection.lastReceived=performance.now();
        onInput(keys);
      } catch { /* Ignore malformed or partial samples. */ }
    };
  }
  async function read(type){
    for(let i=0;i<22 && !closed;i++){
      const {sdp}=await exchange({});
      if(closed) return;
      if(sdp) return pc.setRemoteDescription({type,sdp});
      await sleep(i<6?230:550);
    }
    close();
  }
  async function publish(description){
    if(closed) return;
    await pc.setLocalDescription(description);
    // Include candidates gathered before publishing the one-shot description.
    for(let i=0;i<30 && !closed && pc.iceGatheringState!=='complete';i++) await sleep(50);
    if(!closed) await exchange({sdp:pc.localDescription.sdp});
  }
  async function negotiate(){
    pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}],...options});
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')close()};
    if(side===0){
      attach(pc.createDataChannel('controls',{ordered:false,maxRetransmits:0}));
      await publish(await pc.createOffer());
      await read('answer');
    } else {
      pc.ondatachannel=event=>attach(event.channel);
      await read('offer');
      if(!closed) await publish(await pc.createAnswer());
    }
  }
  negotiate().catch(close);
  setTimeout(()=>{
    if(!closed && !connection.open) close();
    if(!side) exchange({clear:true}).catch(()=>{});
  },18000);
  return connection;
}
