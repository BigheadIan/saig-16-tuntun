'use strict';
const $=id=>document.getElementById(id),app=$('app'),e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const iconPaths={
 pin:'M20 10Q20 15 12 22Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
 undo:'M3 9h11a7 7 0 0 1 0 14H9M3 9l6-6M3 9l6 6',
 box:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M8 5l9 5',
 '11':'M3 11 21 3 14 21 11 13 3 11 M11 13 21 3',
 '12':'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6Z M8 12l3 3 5-6',
 '13':'M21 8H5a2 2 0 0 1 0-4h12v4 M3 6v12q0 2 2 2h16V8 M21 12h-5a2 2 0 0 0 0 4h5',
 '14':'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
 '15':'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0M17 17l5 5M7 11h8m-4-4v8',
 '16':'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 like:'M12 21 3 12C-2 4 8 0 12 7C16 0 26 4 21 12Z',
 comment:'M4 4h16q2 0 2 2v10q0 2-2 2H10l-5 4v-4H4q-2 0-2-2V6q0-2 2-2ZM7 11h.1M12 11h.1M17 11h.1',
 share:'M8 10l8-4M8 14l8 4M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 camera:'M2 8h5l2-3h6l2 3h5v12H2ZM16 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 settings:'M3 7h4M13 7h8M10 4a3 3 0 1 1-.01 0M3 17h8M17 17h4M14 14a3 3 0 1 1-.01 0',
 spark:'M10 3Q10 12 2 12Q10 12 10 21Q10 12 18 12Q10 12 10 3ZM19 2v6m-3-3h6',
 back:'M15 4l-8 8 8 8',next:'M9 4l8 8-8 8',check:'M4 13l5 5L20 6',
 png:'M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5',close:'M5 5l14 14M19 5 5 19',
 flag:'M5 21V4q4-3 8 0t7 0v10q-4 3-7 0t-8 0',
 clock:'M12 2a10 10 0 1 1-.01 0M12 7v6l3 2',
 lock:'M5 11h14v10H5ZM8 11V7a4 4 0 1 1 8 0v4M12 15v2'
};
function icon(id){return iconPaths[id]?'<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="'+iconPaths[id]+'"/></svg>':''}
const simulated=location.pathname.endsWith('/simulate');
let simulationTicket='';
const storage='tt-v3:'+location.pathname;
let token=localStorage.getItem(storage)||Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
let s,member,credit,stream,personal,guest,room,mail=[],pendingPhoto,hall=[],page,selected,question='',draft,loading=false,epoch=0,notice,chat=[],chatKey='',checkAt=0;
let campusData=null,mapSelection='',mapRequest=0;
const mapPage=()=>page==='take'||page==='11';
const mapParams=()=>page==='take'?{mode:'take'}:{mode:'ask',task:draft?.task,place:draft?.pickup||draft?.place,destination:draft?.place};
function paintMap(){
 const box=$('schoolMap');
 if(box&&campusData)box.innerHTML=campusMap(campusData,mapSelection,page==='take')
}
async function refreshMap(){
 if(!member||!mapPage())return;
 const seq=++mapRequest,view=epoch,data=await api('nearby',mapParams());
 if(seq!==mapRequest||view!==epoch)return;
 if(JSON.stringify(data)!==JSON.stringify(campusData)){campusData=data;paintMap()}
}
const chips=(id,values,picked)=>`<div class="picks" id="${id}">${values.map(v=>`<label><input type="checkbox" value="${e(v)}" ${picked.includes(v)?'checked':''}><span>${e(v)}</span></label>`).join('')}</div>`;
const picked=id=>[...$(id).querySelectorAll('input:checked')].map(el=>el.value);
const chooseLocation=()=>select('currentPlace','当前校内位置',s.places,credit.prefs.location);
let latestReply=null,replyPage={entries:[],more:false},repliesBack='take';
const sheet=$('sheet'),states={waiting:'匹配中',accepted:'待确认约定',meeting:'交接中',delivered:'待收货',disputed:'客服处理中',paid:'已完成',refunded:'已退回'};
const dt=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const tabs=[['11','11','互助'],['16','16','日记'],['moments','comment','朋友圈'],['me','like','我的豚豚']];
const btn=(op,name,key='',cls='')=>`<button type="button" data-op="${op}" data-key="${e(key)}" class="${cls}">${name}</button>`;
const tile=(m,size=44)=>`<span class="portrait ${m.role}" style="--size:${size}px">${riverArt('mini','idle',m.role,m.look)}</span>`;
const link=(id,title,g='next')=>`<a class="line" href="#${id}">${icon(g)}<b>${title}</b>${icon('next')}</a>`;
const row=(left,right='')=>`<div class="row">${left}${right}</div>`;
const list=(a,empty)=>a.join('')||`<p class="quiet">${empty}</p>`;
const check=(id,label,on=false)=>`<label class="check"><input type="checkbox" id="${id}" ${on?'checked':''}>${label}</label>`;
const select=(id,title,options,value)=>`<label>${title}<select id="${id}">${options.map(n=>`<option ${n===value?'selected':''} value="${e(n)}">${e(n||(id==='place'?'请选择送货点':id==='item'?'不限物品':'不限'))}</option>`).join('')}</select></label>`;
const match=o=>o.side==='peer'?o.sender:o.recipient;
const current=()=>s.orders.find(o=>o.id===selected);
const routeText=c=>(c.pickup?e(c.pickup)+' → ':'')+e(c.place);
const summary=o=>e(o.card.item||o.card.task)+' · '+routeText(o.card)+' · '+e(o.card.time)+' · '+o.card.amount+' 积分';
const mode=()=>['take','orders','order','15','replies'].includes(page)?'11':['12','13','14','prefs','persona'].includes(page)?'me':['visit','thread','inbox'].includes(page)?'moments':page;
function tell(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(notice);notice=setTimeout(()=>$('toast').hidden=true,3600)}
function popup(title,html){
 sheet.innerHTML=row('<h2>'+e(title)+'</h2>','<button data-op="close" aria-label="关闭" class="bare">'+icon('close')+'</button>')+html;
 if(!sheet.open)sheet.showModal()
}
async function api(op,fields={},poll=false){
 const headers={'X-Tuntun-Client':'app','X-Tuntun-Space':token,'Content-Type':'application/json'};
 if(simulated){if(!simulationTicket)throw Error('请从值班室进入');headers['X-Tuntun-Simulation']=simulationTicket}
 if(poll&&s)headers['X-Tuntun-Revision']=s.rev+':'+s.namesRev;
 const r=await fetch(op?'./api/action':'./api/state',{headers,method:op?'POST':'GET',body:op?JSON.stringify({op,...fields,client:'app',unified:true}):undefined});
 if(r.status===204)return null;
 const v=await r.json();if(!r.ok)throw Error(v.error||'暂时无法连接');return v
}
const themeButton=()=>`<button type="button" data-theme-toggle aria-pressed="${document.documentElement.dataset.theme==='dark'}" aria-label="暗色主题"><svg aria-hidden="true" viewBox="0 0 24 24"><path class="moonMode" d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/><g class="sunMode"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g></svg><span class="moonMode">暗色</span><span class="sunMode">亮色</span></button>`;
function login(){
 $('nav').hidden=$('buoy').hidden=true;
 app.innerHTML=`<div class="login">${themeButton()}<div class="banner">${inkCover()}<div class="cast">${[1,2,3].map((look,i)=>tile({look,role:['warm','bright','calm'][i]},i===1?106:79)).join('')}</div></div><form id="accountLogin"><h1>你好，欢迎来豚豚</h1><p>第一次登录会自动注册，送你 300 积分。</p><label>账号<input id="username" required autocomplete="username" maxlength="48"></label><label>密码<input id="password" required type="password" autocomplete="current-password" maxlength="128"></label><button type="submit">登录 / 注册</button><small>参与互助时显示豚豚昵称与头像。积分不能兑换现金。</small><p role="alert" id="loginError"></p></form></div>`;
 $('accountLogin').onsubmit=async ev=>{
  ev.preventDefault();const b=ev.currentTarget.querySelector('button');b.disabled=true;
  try{
   const r=await api('login',{username:$('username').value,password:$('password').value});
   token=r.session;localStorage.setItem(storage,token);await boot()
  }catch(err){$('loginError').textContent=err.message;b.disabled=false}
 }
}

