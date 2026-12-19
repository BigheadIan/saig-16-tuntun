'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const states={waiting:'等待接单',accepted:'等求助方确认',meeting:'约定已确认',delivered:'等待收货',disputed:'客服介入中',refunded:'已退回',paid:'已放款'};
const tabs=['订单与客服','会员','刷分预警',null,'操作日志','校园地图','隐私防护','客服工作台'];
let campusFilter='';
const time=t=>new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
const row=(a,b,c='')=>'<div class="entry"><div class="fill"><strong>'+esc(a)+'</strong><small>'+esc(b)+'</small></div>'+c+'</div>';
const badge=v=>'<span class="tag">'+esc(v)+'</span>';
const section=(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>';
let key='',info,tab=0,scope='',picked='',memberKey='',view,virtual=false,combined=true,filter='',search='',idle,poll,busy=false,summary=null;
const at=t=>t?new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'未回报';
const button=(op,label,k='',c='light')=>`<button class="${c}" data-op="${op}" data-key="${esc(k)}">${esc(label)}</button>`;
const list=(arr,empty='暂无记录')=>arr.join('')||'<p>'+empty+'</p>';
const settings={repeat:'同向重复笔数（2–30）',hours:'同向统计小时数（1–168）',reverseMinutes:'双向满星窗口 · 分钟（1–180）',burst:'集中满星人数（2–30）',burstMinutes:'集中评价窗口 · 分钟（1–180）'};
let refreshing=false,dirty=false,revision=0;
const drafts=new Map(),expanded=new Set();
function clear(){
 revision++;drafts.clear();expanded.clear();
 window.serviceUI?.reset();
 closePreview();
 measureSince=null;resetStream();
 clearInterval(poll);clearTimeout(idle);key=scope=picked=memberKey=search=filter='';view=summary=info=null;tab=0;virtual=false;combined=true;
 $('login').hidden=false;$('desk').hidden=$('logout').hidden=true;
 for(const id of ['board','records','notice','tabs','lastSync','totals'])$(id).replaceChildren();
 $('lightbox')?.remove()
}
function touch(){clearTimeout(idle);if(key)idle=setTimeout(clear,900000)}
async function call(op,fields={}){
 const current=key;
 const r=await fetch('./api/manage',{method:'POST',headers:{'Content-Type':'application/json','X-Tuntun-Operator':current},body:JSON.stringify({op,...fields})});
 const v=await r.json();if(!current||key!==current)throw Error('登录已结束');
 if(!r.ok){if(r.status===403)clear();throw Error(r.status===403?'账号或密码不正确':v.error)}return v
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
  .sort((a,b)=>Number(a.virtual)-Number(b.virtual)||Number(b.status==='disputed')-Number(a.status==='disputed'));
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
 return `<div class="caseHead"><h2>${esc(o.card.item||o.card.task)} · 报酬 ${o.card.amount} 积分</h2><p>单号 ${esc(o.id)}　${o.card.pickup?esc(o.card.pickup)+' → ':''}${esc(o.card.place)}　${o.card.time}</p><small class="sourceNote">${esc(source)}</small></div><div class="split"><div>${recap}${inkStage(v,o)}${ticket}</div><div>${steps}${section('订单聊天',list((o.notes||[]).map(n=>row(((n.side==='owner'?o.sender:o.recipient)?.nick||'同学')+(n.agent?' · 豚豚':'')+'　'+at(n.at),n.text||'聊天图片',n.image?button('photo','查看聊天图片',n.image):''))))}${section('事件日志',list(lines))}</div></div>${section('积分明细',list(v.ledger.filter(a=>a.id===o.id).map(a=>row(a.why,at(a.at),badge(a.n+' 积分')))))}${rpc?section('代理协商 · A2A 1.0',rpc):''}`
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
 <section class="trace"><div class="row between"><h2 id="traceTitle">全校 A2A</h2>${button('focusTrace','全部事件')}${button('replay','回放','', '')}</div><div class="row between"><small id="traceRate"></small>${button('measure',measureSince===null?'开始十单':'退出计数')}</div><div id="events"></div>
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
 remember();
 const listScroll=$('items')?.scrollTop||0;
 $('tabs').innerHTML=tabs.map((label,i)=>label?button('tab',label,i,i===tab?'':'light'):'').join('');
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
 if(tab===5){document.querySelector('.locationList').scrollTop=listTop;paintStream();$('events').dataset.listening='yes'}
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
 counters(latest);
 // Update the counts without replacing the active chat, input, or call controls.
 if(tab===7&&$('careQueue')){info=latest;window.serviceUI.refresh();return}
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
  const events=$('events'),layer=document.querySelector('.flight'),signal=$('signal')?.textContent;
  render();
  if(!force&&tab===5&&events){
   $('events').replaceWith(events);
   if(layer){document.querySelector('.campusBoard').append(layer);$('signal').textContent=signal}
  }
 }
}
$('space').innerHTML='<option value="all">全部来源</option><option value="real">会员记录</option><option value="ai">预置演示</option>';
$('space').onchange=()=>run(async()=>{combined=$('space').value==='all';virtual=$('space').value==='ai';scope=memberKey=picked=search=filter='';view=summary=null;await refresh()});
$('enter').onclick=()=>run(async()=>{
 const account=$('operator').value.trim(),pass=$('access').value.trim();$('access').value='';
 if(!pass||(!account&&pass.length!==64))throw Error('请输入客服账号和密码');
 key=account?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tt-staff:'+account+':'+pass))),v=>v.toString(16).padStart(2,'0')).join(''):pass;
 await refresh();
 $('login').hidden=true;$('desk').hidden=$('logout').hidden=false;touch();
 clearInterval(poll);poll=setInterval(syncDesk,4000)
});
async function syncDesk(){
 if(document.hidden||!key||busy||refreshing)return;
 refreshing=true;
 try{await refresh(false)}catch{if(key)$('lastSync').textContent='同步失败，正在重试'}finally{refreshing=false}
}
document.addEventListener('visibilitychange',syncDesk);
$('access').onkeydown=e=>{if(e.key==='Enter')$('enter').click()};
$('refresh').onclick=()=>run(refresh);$('logout').onclick=clear;window.addEventListener('pagehide',clear);
document.addEventListener('click',ev=>{
 touch();const b=ev.target.closest('[data-op]');if(!b)return;
 run(async()=>{
 const {op,key:id}=b.dataset;
 if(tab===7&&window.serviceUI.active)throw Error('请先挂断通话');
 if(op==='serviceOrder'){
  info=await call('support');
  if(!info.orders.some(o=>o.id===id))throw Error('工单已更新，请刷新');
  pick(id);await refresh();return
 }
 if(op==='simulate'){
  const m=info.members.find(m=>m.scope===id);
  if(!m||!confirm('以测试会员「'+m.nick+'」进入？操作将保存到当前测试环境，并记录在客服操作日志。'))return;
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
  b.textContent=measureSince===null?'开始十单':'退出计数';
  await readStream();paintStream();return
 }
 if(op==='focusTrace'){resetStream(id);delete $('events').dataset.listening;await readStream();$('events').scrollTop=0;return}
 if(op==='older')return readStream(true);
 if(op==='wire'){
  const top=$('events').scrollTop;
  const payload=openWire===+id?null:await call('trace',{seq:+id});
  openWire=payload?+id:0;shownWire=JSON.stringify(payload,null,2);paintStream();
  $('events').scrollTop=top;
  if(payload)$('evt'+id).scrollIntoView({block:'nearest'});return
 }
 if(op==='playWave'||op==='replay'){
  const r=id?streamRows.find(e=>e.seq===+id):streamRows.findLast(e=>e.json);
  if(!r)throw Error('当前没有可回放的协商');
  let prior=await call('trace',{ref:r.ref});
  const events=prior.events;
  while(prior.more){
   prior=await call('trace',{ref:r.ref,before:events[0].seq});events.unshift(...prior.events)
  }
  queueMail(id?events.filter(e=>e.round===r.round&&(e.kind==='DIALOG')===(r.kind==='DIALOG')):events,true);return
 }
 if(op==='campusPoint'||op==='allPlaces'){
  const point=op==='allPlaces'?'':info.campus.nodes[+id].name;
  campusFilter=campusFilter===point?'':point;render();document.querySelector('.locationList').scrollTop=0;return
 }
 if(op==='locate'){tab=1;combined=true;memberKey=scope=id;virtual=info.virtual.some(m=>m.scope===id);view=null;search=''}
 if(op==='tab'){if(+id===tab)return;resetStream();campusFilter='';tab=+id;search=filter=scope=picked=memberKey='';summary=view=null}
 if(op==='member'){memberKey=scope=id;virtual=info.virtual.some(m=>m.scope===memberKey);view=null}
 if(op==='order'){if(tab!==0)search=filter='';pick(id);scrollTo(0,0)}
 if(op==='photo'){
  const v=await call('photo',{scope,id:picked,image:id===picked?undefined:id});const d=document.createElement('dialog');d.id='lightbox';
  d.innerHTML='<button>关闭</button><img alt="交付照" src="'+v.image+'">';document.body.append(d);d.onclick=()=>{d.close();d.remove()};d.showModal();return
 }
 if(op==='ticket'){b.disabled=true;b.textContent='正在整理…';try{summary=await call('ticket',{scope,id:picked})}finally{if(info)render()}return}
 if(op==='arbitrate'||op==='returnFunds'){
  const reason=$('reason').value.trim();if(reason.length<2)throw Error('请填写处理依据');
  if(!confirm('确认 '+id+' '+b.textContent+'？'))return;
  await call(op,{scope,id,reason,confirm:true,rev:view.rev});drafts.delete('reason:'+id);summary=null
 }
 if(op==='cleared'||op==='confirmed'){
  const note=$('note'+id).value;if(!confirm('确认提交复核结论？'))return;
  await call('riskResolve',{id,note,confirm:true,result:op});drafts.delete('note'+id)
 }
 if(op==='policySave'){
  const policy=Object.fromEntries(Object.keys(settings).map(k=>[k,+$(k).value]));
  if(!confirm('保存规则并重新检测？'))return;
  await call('policySave',{policy,confirm:true});for(const k of Object.keys(settings))drafts.delete(k);$('notice').textContent='识别规则已保存，会员历史记录已复查。'
 }
 await refresh()
 })
});

