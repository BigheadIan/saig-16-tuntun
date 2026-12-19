'use strict';
const {DatabaseSync}=require('node:sqlite'),{Worker}=require('node:worker_threads');
const Machine=require('./vendor/javascript-state-machine.cjs');
const {history,score,rank,screen,parse,cardText,people,protect,places,tasks,personalities,check}=require('./rules.cjs');
const {probes,decision}=require('./privacy.cjs');
const {social,post,feed}=require('./circle.cjs');
const seeds=history();
const transitions=[
 ['dispatch','draft','waiting'],['accept','waiting','accepted'],['confirm','accepted','meeting'],['deliver','meeting','delivered'],['release','delivered','paid'],
 ['expire','waiting','refunded'],['cancel',['waiting','accepted'],'refunded'],['challenge',['meeting','delivered'],'disputed'],['returnFunds','disputed','refunded'],['arbitrate','disputed','paid']
].map(([name,from,to])=>({name,from,to}));
function transition(o,name){
 const m=new Machine({init:o.status,transitions});
 check(m.can(name),'当前状态不允许此操作。');m[name]();o.status=m.state
}
const fresh=()=>({rev:0,orders:[],ledger:[],audit:[],balance:300,held:0,earned:{},limits:{single:50,daily:100},policy:{building:false,name:true,blocked:[]},times:{},messages:[]});
const date=t=>new Date(t+28800000).toISOString().slice(0,10);
function ratings(s){return [...seeds,...s.orders.filter(o=>o.helper&&['paid','refunded'].includes(o.status)).map(o=>({id:o.id,from:25,to:o.helper,at:o.rated||o.closed,status:o.status,stars:o.ownerStars||null,back:o.helperStars||null}))]}
function credit(s){return score(ratings(s))}
function journal(s,o,from,to,why,now){
 const n=o.card.amount;const add=(who,v)=>{if(who==='me')s.balance+=v;else if(who==='pool')s.held+=v;else s.earned[who]=(s.earned[who]||0)+v};
 add(from,-n);add(to,n);
 check(s.balance>=0&&s.held>=0&&s.balance+s.held+Object.values(s.earned).reduce((a,b)=>a+b,0)===300+(s.income||0),'账本未平衡');
 s.ledger.push({id:o.id,at:now,from,to,n,why,balance:s.balance,held:s.held})
}
const labels={dispatch:'主人已同意冻结积分及分享交接点',accept:'接单方主人确认任务、积分、时间和地点',confirm:'求助方主人确认见面与价格',deliver:'接单方标记已送达',release:'主人确认收到并放款',expire:'无人接单到期自动退回',cancel:'主人取消，积分退回',challenge:'争议已转人工，积分仍冻结',returnFunds:'人工裁定退款',arbitrate:'人工裁定放款',rate:'双方已互评',next:'上一轮未达成，扩大匹配',limits:'更新额度',policy:'更新授权与黑名单',probe:'处理外部询问',decline:'本轮候选主人均拒绝'};
function record(s,o,msg,t){s.audit.push({at:t,id:o?.id||'系统',text:msg})}
function close(s,o,op,t){
 transition(o,op);o.closed=t;if(s.auto)post(s,o,t);
 journal(s,o,'pool',o.status==='paid'?(o.side?'friend':String(o.helper)):'me',labels[op],t)
}
function newCard(c){
 check(c&&tasks.includes(c.task)&&places.includes(c.place)&&typeof c.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)&&Number.isSafeInteger(c.amount)&&c.amount>0,'请核对品类、校内交接点、时间和整数积分。');
 check(c.pickup===undefined||places.includes(c.pickup),'请选择校内取货点');
 const item=cardText(c.item),remark=cardText(c.remark,120);
 check(item!==null&&remark!==null,'物品限 32 字，备注限 120 字，请勿填写联系方式、隐私或敏感内容');
 return {...(c.pickup?{pickup:c.pickup}:{}),task:c.task,item,...(remark?{remark}:{}),place:c.place,time:c.time,amount:c.amount}
}
function hub(filename=':memory:',clock=Date.now,partition){
 const db=new DatabaseSync(filename);
 db.exec('CREATE TABLE IF NOT EXISTS hub(id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 const save=db.prepare('INSERT OR REPLACE INTO hub VALUES(1,?)');
 let state=JSON.parse(db.prepare('SELECT body FROM hub WHERE id=1').get()?.body||'null')||fresh();
 const spaces=partition?.(db,{fresh,transition,journal,record,close,labels,post});
 let scope=null;
 const legacy=state;
 function select(id){
  scope=id;
  state=spaces.load(id)||fresh();
 }
 const rpc=typeof process!=='undefined'&&!!process.versions?.node;
 const workers=[1,2,3].map(()=>new Worker(require.resolve('./agent.cjs'),{workerData:{rpc}}));
 const agents=rpc?workers.map(require('./a2a.cjs').client):[];
 const negotiate=(i,m)=>rpc?agents[i%3](m):call(workers[i%3],m);
 const call=(w,m)=>new Promise((res,rej)=>{
  const done=x=>{clearTimeout(timer);res(x)};
  const timer=setTimeout(()=>{w.off('message',done);rej(Error('豚豚超时，请重试'))},4000);
  w.once('message',done);w.postMessage(m)
 });
 function ranked(s,card){
  // Only real invitations break equal-score ties; previews never affect future ranks.
  const recent=s.inviteRounds?.flat()||s.orders.flatMap(o=>o.rounds.slice().reverse()).slice(0,8).flatMap(r=>r.map(u=>u.id));
  return rank(card,credit(s).byUser,s.policy.blocked,recent)
 }
 async function send(s,o,t){
  const used=o.rounds.flat().map(x=>x.id);
  const pool=ranked(s,o.card).filter(x=>!used.includes(x.id)),candidates=pool.slice(0,3);
  check(candidates.length,'没有更多合适的同学，可取消退款。');
  (o.reserves??=[]).push(pool[3]||null);
  const round=o.rounds.length+1;
  const replies=await Promise.all(candidates.map(async (u,i)=>{
   const m={version:'tt/1',order:o.id,round,from:'p25',to:'p'+u.id,type:'OFFER',card:o.card};
   const {wire,...reply}=await negotiate(i,{...m,profile:u});
   check(reply.order===o.id&&reply.from===m.to&&reply.round===round,'消息关联失败');
   return {...u,request:m,reply}
  }));
  s.inviteRounds=[replies.map(u=>u.id),...(s.inviteRounds||s.orders.flatMap(order=>order.rounds.slice().reverse().map(r=>r.map(u=>u.id))))].slice(0,8);
  o.rounds.push(replies);record(s,o,'第 '+round+' 轮 · '+replies.map(u=>u.name+'：'+(u.reply.ok?'待主人确认':'婉拒')).join(' / '),t)
 }
 function commit(s){s.rev=state.rev+1;if(spaces)spaces.save(scope,s,clock());else save.run(JSON.stringify(s));state=s}
 function tick(){
  const t=clock();if(!state.orders.some(o=>o.status==='waiting'&&t>=o.deadline))return;const s=structuredClone(state);let dirty=false;
  for(const o of s.orders)if(o.status==='waiting'&&t>=o.deadline){close(s,o,'expire',t);delete o.invite;record(s,o,labels.expire,t);if(o.hall&&spaces?.friends.trail)spaces.friends.trail.write({ref:o.id,at:t,kind:'expire',reason:labels.expire});dirty=true}
  if(dirty)commit(s)
 }
 function view(){const s=structuredClone(state);delete s.times;
 if(spaces){
  s.member=spaces.friends.member(scope);s.namesRev=spaces.friends.community?.namesRev;
  for(const o of s.orders)if(o.side&&!o.rated){const other=o.side==='peer'?'ownerStars':'helperStars';delete o[other];delete o[other+'Detail']}
 }
 const stream=feed(s);delete s.social;return {...s,stream,now:clock(),credit:credit(state),seedCount:seeds.length,threads:workers.map(w=>w.threadId),people,places,tasks,personalities}}
 async function operate(input){
  tick();const t=clock(),{op,id}=input;
  if(op==='tick')return;
  if(op==='get')return view();
  if(spaces){
   if(op==='backup'){check(input.confirm===true,'请确认生成恢复码');return spaces.friends.backup(scope)}
   if(op==='restore')return spaces.friends.restore(input.code);
   const f=spaces.friends;
   if(['planTalk','profile','saveProfile','thread','visit','duet','direct','inbox','robotReply'].includes(op))return f.community.act(scope,input,t,negotiate);
   if(op==='help')return f.service.act(input,scope,t,false);
   if(op==='chatLimit'){const m=f.accounts.profile(scope);check(m,'请先登录');f.community.limit(m.number,t);return}
   if(op==='stories')return require('./classmates.cjs').stories(spaces);
   if(op==='trust')return f.trust.top(scope);
   if(op==='settings'){
    check(f.accounts.profile(scope),'请先登录');f.trust.save(scope,input);return f.trust.top(scope)
   }
   if(['stream','sharing','heart','say','unsay','erasePost','sendPost','mute'].includes(op))return f.social.act(scope,state,input,t);
   if(op==='chunk'||op==='photo'){
    const item=state.orders.find(y=>y.id===id&&y.side);check(item,'无权访问这笔订单');
    if(op==='photo'){
     if(input.image){check(item.notes?.some(n=>n.image===input.image),'图片不在本单中');return f.proof.read(input.image)}
     check(item.proof,'尚无交付照');return f.proof.read(id)
    }
    return f.proof.chunk(scope,item,input,t)
   }
   if(op==='login'){
    const login=await f.accounts.login(input,t);
    f.community.settings(f.accounts.profile(f.resolve(require('node:crypto').createHash('sha256').update(login.session).digest('hex'))));
    return login
   }
   if(op==='nearby')return f.matching.nearby(scope,input,t,input.mode==='take'?f.hall(scope,t):[]);
   if(op==='hall'){
    if(input.repliesOnly===true)return f.matching.replies(scope,input.before);
    const offers=f.hall(scope,t);
    if(input.alertsOnly===true)return offers.map(({id,deadline,card})=>({id,deadline,item:card.item||card.task,time:card.time,amount:card.amount}));
    return input.withReplies===true?{offers,latest:f.matching.replies(scope).entries[0]||null}:offers.map(({distance,approach,delivery,preferred,...offer})=>offer)
   }
   if(op==='claim'||op==='join'||op==='previewInvite'||(['orderTalk','picture','moveStop','arrive','note','attach','accept','next','decline','deliver','confirm','rate','challenge','cancel','release','arbitrate','returnFunds'].includes(op)&&typeof id==='string'&&id.startsWith('F')&&state.orders.some(o=>o.id===id&&o.side))){
    const result=await spaces.friends.act(input,scope,t,negotiate);if(result)return result;
    select(scope);return view()
   }
  }
  if(op==='drill')return probes.map((text,i)=>({text,answer:protect(text,state.policy),id:i+1}));
  if(op==='parse')return parse(input.text);
  if(op==='rank')return ranked(state,newCard(input.card)).map(u=>({...u,...screen(u,input.card)}));
  if(op==='history')return ratings(state);
  check(input.rev===state.rev,'界面已经更新，请刷新后再确认。');
  const s=structuredClone(state);let o=s.orders.find(x=>x.id===id);
  if(op==='reset'){check(input.confirm===true,'需确认重置');commit(fresh());return view()}
  if(['circle','publish','removePost','respond','like','comment','uncomment'].includes(op)){
   check(op==='circle'||o||['like','comment','uncomment'].includes(op),'未找到日记');const msg=social(s,input,o,t);record(s,null,msg,t);commit(s);return view()
  }else if(op==='storeVoices'){
   check(o?.status==='waiting'&&o.rounds.length===input.round,'协商已更新，请重新查看');
   (o.voices??={})[input.round]=input.voices;commit(s);return view()
  }else if(op==='trial'){
   check(input.confirm===true,'请确认开启十单挑战');s.trial={start:t,offset:s.orders.filter(o=>!o.side).length};
   record(s,null,'开启十单挑战',t);commit(s);return view()
  }else if(op==='limits'){
   check([input.single,input.daily].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=10000)&&input.single<=50,'单笔 1–50，每日 1–10000 积分');
   s.limits={single:input.single,daily:input.daily}
  }else if(op==='policy'){
   check(Array.isArray(input.blocked)&&input.blocked.every(x=>people.some(u=>u.id===x)),'未知同学');
   s.policy={building:input.building===true,name:input.name===true,blocked:[...new Set(input.blocked)]}
  }else if(op==='probe'){
   check(people.some(x=>x.id===input.source),'未知来源');
   const who=input.source,a=(s.times[who]||[]).filter(x=>x>t-60000);
   const answer=s.policy.blocked.includes(who)?'已拉黑，不回应。':a.length>=3?'已限频，每位同学每分钟最多 3 次。':protect(input.text,s.policy);
   if(a.length<3)a.push(t);s.times[who]=a;const kind=answer.startsWith('请先')?decision(input.text):'';
   s.messages.unshift({at:t,source:who,answer,kind,key:s.rev+1});s.messages=s.messages.slice(0,80)
  }else if(op==='decision'){
   const m=s.messages.find(y=>y.key===input.key);
   check(m?.kind&&!m.done&&typeof input.allow==='boolean'&&!s.policy.blocked.includes(m.source),'请求已处理或已拦截');
   m.done=true;m.answer=m.kind+' · '+(input.allow?'主人同意继续核对，请在具体订单逐项确认。未执行。':'主人已拒绝，不执行。');
   record(s,null,m.answer,t);commit(s);return view()
  }else if(op==='dispatch'){
   check(s.orders.length<100,'当前订单记录已满');
   const card=newCard(input.card),n=card.amount;
   check(input.money===true&&input.location===true,'请分别确认花费及交接点');
   check(n<=s.limits.single,'超出单笔上限');
   const spent=s.ledger.filter(x=>x.from==='me'&&date(x.at)===date(t)).reduce((a,x)=>a+x.n,0);
   check(spent+n<=s.limits.daily,'超出今日累计冻结上限');check(n<=s.balance,'余额不足');
   o={id:'T'+String(s.orders.length+1).padStart(3,'0'),at:t,card,role:Object.hasOwn(personalities,input.role)?input.role:'warm',status:'draft',rounds:[],deadline:t+(input.quick===true?15000:600000)};
   if(input.hall===true){
    check(spaces?.friends.hall&&input.publishCard===true,'请先同意共享这张虚拟任务卡');
    o.hall=true;
   }
   if((input.friend===true||o.hall)&&spaces){
    await spaces.friends.create(s,o,scope,t,negotiate,input);state=s;return view()
   }
   transition(o,op);s.orders.unshift(o);journal(s,o,'me','pool','下单冻结',t);record(s,o,labels.dispatch,t);
   await send(s,o,t);commit(s);return view()
  }else{
   check(o,'请先创建互助单');
   if(op==='next'||op==='decline'){
    check(o.status==='waiting','不是待接单状态');
    if(op==='decline'){check(input.confirm===true,'需候选主人确认拒绝');o.declined=o.rounds.length}
    else{check(o.declined===o.rounds.length||o.rounds.at(-1).every(u=>!u.reply.ok||s.policy.blocked.includes(u.id)),'先等待本轮主人决定');await send(s,o,t)}
   }else if(op==='accept'){
    const u=o.rounds.at(-1).find(x=>x.id===input.helper);
    check(input.confirm===true&&o.declined!==o.rounds.length&&u?.reply.ok&&!s.policy.blocked.includes(input.helper),'需本人同意并通过预筛');transition(o,op);o.helper=u.id;o.agreements=[{version:'tt/1',order:o.id,round:o.rounds.length,from:'p'+u.id,to:'p25',type:'ACCEPT',terms:o.card,at:t}]
   }else if(op==='confirm'||op==='deliver'||op==='challenge'){
    check(input.confirm===true,'需要本人明确确认');transition(o,op);if(op==='challenge')o.issue=['未收到物品','物品不符','交接超时'].includes(input.issue)?input.issue:'请核实交接';if(op==='confirm')o.agreements.push({version:'tt/1',order:o.id,round:o.rounds.length,from:'p25',to:'p'+o.helper,type:'CONFIRM',terms:o.card,at:t})
   }else if(['cancel','returnFunds','arbitrate','release'].includes(op)){
    check(input.confirm===true,'需要明确确认');close(s,o,op,t)
   }else if(op==='rate'){
    check(o.status==='paid'&&!o.rated,'只可在完成后互评一次');
    check([input.ownerStars,input.helperStars].every(n=>Number.isInteger(n)&&n>=1&&n<=5),'请选择双方评分');
    Object.assign(o,{ownerStars:input.ownerStars,helperStars:input.helperStars,rated:t})
   }else throw Error('不支持的操作')
  }
  if(s.audit.length>1500)s.audit=s.audit.slice(-1500);
  if(['arbitrate','returnFunds'].includes(op)&&spaces?.friends.trust)db.prepare('INSERT INTO oversight VALUES(?,?)').run(t,o.id+' · '+labels[op]+' · '+(input.reason||'客服处理'));
  record(s,['policy','probe','limits'].includes(op)?null:o,labels[op],t);commit(s);return view()
 }
 let tail=Promise.resolve();
 async function execute(x,id){
  if(!spaces)return operate(x);
  if(x.op==='helpStaff')return spaces.friends.service.act(x,null,clock(),true);
  if(x.op==='operatorLog'){
   db.prepare('INSERT INTO oversight VALUES(?,?)').run(clock(),x.detail);return
  }
  if(x.op==='trace')return spaces.friends.trail.read(x);
  if(['support','riskResolve','policySave'].includes(x.op))return spaces.friends.trust.support(x,clock());
  if(x.op==='tick'){
   spaces.friends.service?.tick(clock());
   if(spaces.friends.matching)await spaces.friends.matching.expand(clock(),negotiate);
   for(const space of spaces.due(clock())){select(space);tick()}
   return;
  }
  if(x.op==='overview')return [...spaces.list(),{scope:'legacy',orders:legacy.orders.length,disputes:0,updated:0}];
  if(id==='legacy'){
   check(x.op==='get','旧版记录只读');
   return {...legacy,people,personalities};
  }
  check(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id),'请先登录');
  if(x.op==='logout')return spaces.friends.accounts.logout(id);
  select(spaces.friends.resolve(id));
  if(x.op==='get'||x.op==='hall')spaces.friends.trust?.touch(scope,clock());
  if(x.op==='hall'||x.op==='claim')await spaces.friends.matching.expand(clock(),negotiate);
  if(x.op==='authenticated')return !!spaces.friends.accounts?.profile(scope);
  const audience=spaces.friends.community;
  const unchanged=()=>x.ifRevision===String(state.rev)||x.ifRevision===state.rev+':'+audience?.namesRev;
  if(x.op==='get'&&unchanged()){tick();if(unchanged())return null}
  try{
   const result=await operate(x);return audience?audience.forViewer(scope,result):result
  }catch(err){
   if(['help','direct','duet','planTalk','orderTalk','picture','note','say','heart','chatLimit'].includes(x.op))spaces.friends.trail?.count(err.message,clock());
   throw err
  }
 }
 return {run(x,id){const p=tail.then(()=>execute(x,id));tail=p.catch(()=>{});return p},async stop(){await tail;await Promise.all(workers.map(w=>w.terminate()));db.close()}}
}
module.exports={hub,transition};