// Only the server's eligible hall entries may generate an invitation.
let availableOffers=[],offerTimer,checkingOffers=false;
function offerBadges(){
 const n=availableOffers.length;
 for(const anchor of document.querySelectorAll('nav a[href="#11"],.switch a[href="#take"]')){
  const count=n+Number(anchor.dataset.waiting||0);
  let badge=anchor.querySelector('.pending');
  if(!count){badge?.remove();continue}
  if(!badge){badge=document.createElement('span');badge.className='pending';anchor.append(badge)}
  badge.textContent=count;
  badge.setAttribute('aria-label',n+' 笔可接求助'+(count>n?'，另有 '+(count-n)+' 笔待处理':''))
 }
}
function dismissOffer(){
 clearTimeout(offerTimer);$('offerNotice').hidden=true;$('offerLink').removeAttribute('href');$('offerLink').replaceChildren()
}
$('dismissOffer').onclick=dismissOffer;
$('offerLink').onclick=()=>{const href=$('offerLink').hash;dismissOffer();location.hash=href;return false};
function updateOffers(offers,announce=true){
 const prior=new Set(availableOffers.map(o=>o.id));
 const fresh=offers.filter(o=>!prior.has(o.id));
 availableOffers=offers;
 offerBadges();
 const link=$('offerLink');
 if(!announce||!offers.some(o=>o.id===link.dataset.offer))dismissOffer();
 if(!announce||!fresh.length)return;
 const o=fresh[0],card=o.card||o;
 link.href='#take/'+o.id;link.dataset.offer=o.id;
 link.innerHTML=tile(member,35)+'<span><b>有'+(fresh.length>1?' '+fresh.length+' 笔':'')+'新求助 · 查看 ›</b><small>'+e(card.item||card.task)+' · '+e(card.time)+' · '+e(card.amount)+' 积分</small></span>';
 $('offerNotice').hidden=false;
 clearTimeout(offerTimer);offerTimer=setTimeout(dismissOffer,15000)
}
async function checkOffers(){
 // The take page uses its existing live feed instead of a second request.
 if(!member||page==='take'||document.hidden||sheet.open||checkingOffers||app.inert||loading)return;
 checkingOffers=true;const seq=epoch;
 try{
  const offers=await api('hall',{alertsOnly:true});
  if(seq===epoch&&!document.hidden&&!sheet.open&&!loading)updateOffers(offers)
 }catch{dismissOffer()}finally{checkingOffers=false}
}
function nav(){
 $('nav').hidden=false;$('buoy').hidden=['moments','prefs','12','13','14','persona','thread','visit','inbox','replies'].includes(page);
 const waiting=s.orders.filter(o=>o.side==='owner'?['accepted','delivered'].includes(o.status):o.side==='peer'&&o.status==='meeting').length;
 $('nav').innerHTML=tabs.map(([id,g,t])=>`<a href="#${id}" ${mode()===id?'aria-current="page"':''}>${icon(g)}${t}</a>`).join('');
 $('nav').querySelector('a[href="#11"]').dataset.waiting=waiting;
 $('buoy').innerHTML=tile(member,42)+'<span>问豚豚</span>'
}
function head(title,back){
 return `<header>${back?`<a aria-label="返回" href="#${back}">${icon('back')}</a>`:''}<h1>${title}</h1>${page==='me'||title==='互助'?themeButton():''}${page==='me'?'':'<a id="myAccount" href="#me" aria-label="我的豚豚">'+tile(member,40)+'</a>'}</header>`
}
const switcher=()=>`<div class="switch">${[['11','我要求助'],['take','我要接单'],['orders','我的订单']].map(([id,t])=>`<a href="#${id}" class="${page===id?'on':''}">${t}</a>`).join('')}</div>`;
const visitFace=(m,size=44)=>m?.number?`<a class="visitFace" href="#${m.number===member.number?'me':'visit/'+m.number}" aria-label="拜访${e(m.nick)}">${tile(m,size)}</a>`:tile(m,size);
const labels={interest:'兴趣',major:'专业',building:'楼栋'};
const sharingFields=()=>Object.entries(labels).map(([k,label])=>check('share'+k,label+' · '+personal.data[k],personal.show[k])).join('');
const showValues=()=>Object.fromEntries(Object.keys(labels).map(k=>[k,$('share'+k).checked]));
const infoText=info=>Object.values(info||{}).map(e).join(' · ');
function compose(){
 const d=draft;
 return `<section class="prompt"><label for="sentence">今天需要什么帮助？</label><textarea rows="2" id="sentence" maxlength="160" placeholder="帮我带一份热干面到三舍大厅，12:30 前，5 积分">${e(question)}</textarea>${row(btn('example','用这句','', 'bare'),btn('parse',icon('spark')+'整理为任务卡'))}</section>
 ${!d?'':`<section id="fields"><h2>确认任务卡</h2><div class="fields">${select('task','类型',s.tasks,d.task)}${select('item','物品',['',...s.items],d.item)}${select('pickup','取货点',s.places,d.pickup||'食堂')}${select('place','送货点',['',...s.places],d.place)}<label>约定时间<input type="time" id="time" value="${e(d.time)}"></label><label>积分<input type="number" min="1" max="50" id="amount" value="${d.amount||''}"></label></div>
 <details id="disclosure"><summary>展示给匹配同学的资料</summary><p>必要：${personal.hideNick?"默默做好事的豚豚":"豚豚昵称"}、头像、任务、物品、时间、取送地点与积分。</p>${sharingFields()}<small>发布时同步到我的公开资料。手机号、房间和课表始终不展示。</small></details>
 ${check('location','同意向匹配同学展示上述资料及取送地点')}
 <small>发布即冻结本单积分。完成后放款，取消或超时原路退回。</small>
 ${btn('dispatch','确认发布并冻结 '+(d.amount||0)+' 分')+btn('whyMatch','如何匹配？','','bare')}</section>`}`
}
function orderList(orders){
 return list(orders.map(o=>`<button class="orderRow" data-op="open" data-key="${o.id}">${tile(match(o)||member)}<span><b>${e(o.card.item||o.card.task)} · ${o.card.amount} 分</b><small>${o.side==='peer'?'我接的':'我发的'} · ${e(o.card.place)} · ${e(o.card.time)}</small></span><strong>${o.status==='accepted'&&o.side==='owner'?'等你确认':states[o.status]}</strong>${icon('next')}</button>`),'这里还没有订单')
}
function requests(){
 const active=s.orders.filter(o=>!['paid','refunded'].includes(o.status));
 const map=mapPage()?`<div id="schoolMap">${campusData?campusMap(campusData,mapSelection,page==='take'):''}</div>`:'';
 return head('互助')+switcher()+map+(page==='11'?compose()+(draft?'':active.length?'<h2>正在进行</h2>'+orderList(active):`<div class="river">${inkCover()}${tile(member,114)}<b>${e(member.nick)}，去看看谁需要帮忙？</b><a href="#take">看看附近的求助 →</a></div>`):page==='orders'?orderList(s.orders):`<div id="liveHall">${hallRows()}</div>`)
}
function busyRow([start='',end='']=[]){
 return `<div class="busySlot"><label>开始<input type="time" value="${e(start)}"></label><label>结束<input type="time" value="${e(end)}"></label><button type="button" class="bare" data-op="removeBusy" aria-label="删除时段">${icon('close')}</button></div>`
}
function replies(){
 return head('豚豚自动回复',repliesBack)+`<section><b>自动婉拒记录</b><small>仅自己可见。婉拒不算接单，不影响信用分。</small>
 ${link('prefs','调整忙碌时段','clock')}</section>`+
 list(replyPage.entries.map(r=>`<section class="replyCard">
 ${row('<small>'+dt(r.at)+' 收到邀请</small>','<strong>已婉拒</strong>')}
 <h2>${e(r.item||r.task)} · ${r.amount} 积分</h2>
 <small>${e(r.sender)} 发来求助 · ${e(r.time)} 交接</small>
 <p>${e(r.reason)}</p><div class="replyQuote"><b>豚豚已回复</b>「${e(r.reply)}」</div>
 </section>`),'还没有自动回复。交接时间落在你设置的忙碌时段时，豚豚会帮你婉拒。')+
 (replyPage.more?btn('olderReplies','查看更早的记录','','light'):'')
}
function hallRows(){
 const recent=latestReply?`<small>已婉拒 · ${e(latestReply.item||latestReply.task)} · ${dt(latestReply.at)}</small>`:'';
 return link('replies','豚豚自动回复'+recent,'clock')+list(hall.map(o=>`<section id="offer-${e(o.id)}">${row(visitFace(o.sender)+'<b>'+e(o.sender.nick)+'<small>'+infoText(o.sender.info)+'</small></b>','<strong>'+o.card.amount+' 分</strong>')}<h2>${e(o.card.item||o.card.task)}</h2><p>${icon('pin')}${routeText(o.card)} · ${o.distance?o.distance+' 米':'同一地点'} · ${e(o.card.time)}</p>${row('<small>'+dt(o.deadline)+' 前接单</small>',btn('claim','接单',o.id))}</section>`),'暂时没有匹配的求助，新任务会自动出现。')+link('prefs','调整接单偏好','settings')
}
function itinerary(o){
 if(!o.card.pickup||!o.recipient)return '';
 const stop=o.trip?.stop;
 const marker=(id,label,name)=>`<div class="stop ${stop===id?'reached':''}">${stop===id?tile(o.recipient,52):icon('pin')}<small>${label}</small><b>${e(name)}</b></div>`;
 const note=stop?(stop==='pickup'?'前往取货点':'已抵达送货点')+' · '+e(o.trip.place)+' · '+dt(o.trip.at):'等待接单人回报行程';
 return `<div class="itinerary">${marker('pickup','取货',o.card.pickup)}<span>→</span>${marker('dropoff','送货',o.card.place)}</div><small class="tripNote" aria-live="polite">${note}</small>`
}
function deliveryButton(o){
 if(!o.card.pickup||o.arrivals?.peer)return btn('deliver','我已送达');
 if(o.trip)return btn('moveStop','抵达'+e(o.card.place)+'（送货）','dropoff');
 return btn('moveStop','前往'+e(o.card.pickup)+'（取货）','pickup')
}
function conversation(o){
 const own=o.side==='owner',other=match(o),k=o.status;
 const canMeet=['meeting','delivered','disputed'].includes(k);
 const stars=own?o.ownerStars:o.helperStars;
 const primary=k==='waiting'?'<strong>正在寻找顺路的同学</strong>':k==='accepted'?own?btn('confirm','确认时间、地点和积分'):'等待求助人确认':k==='meeting'?own?(o.trip?.stop==='dropoff'?'已到达，等待交付':'等待对方送达'):deliveryButton(o):k==='delivered'?own?btn('release','确认收到并放款'):'等待对方确认收货':k==='disputed'?'客服正在核实，积分仍冻结':k==='paid'?(stars?'已评价 · '+stars+' 星':btn('rate','评价对方')):'积分已退回';
 const progress=k==='waiting'?`<p>${o.openToAll?'已扩大到全部可接单同学':'已匹配 '+(o.routes||[]).reduce((n,x)=>n+x.batch.length,0)+' 人 · 自动扩大范围'} · ${dt(o.deadline)} 截止</p>`:'';
 return head(k==='accepted'&&own?'等待你确认':states[k],'orders')+`<section>${row('<h2>'+e(o.card.item||o.card.task)+'</h2>','<strong>'+o.card.amount+' 积分</strong>')}<p>${icon('pin')}${routeText(o.card)}　${icon('clock')}${e(o.card.time)}</p>
 ${other?row(visitFace(other)+'<b>'+e(other.nick)+'</b>',own?(k==='accepted'?'已接单':'接单同学'):'求助同学'):''}${progress}
 <div class="actions">${primary}${own&&['waiting','accepted'].includes(k)?btn('cancel','取消并退款','','light'):''}</div></section>
 ${canMeet?`<section><h2>交接进度</h2>${itinerary(o)}${['owner','peer'].map(side=>row('<span>'+((own?'owner':'peer')===side?'我':'对方')+'</span>',o.arrivals?.[side]?dt(o.arrivals[side])+' 回报到场':'尚未回报')).join('')}
 <div class="actions">${!o.arrivals?.[o.side]&&(own||!o.card.pickup)?btn('arrive','我已到场','','light'):''}${!own&&k==='meeting'&&o.card.pickup&&!o.trip&&!o.arrivals?.peer?btn('deliver','不分享行程，直接确认已送达','','bare'):''}${o.proof?btn('photo','查看交付照','','light'):own?'<small>暂无交付照</small>':btn('attach',icon('camera')+'交付照','','light')}${k!=='disputed'?btn('challenge','申请客服介入','','warn'):''}</div>
 <input hidden type="file" id="file" accept="image/jpeg,image/png,image/webp">
 </section>`:''}
 ${canMeet||o.notes?.length||o.proof?`<section>${row('<h2>订单聊天</h2>',canMeet?btn('orderTalk','豚豚核对进度','','light'):'')}
 <div id="orderChat">${orderChat(o)}</div>
 ${canMeet?`<div class="line">${btn('picture',icon('camera')+'<span class="sr">发图片</span>','','light')}<input id="message" maxlength="100" aria-label="订单消息" placeholder="说点什么…">${btn('note','发送')}</div>`:o.proof?btn('photo','查看交付照','','light'):''}</section>`:''}
 ${['paid','refunded'].includes(k)?link('16/'+o.id,'查看这篇日记','16'):''}
 ${!['paid','refunded'].includes(k)?inkStage(s,o):''}
 <section><h2>订单记录</h2><small>${e(o.id)}</small>${log(o)}</section>`
}
function orderChat(o){return (o.notes||[]).map(n=>`<div class="bubble ${n.side===o.side?'mine':''}"><small>${e((n.side==='owner'?o.sender:o.recipient)?.nick)}${n.agent?' · 豚豚':''}　${dt(n.at)}</small>${n.image?btn('photo','<img class="thumb" alt="查看图片" data-id="'+e(n.image)+'">',n.image,'light'):e(n.text)}</div>`).join('')}
function log(o){return s.audit.filter(a=>a.id===o.id&&!a.text.includes('留言：')).reverse().map(a=>`<p class="event"><small>${dt(a.at)}</small>${e(a.text.replace('对方已接单',(o.recipient?.nick||'对方')+' 已接单').replace('等待求助人确认约定',o.side==='owner'?'等待你确认':'等待求助人确认约定'))}</p>`).join('')}
function mine(){
 const a=credit.mine;
 if(page==='me')return head('我的豚豚')+`<section class="profile">${tile(member,88)}<div><h2>${e(member.nick)}</h2><small>豚豚号 ${member.number}</small></div></section>
 <section class="figures"><a href="#13"><strong>${s.balance}</strong>可用积分</a><a href="#13"><strong>${s.held}</strong>冻结积分</a><a href="#14"><strong>${a.score}</strong>信用分</a></section>
 ${simulated?'':'<section>'+btn('staffHelp','人工客服 · 留言与语音','','light')+'</section>'}
 <section>${link('orders','我的订单','clock')+link('replies','豚豚自动回复','undo')}</section>
 <h2 class="group">设置</h2><section>${link('persona','豚豚性格','spark')+link('prefs','接单偏好 · '+e(credit.prefs.location),'pin')+link('12','隐私与授权','12')}</section>`;
 if(page==='persona')return head('豚豚性格','me')+`<section>${tile(member,85)}<h2>让豚豚怎么说话？</h2>
 <div id="styles" class="switch">${[['warm','温柔'],['bright','元气'],['calm','理性']].map(([v,t])=>btn('design',t,v,personal.role===v?'on':'')).join('')}</div>
 <label>说话风格<textarea id="styleText" rows="5" maxlength="160" data-role="${personal.role}">${e(personal.style)}</textarea></label>
 <small id="styleNotice">点选风格生成新写法，可以自己改。保存前不改变当前性格。</small>
 ${row(btn('design','换一种写法','','bare'),btn('saveStyle','保存性格'))}</section>`;
 if(page==='prefs')return head('接单偏好',prefsBack)+`<section>${chooseLocation()}<small>使用模拟校内位置估算步行距离，不读取手机定位。地图只展示造型。</small>${check('open','接收新的求助',credit.prefs.open)}</section>
 <section><h2>接单偏好</h2><small>可多选，不选表示不限。符合偏好的求助优先显示。</small><h3>擅长的任务</h3>${chips('likes',s.tasks,credit.prefs.likes)}<h3>常去的交接点</h3>${chips('areas',s.places,credit.prefs.areas)}</section>
 <section><h2>求助偏好</h2><small>可多选，整理任务卡后按本次任务和交接点查找。</small>${chips('requests',s.tasks,credit.prefs.requests)}</section>
 <section><h2>忙碌时段</h2><small>每天按交接时间判断。落在以下时段的新邀请，豚豚会自动婉拒。对方看不到你的安排。</small>
 <div id="periods">${(credit.prefs.busy||[]).map(busyRow).join('')}</div>
 ${btn('addBusy','＋ 添加时段','','bare')}<small>结束早于开始表示跨夜。删除全部时段并保存，即可关闭自动婉拒。</small></section>
 ${btn('savePrefs','保存偏好')}`;
 if(page==='12')return head('隐私与授权',privacyBack)+`<section><h2>公开资料</h2><small>头像用于互动，地图不显示昵称。</small>${check('showOnMap','允许在附近地图显示我的豚豚',personal.showOnMap)}<small>其他同学可看到造型和模拟位置，不显示昵称。客服可查看全部豚豚的模拟位置。</small>${check('hideNick','隐藏我的昵称',personal.hideNick)}<small>开启后，对其他同学统一显示为「默默做好事的豚豚」。</small>${sharingFields()}<details><summary>仅自己可见</summary>${['手机号','宿舍号','课表'].map((name,i)=>row(name,e(personal.data[['phone','room','schedule'][i]]))).join('')}<small>这些资料不会发送给别人或用于对话。</small></details></section>
 ${!simulated?'<section><h2>测试授权</h2>'+check('testSeat','允许客服模拟这个测试账号',!!personal.testSeat)+'<small>仅用虚构数据。授权后，客服可查看对话并代测试账号操作，包括发单和结算积分。关闭并保存即结束模拟。</small></section>':''}
 <section><h2>聊天与授权</h2><label>收到私信时<select id="chatMode"><option value="manual">自己手动聊天</option><option value="proxy" ${personal.chatMode==='proxy'?'selected':''}>豚豚代聊</option></select></label><small>代聊只按性格回应问候或代收留言，每条私信回复一次，双方都能看到「豚豚代聊」标记。关闭接收消息后不再代聊。</small>${check('allowDM','接收其他同学的消息',personal.dm)+check('allowAgents','允许其他同学发起豚豚互聊',personal.agents)}<small>豚豚不能替你决定花费、见面或透露位置。</small></section><section>${check('listed','允许昵称和头像出现在信用榜',credit.prefs.listed)}${check('auto','完成互助后自动分享日记',stream.auto)}<small>仅限和你完成过互助的同学可见。不含订单、地点、积分和交付照。</small>${btn('privacy','保存设置')}</section>
 <section><h2>积分限额</h2><label>单笔上限<input type="number" id="single" value="${s.limits.single}"></label><label>每日上限<input type="number" id="daily" value="${s.limits.daily}"></label>${btn('limits','保存限额')}</section>
 <section><h2>屏蔽名单</h2><p>拉黑后双方不能私信、互聊或再互相派单。已有纠纷仍可请客服处理。</p>
 <details><summary>从最近联系人中拉黑</summary>${list(mail.map(m=>row(e(m.nick),btn('mute','拉黑',m.number,'light'))),'暂无最近联系人')}</details>
 <label>按豚豚号拉黑<input id="blockNumber" maxlength="10" placeholder="输入豚豚号"></label>${btn('blockNumber','加入屏蔽名单','','light')}${list(stream.muted.map(m=>row(e(m.nick),btn('unmute','解除屏蔽',m.number,'light'))),'没有屏蔽的同学')}</section>${btn('logout','退出登录','','bare')}`;
 if(page==='13')return head('积分','me')+`<section class="figures"><div><strong>${s.balance}</strong>可用</div><div><strong>${s.held}</strong>冻结</div><div><strong>${s.income||0}</strong>累计收入</div></section><section><h2>最近变动</h2>${list(s.ledger.slice().reverse().map(r=>`<button class="line" data-op="open" data-key="${e(r.id)}"><span>${e(r.why)}<small>${dt(r.at)} · 余额 ${r.balance}</small></span><b>${r.to==='me'?'+':r.from==='me'?'−':'结算 '}${r.n}</b></button>`),'还没有交易')}<p>首次登录　+300</p></section>`;
 const top=[...credit.list,...credit.virtual].sort((x,y)=>y.score-x.score||y.done-x.done).slice(0,10);
 return head('信用','me')+`<section>${row('<h2>我的互助信用</h2>',btn('rules','？','','light'))}<strong class="big">${a.score}</strong>${row('完成 / 已结案',a.done+' / '+a.total)+row('有效评价',a.count+' 条')+row('综合均星',a.stars??'暂无')}<details><summary>我的分数怎么算</summary><p>${a.total?'70 × '+a.done+' / '+a.total+' ＋ 6 × '+(a.count?'('+a.sum+' / '+a.count+')':'3')+' ≈ '+a.score:'暂无结案记录，初始 80 分。'}</p>${creditHelp()}</details></section>
 <section><details><summary>逐笔查看评分</summary>${list(credit.history.map(r=>row('<small>'+dt(r.at)+' · '+e(r.id)+'</small>','<span>'+states[r.status]+' · '+(r.ignored?'评价未计入':r.stars?r.stars+' 星':'无评分')+(r.dimensions?'<small>守约 '+r.dimensions[0]+' · 沟通 '+r.dimensions[1]+' · 守时 '+r.dimensions[2]+'</small>':'')+'</span>')),'暂无记录')}</details></section>
 <section><h2>信用榜 · 前十名</h2>${list(top.map((m,i)=>row('<small>'+(i+1)+'</small>'+visitFace(m)+'<b>'+e(m.nick)+'</b>','<strong>'+m.score+'</strong>')),'暂无公开的排名')}</section>`
}
function creditHelp(){return '<p>仅用于站内互助。无结案记录为 80 分；有记录后，70 × 履约率 ＋ 6 × 有效平均星级，最后四舍五入。</p><p>履约率＝已完成 ÷ 已匹配且结案的订单。双方均计入；退回算结案未完成，未接单不计。</p><p>每单每人评一次：守约 40%、沟通 30%、守时 30%。未评价不计，没有有效评价按 3 星。人工确认异常后移除该单星级，不抹掉履约。</p><p>例如完成 9 / 10 单，均星 4.5，则为 90 分。榜单仅展示愿意公开且有记录的同学，分数相同按完成单量排序。</p>'}
const switchButtons=(op,arr,current)=>'<div class="switch">'+arr.map(([id,t])=>btn(op,t,id,id===current?'on':'')).join('')+'</div>';
function journal(){
 const done=s.orders.filter(o=>['paid','refunded'].includes(o.status));
 return head('日记')+`<p class="sub">${done.length?'记下每一次相遇':'完成第一次互助，豚豚就会写下日记。'}</p>`+list(done.map(o=>{
  const shared=stream.posts.find(p=>p.ref===o.id);
  const intro=o.diary?.intro||o.caption|| (o.status==='refunded'?'这次互助已结束，积分已退回。':member.role==='calm'?'事情顺利办完，约定一一兑现。':member.role==='bright'?'今天也和同学完成了一次接力！':'有人愿意为彼此多走几步，真好。');
  return `<section class="journal" id="j${e(o.id)}"><small>${dt(o.closed)} · ${states[o.status]}</small><h2>${e(o.card.item||o.card.task)}</h2><p>${e(o.diary?.story||intro)}</p>${illustration({...member,role:o.diary?.voice||member.role},intro)}${btn('shareArt','分享日记图',o.id)}<details><summary>回看经过</summary>${log(o)}</details><div class="actions">${btn('open','查看订单',o.id,'light')}${o.status==='paid'&&o.hall?(shared?'<a href="#moments/'+shared.id+'">已分享 →</a>':btn('sendPost','分享到朋友圈',o.id)):''}</div></section>`
 }),'')+link('11','发起互助','11')
}
function illustration(m,caption){
 return `<button class="artCard ${m.role}" data-op="zoom" aria-label="放大日记图">${inkCover()}${tile(m,90)}<b>${e(caption)}</b><small style="color:white;position:relative;font-size:11px">AI 辅助创作 · 仅限赛事展示</small></button>`
}
const talkLink=m=>`<a class="chatLink" href="#thread/${m.number}">${icon('comment')}聊天</a>`;
function bubbles(t){
 return list(t.messages.map(r=>`<div class="bubble ${r.source===member.number?'mine':''}"><small>${r.proxy?'豚豚代聊 · ':r.agent?'豚豚 · ':''}${dt(r.at)}</small>${e(r.text)}</div>`),'打个招呼吧。')
}
function social(){
 if(page==='thread'){
  const m=room.other;
  return head(e(m.nick),'visit/'+m.number)+`<section>${row(visitFace(m),room.agents?btn('duet','让豚豚互聊',m.number,'light'):'')}
  <div id="messages">${bubbles(room)}</div><form id="talk" class="line"><input id="direct" maxlength="100" aria-label="私信" placeholder="说点什么…" ${room.dm?'':'disabled'}>${room.dm?btn('direct','发送',m.number):'<small>暂不接收消息</small>'}</form><small id="delivery"></small>${btn('mute','拉黑这只豚豚',m.number,'bare')}</section>`
 }
 const mine=page==='visit',m=guest?.other;
 if(page==='inbox')return head('消息','moments')+`<section>${list(mail.map(u=>`<a class="line" href="#thread/${u.number}">${tile(u)}<b>${e(u.nick)}</b>${icon('next')}</a>`),'还没有对话')}</section>`;
 const all=mine?stream.posts.filter(p=>p.author.number===m.number):stream.posts;
 const top=mine?head('同学主页','moments')+`<section>${row(tile(m,78),'<h2>'+e(m.nick)+'</h2>')}<p>${infoText(guest.info)||'未公开更多资料'}</p>${row(talkLink(m),btn('mute','拉黑',m.number,'bare'))}</section>`:
 `<div class="cover">${inkCover()}<h1>朋友圈</h1><a href="#12" aria-label="设置">${icon('settings')}</a><button data-op="wave">${tile(member,109)}</button><b>${e(member.nick)}</b></div>
 <div class="socialBar"><a href="#inbox">${icon('comment')}消息${mail.length?' · '+mail.length:''}</a>${btn('find','找同学','','bare')}<a href="#16">${icon('camera')}分享日记</a></div>`;
 return top+`<div class="feed">${list(all.map(p=>`<article class="post" id="p${p.id}">${visitFace(p.author)}<div><h3>${e(p.author.nick)}</h3><p>${e(p.caption)}</p>${illustration(p.author,p.caption)}
 <div class="row"><small>${dt(p.at)}${p.mine?(p.open?' · 公开':' · 好友'):''}</small>${p.mine?btn('erasePost','删除',p.id,'bare'):talkLink(p.author)}${btn('more','••',p.id,'light')}</div>
 <div class="pop" id="more${p.id}" hidden>${btn('heart',icon('like')+(p.likes.some(m=>m.number===member.number)?'取消':'赞'),p.id)+btn('reply','评论',p.id)}</div>
 ${p.likes.length?'<p class="likes">♡ '+p.likes.map(m=>e(m.nick)).join('、')+'</p>':''}
 ${p.replies.map(r=>btn(r.author.number===member.number?'unsay':'reply','<b>'+e(r.author.nick)+(r.to?' 回复 '+e(r.to):'')+'：</b>'+e(r.text),p.id+':'+r.id,'reply')).join('')}</div></article>`),'还没有可见的动态。')}</div>`
}
const imageCache=new Map();
function updateImages(){
 const box=$('orderChat');if(!box)return;
 const id=selected;
 box.scrollTop=box.scrollHeight;
 const observer=new IntersectionObserver(entries=>{
  for(const ent of entries)if(ent.isIntersecting){
   const el=ent.target,k=el.dataset.id;observer.unobserve(el);
   if(!imageCache.has(k)){
    if(imageCache.size>=30)imageCache.delete(imageCache.keys().next().value);
    imageCache.set(k,api('photo',{id,image:k}).then(r=>r.image).catch(()=>{imageCache.delete(k);return ''}))
   }
   imageCache.get(k).then(src=>{if(el.isConnected&&src)el.src=src})
  }
 },{rootMargin:'60px'});
 for(const el of box.querySelectorAll('img.thumb'))observer.observe(el)
}
function render(){
 nav();
 const views={'11':requests,take:requests,replies,orders:requests,order:()=>current()?conversation(current()):requests(),'16':journal,moments:social,thread:social,inbox:social,visit:social};
 app.innerHTML=(views[page]||mine)();offerBadges();updateImages()
}
function openOrder(k){
 selected=k;location.hash='order/'+k
}
let pendingNickname=null,focusDraft=false;
let privacyBack='me',prefsBack='me';
async function visit(){
 if(!member)return;
 const n=++epoch;sheet.close();
 const [route,id]=location.hash.slice(1).split('/');
 if(route==='12')privacyBack=page==='moments'?'moments':'me';
 if(route==='prefs')prefsBack=['11','take','replies'].includes(page)?page:'me';
 if(route==='replies'&&page!=='prefs')repliesBack=page==='me'?'me':'take';
 page=['11','take','replies','orders','16','me','moments','12','13','14','prefs','persona','order','visit','thread','inbox'].includes(route)?route:'11';
 if(page==='order'){selected=id;if(!current())page='orders'}
 const target=page;mapSelection='';campusData=null;
 app.inert=true;app.setAttribute('aria-busy','true');
 try{
  const [near,score,state,prefs,feed,peer,incoming]=await Promise.all([
   target==='take'?api('hall',{withReplies:true}):target==='replies'?api('hall',{repliesOnly:true}):null,
   mode()==='me'?api('trust'):null,
   mode()==='me'?api('',{},true):null,
   ['persona','12','11'].includes(target)?api('profile'):null,
   ['moments','16','12','visit'].includes(target)?api('stream'):null,
   ['visit','thread'].includes(target)?api(target,{number:id}):null,
   ['moments','inbox','12'].includes(target)?api('inbox'):null,
   mapPage()?refreshMap().catch(()=>{}):null
  ]);
  if(n!==epoch)return;
  if(near&&target==='take'){hall=near.offers;latestReply=near.latest;updateOffers(hall,false)}
  if(near&&target==='replies')replyPage=near;
  if(score)credit=score;if(state&&(state.rev>s.rev||state.namesRev!==s.namesRev))s=state;
  if(prefs)personal=prefs;if(feed)stream=feed;
  if(target==='visit')guest=peer;if(target==='thread')room=peer;
  if(incoming)mail=incoming
 }catch(err){
  if(epoch===n){
   tell(err.message);
   if(['thread','visit'].includes(target)){location.hash='moments';return}
   page='11';history.replaceState(null,'','#11')
  }else return
 }finally{if(n===epoch){app.inert=false;app.removeAttribute('aria-busy')}}
 render();window.scrollTo(0,0);
 if(page==='take'&&id){
  const card=$('offer-'+id);
  if(card){card.classList.add('invited');card.scrollIntoView({block:'center'})}
  else tell('这笔求助已不在可接列表中')
 }
 if(page==='11'&&focusDraft){focusDraft=false;$('fields')?.scrollIntoView({block:'start'})}
 if(page==='12'&&pendingNickname!==null){
  const field=$('hideNick');field.checked=pendingNickname;
  const line=field.closest('label');line.classList.add('settingFocus');
  line.insertAdjacentHTML('afterend','<div class="settingAction"><b>待确认 · '+(pendingNickname?'隐藏':'公开')+'昵称</b><p>只修改昵称可见性，其他设置保持不变。</p>'+btn('applyNick','确认保存')+btn('discardNick','取消','','light')+'</div>');
  pendingNickname=null;line.scrollIntoView({block:'center'})
 }
 if(page==="thread")$("messages").scrollTop=$("messages").scrollHeight;
 if(id&&(page==='16'||page==='moments'))$((page==='16'?'j':'p')+id)?.scrollIntoView({block:'start'})
}
async function boot(){
 s=await api();member=s.member?.nick?s.member:null;
 if(!member){login();return}
 [stream,credit,personal]=await Promise.all([api('stream'),api('trust'),api('profile')]);await visit();checkOffers()
}
function showChat(person){
 const m=person?.author||member;
 const who=person?.id||'self';if(who!==chatKey){chat=[];chatKey=who}
 popup(m.nick+' · AI',`<div id="chat">${chat.map(([from,text])=>`<p class="${from}">${e(text)}</p>`).join('')||'<p>'+e(person?.caption||'可以直接跟我说想请人带什么、几点送到、愿意付多少积分。也可以问我怎么接单、隐藏昵称、查账或联系人工。')+'</p>'}</div><form id="ask"><input id="askText" maxlength="160" aria-label="问豚豚" required placeholder="说点什么…"><button>发送</button></form>`);
 if(!person)$('ask').insertAdjacentHTML('afterend','<div class="quickHelp">'+btn('helpAsk','如何接单','怎么接单','light')+btn('helpAsk','隐私设置','隐私怎么设置','light')+btn('helpAsk','使用指南','系统怎么用','light')+(simulated?'':btn('staffHelp','转人工','','light')+btn('staffVoice','语音客服','','light'))+'</div>');
 const form=$('ask'),input=$('askText'),send=form.querySelector('button');
 input.oninput=()=>{send.textContent='发送';$('chatStatus')?.remove()};
 form.onsubmit=async ev=>{
  ev.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;
  $('chatStatus')?.remove();send.disabled=input.readOnly=true;send.textContent='等待中…';
  const status=document.createElement('p');status.id='chatStatus';status.role='status';
  status.textContent=m.nick+' 正在回复…';form.before(status);
  let r;
  try{
   r=await api('chat',{text,role:m.role,id:page==='order'?current()?.id:undefined,story:person?.id,history:chat.slice(-4)});
   if(!r.reply)throw Error('暂时没有收到回复，可以重试。')
  }catch(error){
   if(form.isConnected){
    send.disabled=input.readOnly=false;send.textContent='重试';
    status.textContent=/^[一-龥]/.test(error.message)?error.message:'连接中断，原句已保留。'
   }
   return
  }
  if(!form.isConnected||who!==chatKey)return;
  chat.push(['mine',text],['reply',r.reply]);chat=chat.slice(-30);
  if(!sheet.open)return;
  if(!person&&r.intent==='draft'){
   question=text;draft=r;sheet.close();
   if(page==='11'){render();refreshMap().catch(()=>{});$('fields')?.scrollIntoView({block:'start'})}
   else{focusDraft=true;location.hash='11'}
   if(!r.place)tell('请补充送货点，确认前不会发单');return
  }
  showChat(person);
  if(r.intent==='manual')$('chat').insertAdjacentHTML('beforeend','<div class="quickHelp">'+r.topics.map(t=>btn('helpAsk',e(t),t,'light')).join('')+'</div>');
  if(r.intent==='nickname')$('chat').insertAdjacentHTML('beforeend','<div class="settingAction">'+btn('goNick',r.hide?'去设置隐藏昵称':'去设置公开昵称',r.hide?'hide':'show')+'</div>');
  if(r.intent==='guide')$('chat').insertAdjacentHTML('beforeend',link(r.route,e(r.label),'next'));
  if(r.intent==='service'&&!simulated){
   $('chat').insertAdjacentHTML('beforeend',btn(r.voice?'staffVoice':'staffHelp',r.voice?'准备拨打语音':'进入人工客服'));
   $('chat').querySelector('[data-op^=staff]').draft=text.replace(/^(?:请|請)?(?:帮我|幫我|我要|我想)?(?:转人工|轉人工|联系人工|人工客服|找客服)[，,。：: ]*/,'').slice(0,100)
  }
  if(r.approval)$('chat').insertAdjacentHTML('beforeend','<p>'+e(r.approval)+'需要你本人确认。核对前不会执行。</p>');
  if(r.intent==='draft')$('chat').insertAdjacentHTML('beforeend',btn('useDraft','核对任务卡'));
  const route=({wallet:['13','看积分'],progress:['orders','看订单'],history:['16','看日记'],credit:['14','看信用分'],consent:['12','隐私与授权'],safety:['12','隐私与授权'],share:['16','选择日记'],matching:['take','看看附近的求助']})[r.intent];
  if(route)$('chat').insertAdjacentHTML('beforeend',link(route[0],route[1],'next'));
  $('chat').scrollTop=$('chat').scrollHeight;
  if(r.intent==='draft')$('chat').proposal={text,r}
 }
}
$('buoy').onclick=()=>showChat();
function guard(fn){
 if(loading)return;
 loading=true;
 return Promise.resolve().then(fn).catch(err=>{
  if($('ask'))$('ask').querySelector('button').disabled=false;
  if(sheet.open){const p=document.createElement('p');p.role='alert';p.textContent=err.message;sheet.append(p)}else tell(err.message)
 }).finally(()=>loading=false)
}
const fields=()=>Object.fromEntries(['task','item','pickup','place','time','amount'].map(id=>[id,id==='amount'?Number($(id).value):$(id).value]));
app.addEventListener('submit',ev=>{if(ev.target.id==='talk'){ev.preventDefault();ev.target.querySelector('button')?.click()}});
app.addEventListener('input',ev=>{
 if(ev.target.id==='sentence'){question=ev.target.value;if(draft){draft=null;$('fields')?.remove();mapSelection='';refreshMap().catch(()=>{})}}
 if(ev.target.closest('#fields')&&ev.target.id!=='location'){
  draft=fields();if(['task','place','pickup'].includes(ev.target.id)){mapSelection='';refreshMap().catch(()=>{})}
  $('location').checked=false;app.querySelector('[data-op=dispatch]').textContent='确认发布并冻结 '+(draft.amount||0)+' 分'
 }
});
async function mutate(op,props={}){
 const v=await api(op,{id:selected,rev:s.rev,confirm:true,...props});
 s=v;sheet.close();render()
}
// Some canvas encoders insert an ICC profile. Send only the re-encoded image segments.
function stripMetadata(data){
 const bytes=atob(data),parts=[bytes.slice(0,2)];let p=2;
 while(p<bytes.length-4&&bytes.charCodeAt(p)===255){
  const tag=bytes.charCodeAt(p+1);if(tag===218)break;
  const n=bytes.charCodeAt(p+2)*256+bytes.charCodeAt(p+3);
  if(n<2||p+n+2>=bytes.length)throw Error('请选择其他照片');
  if(!(tag>=224&&tag<=239)&&tag!==254)parts.push(bytes.slice(p,p+2+n));
  p+=n+2
 }
 return btoa(parts.join('')+bytes.slice(p))
}
async function photo(file,picture,id){
 if(!file||id!==selected||page!=='order')return;
 const seq=epoch;
 const image=await createImageBitmap(file);
 const c=document.createElement('canvas'),ratio=Math.min(1,900/Math.max(image.width,image.height));
 c.width=Math.max(1,Math.round(image.width*ratio));c.height=Math.max(1,Math.round(image.height*ratio));c.getContext('2d').drawImage(image,0,0,c.width,c.height);image.close();
 let data;for(const q of [.78,.62,.42,.28]){data=c.toDataURL('image/jpeg',q).split(',')[1];if(data.length<276000)break}
 if(data.length>=276000)throw Error('图片过大，请换一张照片');
 if(seq!==epoch)return;
 data=stripMetadata(data);pendingPhoto={id,picture,data};
 popup(picture?'发送图片':'交付照预览','<img class="proof" alt="照片预览" src="data:image/jpeg;base64,'+data+'"><small>仅订单双方与客服可查看，请避开人脸、门牌和单据信息。</small><div class="actions">'+btn(picture?'picture':'attach','重拍 / 重选','','light')+btn('upload',picture?'发送图片':'确认上传')+'</div>')
}
sheet.addEventListener('close',()=>{if(!sheet.open)pendingPhoto=null});
async function upload(button){
 const {id,picture,data}=pendingPhoto;
 if(id!==selected||page!=='order')return;
 const rev=s.rev;let key;
 for(let i=0;i<data.length;i+=5900){
  button.textContent='上传中 '+Math.floor(i/data.length*100)+'%';
  key=(await api('chunk',{id,picture,key,index:i/5900,data:data.slice(i,i+5900)})).key
 }
 await mutate(picture?'picture':'attach',{id,rev,key});tell(picture?'图片已发送':'已上传交付照')
}
const ratings=()=>[...sheet.querySelectorAll('.score')].map(r=>+r.value);
sheet.addEventListener('input',ev=>{
 if(!ev.target.matches('.score'))return;
 const [a,b,c]=ratings();
 ev.target.nextElementSibling.textContent='★'.repeat(+ev.target.value)+'☆'.repeat(5-ev.target.value);
 $('average').textContent='综合 '+((a*4+b*3+c*3)/10).toFixed(1)+' 星'
});
async function action(b){
 const {op,key:k}=b.dataset;
 if(op==='helpAsk'){$('askText').value=k;$('ask').requestSubmit();return}
 if(op==='goNick'){
  pendingNickname=k==='hide';sheet.close();
  if(page==='12')await visit();else location.hash='12';return
 }
 if(op==='applyNick'||op==='discardNick'){
  if(op==='applyNick'){personal=await api('saveProfile',{hideNick:$('hideNick').checked});tell('已保存昵称显示设置')}
  render();return
 }
 if(op==='staffVoice'||op==='staffHelp'){sheet.close();await window.serviceUI.open(op==='staffVoice',b.draft);return}
 if(op==='close'){sheet.close();return}
 if(op==='logout'&&simulated){parent.postMessage('end-preview',location.origin);return}
 if(op==='logout'){
  window.serviceUI?.reset();
  if(!confirm('退出当前账号？'))return;
  await api(op);localStorage.removeItem(storage);location.replace('./');location.reload();return
 }
 if(op==='open')return openOrder(k);

 if(op==='find')return popup('拜访同学','<label>豚豚号<input maxlength="10" id="number"></label>'+btn('lookup','拜访'));
 if(op==='lookup'){const number=$('number').value.trim().toUpperCase();if(!/^[A-F0-9]{10}$/.test(number))throw Error('请输入十位豚豚号');sheet.close();location.hash=member.number===number?'me':'visit/'+number;return}
 if(op==='direct'||op==='duet'){
  const target=room.other.number,body=$('direct').value.trim();
  if(op==='duet'&&!confirm('让两只豚豚按各自性格聊一轮？双方都能看到，不会代为约见或发单。'))return;
  if(op==='direct'&&!body)throw Error('先写点什么吧');
  const form=$('talk'),seq=epoch;
  $('delivery').textContent=op==='duet'?'豚豚正在交换消息…':'正在发送…';
  let next;
  try{next=await api(op,{number:target,text:body,confirm:true})}
  catch(err){if(form.isConnected)$('delivery').textContent='未发送';throw err}
  if(!form.isConnected||seq!==epoch)return;
  room=next;$('messages').innerHTML=bubbles(next);$('messages').scrollTop=$('messages').scrollHeight;
  if(op==='direct'&&$('direct').value.trim()===body)$('direct').value='';
  $('delivery').textContent=next.delayed?'已送达，暂时没有收到回复。':'';return
 }
 if(op==='design'){
  const el=$('styleText'),value=el.value,role=k||el.dataset.role;
  $('styleNotice').textContent='豚豚正在想新的说话方式…';
  const r=await api('design',{role});if(!el.isConnected||el.value!==value)return;
  el.dataset.role=role;el.value=r.style;
  for(const b of $('styles').children)b.classList.toggle('on',b.dataset.key===role);
  $('styleNotice').textContent=r.generated?'已生成，满意后再保存。':'暂时无法生成，先提供基础写法供修改。';return
 }
 if(op==='saveStyle'){
  personal=await api('saveProfile',{role:$('styleText').dataset.role,style:$('styleText').value});s=await api();member=s.member;chat=[];render();tell('性格已保存');return
 }
 if(op==='campusPoint'){
  const name=campusData.nodes[Number(k)].name;mapSelection=mapSelection===name?'':name;paintMap();return
 }
 if(op==='moveCampus'){
  credit=await api('trust');
  return popup('切换校内位置',chooseLocation()+'<p>只用于校内步行估算和匹配，不读取手机定位。</p>'+btn('setLocation','确认位置'))
 }
 if(op==='setLocation'){
  credit=await api('settings',{location:$('currentPlace').value});sheet.close();mapSelection='';await refreshMap();return
 }
 if(op==='example'){question='帮我带一份热干面到三舍大厅，12:30 前送到，5 积分';draft=null;mapSelection='';render();refreshMap().catch(()=>{});return}
 if(op==='parse'||op==='useDraft'){
  if(op==='useDraft'){
   const {text,r}=$('chat').proposal;question=text;draft=r;sheet.close();if(page==='11'){render();refreshMap().catch(()=>{})}else location.hash='11';return
  }
  draft=null;$('fields')?.remove();
  if(!question.trim())throw Error('请先写下需求');
  const text=question,seq=epoch;b.textContent='正在整理…';
  const thinking=document.querySelectorAll('#buoy .tt-orbit,.river .tt-orbit');thinking.forEach(el=>{el.dataset.tuntunAnimationState='thinking';el.querySelector('.tt-signal').innerHTML='<i></i><i></i><i></i>'});
  try{
   const r=await api('parse',{text,role:member.role});
   if(seq===epoch&&question===text){draft=r;mapSelection='';render();refreshMap().catch(()=>{});$('fields').scrollIntoView({block:'nearest'})}
  }finally{thinking.forEach(el=>{el.dataset.tuntunAnimationState='idle';el.querySelector('.tt-signal').innerHTML='<b>♥</b>'});if(b.isConnected)b.textContent='整理为任务卡'}
  return
 }
 if(op==='dispatch'){
  if(draft&&!$('place').value){$('place').focus();throw Error('请选择送货点，尚未发布')}
  if(!draft||!$('location').checked)throw Error('请确认要展示的资料和交接点');
  const show=showValues();const r=await api(op,{card:fields(),show,money:true,location:true,publishCard:true,hall:true,role:member.role,rev:s.rev});
  s=r;personal.show=show;draft=null;question='';openOrder(s.orders[0].id);return
 }
 if(op==='claim'){
  const o=hall.find(o=>o.id===k);if(!o||!confirm(summary(o)+' · '+o.card.amount+' 积分，确认接单？'))return;
  s=await api(op,{id:k,confirm:true,rev:s.rev});updateOffers(hall.filter(o=>o.id!==k),false);openOrder(k);return
 }
 if(op==='whyMatch')return popup('匹配方式','<p>先向最多三位合适的同学发出邀请，按当前位置经取货点到送货点的步行距离、常去地点、任务偏好、时段空闲、活跃度与信用排序。每 20 秒扩大一轮，1 分钟后向其他可接单的同学开放。豚豚按忙碌时段婉拒后，系统会继续邀请其他人。无人接单 10 分钟后退回积分。</p>');
 if(op==='rules')return popup('信用分怎么算？',creditHelp());
 if(op==='limits'){await mutate(op,{single:+$('single').value,daily:+$('daily').value});tell('已保存');return}
 if(op==='addBusy'){
  if($('periods').children.length>=12)throw Error('最多设置 12 段');
  $('periods').insertAdjacentHTML('beforeend',busyRow());$('periods').lastElementChild.querySelector('input').focus();return
 }
 if(op==='removeBusy'){b.closest('.busySlot').remove();return}
 if(op==='olderReplies'){
  const seq=epoch,older=await api('hall',{repliesOnly:true,before:replyPage.entries.at(-1).seq});
  if(seq!==epoch)return;
  replyPage={entries:replyPage.entries.concat(older.entries),more:older.more};render();return
 }
 if(op==='savePrefs'||op==='privacy'){
  const prefs=op==='privacy'?{listed:$('listed').checked}:{open:$('open').checked,location:$('currentPlace').value,likes:picked('likes'),areas:picked('areas'),requests:picked('requests')};
  if(op==='savePrefs')prefs.busy=[...$('periods').children].map(slot=>[...slot.querySelectorAll('input')].map(input=>input.value));
  if(op==='privacy')personal=await api('saveProfile',{show:showValues(),hideNick:$('hideNick').checked,showOnMap:$('showOnMap').checked,testSeat:$('testSeat')?.checked,chatMode:$('chatMode').value,dm:$('allowDM').checked,agents:$('allowAgents').checked});
  credit=await api('settings',prefs);if(op==='privacy')stream=await api('sharing',{on:$('auto').checked});render();tell('已保存');return
 }
 if(op==='attach'||op==='picture'){
  if(sheet.open)sheet.close();
  const file=$('file'),id=selected;file.value='';file.onchange=()=>guard(()=>photo(file.files[0],op==='picture',id));file.click();return
 }
 if(op==='upload')return upload(b);
 if(op==='photo'){const v=await api('photo',{id:selected,image:k||undefined});return popup(k?'聊天图片':'交付照','<img class="proof" alt="订单照片" src="'+v.image+'">')}
 if(op==='moveStop'){
  const o=current(),next=k==='pickup'?o.card.pickup:o.card.place;
  if(!confirm('将豚豚移到「'+next+'」并向求助人和客服同步本次行程？不使用手机定位，不会自动确认收货。'))return;
  await mutate('moveStop',{stop:k,shareStop:true});credit.prefs.location=next;return
 }
 if(op==='note'){await mutate(op,{text:$('message').value});return}
 if(op==='orderTalk'){
  if(!confirm('让两只豚豚核对本单的到场与交付进度？对话保存在本单，不会自动确认或放款。'))return;
  await mutate(op);return
 }
 if(op==='rate')return popup('评价这次互助',['守约 · 40%','沟通 · 30%','守时 · 30%'].map((t,i)=>`<label>${t}<input class="score" aria-label="${t}" type="range" min="1" max="5" step="1" value="5"><span class="stars">★★★★★</span></label>`).join('')+'<p id="average">综合 5.0 星</p>'+btn('submitRating','确认评分',selected));
 if(op==='submitRating')return mutate('rate',{id:k,dimensions:ratings()});
 if(op==='challenge')return popup('申请客服介入',select('issue','原因',['未收到物品','物品不符','交接超时'])+'<p>核实期间积分保持冻结。</p>'+btn('report','提交客服',selected));
 if(op==='report')return mutate('challenge',{id:k,issue:$('issue').value});
 if(['arrive','confirm','deliver','release','cancel'].includes(op)){
  if(!confirm(b.innerText+'？'))return;await mutate(op);return
 }

 if(op==='wave'){const el=b.querySelector('.tt-orbit');el.dataset.tuntunAnimationState='asking';setTimeout(()=>el.dataset.tuntunAnimationState='idle',1500);return}
 if(op==='zoom')return popup('日记图','<div class="artCard zoomed">'+b.innerHTML+'</div>'+btn('saveArt','保存图片'));
 if(op==='saveArt'||op==='shareArt'){
  const c=document.createElement('canvas');c.width=900;c.height=660;const g=c.getContext('2d');
  const box=op==='shareArt'?b.closest('.journal').querySelector('.artCard'):sheet.querySelector('.zoomed');for(const pic of box.querySelectorAll('.inkLandscape')){await pic.decode();g.drawImage(pic,0,0,900,660)}
  for(const pic of box.querySelectorAll('.tt-pose img')){await pic.decode();g.drawImage(pic,260,98,380,380)}
  g.fillStyle='#153c40cc';g.fillRect(0,500,900,160);g.fillStyle='white';g.font='bold 32px sans-serif';g.textAlign='center';g.fillText(box.querySelector(':scope > b').textContent,450,594,810);
  g.font='19px sans-serif';g.fillStyle='#effff6';g.fillText('豚豚日记 · AI 辅助创作 · 仅限赛事展示',450,637);
  if(op==='shareArt'&&navigator.share){
   const file=new File([await new Promise(resolve=>c.toBlob(resolve,'image/png'))],'豚豚日记.png',{type:'image/png'});
   if(navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:'豚豚日记'});return}catch(err){if(err.name==='AbortError')return}
   }
  }
  const a=document.createElement('a');a.download='豚豚日记.png';
  a.href=URL.createObjectURL(await new Promise(resolve=>c.toBlob(resolve,'image/png')));
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return
 }
 if(op==='more'){const pop=$('more'+k);pop.hidden=!pop.hidden;return}
 if(op==='reply')return popup('写评论','<textarea id="comment" maxlength="100"></textarea>'+btn('say','发送',k));
 if(op==='blockNumber'||(page==='12'&&['mute','unmute'].includes(op))){
  const number=op==='blockNumber'?$('blockNumber').value.trim().toUpperCase():k;
  if(!number)throw Error('请填写豚豚号');
  if(op!=='unmute'&&!confirm('拉黑这只豚豚？双方将无法联系。'))return;
  stream=await api('mute',{number,on:op!=='unmute'});
  mail=await api('inbox');render();tell(op==='unmute'?'已解除屏蔽':'已加入屏蔽名单');return
 }
 if(['sendPost','erasePost','heart','say','unsay','mute','unmute'].includes(op)){
  if(op==='sendPost'&&!b.dataset.scope)return popup('谁可以看到？','<p>只分享心情和日记图，不包含交接点、聊天、积分或交付照。</p><div class="actions"><button data-op="sendPost" data-scope="friends" data-key="'+e(k)+'">互助好友</button><button class="light" data-op="sendPost" data-scope="open" data-key="'+e(k)+'">全站同学</button></div>');
  if(['erasePost','unsay','mute'].includes(op)&&!confirm(b.innerText+'？'))return;
  const [id,target]=k.split(':'),post=stream.posts.find(p=>p.id===id);
  stream=await api(op==='unmute'?'mute':op,{id,target,confirm:true,open:b.dataset.scope==='open',number:id,on:op==='heart'?!post.likes.some(m=>m.number===member.number):op==='mute',text:$('comment')?.value});
  sheet.close();if(op==='mute'){location.hash='moments';return}render();if(op==='sendPost'){location.hash='moments/'+(stream.posts.find(p=>p.ref===id)?.id||'')}return
 }
}
document.onclick=ev=>{
 const b=ev.target.closest('[data-op]');
 if(ev.target.closest('#sheet a[href^="#"]'))sheet.close();
 if(!ev.target.closest('.pop,[data-op=more]'))document.querySelectorAll('.pop').forEach(p=>p.hidden=true);
 if(b)guard(()=>action(b))
};
let syncing=false;
async function sync(){
 if(!member||loading||app.inert||syncing||document.hidden||sheet.open)return;
 const socialPage=['moments','visit','inbox','thread'].includes(page),orderPage=page==='order';
 if(!orderPage&&!socialPage&&document.activeElement?.matches('input,select,textarea'))return;
 syncing=true;const seq=epoch;
 try{
  const [v,next]=await Promise.all([api('',{},true),page==='take'?api('hall',{withReplies:true}):page==='replies'?api('hall',{repliesOnly:true}):page==='thread'?api('thread',{number:room.other.number}):page==='inbox'?api('inbox'):socialPage?api('stream'):null]);
  if(loading||sheet.open||epoch!==seq)return;
  const before=page==='order'?current():null;let changed=false;
  const namesChanged=v&&v.namesRev!==s.namesRev;
  if(v&&(v.rev>s.rev||namesChanged)){s=v;changed=true;if(page==='16'){stream=await api('stream');if(epoch!==seq)return}}
  if(next&&page==='take'&&(JSON.stringify(hall)!==JSON.stringify(next.offers)||JSON.stringify(latestReply)!==JSON.stringify(next.latest))){
   hall=next.offers;latestReply=next.latest;updateOffers(hall);changed=true
  }
  if(namesChanged&&page==='replies')replyPage=next;
  if(namesChanged&&page==='visit'){const peer=await api('visit',{number:guest.other.number});if(epoch!==seq)return;guest=peer}
  if(next&&page==='replies'&&next.entries[0]?.seq!==replyPage.entries[0]?.seq){
   const fresh=next.entries.filter(r=>r.seq>(replyPage.entries[0]?.seq||0));
   if(fresh.length===next.entries.length)replyPage=next;
   else replyPage.entries.unshift(...fresh);
   changed=true
  }
  if(next&&page==='thread'){
   if(room.agents!==next.agents||room.dm!==next.dm||room.other.nick!==next.other.nick){
    const pending=$('direct')?.value;room=next;render();if(pending&&$('direct'))$('direct').value=pending;return
   }
   if($('messages')&&JSON.stringify(room.messages)!==JSON.stringify(next.messages)){room=next;$('messages').innerHTML=bubbles(room);$('messages').scrollTop=$('messages').scrollHeight}
   if(changed){nav();offerBadges()}return
  }
  if(next&&page==='inbox'&&JSON.stringify(mail)!==JSON.stringify(next)){mail=next;changed=true}
  if(next&&['moments','visit'].includes(page)&&JSON.stringify(stream)!==JSON.stringify(next)){
   if(document.querySelector('.pop:not([hidden])'))return;stream=next;changed=true
  }
  if(changed&&!$('fields')&&!['prefs','12','persona'].includes(page)){
   if(mode()==='me'){credit=await api('trust');if(epoch!==seq)return}
   const input=$('message'),draftText=input?.value,focus=input&&document.activeElement===input;
   if(focus&&$('orderChat')&&current()?.notes&&before?.status===current().status&&before?.proof===current().proof&&before?.trip?.stop===current().trip?.stop&&JSON.stringify(before?.arrivals)===JSON.stringify(current().arrivals)){
    $('orderChat').innerHTML=orderChat(current());updateImages();return
   }
   render();if(draftText&&$('message'))$('message').value=draftText;if(focus)$('message')?.focus({preventScroll:true})
  }
 }catch(err){
  if(seq!==epoch)return;
  if(['thread','visit'].includes(page)&&/无法联系|找不到/.test(err.message)){room=guest=null;app.replaceChildren();location.hash='moments';tell('已停止交流');return}
  if(Date.now()-checkAt>30000){tell('正在重新连接…');checkAt=Date.now()}
 }finally{syncing=false}
}
window.onhashchange=()=>visit().catch(err=>tell(err.message));
window.addEventListener('storage',v=>{if(v.key===storage)location.reload()});
window.addEventListener('focus',sync);
setInterval(()=>{if(!document.hidden&&!loading&&!app.inert&&!sheet.open)refreshMap().catch(()=>{})},10000);
setInterval(sync,1200);
setInterval(checkOffers,2000);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)dismissOffer();
 else{sync();checkOffers()}
});
sheet.addEventListener('close',checkOffers);
if(simulated){
 app.textContent='等待值班室确认身份…';
 window.addEventListener('message',async ev=>{
  if(simulationTicket||ev.source!==parent||parent===window||ev.origin!==location.origin||typeof ev.data?.nonce!=='string')return;
  simulationTicket=ev.data.nonce;
  try{await boot()}catch(err){app.textContent=err.message}
 });
 parent.postMessage('preview-ready',location.origin)
}else boot().catch(err=>{login();tell(err.message)});