// Poll deltas independently of the heavier location roster; never replay old mail on refresh.
let measureSince=null;
let streamRef='',streamRows=[],streamStats={},streamGeneration=0,hasHistory=false,reading=false,openWire=0,shownWire='',animation=0;
function resetStream(ref=''){
 streamGeneration++;streamRef=ref;streamRows=[];hasHistory=false;openWire=0;shownWire='';streamStats={};stopMail()
}
function stopMail(){
 mailbox=Promise.resolve();animation++;document.querySelector('.flight')?.remove();
 if($('signal'))$('signal').textContent='实时监听 · 校内模拟位置'
}
function eventRow(r){
 const {from,to,round,factors:f}=r;
 const label={dispatch:'发出求助',join:'本人接单',confirm:'确认约定',expire:'超时退回',empty:'等待',deliver:'已送达',moveStop:'更新行程',challenge:'转人工',release:'确认放款',arbitrate:'裁定放款',cancel:'已撤回',returnFunds:'裁定退回'}[r.kind]||r.kind;
 const title=[from?.nick,to?.nick].filter(Boolean).map(esc).join(' → ');
 const detail=f?`<div class="factors">步行 ${r.distance} m · 距离 ${f.walk} ＋ 意愿 ${f.intent} ＋ 信用 ${f.credit} ＋ 在线 ${f.online} ＋ 空闲 ${f.free} ＝ <strong>${r.points}</strong></div>`:'';
 return `<article class="event ${r.kind}" id="evt${r.seq}">
 <small>${time(r.at)}　${round?'第 '+round+' 轮　':''}${badge(label)} ${r.json?button('wire',openWire===r.seq?'收起 JSON':'协议 JSON',r.seq):''}</small>
 <b>${title}</b>${esc(r.reason)}${detail}${r.answer?'<b>'+esc(r.answer)+'</b>':''}
 ${openWire===r.seq?'<pre tabindex="0">'+esc(shownWire)+'</pre>':''}
 <footer>${button('focusTrace',r.ref.startsWith('F')?r.ref:'私聊 · 已脱敏',r.ref)}${r.json?button('playWave','重播本轮',r.seq):''}</footer></article>`
}
function paintStream(){
 if(!$('events'))return;
 const listEl=$('events'),pos=listEl.scrollTop,oldHeight=listEl.scrollHeight,top=listEl.firstElementChild?.id;
 const {total,taken,mean}=streamStats;
  $('traceRate').textContent=total?(measureSince===null?'近 '+total+' 单':'本次 '+total+'/10')+' · 已接 '+taken+' · 未接 '+(total-taken)+(mean?' · 已接平均 '+mean+' 轮':''):(measureSince===null?'等待首笔求助':'计数中 · 等待新单 0/10');
 $('traceTitle').textContent=streamRef?(streamRef.startsWith('F')?streamRef:'私聊协商'):'全校 A2A';
 listEl.innerHTML=list([...streamRows].reverse().map(eventRow),'目前没有新事件。启用日志前的订单不补造消息。')+(hasHistory?button('older','更早记录'):'');
 listEl.scrollTop=pos+(pos>10&&top!==listEl.firstElementChild?.id?listEl.scrollHeight-oldHeight:0)
}
async function readStream(older=false){
 const version=streamGeneration,cursor=streamRows.at(-1)?.seq;
 const query=older?{before:streamRows[0]?.seq}:{after:streamRows.at(-1)?.seq};
 const r=await call('trace',{ref:streamRef,since:measureSince,...query});
 if(version!==streamGeneration||tab!==5||(!older&&cursor!==streamRows.at(-1)?.seq))return;
 if(!query.after)hasHistory=r.more;
 streamStats=r;
 if(older)streamRows.unshift(...r.events);else streamRows.push(...r.events);
 if(r.events.length||!query.after)paintStream();
 if(!older&&r.events.length&&(query.after||cursor===undefined&&$('events')?.dataset.listening))queueMail(r.events);
 if($('events'))$('events').dataset.listening='yes'
}
setInterval(async()=>{
 if(!key||tab!==5||busy||reading||document.hidden)return;
 reading=true;
 try{await readStream()}catch(err){if(key)$('notice').textContent=err.message}finally{reading=false}
},1100);
let mailbox=Promise.resolve();
function queueMail(rows,replay=false){
 if(replay){stopMail();mailbox=Promise.resolve()}
 const version=animation,waves=new Map();
 for(const r of rows.filter(r=>r.json)){
  const key=r.ref+'-'+r.round+'-'+(r.kind==='DIALOG'?r.seq:'offer');
  if(!waves.has(key))waves.set(key,[]);
  waves.get(key).push(r)
 }
 for(const wave of waves.values())mailbox=mailbox.then(async()=>{
  if(version!==animation||tab!==5||!$('signal'))return;
  const offer=wave[0].kind!=='DIALOG';
  for(const back of offer?[false,true]:[false]){
   if(version!==animation||tab!==5||!$('signal'))return;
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
   const names=wave.map(r=>back?r.to.nick+(r.kind==='DECLINE'?' 婉拒':' 待本人确认'):r.to?.nick).filter(Boolean);
   $('signal').textContent=(replay?'回放':'实时')+' · 第 '+wave[0].round+' 轮 · '+(back?'回信':offer?'发信':'互聊')+'　'+(names.join('、')||'私人交流，不标位置');
   board.insertAdjacentHTML('beforeend','<svg aria-hidden="true" class="flight" viewBox="0 0 600 440">'+links+'</svg>');
   const layer=board.lastElementChild;
   layer.setCurrentTime(0);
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
