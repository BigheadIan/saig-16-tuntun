'use strict';
window.serviceUI=(()=>{
 const staff=!!document.getElementById('desk'),el=id=>document.getElementById(id);
 const safe=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
 const request=x=>staff?call('helpStaff',x):api('help',x);
 const showTime=t=>new Date(t).toLocaleTimeString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'});
 const states={waiting:'待回复',active:'接待中',answered:'已回复',closed:'已结束'};
 const control=(id,label,ref='')=>'<button type="button" data-care="'+id+'" data-ref="'+safe(ref)+'">'+safe(label)+'</button>';
 let ref='',generation=0,last='',timer,polling=false,ringing='',opened=false,replySeen=0,processing=false,selection=null;
 const status=text=>{if(el('callStatus'))el('callStatus').textContent=text};
 const voice=makeVoice(request,update,status);
 function chatBox(){
  return `<section id="careChat">
   <div class="careHeading"><h2 id="careTitle">人工客服</h2><span id="careState"></span></div>
   <small>只发送在此输入的内容，不转发豚豚私聊。请勿提供密码、手机号或私人住址。</small>
   <div id="careLog" aria-live="polite"></div>
   <form id="careForm"><input aria-label="客服消息" id="careInput" placeholder="输入消息…" maxlength="100" autocomplete="off"><button>发送</button></form>
   <small id="callStatus" role="status"></small><div class="careTools" id="careTools"></div>
   <small id="careWarning" role="alert"></small>
  </section>`
 }
 function markup(){
  return `<div class="careDesk"><section><h2>客服工作台</h2><div id="careQueue"></div></section><div>${chatBox()}</div></div>`
 }
 function update(r){
  if(!el('careLog')||!r||staff&&ref!==r.id)return;
  selection=r;
  const log=el('careLog'),writing=el('careInput');
  const current=r.messages.at(-1);
  if(!staff){ref=r.id||'';replySeen=r.updated||0;el('buoy')?.classList.remove('careUnread');el('buoy')?.setAttribute('aria-label','问豚豚')}
  const key=[r.id,r.state,r.voice,current?.seq,voice.active].join(':');
  if(key===last&&log.childElementCount)return;
  last=key;
  el('careTitle').textContent=staff?'会话 · '+(r.id?.slice(0,8)||'请选择'):'人工客服';
  el('careState').textContent=states[r.state]||'在线留言';
  const old=log.scrollTop+log.clientHeight>=log.scrollHeight-40;
  log.innerHTML=r.messages.map(m=>`<div class="careLine ${m.sender==='system'?'eventLine':m.sender===(staff?'staff':'user')?'selfLine':''}"><small>${({user:'会员',staff:'客服',system:'系统'})[m.sender]} · ${showTime(m.at)}</small>${safe(m.body)}</div>`).join('')||'<p>你可以发送问题或呼叫语音客服。涉及某笔交接争议，请在该笔订单中申请介入。</p>';
  if(old)log.scrollTop=log.scrollHeight;
  writing.disabled=staff&&(!r.id||r.state==='closed');el('careForm').querySelector('button').disabled=writing.disabled;
  el('careTools').innerHTML=(voice.active?control('hang','挂断'):r.voice?(staff&&r.voice==='ringing'?control('answer','接听语音')+control('reject','婉拒来电'):'<b>语音进行中</b>'):staff?(r.state==='waiting'?control('take','接入会话'):''):control('ring','拨打语音'))+
   (!r.voice&&!voice.active&&r.id&&r.state!=='closed'?control('close','结束会话'):'');
  if(!voice.active&&!r.voice)status('站内实时语音 · 需麦克风权限 · 不录音')
 }
 function warn(err){
  const msg=err.message||'服务暂不可用';
  if(el('careWarning'))el('careWarning').textContent=msg;
  else if(staff&&el('notice'))el('notice').textContent=msg
 }
 async function open(phone,draft=''){
  if(staff||simulated)return;
  const box=document.createElement('dialog');box.id='careWindow';
  box.innerHTML='<div class="careHeading"><b>豚豚互助站</b>'+control('dismiss','返回')+'</div>'+chatBox();
  document.body.append(box);box.showModal();opened=true;last='';const n=++generation;
  box.oncancel=e=>{e.preventDefault();dismiss()};
  try{
   const r=await request({event:phone?'read':'open'});
   if(generation!==n)return;update(r);
   if(!phone&&draft){el('careInput').value=draft;status('已带入本次问题，确认发送后客服才会看到。')}
   if(phone)status('准备呼叫 · 点击拨打并允许麦克风后开始')
  }catch(e){warn(e)}
 }
 async function dismiss(){
  if(voice.active&&!await ttConfirm('退出会同时挂断本次语音，确定吗？'))return;
  if(voice.active)await voice.hang();
  opened=false;generation++;el('careWindow')?.remove()
 }
 function list(data){
  window.updateDeskQueue?.(data);
  const incoming=data.queue.filter(t=>t.voice==='ringing'),waiting=data.queue.filter(t=>t.state==='waiting');
  const num=data.orders.length+new Set([...waiting,...incoming].map(t=>t.id)).size;
  const target=document.querySelector('[data-op=tab][data-key="7"]');
  if(target){
   target.textContent=incoming.length?'来电 '+incoming.length:'客服工作台'+(num?' · '+num:'');
   target.classList.toggle('alertCall',!!incoming.length);
   const count=el('queueCount');
   if(count){
    count.hidden=!num;count.textContent=incoming.length?'来电 '+incoming.length:String(num);
    count.setAttribute('aria-label',incoming.length?'语音来电 '+incoming.length:'客服待处理 '+num);
    count.closest('button').classList.toggle('alertCall',!!incoming.length)
   }
  }
  if(incoming.length&&ringing!==incoming[0].callId){
   ringing=incoming[0].callId;
   if(!voice.active)try{
    const ac=new AudioContext();const gain=ac.createGain();gain.gain.value=.04;gain.connect(ac.destination);
    for(const [i,hz] of [554,740,554].entries()){const osc=ac.createOscillator();osc.frequency.value=hz;osc.connect(gain);osc.start(ac.currentTime+i*.2);osc.stop(ac.currentTime+i*.2+.14)}
    setTimeout(()=>ac.close().catch(()=>{}),1000)
   }catch{}
  }
  const q=el('careQueue');if(!q)return;
  const chats=data.queue.slice().sort((a,b)=>Number(b.voice==='ringing')-Number(a.voice==='ringing')||Number(b.state==='waiting')-Number(a.state==='waiting'));
  if(!ref||!chats.some(t=>t.id===ref))ref=chats[0]?.id||'';
  q.innerHTML='<div class="careNumbers">来电 '+incoming.length+'　待回复 '+waiting.length+'　待介入 '+data.orders.length+'</div><h3>人工介入工单</h3>'+
   (data.orders.map(o=>`<button data-op="serviceOrder" class="careTicket" data-key="${safe(o.id)}">${safe(o.item)} · ${safe(o.issue)}<small>${safe(o.id)}　查看证据与处理 →</small></button>`).join('')||'<small>暂无待介入订单</small>')+
   '<h3>人工消息与来电</h3>'+(chats.map(r=>`<button type="button" class="careTicket ${r.id===ref?'focused':''}" data-care="select" data-ref="${r.id}">${r.voice==='ringing'?'☎ 来电':r.voice?'语音中':states[r.state]} · ${safe(r.nick)}<small>${showTime(r.updated)}　${safe(r.last)}</small></button>`).join('')||'<small>暂无会话</small>');
  if(!ref)update({id:'',messages:[]})
 }
 async function refresh(){
  if(polling||processing||document.hidden&&!voice.active)return;
  if(staff?!key:!member||simulated)return;
  polling=true;const n=generation;
  try{
   if(staff){
    const data=await request({event:'list'});if(n!==generation)return;list(data)
   }
   if((staff?el('careLog')&&ref:opened)){
    const r=await request({event:'read',ref});if(n===generation)update(r)
   }else if(!staff){
    const r=await request({event:'badge'});
    if(r.state==='answered'&&r.updated>replySeen){
     el('buoy')?.classList.add('careUnread');el('buoy')?.setAttribute('aria-label','人工客服有新回复')
    }
   }
  }catch(e){if(n===generation&&el('careLog'))warn(e)}finally{polling=false}
 }
 async function dispatch(id,to){
  if(processing)return;
  if(id==='dismiss')return dismiss();
  processing=true;generation++;
  if(el('careWarning'))el('careWarning').textContent='';
  try{
   if(id==='select'){
    if(voice.active)throw Error('请先结束当前通话');
    if(to!==ref){el('careInput').value='';selection=null;last=''}
    ref=to;update(await request({event:'read',ref}));return
   }
   if(id==='ring'||id==='answer'){await voice.start(id==='answer'?selection:null);return}
   if(id==='hang'){await voice.hang();return}
   if(id==='reject'){update(await voice.decline(selection));return}
   const input=el('careInput'),text=input.value.trim();
   if(id==='send'&&!text)return;
   if(id==='close'&&!await ttConfirm('结束本次会话？不会更改任何订单。'))return;
   const res=await request({event:id,ref,text:id==='send'?text:undefined});
   if(id==='send'&&input.value.trim()===text)input.value='';
   update(res)
  }catch(e){warn(e)}finally{processing=false;refresh()}
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-care]');if(b)dispatch(b.dataset.care,b.dataset.ref)
 });
 document.addEventListener('submit',e=>{if(e.target.id==='careForm'){e.preventDefault();dispatch('send')}});
 function reset(){generation++;opened=false;voice.stop();ref='';last='';selection=null;el('careWindow')?.remove()}
 async function cycle(){await refresh();timer=setTimeout(cycle,staff||opened?1600:5500)}
 timer=setTimeout(cycle,1500);
 return {open,markup,refresh,reset,select:id=>dispatch('select',id),get active(){return voice.active}}
})();
