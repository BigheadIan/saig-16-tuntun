'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const states={waiting:'等待接单',accepted:'等求助方确认',meeting:'约定已确认',delivered:'等待收货',disputed:'客服介入中',refunded:'已退回',paid:'已放款'};
const tabs=['订单管理','会员','刷分预警',null,'操作日志','校园地图','隐私防护','客服工作台'];
const deskGroups=[['订单与客服',[0,7]],['校园互助',[5,1]],['安全与审计',[2,6,4]]];
function closeMenus(){
 for(const t of $('tabs').querySelectorAll('.groupTrigger')){
  t.setAttribute('aria-expanded','false');$(t.getAttribute('aria-controls')).hidden=true
 }
}
function showMenu(t){
 closeMenus();t.setAttribute('aria-expanded','true');$(t.getAttribute('aria-controls')).hidden=false
}
function renderMenus(){
 const root=$('tabs');
 // Preserve focus, expanded menus and the service badge across desk polling.
 if(!root.childElementCount){
  root.setAttribute('role','navigation');root.setAttribute('aria-label','值班室导航');
  root.innerHTML=deskGroups.map(([name,ids],i)=>`<div class="deskGroup">
   <button class="groupTrigger light" type="button" aria-expanded="false" aria-controls="choices${i}">${name}${i===0?'<span id="queueCount" role="status" hidden></span>':''}<i></i></button>
   <div class="groupChoices" hidden id="choices${i}">${ids.map(n=>button('tab',tabs[n],n)).join('')}</div></div>`).join('')
 }
 for(const [i,[name,ids]] of deskGroups.entries()){
  const group=$('choices'+i).parentElement;
  group.classList.toggle('selectedGroup',ids.includes(tab));
  if(ids.includes(tab))$('deskTrail').textContent=name+'  /  '+tabs[tab];
  for(const item of group.querySelectorAll('[data-op=tab]')){
   if(+item.dataset.key===tab)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current')
  }
 }
}
document.addEventListener('click',event=>{
 const t=event.target.closest('.groupTrigger');
 if(t&&t.getAttribute('aria-expanded')==='false')showMenu(t);else closeMenus()
});
document.addEventListener('focusin',event=>{if(!$('tabs').contains(event.target))closeMenus()});
$('tabs').addEventListener('keydown',event=>{
 const group=event.target.closest('.deskGroup');if(!group)return;
 const trigger=group.querySelector('.groupTrigger'),items=[...group.querySelectorAll('[data-op=tab]')];
 if(event.key==='Escape'){closeMenus();trigger.focus();return}
 if(!['ArrowDown','ArrowUp'].includes(event.key))return;
 event.preventDefault();showMenu(trigger);
 const pos=items.indexOf(event.target),step=event.key==='ArrowDown'?1:-1;
 items[(pos<0?(step===1?0:items.length-1):(pos+step+items.length)%items.length)].focus()
});
let campusFilter='';
const time=t=>new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
const row=(a,b,c='')=>'<div class="entry"><div class="fill"><strong>'+esc(a)+'</strong><small>'+esc(b)+'</small></div>'+c+'</div>';
const badge=v=>'<span class="tag">'+esc(v)+'</span>';
const section=(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>';
let key='',info,tab=0,scope='',picked='',memberKey='',view,virtual=false,combined=true,filter='',search='',poll,busy=false,summary=null;
const at=t=>t?new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'未回报';
const button=(op,label,k='',c='light')=>`<button class="${c}" data-op="${op}" data-key="${esc(k)}">${esc(label)}</button>`;
const list=(arr,empty='暂无记录')=>arr.join('')||'<p>'+empty+'</p>';
const settings={repeat:'同向重复笔数（2–30）',hours:'同向统计小时数（1–168）',reverseMinutes:'双向满星窗口 · 分钟（1–180）',burst:'集中满星人数（2–30）',burstMinutes:'集中评价窗口 · 分钟（1–180）'};
let refreshing=false,dirty=false,revision=0;
const drafts=new Map(),expanded=new Set();
let riskAlerts=[],careAlerts=[];
function toggleTray(open){
 $('inTray').hidden=!open;
 $('bell').setAttribute('aria-expanded',String(open))
}
$('bell').onclick=()=>{toggleTray($('inTray').hidden);window.serviceUI.refresh();syncDesk()};
for(const event of ['click','focusin'])document.addEventListener(event,e=>{
 if(!$('notifications').contains(e.target))toggleTray(false)
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('inTray').hidden){toggleTray(false);$('bell').focus()}
});
function paintTray(){
 const alerts=[...careAlerts,...riskAlerts].sort((a,b)=>Number(b.ringing||0)-Number(a.ringing||0)||b.at-a.at);
 const n=alerts.length;
 $('bellCount').hidden=!n;$('bellCount').textContent=n>99?'99+':String(n);
 $('pendingTotal').textContent=`待处理 ${n} 项`;
 $('bell').setAttribute('aria-label',`通知中心，${n} 项待处理`);
 const html=list(alerts.map(a=>`<button data-op="${a.op}" data-key="${esc(a.id)}" class="pendingItem${a.ringing?' urgent':''}">
 <strong>${a.title}</strong><small>${at(a.at)}</small><span>${esc(a.detail)} ›</span></button>`),'目前没有需要处理的事项');
 const box=$('pendingList');
 if(box.innerHTML!==html){
  const active=box.contains(document.activeElement)?document.activeElement.dataset.key:null;
  box.innerHTML=html;
  if(active)([...box.children].find(b=>b.dataset.key===active)||$('bell')).focus({preventScroll:true})
 }
}
window.updateDeskQueue=data=>{
 if(!key)return;
 careAlerts=data.queue.filter(t=>t.state==='waiting'||t.voice==='ringing').map(t=>{
  const ringing=t.voice==='ringing';
  return {op:'alertChat',id:t.id,at:t.updated,ringing,title:ringing?'语音来电':'即时人工客服',detail:t.nick+(ringing?' · 等待接听':' · 等待回复')}
 }).concat(data.orders.map(o=>({op:'alertOrder',id:o.id,at:o.at,title:'争议工单',detail:o.item+' · '+o.id})));
 paintTray()
};
const deskSlot='tt.staff.'+location.pathname;
const deskStore=location.hostname==='demo.example.org'?sessionStorage:localStorage;
function forgetDesk(){
 if(deskStore.getItem(deskSlot)===key)deskStore.removeItem(deskSlot)
}
window.addEventListener('storage',e=>{if(e.key===deskSlot&&key&&e.newValue!==key)clear()});
function clear(){
 toggleTray(false);$('notifications').hidden=true;riskAlerts=[];careAlerts=[];paintTray();
 revision++;drafts.clear();expanded.clear();
 window.serviceUI?.reset();
 closePreview();
 campusCursor=null;measureSince=null;resetStream();
 clearInterval(poll);activity=false;key=scope=picked=memberKey=search=filter='';view=summary=info=null;tab=0;virtual=false;combined=true;
 $('login').hidden=false;$('desk').hidden=$('logout').hidden=true;
 for(const id of ['board','records','notice','tabs','lastSync','totals','latestRequest'])$(id).replaceChildren();
 $('lightbox')?.remove()
}
// Only real interactions extend idle time. Background queue polling does not.
let activity=false;
function touch(){if(key.startsWith('session:'))activity=true}
for(const event of ['keydown','input','wheel','pointerdown'])document.addEventListener(event,touch,{passive:true});
async function call(op,fields={}){
 const current=key,active=activity&&current.startsWith('session:');
 const r=await fetch('./api/manage',{method:'POST',headers:{'Content-Type':'application/json','X-Tuntun-Operator':current,...(active?{'X-Tuntun-Active':'1'}:{})},body:JSON.stringify({op,...fields})});
 if(active&&r.ok)activity=false;
 const v=await r.json();if(!current||key!==current)throw Error('登录已结束');
 if(!r.ok){if(r.status===401||op==='deskLogin'){forgetDesk();clear();$('notice').textContent=v.error}throw Error(r.status===403&&op==='deskLogin'?'账号或密码不正确':v.error)}return v
}
async function run(fn){
 if(busy)return;revision++;busy=true;$('notice').textContent='';$('space').disabled=true;$('board').inert=$('tabs').inert=true;
 try{await fn()}catch(e){$('notice').textContent=e.message}finally{busy=false;$('space').disabled=false;$('board').inert=$('tabs').inert=false}
}
function pick(id){
 const o=info.orders.find(o=>o.id===id);
 if(o){picked=id;scope=o.scope;view=null;summary=null;tab=0;virtual=!!o.virtual}
}
const allPeople=()=>[...info.members,...info.virtual];
const lookup=id=>allPeople().find(m=>m.number===id||m.id===id)?.nick||id;
const face=m=>'<div class="chip">'+window.riverArt('mini','idle',m.role,m.look)+'</div>';
function visibleOrders(){
 return info.orders.filter(o=>(combined||!!o.virtual===virtual)&&(!filter||o.status===filter))
  .sort((a,b)=>Number(a.virtual)-Number(b.virtual)||b.at-a.at);
}
function entries(){
 const people=combined?allPeople():virtual?info.virtual:info.members;
 const orders=visibleOrders();
 const q=search.trim().toLowerCase();
 if(tab===0)return list(orders.filter(o=>[o.id,o.from,o.to,o.item].join(' ').toLowerCase().includes(q)).map(o=>`<button data-op="order" data-key="${o.id}" class="record ${o.id===picked?'chosen':''}"><b>${esc(o.item)} · ${o.amount} 积分</b>${badge(states[o.status])}<small>${esc(o.from)} → ${esc(o.to||'等接单')}</small><small>${o.virtual?'<em>预置</em>':'<em class="memberLabel">会员</em>'} ${esc(o.id)} · ${at(o.at)}</small></button>`),'没有符合条件的订单');
 return list(people.filter(m=>[m.nick,m.number||m.id].join(' ').toLowerCase().includes(q)).map(m=>`<button data-op="member" data-key="${m.scope}" class="record ${m.scope===memberKey?'chosen':''}">${face(m)}<b>${esc(m.nick)}${info.simulationEnabled&&m.testSeat?' · 可模拟':''}</b>${badge('信用分 '+m.score)}<small>${m.number||'V'+m.id} · 已完成 ${m.done} 单</small></button>`))
}
function detail(){
 const o=view?.orders.find(o=>o.id===picked);
 if(!o)return section('交接与记录','选择一笔订单查看履约进度。');
 const live=o.status==='disputed',v=view;
 const source=o.virtual?'预置演示单 · V'+v.classmate+' 是预置同学编号，横线后是样例序号。仅用于演示，不计入会员待办。':'会员订单 · 积分是本单报酬，不是信用分或评价星级。';
 const lines=v.audit.filter(r=>r.id===o.id&&!r.text.includes('留言：')).reverse().map(r=>row(r.text,at(r.at)));
 const proof=o.proof?button('photo','查看交付照',o.id):'尚未上传';
 const steps=section('交接核实　'+badge(states[o.status]),(o.trip?row(o.trip.stop==='pickup'?'前往取货点':'抵达送货点',o.trip.place+' · '+at(o.trip.at)):'')+row('求助人回报到场',at(o.arrivals?.owner))+row('接单人回报到场',at(o.arrivals?.peer))+row('交付照',o.proof?at(o.proof):'仅订单双方与客服可查看',proof)+'<p>到场由本人回报，不代表已验证定位或完成交接。</p>');
 const ticket=live?section('争议工单 · '+esc(o.issue||'交接待核实'),'<div class="case">'+(summary?'<b>'+esc(summary.summary)+'</b><p>'+esc(summary.ask)+'</p>'+badge(summary.via):button('ticket','AI 整理工单'))+'<label>处理依据<input id="reason" maxlength="160" placeholder="记录双方核实结果"></label><div class="actions">'+button('returnFunds','退回求助方',o.id,'warn')+button('arbitrate','放款给接单人',o.id,'')+'</div></div>'):'';
 const recap=o.hall&&o.closed?section('结案事实 · 日记依据',
  row('代理询问',(o.routes||[]).filter(r=>r.attempts||r.batch.length).length+' 轮 · '+(o.routes||[]).reduce((sum,r)=>sum+(r.attempts??r.batch.length),0)+' 位候选')+
  row('交接核对',new Set((o.notes||[]).filter(n=>n.agent&&n.a2a).map(n=>n.a2a.contextId)).size+' 次 · '+(o.trip?.stop==='dropoff'?'已回报抵达':'无送达点回报'))+
  row('结案',states[o.status]+(o.issue?' · 客服介入':''))+'<small>仅列本单事实，不展示私人日记、私信或分享权限。</small>'):'';
 const rpc=(o.routes||[]).map(r=>'<h3>第 '+r.round+' 轮 · '+at(r.at)+'</h3>'+list(r.batch.map(m=>row(m.nick+' · 匹配分 '+m.points,(m.distance!=null?'步行 '+m.distance+' 米 · ':'')+m.reason+' · '+m.a2a.method+' · '+m.a2a.elapsed+' ms · '+m.a2a.response)),'等待新同学上线')).join('');
 return `<div class="caseHead"><h2>${esc(o.card.item||o.card.task)} · 报酬 ${o.card.amount} 积分</h2><p>单号 ${esc(o.id)}　${o.card.pickup?esc(o.card.pickup)+' → ':''}${esc(o.card.place)}　${o.card.time}</p>${o.card.remark?row("备注",o.card.remark):""}<small class="sourceNote">${esc(source)}</small></div><div class="split"><div>${recap}${inkStage(v,o)}${ticket}</div><div>${steps}${section('订单聊天',list((o.notes||[]).map(n=>row(((n.side==='owner'?o.sender:o.recipient)?.nick||'同学')+(n.agent?' · 豚豚':'')+'　'+at(n.at),n.text||'聊天图片',n.image?button('photo','查看聊天图片',n.image):''))))}${section('事件日志',list(lines))}</div></div>${section('积分明细',list(v.ledger.filter(a=>a.id===o.id).map(a=>row(a.why,at(a.at),badge(a.n+' 积分')))))}${rpc?section('代理协商 · A2A 1.0',rpc):''}`
}
function memberDetail(){
 const m=allPeople().find(x=>x.scope===memberKey);
 if(!m||!view)return section('会员档案','选择一位会员查看资料。');
 const orders=info.orders.filter(o=>o.scope===m.scope||(virtual?o.virtual&&o.to===m.nick:o.recipient===m.number));
 const v=view;
 return section(esc(m.nick)+'　'+badge(virtual?'预置记录':'会员'),face(m)+(!virtual&&info.simulationEnabled?(m.testSeat?button('simulate','模拟登录',m.scope,''):'<small>尚未授权模拟登录。会员可在「隐私与授权 → 测试授权」开启。</small>'):'')+row('豚豚号',m.number||'V'+m.id)+row('当前校内位置',m.location)+row('常去地点 / 擅长任务',(m.areas?.join('、')||m.area||'不限')+' / '+(Array.isArray(m.likes)?m.likes.join('、')||'不限':m.likes||'不限'))+row('信用分 '+m.score,'完成 '+m.done+' / '+m.total+' · 平均星级 '+(m.stars||'暂无'))+row('可用 '+v.balance+' 积分','冻结 '+v.held+' 积分')+row(virtual?'接单时段':'最近活跃',virtual?m.from+'–'+m.to+' 时':at(m.seen)))+
 section('相关订单',list(orders.map(o=>row(o.id+' · '+o.item,states[o.status],button('order','查看',o.id)))))+
 section('账户日志',list(v.audit.slice(-40).reverse().map(a=>row(a.text,at(a.at)))))+
 (virtual?section('历史履约记录',list(m.recent.map(a=>row(a.id+' · '+lookup(a.from)+' → '+lookup(a.to),states[a.status],badge((a.stars||'—')+' 星'))))):'')
}
function latestOrder(data){
 const box=$('latestRequest'),o=data.orders.find(o=>!o.virtual);
 box.hidden=tab!==0||!o;
 if(box.hidden)return;
 const html=`<span>最新会员订单</span><strong>${esc(o.item)} · ${o.amount} 积分</strong><small>${esc(o.place)} · ${states[o.status]} · ${at(o.at)}</small>${button('latestOrder','查看新单',o.id)}`;
 if(box.innerHTML!==html)box.innerHTML=html
}
let flying='',campusCursor=null,recentWave=[];
function orderPhase(o){
 if(o.status==='waiting'){
  if(o.id===flying)return ['sending','送信中'];
  return o.asked?['asking','询问中']:['waiting','等待匹配']
 }
 if(o.status==='paid')return ['done','已完成'];
 if(o.status==='refunded')return ['closed','已退回'];
 return ['active',({accepted:'待确认',meeting:'交接中',delivered:'待收货',disputed:'客服介入'})[o.status]||states[o.status]]
}
const traceOrder=ref=>info?.orders.find(o=>!o.virtual&&o.id===ref);
function scrollWithin(box,el){
 if(!el||!box)return;
 const offset=el.getBoundingClientRect().top-box.getBoundingClientRect().top;
 if(offset<0||offset+el.offsetHeight>box.clientHeight)box.scrollTop+=offset
}
function paintRecent(){
 if(!$('recentOrders'))return;
 const orders=info.orders.filter(o=>!o.virtual).slice(0,10);
 const pins=new Map();
 const cards=orders.map((o,i)=>{
  const [kind,state]=orderPhase(o),current=streamRef===o.id;
  const point=info.campus.nodes.findIndex(p=>p.name===o.place);
  if(point>=0){
   const pin=pins.get(point)||[];
   pin.push(`<b class="${kind}${current?' tracked':''}">${i+1}</b>`);pins.set(point,pin)
  }
  return `<button data-op="focusTrace" data-key="${esc(o.id)}" aria-pressed="${current}" title="${esc(o.id)} · ${at(o.at)} · 查看本单事件">
   <b class="${kind}">${i+1}</b>
   <span class="brief"><strong>${esc(o.item)}</strong> · ${esc(o.place)} · ${o.amount} 积分</span>
   <em class="${kind}">${state}</em>
   <span class="parties">${esc(o.from)} → ${esc(o.to||'等待接单')}</span>
   <small>${time(o.at)} · 尾号 ${esc(o.id.slice(-5))}</small></button>`
 });
 const box=$('recentOrders'),html=list(cards,'尚无会员订单。发布后会自动显示在这里。');
 if(box.lastMarkup!==html){
  const focus=box.contains(document.activeElement)?document.activeElement.dataset.key:null;
  box.innerHTML=html;box.lastMarkup=html;
  if(focus)[...box.children].find(b=>b.dataset.key===focus)?.focus({preventScroll:true})
 }
 for(const el of document.querySelectorAll('.campusBoard .mapPlace')){
  const marks=pins.get(+el.dataset.key);
  el.querySelector('.mapMarks')?.remove();
  if(marks)el.insertAdjacentHTML('beforeend',`<span class="mapMarks" aria-hidden="true">${marks.join('')}</span>`)
 }
}
function campusDesk(){
 const people=allPeople();
 const markers=people.map(m=>({place:m.location,role:m.role,look:m.look}));
 const map=campusMap({...info.campus,staff:true,markers,wanted:[]},campusFilter,false);
 const here=people.filter(m=>!campusFilter||m.location===campusFilter);
 const active=new Map(info.orders.filter(o=>o.recipient&&o.trip&&o.status==='meeting').map(o=>[o.recipient,o.trip]));
 const cards=here.sort((a,b)=>Number(active.has(b.number))-Number(active.has(a.number))).map(m=>{
  const t=active.get(m.number);
  return `<button type="button" class="campusPerson" data-op="locate" data-key="${esc(m.scope)}">${face(m)}<span><b>${esc(m.nick)}</b><small>${t?(t.stop==='pickup'?'前往取货':'抵达送货')+' · '+time(t.at):m.number||'V'+m.id}</small></span>${badge(esc(m.location))}</button>`
 });
 return `<div class="campusDesk"><section><div class="row between"><h2>校园全景 · ${people.length} 只豚豚</h2><small>模拟位置 · 每 4 秒刷新</small></div><span id="signal">实时监听 · 蓝色发信 / 绿色待确认 / 橙色婉拒 / 紫色互聊</span>${map}</section>
 <section class="trace"><div class="row between"><h2>最近 10 单</h2><small>最新在前 · 选择订单查看互动</small></div><div id="recentOrders" aria-label="最近十单"></div>
 <div class="traceHead"><h2 id="traceTitle">全校互动记录</h2><button class="light" data-op="focusTrace" data-key="" id="traceAll">返回全校</button>${button('replay','回放最新一单','', '')}</div>
 <small id="traceMeta"></small>
 <div class="row between"><small id="traceRate"></small>${button('measure',measureSince===null?'统计接下来 10 单':'退出统计')}</div>
 <div id="player" hidden></div>
 <div id="events" aria-label="互动时间线"></div>
 <div class="row between"><h2>${esc(campusFilter||'全部位置')} · ${here.length}</h2>${button('allPlaces','全部地点')}</div>
 <p>点地图上的地点筛选，点同学查看详情。</p><div class="locationList">${list(cards,'目前没有豚豚在这里')}</div></section></div>`
}
function counters(data){
 const rows=[];
 for(const demo of [false,true]){
  if(tab<=2&&!combined&&virtual!==demo)continue;
  const orders=data.orders.filter(o=>!!o.virtual===demo);
  const cases=data.cases.filter(c=>(c.origin==='virtual')===demo&&c.status==='pending');
  const disputes=orders.filter(o=>o.status==='disputed').length;
  rows.push(`<div class="countRow ${demo?'samples':'members'}">
   <strong>${demo?'预置演示':'会员记录'}</strong>
   <span><b>${(demo?data.virtual:data.members).length}</b> 位${demo?'预置同学':'注册会员'}</span>
   <span><b>${orders.length}</b> 笔订单</span>
   <span><b>${disputes}</b> 笔争议处理中</span>
   <span><b>${cases.length}</b> 条预警待复核</span></div>`)
 }
 $('totals').innerHTML=rows.join('');
 $('lastSync').textContent='每 4 秒更新 · '+time(Date.now())+' 已同步';
}
function remember(){
 for(const d of document.querySelectorAll('#board details[data-keep]')){
  if(d.open)expanded.add(d.dataset.keep);else expanded.delete(d.dataset.keep)
 }
}
function ruleBox(){
 const cfg=info.policy;
 return `<details class="rulesBox" data-keep="policy">
  <summary>识别规则设置 <span>同向 ${cfg.hours} 小时内 ${cfg.repeat} 笔　·　双向满星 ${cfg.reverseMinutes} 分钟　·　集中满星 ${cfg.burstMinutes} 分钟内 ${cfg.burst} 人</span></summary>
  <p>保存后按新规则复查会员已放款订单。预置样本使用固定规则，已处理工单保留原结论。</p>
  <div class="ruleFields">${Object.entries(settings).map(([k,label])=>'<label>'+label+'<input type="number" id="'+k+'" value="'+cfg[k]+'"></label>').join('')}</div>
  ${button('policySave','保存并检查','','')}
 </details>`
}
function evidence(c,orders){
 const demo=c.origin==='virtual';
 const person=n=>esc(lookup(n))+' <small>'+esc(demo?'V'+n:n)+'</small>';
 const rows=c.rows.slice().sort((a,b)=>b.at-a.at).map(r=>{
  const from=r.owner??r.from,to=r.peer??r.to;
  const o=orders.get(r.id),v=o?.review;
  const forward=v?.sender===from,dimensions=forward?v?.ownerDetail:v?.helperDetail;
  const other=forward?v?.helperStars:v?.ownerStars;
  const order=o?`<strong>${esc(o.item)} · ${o.amount} 积分</strong><small>${esc(o.from)} → ${esc(o.to)}</small>
   <small>${esc([v?.pickup,v?.place].filter(Boolean).join(' → '))} ${esc(v?.time)}</small>`:'';
  const state=states[o?.status||r.status||r.state]||'无状态记录';
  return `<tr><td><b>${esc(r.id)}</b><small>${o?'发单 '+at(o.at):'记录 '+at(r.at)}</small>
   ${v?.closed?'<small>结算 '+at(v.closed)+'</small>':''}</td>
   ${demo?'':'<td>'+order+'</td>'}
   <td>${person(from)}</td><td>${person(to)}</td>
   <td><strong>${esc(r.stars)} 星</strong>${dimensions?'<small>守约 / 沟通 / 守时：'+esc(dimensions.join(' / '))+'</small>':''}
   ${v?'<small>对方回评：'+(other?esc(other)+' 星':'未评价')+'</small>':''}</td>
   <td>${esc(state)}${o?'<div>'+button('order','查看原单',o.id)+'</div>':''}</td></tr>`
 }).join('');
 return `<details class="riskEvidence" data-keep="${esc(c.id)}"><summary>交易记录 · ${c.rows.length} 笔</summary>
  <div class="evidenceScroll"><table><thead><tr><th>单号与时间</th>${demo?'':'<th>报酬与交接 · 求助人 → 接单人</th>'}<th>评价人</th><th>被评价人</th><th>命中评价</th><th>履约状态</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${demo?'<small>H 开头的是预置历史样本，仅保留时间、履约状态、评价双方和星级，没有对应的会员订单或积分流水。</small>':''}
 </details>`
}
function riskPanel(){
 const orders=new Map(info.orders.filter(o=>!o.virtual).map(o=>[o.id,o]));
 const cases=info.cases.filter(c=>combined||(c.origin==='virtual')===virtual)
  .sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||Number(a.origin==='virtual')-Number(b.origin==='virtual'));
 return section('刷分预警',ruleBox()+'<div class="riskLead"><h3>预警工单</h3><small>确认异常后，相关评价不计入星级，履约记录与积分不变。</small></div>'+
  list(cases.map(c=>{
   const times=c.rows.map(r=>r.at),n=new Set(c.rows.map(r=>r.owner??r.from)).size;
   const span=Math.round((Math.max(...times)-Math.min(...times))/60000);
   const pending=c.status==='pending',demo=c.origin==='virtual';
   return `<div class="risk" id="risk-${esc(c.id)}">
    <div class="row between"><h3>${esc(c.kind)}　${badge(({pending:'待复核',confirmed:'已确认异常',cleared:'已排除'})[c.status])}</h3>
    <small>${demo?'预置样本':'会员记录'} · 工单 ${esc(c.id)} · ${at(c.at)}</small></div>
    <p>涉及 ${n} 位评价人，${c.rows.length} 笔交易，记录间隔${span?'约 '+span+' 分钟':'不足 1 分钟'}。</p>
    ${evidence(c,orders)}
    ${pending?'<div class="riskActions"><input id="note'+esc(c.id)+'" aria-label="复核依据" maxlength="160" placeholder="填写复核依据">'+button('cleared','排除异常',c.id)+button('confirmed','确认异常',c.id,'warn')+'</div>':'<p>复核依据：'+esc(c.note)+' · '+at(c.decided)+'</p>'}
   </div>`
  }),'当前范围没有预警工单。'))
}
function render(){
 if(tab!==5&&player)endPlayback();
 remember();
 const listScroll=$('items')?.scrollTop||0;
 const recentScroll=$('recentOrders')?.scrollTop||0,eventScroll=$('events')?.scrollTop||0;
 renderMenus();
 counters(info);
 $('space').hidden=tab>2;$('space').value=combined?'all':virtual?'ai':'real';
 let html='';
 if(tab<=1)html=`<div class="deskGrid"><section><input id="find" aria-label="搜索" placeholder="${tab?'昵称或豚豚号':'昵称、单号或物品'}" value="${esc(search)}">${tab?'':'<select id="filter"><option value="">全部订单</option>'+Object.entries(states).map(([k,v])=>'<option value="'+k+'" '+(k===filter?'selected':'')+'>'+v+'</option>').join('')+'</select>'}<div id="items">${entries()}</div></section><div>${tab?memberDetail():detail()}</div></div>`;
 if(tab===2)html=riskPanel();
 if(tab===4)html=section('客服操作日志',list(info.log.map(l=>row(l.detail,at(l.at)))));
 if(tab===5)html=campusDesk();
 if(tab===6){
  const v=info.safety||{};
  html=section('今日拦截 · 北京时间',row('敏感内容', '私信、评论和订单留言在写入前过滤',badge((v.sensitive||0)+' 次'))+row('频率限制','单账号每分钟最多 15 次社交互动',badge((v.rate||0)+' 次'))+row('联系权限','拉黑、关闭接收或未授权的互动',badge((v.blocked||0)+' 次'))+row('当前屏蔽关系','双方不能互发私信、发起互聊或匹配新订单',badge((v.mutes||0)+' 条')))+section('客服可见范围','<p>这里只累计拦截次数，不保存被拦截的原文和身份。私聊协商仅展示脱敏协议事件。</p><p>订单纠纷可以核对当单对话、双方回报和交付证据。校园地图使用模拟地点，不读取手机 GPS。</p>')
 }
 const listTop=document.querySelector('.locationList')?.scrollTop||0;
 if(tab===7)html=window.serviceUI.markup();
 $('board').innerHTML=html;
 if($('items'))$('items').scrollTop=listScroll;
 for(const d of document.querySelectorAll('#board details[data-keep]'))d.open=expanded.has(d.dataset.keep);
 for(const input of document.querySelectorAll('#board input[id]')){
  const k=input.id==='reason'?'reason:'+picked:input.id;
  if(k==='find'||tab===7)continue;
  if(drafts.has(k))input.value=drafts.get(k);
  input.oninput=()=>drafts.set(k,input.value)
 }
 if(tab===7)window.serviceUI.refresh();
 if(tab===5){document.querySelector('.locationList').scrollTop=listTop;paintStream();
  $('recentOrders').scrollTop=recentScroll;$('events').scrollTop=eventScroll;
  if(player)drawFrame(player);
  if(recentWave.length){queueMail(recentWave,true);recentWave=[]}}
 if($('find'))$('find').oninput=e=>{search=e.target.value;$('items').innerHTML=entries()};
 if($('filter'))$('filter').onchange=e=>run(async()=>{
  filter=e.target.value;scope=picked='';view=summary=null;await refresh()
 })
}
async function refresh(force=true){
 if(tab===5&&force)await readStream();
 const seq=revision;
 const latest=await call('support');
 if(seq!==revision)return;
 counters(latest);latestOrder(latest);
 riskAlerts=latest.cases.filter(c=>c.status==='pending'&&c.origin!=='virtual')
  .map(c=>({op:'alertRisk',id:c.id,at:c.at,title:'刷单提醒 · 待复核',detail:c.kind+' · '+c.rows.length+' 笔交易'}));
 paintTray();
 // Update the counts without replacing the active chat, input, or call controls.
 if(tab===7&&$('careQueue')){info=latest;window.serviceUI.refresh();return}
 if(!force&&tab===5&&player){info=latest;dirty=true;paintRecent();return}
 if(!force&&document.activeElement?.matches('#board input,#board textarea'))return;
 const old=JSON.stringify(info);info=latest;
 if(tab===0&&(!scope||filter&&!visibleOrders().some(o=>o.id===picked))){
  const q=search.trim().toLowerCase();
  const first=visibleOrders().find(o=>[o.id,o.from,o.to,o.item].join(' ').toLowerCase().includes(q));
  if(first)pick(first.id);else{scope=picked='';view=summary=null}
 }
 if(tab===1&&!memberKey){memberKey=(combined?allPeople():virtual?info.virtual:info.members)[0]?.scope;scope=memberKey;virtual=info.virtual.some(m=>m.scope===memberKey)}
 const prev=view?.rev;if(scope&&tab<=1){
  const current=await call('get',{scope});if(seq!==revision)return;view=current
 }
 if(force||dirty||prev!==view?.rev||old!==JSON.stringify(info)){
  dirty=false;
  if(!force&&document.activeElement?.matches('#board input,#board textarea')){dirty=true;return}
  const layer=document.querySelector('.flight'),signal=$('signal')?.textContent;
  render();
  if(!force&&tab===5&&!player){
   if(layer){const board=document.querySelector('.campusBoard');(layer.classList.contains('anonymousMail')?board.parentElement:board).append(layer);$('signal').textContent=signal}
  }
 }
}
$('space').innerHTML='<option value="all">全部来源</option><option value="real">会员记录</option><option value="ai">预置演示</option>';
$('space').onchange=()=>run(async()=>{combined=$('space').value==='all';virtual=$('space').value==='ai';scope=memberKey=picked=search=filter='';view=summary=null;await refresh()});
$('enter').onclick=()=>run(async()=>{
 const account=$('operator').value.trim(),pass=$('access').value.trim();$('access').value='';
 if(!pass||(!account&&pass.length!==64))throw Error('请输入客服账号和密码');
 key=account?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tt-staff:'+account+':'+pass))),v=>v.toString(16).padStart(2,'0')).join(''):pass;
 const {token}=await call('deskLogin');
 key='session:'+token;deskStore.setItem(deskSlot,key);await openDesk()
});
async function openDesk(){
 await refresh();
 $('login').hidden=true;$('desk').hidden=$('logout').hidden=false;touch();
 $('notifications').hidden=false;window.serviceUI.refresh();
 clearInterval(poll);poll=setInterval(syncDesk,4000)
}
async function restoreDesk(){
 $('enter').disabled=true;
 try{
  key=deskStore.getItem(deskSlot)||'';
  if(!key)return;
  await call('deskResume');await openDesk()
 }catch{clear();$('notice').textContent='暂时无法恢复登录，请重试'}
 finally{$('enter').disabled=false}
}
window.addEventListener('pageshow',e=>{if(e.persisted)restoreDesk()});
restoreDesk();
async function syncDesk(){
 if(document.hidden||!key||busy||refreshing)return;
 refreshing=true;
 try{await refresh(false)}catch{if(key)$('lastSync').textContent='同步失败，正在重试'}finally{refreshing=false}
}
document.addEventListener('visibilitychange',syncDesk);
$('access').onkeydown=e=>{if(e.key==='Enter')$('enter').click()};
$('refresh').onclick=()=>run(refresh);$('logout').onclick=()=>run(async()=>{await call('deskLogout');forgetDesk();clear()});window.addEventListener('pagehide',clear);
document.addEventListener('click',ev=>{
 touch();const b=ev.target.closest('[data-op]');if(!b)return;
 if(tab===5&&b.dataset.op==='focusTrace'){
  selectTrace(b.dataset.key).catch(err=>{$('notice').textContent=err.message});return
 }
 if(tab===5&&b.dataset.op==='transport'){controlPlayer(b.dataset.key);return}
 run(async()=>{
 const {op,key:id}=b.dataset;
 if(tab===7&&window.serviceUI.active)throw Error('请先挂断通话');
 if(op.startsWith('alert'))toggleTray(false);
 if(op==='alertChat'||op==='alertRisk'){
  const target=op==='alertChat'?7:2;
  if(tab!==target){resetStream();tab=target;search=filter=scope=picked=memberKey='';summary=view=null}
  if(tab===2){combined=false;virtual=false}
  await refresh();
  if(tab===7){
   await window.serviceUI.select(id);$('careChat').scrollIntoView({block:'nearest'})
  }else{
   const risk=$('risk-'+id);
   if(!risk)throw Error('这条预警已更新，请查看通知中心');
   risk.querySelector('details').open=true;
   risk.scrollIntoView({block:'center'});$('note'+id)?.focus({preventScroll:true})
  }
  return
 }
 if(op==='serviceOrder'||op==='alertOrder'||op==='latestOrder'){
  info=await call('support');
  if(!info.orders.some(o=>o.id===id))throw Error('工单已更新，请刷新');
  combined=true;search=filter='';pick(id);await refresh();
  document.querySelector('.record.chosen')?.scrollIntoView({block:'nearest'});
  ($('reason')||document.querySelector('.caseHead'))?.scrollIntoView({block:'center'});return
 }
 if(op==='simulate'){
  const m=info.members.find(m=>m.scope===id);
  if(!m||!await ttConfirm('以测试会员「'+m.nick+'」进入？操作将保存到当前测试环境，并记录在客服操作日志。'))return;
  const {nonce,until}=await call('simulate',{scope:id,confirm:true});
  const box=document.createElement('dialog');box.id='simulation';
  box.innerHTML='<div class="row between"><b>模拟登录 · '+esc(m.nick)+'</b><button type="button">退出模拟</button></div><small>仅测试账号 · 操作会保存并记入日志 · '+time(until)+' 结束</small><iframe title="测试会员视图" src="./simulate"></iframe>';
  preview={box,nonce,until};document.body.append(box);box.showModal();
  box.querySelector('button').onclick=closePreview;
  box.oncancel=e=>{e.preventDefault();closePreview()};
  preview.timeout=setTimeout(closePreview,Math.max(0,until-Date.now()));return
 }
 if(op==='measure'){
  measureSince=measureSince===null?(await call('trace')).latest:null;
  b.textContent=measureSince===null?'统计接下来 10 单':'退出统计';
  await readStream();paintStream();return
 }
 if(op==='older')return readStream(true);
 if(op==='wire'){
  if(player)endPlayback();
  const top=$('events').scrollTop;
  const payload=openWire===+id?null:await call('trace',{seq:+id});
  openWire=payload?+id:0;shownWire=JSON.stringify(payload,null,2);paintStream();
  $('events').scrollTop=top;
  if(payload)scrollWithin($('events'),$('evt'+id));return
 }
 if(op==='playWave'||op==='replay'){
  const source=id?streamRows.find(e=>e.seq===+id):null;
  const ref=source?.ref||streamRef||streamRows.findLast(r=>r.kind==='dispatch')?.ref||info.orders.find(o=>!o.virtual)?.id;
  if(!ref)throw Error('还没有可回放的订单');
  if(streamRef!==ref)await selectTrace(ref);
  if(streamRef===ref)startPlayback(source);
  return
 }
 if(op==='campusPoint'||op==='allPlaces'){
  const point=op==='allPlaces'?'':info.campus.nodes[+id].name;
  campusFilter=campusFilter===point?'':point;render();document.querySelector('.locationList').scrollTop=0;return
 }
 if(op==='locate'){tab=1;combined=true;memberKey=scope=id;virtual=info.virtual.some(m=>m.scope===id);view=null;search=''}
 if(op==='tab'){window.scrollTo(0,0);if(+id===tab)return;campusCursor=null;resetStream();campusFilter='';tab=+id;search=filter=scope=picked=memberKey='';summary=view=null}
 if(op==='member'){memberKey=scope=id;virtual=info.virtual.some(m=>m.scope===memberKey);view=null}
 if(op==='order'){if(tab!==0)search=filter='';pick(id);scrollTo(0,0)}
 if(op==='photo'){
  const v=await call('photo',{scope,id:picked,image:id===picked?undefined:id});const d=document.createElement('dialog');d.id='lightbox';
  d.innerHTML='<button>关闭</button><img alt="交付照" src="'+v.image+'">';document.body.append(d);d.onclick=()=>{d.close();d.remove()};d.showModal();return
 }
 if(op==='ticket'){b.disabled=true;b.textContent='正在整理…';try{summary=await call('ticket',{scope,id:picked})}finally{if(info)render()}return}
 if(op==='arbitrate'||op==='returnFunds'){
  const reason=$('reason').value.trim();if(reason.length<2)throw Error('请填写处理依据');
  if(!await ttConfirm('确认 '+id+' '+b.textContent+'？'))return;
  await call(op,{scope,id,reason,confirm:true,rev:view.rev});drafts.delete('reason:'+id);summary=null
 }
 if(op==='cleared'||op==='confirmed'){
  const note=$('note'+id).value;if(!await ttConfirm('确认提交复核结论？'))return;
  await call('riskResolve',{id,note,confirm:true,result:op});drafts.delete('note'+id)
 }
 if(op==='policySave'){
  const policy=Object.fromEntries(Object.keys(settings).map(k=>[k,+$(k).value]));
  if(!await ttConfirm('保存规则并重新检测？'))return;
  await call('policySave',{policy,confirm:true});for(const k of Object.keys(settings))drafts.delete(k);$('notice').textContent='识别规则已保存，会员历史记录已复查。'
 }
 await refresh()
 })
});

