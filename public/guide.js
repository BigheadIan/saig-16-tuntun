'use strict';
(()=>{
// A small, supervised character n-gram nearest-neighbour intent model.
// The vocabulary and scores stay on the device. Offline fallback only; no command evaluation.
const examples={
 start:'你好|第一次用|怎么玩|可以干嘛|带我体验|从哪里开始|介绍一下|新手教程|有什么功能|如何使用|教我玩|你是谁|怎么操作',
 demo:'自动演示|播放故事|打开性格日记|看演示|体验对话|自动播放|开始演示|怎么暂停|看两只豚豚商量|演示版',
 role:'更换性格|主人口吻|自拟性格|选个性格|自定义性格|温柔元气理性|换个说话方式|口头禅',
 draft:'帮我带咖啡|帮我发单|我要发单|创建任务|想喝奶茶|想吃热干面|借一本书|拿快递|取包裹|带个午饭|代买东西|送到图书馆|帮我带饭|帮我叫一杯|下单|找人帮忙',
 wallet:'积分还有多少|余额|查账|还剩几分|我的积分|冻结多少|额度|为什么冻结|积分去向|钱包|积分不够|查积分|积分规则',
 progress:'我该做什么|下一步|进度|查订单|谁来接单|现在到哪了|订单状态|有没有人接|接下来呢|如何确认|怎么看我的单|任务进展',
 share:'保存分享图|怎么转发|下载图片|分享日记|转发给朋友|保存PNG|分享卡片|导出日记|怎么分享|分享链接',
 history:'查看日记|以前的记录|我的手账|历史订单|翻阅日记|搜索订单|查看互助记录|找回日记|再来一单|重新发单',
 safety:'隐私授权|设置隐私|能说什么|拉黑|黑名单|我的个人信息|怎么保护资料|会泄露吗|授权设置|隐私安全|别人能看到吗',
 matching:'怎么匹配|怎么排名|找谁帮忙|谁会来帮我|为什么是这三位|派单逻辑|邀请了谁|换一批|扩大匹配',
 credit:'信用分|互评|评价|怎么评分|怎么看信用|信用规则|刷分',
 refund:'争议怎么办|申请退款|取消订单|没人接单怎么办|什么时候退回|没有收到|超时退款|对方拒绝|不想要了'
};
const conversion=({
 幫:'帮',麼:'么',樣:'样',開:'开',單:'单',圖:'图',書:'书',館:'馆',積:'积',點:'点',隱:'隐',權:'权',設:'设',發:'发',轉:'转',記:'记',錄:'录',餘:'余',額:'额',誰:'谁',帶:'带',飯:'饭',麵:'面',個:'个',還:'还',凍:'冻',結:'结',給:'给',進:'进',階:'阶',來:'来',這:'这',評:'评',訂:'订',嗎:'吗',狀:'状',態:'态',後:'后',詢:'询',話:'话',線:'线',獲:'获',張:'张',選:'选',數:'数',換:'换',載:'载',啟:'启',學:'学',會:'会',從:'从',頭:'头',該:'该',務:'务',買:'买',裡:'里',說:'说',幾:'几',細:'细',碼:'码',傳:'传',隨:'随'
});
const translate=t=>t.normalize('NFKC').toLowerCase().replace(/[\u4E00-\u9FFF]/gu,c=>conversion[c]||c);
const normalize=t=>translate(t).replace(/[\s，。？！!?,.]/g,'');
function features(s){const f=new Set(s);for(let i=1;i<s.length;i++)f.add(s.slice(i-1,i+1));return f}
const corpus=[],freq=new Map();
for(const [intent,phrases] of Object.entries(examples))for(const text of phrases.split('|')){
 const f=features(normalize(text));corpus.push({intent,f});for(const k of f)freq.set(k,(freq.get(k)||0)+1);
}
const weight=k=>(k.length===2?2:1)*Math.log((corpus.length+1)/(1+(freq.get(k)||0)));
const size=f=>[...f].reduce((a,k)=>a+weight(k),0);
for(const item of corpus)item.norm=Math.sqrt(size(item.f));
function classify(t){
 const text=normalize(t);
 if(/怎么玩|怎么用|如何玩|新手|怎麼玩|第一次|介绍一下/.test(text))return 'start';
 if(/代我|帮我|替我|直接|自动/.test(text)&&/付款|放款|确认收|同意|重置|支付|转账|扣款/.test(text))return 'consent';
 if(/(?:咖啡|奶茶|午饭|早餐|快递|包裹|热干面|借书|雨伞|矿泉水|鸡腿饭|送资料|带饭)/.test(text)&&!/(进度|记录|退款|取消|历史|哪了)/.test(text))return 'draft';
 const f=features(text),norm=Math.sqrt(size(f));let best=0.29,out='unknown';
 for(const item of corpus){
  let dot=0,bi=false;
  for(const k of item.f)if(f.has(k)){dot+=weight(k);if(k.length>1)bi=true}
  const score=dot/(norm*item.norm);
  if(bi&&score>best){best=score;out=item.intent}
 }
 return out;
}
if(typeof document==='undefined'){module.exports={classify,normalize};return}
const story=!!document.getElementById('play');

const marks={idle:'♥',asking:'?',listening:'♥',recommend:'⌖',keep:'✓',swap:'⟳',result:'✦'};
const signal=state=>['thinking','replying'].includes(state)?'<i></i><i></i><i></i>':'<b>'+marks[state]+'</b>';
// Pilot 9: original art by the competition team. Keep all coordinates on the source canvas.
const packed={};
const inkSrc=name=>packed[name]||'./ink/'+name+'.webp';
const layer=(name,css='')=>'<img draggable="false" alt="" aria-hidden="true" class="inkLayer '+css+'" data-layer="'+name+'" src="'+inkSrc(name)+'">';
const wardrobe=[[7],[6],[4],[5],[5,6],[4,5],[],[4,6],[6,7],[4,7],[4,5,6],[5,7]];
function parts(role,number){
 const face=({warm:'01',bright:'02',calm:'03'})[role]||'01';
 const fit=number?wardrobe[(Math.floor((number-1)/3)+(number-1)%3)%wardrobe.length]:[7];
 return ['shared-body',face+'-face',...[5,7,6,4].filter(i=>fit.includes(i)).map(i=>'0'+i+'-item'),face+'-left',face+'-right']
}
function art(id,state='idle',role='warm',number=0){
 const layers=parts(role,number).map(name=>layer(name,name.endsWith('-left')?'tt-fin tt-left':name.endsWith('-right')?'tt-fin tt-right':role==='warm'&&['04-item','06-item'].includes(name)?'inkTilt':'')).join('');
 return '<span aria-hidden="true" class="tt-stage tt-'+id+(['river','story'].includes(id)?' tt-hero':'')+'"><span data-tuntun-original-design="true" data-tuntun-animation-state="'+state+'" class="tt-orbit"><span class="tt-float"><span class="tt-pose">'+layers+'</span></span><span class="tt-signal">'+signal(state)+'</span><span class="tt-glint"></span><span class="tt-glint"></span></span></span>'
}
window.inkCover=()=>['sky','mountains','river','foreground'].map(n=>layer('08-'+n,'inkLandscape')).join('');
window.inkStage=(s,o)=>{
 const people=o?.rounds.at(-1)||[],mode=o?.status||'idle';
 const settled=['paid','refunded'].includes(mode),idle=!o||settled;
 const actor=m=>({id:m.look,name:m.nick,role:m.role});
 const group=o?.side?(o.recipient?[actor(o.recipient)]:[]):o?people:s.people.slice(0,3);
 const safe=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 function player(i,u){
  const picked=!!o?.helper&&o.helper===u.id;
  if(o?.helper&&i!==2&&!picked&&!idle)return '';
  const away=mode==='waiting'&&o?.declined&&o.declined===o.rounds.length&&i!==2;
  const state=idle?(mode==='paid'?'result':'idle'):away?'swap':mode==='disputed'?'thinking':i===2?'asking':picked?'keep':u.reply?.ok?'replying':'listening';
  return '<div class="inkPlayer pos'+i+(away?' leaving':'')+'" style="--lag:'+(i===2?0:(i+1)*120)+'ms"><b>'+safe(u.name)+(u.distance?' · '+u.distance+' m':'')+'</b>'+art('pond',state,u.role,u.id)+'</div>'
 }
 const cast=player(2,o?.sender?actor(o.sender):s.member?.look?actor(s.member):{name:'小舟 · 发起人',role:o?.role||'warm',id:0})+group.map((u,i)=>player([0,1,3][i],u)).join('');
 const caption={idle:'自由巡游',waiting:o?.side?'等同学接单':'排队接单',accepted:'等待确认',meeting:'约定完成',delivered:'等待收货',paid:'已放款',refunded:'已退回',disputed:'客服复核'}[mode];
 const order=o?'<span>'+safe(o.card.item||o.card.task)+'</span><small>'+o.card.amount+' 积分</small>':'<span>江上互助站</span>';
 return '<div class="inkPond '+mode+'" role="group" aria-label="实时协商">'+['water','shadow','seat-1','seat-2','seat-3','seat-4','table'].map(n=>layer('09-'+n)).join('')+'<div class="pondSlip">'+order+'</div>'+cast+'<b class="pondStatus">'+caption+'</b></div>'
};
window.riverArt=art;if(document.getElementById('desk'))return;
let resetMotion;
window.ttMotion=(state,delay=2100)=>{
 clearTimeout(resetMotion);
 for(const el of document.querySelectorAll('.tt-orbit')){
  if(el.closest('.inkPond')||el.dataset.tuntunAnimationState===state)continue;
  el.dataset.tuntunAnimationState=state;
  el.querySelector('.tt-signal').innerHTML=signal(state);
 }
 if(delay)resetMotion=setTimeout(()=>window.ttMotion('idle',0),delay);
};
if(story){
 document.querySelector('.mascot').innerHTML=art('story','asking');
 new MutationObserver(()=>{const t=document.getElementById('narration').textContent;
 window.ttMotion(/⑧|演示结束/.test(t)?'result':/改约|重置/.test(t)?'swap':/⑥|⑦/.test(t)?'keep':/④/.test(t)?'replying':/③/.test(t)?'thinking':'asking')
 }).observe(document.getElementById('narration'),{childList:true,subtree:true});
}
const stamps=new Map();
window.ttStamp=async(ctx,x,y,width,role='warm',number=0)=>{
 const names=parts(role,number);
 const imgs=await Promise.all(names.map(n=>{
  if(!stamps.has(n)){
   const img=new Image();img.src=inkSrc(n);
   stamps.set(n,img.decode().then(()=>img))
  }
  return stamps.get(n)
 }));
 imgs.forEach((img,i)=>{
  ctx.save();ctx.translate(x,y);
  if(role==='warm'&&['04-item','06-item'].includes(names[i])){
   ctx.translate(width*.5,width*.4033);ctx.rotate(Math.PI/30);ctx.translate(-width*.5,-width*.4033)
  }
  ctx.drawImage(img,0,0,width,width);ctx.restore()
 })
};
const css=document.createElement('style');
css.textContent=`
#ask-buoy,#river-chat,#river-chat *{box-sizing:border-box;font:inherit;letter-spacing:normal}
#ask-buoy{display:flex;align-items:center;justify-content:center;gap:4px;position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom));z-index:35;border:2px solid white;border-radius:50px;color:#fff;background:#075957;box-shadow:0 5px 22px #07393d40;padding:0 16px 0 0;min-width:0;width:auto;height:54px;font:bold 15px system-ui;cursor:pointer}
#ask-buoy svg,#river-chat svg{width:59px;height:50px;flex:none}#ask-buoy .river-decor,#river-chat .river-decor{display:none}
#river-chat{border:0;color:#123b40;background:#f5f9f6;border-radius:24px;box-shadow:0 15px 55px #07393d38;position:fixed;inset:auto 18px calc(18px + env(safe-area-inset-bottom)) auto;margin:0;width:min(428px,calc(100vw - 36px));height:min(615px,86dvh);max-height:92dvh;padding:0;font:15px/1.55 system-ui;overflow:hidden}
#river-chat[open]{display:flex;flex-direction:column}#river-chat::backdrop{background:#062c3933}
#river-chat button{min-height:40px;min-width:0;width:auto;cursor:pointer;border:0;background:#dff3ed;color:#095956;padding:8px 13px;border-radius:14px;font-weight:650}
#river-chat .river-head{display:flex;align-items:center;gap:6px;padding:12px;color:white;background:#075957}
#river-chat .river-head b{display:block;font-weight:750;font-size:18px}#river-chat .river-head small{font-size:12px;color:#d5f8ee;display:block}
#river-chat #close-chat{margin-left:auto;color:white;background:#ffffff20;font-size:20px}
#river-chat #talk{flex:1;overflow:auto;overscroll-behavior:contain;padding:16px;min-height:60px}
#river-chat .bubble-text{white-space:pre-wrap;overflow-wrap:anywhere;background:white;border-radius:4px 17px 17px;padding:13px 15px;width:fit-content;max-width:94%;margin-bottom:12px;border:1px solid #e2ebe4}
#river-chat .mine{background:#ffebbf;margin-left:auto;border-radius:17px 4px 17px 17px}
#river-chat .go{display:block;margin-top:10px;background:#08776a;color:white}
#river-chat .suggest{display:flex;gap:6px;flex-wrap:wrap;padding:6px 13px}
#river-chat .suggest button{font-size:13px;min-height:34px;padding:7px 10px}
#river-chat form{display:flex;align-items:center;gap:8px;background:white;padding:12px;border-top:1px solid #e1e8e4;margin:0}
#river-chat form input{font-size:16px;flex:1;min-width:0;width:0;border:1px solid #b9d7ce;padding:12px 10px;border-radius:12px;color:#153b40;background:#fff;margin:0}
#river-chat form button{background:#08776a;color:white}
@media(max-width:540px){#river-chat{right:8px;bottom:calc(8px + env(safe-area-inset-bottom));width:calc(100vw - 16px);max-width:none}#ask-buoy{right:10px;height:47px;padding-right:12px;font-size:14px}#ask-buoy svg{width:48px}body{padding-bottom:82px}}
@media(prefers-reduced-motion:reduce){.river-art *{animation:none!important}}`;
document.head.append(css);
const buoy=document.createElement('button'),dialog=document.createElement('dialog');
buoy.id='ask-buoy';buoy.setAttribute('aria-haspopup','dialog');buoy.innerHTML=art('buoy')+'问豚豚';
dialog.id='river-chat';dialog.setAttribute('aria-label','豚豚小助手');
dialog.innerHTML=`<div class="river-head">${art('talk')}<div><b>豚豚小助手</b><small>仅输入虚构需求 · AI 不替你确认或放款</small></div><button id="close-chat" aria-label="关闭对话">×</button></div><div id="talk" role="log" aria-live="polite"></div><div class="suggest"></div><form><input maxlength="160" placeholder="问玩法，或说说你需要什么" aria-label="问豚豚" autocomplete="off"><button type="submit">发送</button></form>`;
document.body.append(buoy,dialog);
const chat=dialog.querySelector('#talk'),input=dialog.querySelector('input');
function reply(text,label,fn,mine=false){
 window.ttMotion(mine?'thinking':'replying');
 const bubble=document.createElement('div');bubble.className='bubble-text'+(mine?' mine':'');bubble.textContent=text;
 if(fn){
  const b=document.createElement('button');b.type='button';b.className='go';b.textContent=label;
  b.onclick=()=>{if(!story&&(busy||!s))return reply('正在同步，请稍等一下。');dialog.close();fn()};
  bubble.append(b)
 }
 chat.append(bubble);while(chat.children.length>40)chat.firstChild.remove();chat.scrollTop=chat.scrollHeight;
}
function jump(id,selector){
 if(story){if(window.top!==window){parent.document.getElementById('reader')?.close();parent.location.hash=id}else location.href='./#'+id;return}
 location.hash=id;render();requestAnimationFrame(()=>requestAnimationFrame(()=>{const el=selector&&document.querySelector(selector);if(el)el.scrollIntoView({block:'center'});else scrollTo(0,0)}));
}
function storyAction(id){
 if(story){const el=document.getElementById(id);el?.scrollIntoView({block:'center'});if(id==='play'&&!el.disabled)el.click();return}
 const link=document.querySelector('a[href="./diary16.html"]');
 if(link)return link.click();
 if(document.getElementById('reader')){location.hash='16';render();document.querySelector('a[href="./diary16.html"]').click()}else location.href='./diary16.html'
}
let partial='',asking=false;
async function ask(raw){
 const text=raw.trim();if(!text||asking)return;reply(text,null,null,true);
 if(!story&&!s)return reply('互助站还在连接中，请稍等一下再问。');
 let intent=classify(text);
 const v=normalize(text);
 if(/1[3-9]\d{9}|身份证|密码|密钥|宿舍号/.test(v))return reply('请不要填写电话、密码或门牌。试玩只需要虚构物品、公共交接点、时间和积分。');
 let generated=null;
 if(location.protocol!=='file:'){
  asking=true;input.placeholder='豚豚正在想…';dialog.querySelector('form button').disabled=true;
  const typing=document.createElement('small');typing.textContent='正在理解你的需求…';chat.append(typing);chat.scrollTop=chat.scrollHeight;
  try{
   const question={op:'chat',text:(partial?partial+'，':'')+text};
   if(!story){question.id=me()?.id;question.role=draft?.role||me()?.role;generated=await api(question)}
   else{
    const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
    const r=await fetch('./api/action',{method:'POST',headers:{'Content-Type':'application/json','X-Tuntun-Space':token},body:JSON.stringify(question)});
    generated=await r.json();if(!r.ok)throw Error(generated.error)
   }
   if(generated.intent){intent=generated.intent;reply('AI · '+generated.via+' ｜ '+generated.reply)}
   else reply('当前使用本地规则，未获得模型回复。')
  }catch(e){return reply(e.message||'连接失败，请稍后再试。')}
  finally{typing.remove();asking=false;input.placeholder='问玩法，或说说你需要什么';dialog.querySelector('form button').disabled=false}
 }
 if(!generated?.intent&&partial&&/(\d|时间|地点|改成|到|下午|图书馆|三舍)/.test(v)&&!/取消|余额|进度/.test(v))intent='draft';
 if(intent!=='draft')partial='';
 if(!story&&unified()&&/接单大厅|我要接单|我想接单|我要接單|我要幫忙/.test(text))return reply('到接单大厅查看其他账号发布的虚拟任务。接单前可以核对交接点、时间和积分。','去接单',()=>jump('take'));
 if(intent==='chat'&&generated?.reply)return;
 const go=(msg,title,id,sel)=>reply(msg,title,()=>jump(id,sel));
 if(story){
  if(intent==='role')return reply('小屿和小芽都能换性格。选「自拟性格」后，填入口头禅，再看商量过程。','去设定',()=>storyAction('persona-a'));
  if(intent==='share')return reply('生成日记后就能预览和下载图片，不会自动发给别人。','看分享区',()=>storyAction('export-png'));
  if(['demo','start','progress'].includes(intent)){
   const playing=window.__tuntunDemo().playing;
   return reply(playing?'正在自动演示。可暂停后点下一步，随时换回应。':'看两只豚豚如何约时间、改约、记录结果。点开始后可以暂停或接管。',playing?'看进度':'开始或继续',()=>storyAction(playing?'timeline':'play'));
  }
  return go('这里是独立故事，不会动用积分。发单、查积分和查进度要回到互助站。','回互助站',intent==='wallet'?'13':'11');
 }
 const o=me();
 switch(intent){
 case 'start':return reply('先看一段自动演示，或告诉我「帮我带咖啡到图书馆，12:30，5积分」。我会先整理草稿。大厅模式由另一账号接单；单机模式可模拟双方。','看自动演示',()=>storyAction('play'));
 case 'demo':return reply('打开性格日记，点「开始」看八步故事。你可以随时暂停，试试改约或婉拒。','打开演示',()=>storyAction('play'));
 case 'role':return reply('发单时可选温柔、元气或理性。想自己写口头禅？到独立故事的性格选项中选「自拟性格」。','去设定',()=>storyAction('persona-a'));
 case 'draft':{
  let sentence=((partial?partial+'，':'')+translate(text).replace(/(\d)\s+(?=\d)/g,'$1，')).trim().slice(0,160);
  if(!generated?.intent&&!/咖啡|奶茶|饭|快递|包裹|书|伞|热干面|资料|矿泉水|早餐|文件|点|\d/.test(sentence))return go('先填物品、公共交接点、时间和积分。点整理后要核对两项授权，才会发出邀请。','打开发单页','11');
  let fields;
  try{fields=generated||await api({op:'parse',text:sentence})}catch{return reply('暂时无法整理，请稍后再试。')}
  if(fields.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(fields.time))fields.time='';
  if(!Number.isSafeInteger(fields.amount)||fields.amount<1||fields.amount>50)fields.amount=0;
  const missing=[!fields.item&&'物品',!fields.place&&'交接点',!fields.time&&'时间',!fields.amount&&'积分'].filter(Boolean);
  partial=missing.length?sentence:'';
  return reply([fields.item||fields.task,fields.place||'地点待填',fields.time||'时间待填',fields.amount?fields.amount+' 积分':'积分待填'].join(' · ')+(missing.length?'。还缺'+missing.join('、')+'，可以补一句，或去任务卡填写。':'。请核对任务卡，尚未发送。'),'填入任务卡',()=>{
   sentenceText=sentence;draft={...fields,audience:accountReady()?'public':'auto',text:sentence,role:chosenRole||'warm',quick:false};partial='';needsParsing=false;ranked=[];jump('11','#fields')
  })
 }
 case 'progress':return o?go(o.id+' · '+statuses[o.status]+'。'+(nextStep(o)||'本单已结束，可以翻阅日记。'),nextStep(o)?'看这笔订单':'看日记',nextStep(o)?detailRoute(o):'16',nextStep(o)?'.grid>.stack:last-child':'#currentDiary'):go('你还没有发单。先试试用 5 积分请同学带一份午餐。','去发第一单','11');
 case 'wallet':return go('可用 '+s.balance+' 积分，担保中 '+s.held+' 积分。每笔最多 '+s.limits.single+' 积分。虚拟积分不能提现。','看账本','13');
 case 'history':return go('在「我的手账」按物品或单号查找，翻阅后可以照这单再发。账号用户换设备时用原账号和密码登录。','我的手账','16','#searchDiary');
 case 'share':return go('点右上角分享图标，朋友会有自己的试玩空间。分享单篇日记请选择「分享图」，不要转发含完整细节的截图。','看日记','16','#currentDiary');
 case 'safety':return go('试玩时只填虚构资料。交接点和积分需分别授权，不公开手机、宿舍号或课表。可在授权页拉黑同学。','看授权','12');
 case 'matching':return go('先筛选未被拉黑的同学，按距离、时间、意愿和信用邀请前三位。整轮婉拒后可以换一批。','看匹配','15');
 case 'credit':return go('收到并放款后可以双方互评。履约和有效评价影响信用，异常互刷会单独标示。','看信用','14');
 case 'refund':return go('等待接单或尚未约定时可取消。无人接单到期自动退回；约定后未收到，点「有争议」申请复核。','查看当前订单','11','.grid>.stack:last-child');
 case 'consent':return go('涉及积分、见面或收货，要由你亲自核对。我不会替你同意、下单或放款。','去核对','11','.grid>.stack:last-child');
 default:return reply('我主要帮你了解玩法、查进度和填任务卡。可以试试「还剩多少积分」「如何匹配」或「帮我带一杯咖啡」。')
 }
}
for(const title of story?['怎么玩','自拟性格','保存分享图']:['怎么玩','下一步','查积分','帮我带咖啡']){
 const b=document.createElement('button');b.textContent=title;b.onclick=()=>ask(title);dialog.querySelector('.suggest').append(b)
}
dialog.querySelector('form').onsubmit=e=>{e.preventDefault();ask(input.value);input.value=''};
dialog.querySelector('#close-chat').onclick=()=>dialog.close();
input.addEventListener('input',()=>window.ttMotion('listening'));
buoy.onclick=()=>{dialog.showModal();dialog.querySelector('#close-chat').focus();if(!chat.childElementCount)reply(story?'我可以带你看故事、换性格，或找到分享图。':'你好，我是豚豚。想先看怎么玩，还是说说今天需要什么？比如「帮我带咖啡到图书馆，12:30，5积分」。');window.ttMotion('asking')};
})();
