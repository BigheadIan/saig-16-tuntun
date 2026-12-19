'use strict';
// Only live microphone samples are relayed. Do not use storage, file uploads or recorded attachments.
function makeVoice(request,update,write){
 let current=null,device=crypto.randomUUID(),starting=false;
 function stop(){
  const c=current;current=null;
  if(c){
   clearTimeout(c.timer);clearTimeout(c.deadline);
   c.mic?.getTracks().forEach(t=>t.stop());c.node?.disconnect();c.ctx.close().catch(()=>{})
  }
 }
 async function hang(){
  const c=current;stop();write('已挂断');
  if(c?.id)try{update(await request({event:'hang',callId:c.id,ref:c.ref,device}))}catch{}
 }
 async function start(ticket){
  if(current||starting)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)throw Error('请用支持麦克风的 HTTPS 浏览器，或先发文字留言。');
  starting=true;write('请允许使用麦克风…');
  const ctx=new AudioContext(),c={ctx,next:0,samples:[],live:false,last:Date.now()};current=c;
  try{
   await ctx.resume();
   const mic=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
   if(current!==c){mic.getTracks().forEach(t=>t.stop());return}
   c.mic=mic;
   if(!ctx.audioWorklet)throw Error('请用新版浏览器拨打语音');
   await ctx.audioWorklet.addModule('./sample.js');
   c.node=new AudioWorkletNode(ctx,'call-samples');ctx.createMediaStreamSource(mic).connect(c.node);c.node.connect(ctx.destination);
   c.node.port.onmessage=({data})=>{
    if(!c.live||current!==c)return;
    c.samples.push(btoa(String.fromCharCode(...new Uint8Array(data.buffer))));
    if(c.samples.length>3)c.samples.shift()
   };
   const r=await request(ticket?{event:'answer',ref:ticket.id,callId:ticket.callId,device}:{event:'ring',confirm:true,device});
   c.id=r.callId;c.ref=r.id;
   if(current!==c){await request({event:'hang',callId:c.id,ref:c.ref,device});return}
   update(r);write('呼叫中…');
   for(const track of mic.getTracks())track.onended=hang;
   async function step(){
    if(c!==current)return;
    const start=Date.now();
    c.deadline=setTimeout(()=>{if(current===c){stop();write('连接中断，已关闭麦克风')}},9000);
    try{
     const r=await request({event:'audio',callId:c.id,ref:c.ref,device,frame:c.live?c.samples.shift():null});
     if(c!==current)return;
     c.live=r.voice==='live';c.last=Date.now();
     write(c.live?'语音已接通 · 麦克风开启':'等待客服接听…');
     for(const frame of r.frames){
      const data=new Int16Array(Uint8Array.from(atob(frame),n=>n.charCodeAt(0)).buffer);
      const source=ctx.createBufferSource();source.buffer=ctx.createBuffer(1,data.length,8000);
      source.buffer.copyToChannel(Float32Array.from(data,n=>n/32768),0);source.connect(ctx.destination);
      if(c.next>ctx.currentTime+0.8)continue;
      c.next=Math.max(c.next,ctx.currentTime+.04);source.start(c.next);c.next+=data.length/8000
     }
    }catch(e){
     if(c!==current)return;
     if(/通话已结束|无权|登录|结束|其他客服/.test(e.message)||Date.now()-c.last>6500){stop();write('语音结束 · 麦克风已关闭');return}
    }finally{clearTimeout(c.deadline)}
    if(c===current)c.timer=setTimeout(step,Math.max(0,(c.live?155:480)-(Date.now()-start)))
   }
   step()
  }catch(e){
   if(current===c)stop();
   write('未接通');
   throw Error(e.name==='NotAllowedError'?'麦克风未获授权，可以先用文字留言。':/^[一-龥]/.test(e.message)?e.message:'无法启用麦克风，请检查设备和浏览器权限。')
  }finally{starting=false}
 }
 window.addEventListener('pagehide',stop);
 return {start,hang,stop,get active(){return !!current},get ref(){return current?.ref},decline:r=>request({event:'hang',ref:r.id,callId:r.callId,device})}
}