// Poll deltas independently of the heavier location roster; never replay old mail on refresh.
let measureSince=null,selecting=false,player=null;
let streamRef='',streamRows=[],streamStats={},streamGeneration=0,hasHistory=false,reading=false,openWire=0,shownWire='',animation=0;
function resetStream(ref=''){
 endPlayback();selecting=false;streamGeneration++;recentWave=[];streamRef=ref;streamRows=[];hasHistory=false;openWire=0;shownWire='';streamStats={};stopMail()
}
async function selectTrace(ref){
 resetStream(ref);
 const version=streamGeneration;
 selecting=true;$('notice').textContent='';paintStream();$('events').scrollTop=0;
 scrollWithin($('recentOrders'),document.querySelector('#recentOrders [aria-pressed=true]'));
 try{
  const r=await call('trace',{ref,since:measureSince});
  if(version!==streamGeneration||tab!==5)return;
  const rows=r.events.slice();
  let more=r.more;
  // A filtered timeline starts with dispatch even if the order spans multiple pages.
  while(ref&&more&&rows.length){
   const prev=await call('trace',{ref,before:rows[0].seq});
   if(version!==streamGeneration||tab!==5)return;
   rows.unshift(...prev.events);more=prev.more
  }
  streamRows=ref?rows.filter(e=>e.ref===ref):rows;streamStats=r;hasHistory=more
 }catch(err){
  if(version===streamGeneration)throw err
 }finally{
  if(version===streamGeneration&&tab===5){
   selecting=false;paintStream();$('events').scrollTop=0
  }
 }
}
function stopMail(){
 flying='';mailbox=Promise.resolve();animation++;document.querySelector('.flight')?.remove();
 if($('signal'))$('signal').textContent='实时监听 · 校内模拟位置'
}
const eventLabels={dispatch:'发出求助',join:'本人接单',confirm:'确认约定',expire:'超时退回',empty:'等待匹配',deliver:'已送达',moveStop:'更新行程',challenge:'转人工',release:'确认放款',arbitrate:'裁定放款',cancel:'已撤回',returnFunds:'裁定退回',PROPOSE:'愿意帮忙 · 待本人确认',DECLINE:'自动婉拒',DIALOG:'代理对话'};
function participants(r,back=false){
 const names=[r.from?.nick,r.to?.nick].filter(Boolean);
 if(back)names.reverse();
 return names.join(' → ')||(r.kind==='DIALOG'?'私聊 · 已脱敏':'平台')
}
function orderName(ref){
 const o=traceOrder(ref);
 return o?o.item+' · '+o.place:ref.startsWith('F')?'订单尾号 '+ref.slice(-5):'私聊协商'
}
function eventRow(r){
 const {round,factors:f}=r;
 const label=eventLabels[r.kind]||r.kind;
 const detail=f?`<div class="factors">步行 ${r.distance} m · 距离 ${f.walk} ＋ 意愿 ${f.intent} ＋ 信用 ${f.credit} ＋ 在线 ${f.online} ＋ 空闲 ${f.free} ＝ <strong>${r.points}</strong></div>`:'';
 const link=streamRef?'':button('focusTrace',orderName(r.ref)+' ›',r.ref);
 const protocol=r.json?(r.kind==='DIALOG'?'DIALOG':'OFFER → '+r.kind):'';
 return `<article class="event ${esc(r.kind)}" id="evt${r.seq}" data-ref="${esc(r.ref)}">
 <small><time>${time(r.at)}</time>${round?'第 '+round+' 轮 ':''}${badge(label)}${link}</small>
 <b>${esc(participants(r))}</b>${esc(r.reason)}${detail}${r.answer?'<b>'+esc(r.answer)+'</b>':''}
 ${r.json?`<footer><code>${esc(protocol)}</code>${button('wire',openWire===r.seq?'收起原数据':'原数据 JSON',r.seq)}${button('playWave','回放本轮',r.seq)}</footer>`:''}
 ${openWire===r.seq?'<pre tabindex="0">'+esc(shownWire)+'</pre>':''}</article>`
}
function paintStream(){
 const box=$('events');if(!box)return;
 paintRecent();$('traceAll').hidden=!streamRef;
 const pos=box.scrollTop,oldHeight=box.scrollHeight,top=box.firstElementChild?.id;
 const o=traceOrder(streamRef),launch=document.querySelector('[data-op=replay]');
 const measure=document.querySelector('[data-op=measure]');
 measure.hidden=!!streamRef;
 launch.textContent=streamRef?'回放本单':'回放最新一单';
 launch.disabled=selecting||!!player||!(streamRef?streamRows.length:info.orders.some(o=>!o.virtual));
 $('traceTitle').textContent=streamRef?orderName(streamRef):'全校互动记录';
 $('traceMeta').textContent=streamRef?(o?'单号 '+o.id+' · '+orderPhase(o)[1]:'代理互动'):'';
 if(streamRef){
  const offers=streamRows.filter(e=>['PROPOSE','DECLINE'].includes(e.kind));
  const rounds=new Set(offers.map(e=>e.round)).size;
  $('traceRate').textContent=selecting?'正在读取本单记录…':`${streamRows.length} 条记录 · ${rounds} 轮询问 · ${streamRows.filter(e=>e.json).length} 次 A2A 交互`
 }else{
  const {total,taken,mean}=streamStats;
  $('traceRate').textContent=total?(measureSince===null?'近 '+total+' 单':'本次 '+total+'/10')+' · 已接 '+taken+' · 未接 '+(total-taken)+(mean?' · 已接平均 '+mean+' 轮':''):(measureSince===null?'等待首笔求助':'计数中 · 等待新单 0/10')
 }
 box.classList.toggle('ordered',!!streamRef);
 const rows=streamRef?streamRows:[...streamRows].reverse();
 const markup=selecting?'':list(rows.map(eventRow),'暂无互动记录。')+(hasHistory?button('older','更早记录'):'');
 if(box.lastMarkup!==markup){
  box.innerHTML=markup;box.lastMarkup=markup;
  box.scrollTop=pos+(!streamRef&&pos>10&&top!==box.firstElementChild?.id?box.scrollHeight-oldHeight:0);
  if(player)markFrame(player)
 }
}
async function readStream(older=false){
 if(selecting)return;
 const version=streamGeneration,cursor=streamRows.at(-1)?.seq;
 const query=older?{before:streamRows[0]?.seq}:{after:streamRows.at(-1)?.seq};
 const r=await call('trace',{ref:streamRef,since:measureSince,...query});
 // The visible log can be filtered, but live delivery on the map is always campus-wide.
 let incoming=[];
 if(!older&&campusCursor!==null){
  const feed=streamRef&&r.latest>campusCursor?await call('trace',{after:campusCursor}):r;
  incoming=feed.events.filter(e=>e.seq>campusCursor)
 }
 if(version!==streamGeneration||tab!==5||(!older&&cursor!==streamRows.at(-1)?.seq))return;
 if(!query.after)hasHistory=r.more;
 streamStats=r;
 if(older)streamRows.unshift(...r.events);else streamRows.push(...r.events);
 if(r.events.length||!query.after||incoming.length)paintStream();
 if(!older){
  if(campusCursor===null){
   campusCursor=r.latest;
   // When staff open the map just after a send, label the catch-up as replay, never live.
   const last=r.events.findLast(e=>e.json||e.kind==='dispatch');
   if(last&&Date.now()-last.at<45000)recentWave=r.events.filter(e=>e.ref===last.ref&&(last.json?e.json&&e.round===last.round:e.seq===last.seq))
  }
  if(incoming.length){
   campusCursor=incoming.at(-1).seq;
   if(!player)queueMail(incoming)
  }
 }

}
setInterval(async()=>{
 if(!key||tab!==5||busy||selecting||reading||document.hidden)return;
 reading=true;
 try{await readStream()}catch(err){if(key)$('notice').textContent=err.message}finally{reading=false}
},1100);
function mountFlight(wave,back,offer){
 const board=document.querySelector('.campusBoard');
 const find=m=>info.campus.nodes.find(p=>p.name===m?.place);
 const links=wave.map((r,i)=>{
  const a=find(back?r.to:r.from),b=find(back?r.from:r.to);
  if(!a||!b)return '';
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  const path=a===b?`M${a.x} ${a.y} c-65 -60 65 -60 0 0`:`M${a.x} ${a.y} Q${x+(i-1)*60} ${y+(y<120?65:-75)} ${b.x} ${b.y}`;
  const color=back?(r.kind==='DECLINE'?'#c34222':'#007959'):offer?'#1854ad':'#7845bc';
  return `<path d="${path}" stroke="white" stroke-width="5" fill="none"/><path d="${path}" stroke="${color}" stroke-width="3" stroke-dasharray="5 4" fill="none"/>
  <g stroke="${color}" stroke-width="2.5"><rect x="-15" y="-11" width="30" height="22" rx="4" fill="white"/><path d="M-14 -9L0 2L14 -9" fill="none"/><animateMotion path="${path}" dur="1.45s" fill="freeze"/></g>`
 }).join('');
 if(!links){
  const mail=document.createElement('span');mail.className='flight anonymousMail';mail.textContent='✉ 私聊协商 · 不显示位置';
  board.parentElement.append(mail);return mail
 }
 board.insertAdjacentHTML('beforeend','<svg aria-hidden="true" class="flight" viewBox="0 0 600 440">'+links+'</svg>');
 const layer=board.lastElementChild;layer.setCurrentTime(0);return layer
}
// Replay uses the saved trace only. It never re-sends a message or changes an order.
function endPlayback(){
 if(!player)return;
 clearTimeout(player.timer);player=null;stopMail();
 if($('player')){
  $('player').hidden=true;$('player').replaceChildren();
  document.querySelector('.trace').classList.remove('playing');
  document.querySelector('.event.currentFrame')?.classList.remove('currentFrame');
  document.querySelector('[data-op=replay]').disabled=false
 }
}
function startPlayback(source){
 const events=source?streamRows.filter(r=>source.kind==='DIALOG'?r.seq===source.seq:r.json&&r.kind!=='DIALOG'&&r.round===source.round):streamRows;
 if(!events.length)throw Error('本单暂无互动记录');
 endPlayback();stopMail();openWire=0;shownWire='';
 const frames=events.flatMap(r=>r.json?[{r,phase:'request'},{r,phase:'response'}]:[{r,phase:'event'}]);
 player={frames,index:0,paused:false,wires:new Map(),timer:null};
 paintStream();showFrame(player)
}
function markFrame(p){
 document.querySelector('.event.currentFrame')?.classList.remove('currentFrame');
 const el=$('evt'+p.frames[p.index].r.seq);if(!el)return;
 el.classList.add('currentFrame');scrollWithin($('events'),el)
}
function scheduleFrame(p){
 clearTimeout(p.timer);
 if(p.paused||p.loading)return;
 p.timer=setTimeout(()=>{
  if(player!==p)return;
  if(p.index===p.frames.length-1){endPlayback();$('signal').textContent='本单回放结束 · 已恢复全校实时监听';return}
  p.index++;showFrame(p)
 },p.frames[p.index].r.json?2600:1800)
}
async function showFrame(p){
 const index=p.index,{r}=p.frames[index];
 clearTimeout(p.timer);p.loading=true;
 document.querySelector('.flight')?.remove();
 if(r.json&&!p.wires.has(r.seq)){
  $('signal').textContent='正在读取本单 A2A 记录…';
  try{
   const data=await call('trace',{seq:r.seq});
   if(player!==p||index!==p.index)return;
   p.wires.set(r.seq,data)
  }catch(err){
   if(player===p&&index===p.index){endPlayback();$('notice').textContent='无法读取本次协议记录：'+err.message}
   return
  }
 }
 if(player!==p||tab!==5)return;
 p.loading=false;drawFrame(p);scheduleFrame(p)
}
function drawFrame(p){
 if(p.loading||!$('player'))return;
 const {r,phase}=p.frames[p.index],wire=p.wires.get(r.seq),back=phase==='response';
 const data=wire?.[phase]||r;
 const method=wire?.request.method;
 const body=(back?data.result:data.params)?.message?.parts?.[0]?.data;
 const type=body?.type;
 const title=wire?(back?'响应':'请求')+' · '+(type||r.kind)+' · '+(back?eventLabels[r.kind]:r.kind==='DIALOG'?'核对进度':'询问接单意愿'):eventLabels[r.kind]||r.kind;
 const parties=participants(r,back),pane=$('player');
 const transport=(action,label)=>button('transport',label,action);
 pane.hidden=false;document.querySelector('.trace').classList.add('playing');
 pane.innerHTML=`<div class="playBar"><strong>${p.index+1} / ${p.frames.length} 步</strong>${transport('prev','上一步')}${transport('pause',p.paused?'继续':'暂停')}${transport('next','下一步')}${transport('end','结束')}</div>
 <div class="playTrack"><div style="width:${(p.index+1)/p.frames.length*100}%"></div></div>
 <div class="playTitle">${r.round?'第 '+r.round+' 轮 · ':''}${esc(title)}</div>
 <div>${esc(parties)}</div>
 <div class="wireLabel"><small>${wire?'A2A · '+esc(method)+' · '+(back?'响应':'请求')+'原数据（已脱敏）':'订单事件原数据 · 非 A2A 消息'} · ${time(r.at)}</small>${body?transport('body',p.bodyOnly?'完整 JSON':'只看消息体'):''}</div>
 <pre tabindex="0" aria-label="当前步骤原数据">${esc(JSON.stringify(p.bodyOnly&&body?body:data,null,2))}</pre>`;
 pane.dataset.seq=r.seq;pane.dataset.phase=phase;
 pane.querySelector('[data-key=prev]').disabled=!p.index;
 pane.querySelector('[data-key=next]').disabled=p.index===p.frames.length-1;
 const pre=pane.querySelector('pre');
 const pause=()=>{if(player===p&&!p.paused)controlPlayer('pause')};
 pre.onfocus=pause;pre.onwheel=pause;pre.ontouchstart=pause;
 scrollWithin($('recentOrders'),document.querySelector('#recentOrders [aria-pressed=true]'));
 markFrame(p);
 $('signal').textContent='回放 · '+title+'　'+parties;
 document.querySelector('.flight')?.remove();
 if(wire){
  const layer=mountFlight([r],back,r.kind!=='DIALOG');
  if(p.paused)layer.pauseAnimations?.()
 }else{
  const board=document.querySelector('.campusBoard'),pulse=document.createElement('span');
  const point=info.campus.nodes.find(n=>n.name===r.from?.place);
  pulse.className='flight dispatchBeacon';pulse.textContent=title;
  pulse.style.left=Math.max(15,Math.min(85,(point?.x??300)/6))+'%';pulse.style.top=Math.max(8,(point?.y??220)/4.4)+'%';
  board.append(pulse);if(p.paused)pulse.style.animationPlayState='paused'
 }
}
function controlPlayer(action){
 const p=player;if(!p)return;
 if(action==='end'){endPlayback();return}
 if(p.loading&&action==='body')return
 if(action==='body'){
  if(!p.paused)controlPlayer('pause');
  p.bodyOnly=!p.bodyOnly;
  const {r,phase}=p.frames[p.index],data=p.wires.get(r.seq)[phase];
  const body=(phase==='response'?data.result:data.params).message.parts[0].data;
  const pre=$('player').querySelector('pre');
  pre.textContent=JSON.stringify(p.bodyOnly?body:data,null,2);pre.scrollTop=0;
  $('player').querySelector('[data-key=body]').textContent=p.bodyOnly?'完整 JSON':'只看消息体';return
 }
 if(action==='pause'){
  p.paused=!p.paused;
  const layer=document.querySelector('.flight');
  if(layer){
   if(p.paused)layer.pauseAnimations?.();else layer.unpauseAnimations?.();
   layer.style.animationPlayState=p.paused?'paused':'running'
  }
  $('player').querySelector('[data-key=pause]').textContent=p.paused?'继续':'暂停';
  scheduleFrame(p);return
 }
 if(p.loading)return;
 p.index=Math.max(0,Math.min(p.frames.length-1,p.index+(action==='prev'?-1:1)));
 p.paused=true;showFrame(p)
}
let mailbox=Promise.resolve();
function queueMail(rows,replay=false){
 if(replay){stopMail();mailbox=Promise.resolve()}
 const version=animation,waves=new Map();
 const stale=wave=>!replay&&Date.now()-wave.at>12000;
 for(const dispatch of rows.filter(r=>r.kind==='dispatch'&&!rows.some(e=>e.ref===r.ref&&e.json))){
  // A new request without an addressee gets a beacon at the sender, not a fake delivery.
  mailbox=mailbox.then(async()=>{
   if(version!==animation||tab!==5||!$('signal')||stale(dispatch))return;
   const p=info.campus.nodes.find(n=>n.name===dispatch.from?.place);
   const board=document.querySelector('.campusBoard');
   $('signal').textContent=(replay?'回放':'新求助')+' · '+dispatch.reason+' · 等待匹配';
   const pulse=document.createElement('span');pulse.className='flight dispatchBeacon';pulse.textContent='新求助 · 等待匹配';
   pulse.style.left=Math.max(15,Math.min(85,(p?.x??300)/6))+'%';pulse.style.top=Math.max(8,(p?.y??220)/4.4)+'%';
   board.append(pulse);await new Promise(resolve=>setTimeout(resolve,2400));pulse.remove();
   if(version===animation&&$('signal'))$('signal').textContent='实时监听 · 新求助等待符合条件的接单人'
  })
 }
 for(const r of rows.filter(r=>r.json)){
  const key=r.ref+'-'+r.round+'-'+(r.kind==='DIALOG'?r.seq:'offer');
  if(!waves.has(key))waves.set(key,[]);
  waves.get(key).push(r)
 }
 for(const wave of waves.values())mailbox=mailbox.then(async()=>{
  if(version!==animation||tab!==5||!$('signal')||stale(wave[0]))return;
  const offer=wave[0].kind!=='DIALOG';
  for(const back of offer?[false,true]:[false]){
   if(version!==animation||tab!==5||!$('signal'))return;
   flying=offer&&!back&&!replay?wave[0].ref:'';paintRecent();
   const names=wave.map(r=>back?r.to.nick+(r.kind==='DECLINE'?' 婉拒':' 待本人确认'):r.to?.nick).filter(Boolean);
   $('signal').textContent=(replay?'回放':'实时')+' · 第 '+wave[0].round+' 轮 · '+(back?'回信':offer?'发信':'互聊')+'　'+(names.join('、')||'私人交流，不标位置');
   const layer=mountFlight(wave,back,offer);
   await new Promise(resolve=>setTimeout(resolve,1700));layer.remove()
  }
  if(version===animation&&$('signal'))$('signal').textContent='实时监听 · 蓝色发信 / 绿色待确认 / 橙色婉拒 / 紫色互聊'
 })
}
let preview;
function closePreview(){
 if(!preview)return;
 const {box,nonce,timeout}=preview;preview=null;
 clearTimeout(timeout);box.close();box.remove();
 if(key)call('endSimulation',{nonce}).then(()=>{if(key&&!busy)run(refresh)}).catch(err=>{if(key)$('notice').textContent=err.message})
}
window.addEventListener('message',e=>{
 if(!preview||e.origin!==location.origin||e.source!==preview.box.querySelector('iframe').contentWindow)return;
 if(e.data==='preview-ready')e.source.postMessage({nonce:preview.nonce},location.origin);
 if(e.data==='end-preview')closePreview()
});
