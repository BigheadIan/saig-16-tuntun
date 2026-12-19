'use strict';
const {randomBytes,createHash}=require('node:crypto');
const {check}=require('./rules.cjs'),campus=require('./campus.cjs');
const hex=n=>randomBytes(n).toString('hex');
const hash=t=>createHash('sha256').update(t).digest('hex');
function friends(db,store,{fresh,transition,journal,record,close,labels,post}){
 db.exec(`CREATE TABLE IF NOT EXISTS invites(id TEXT PRIMARY KEY,owner TEXT NOT NULL,peer TEXT,ticket TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS hall(id TEXT PRIMARY KEY,deadline INTEGER NOT NULL,card TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS recoveries(scope TEXT PRIMARY KEY,digest TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS devices(digest TEXT PRIMARY KEY,scope TEXT NOT NULL);`);
 const accounts=require('./accounts.cjs').accounts(db,store,{fresh});
 const trust=require('./trust.cjs').trust(db,store);
 const trail=require('./trace.cjs').trace(db,trust);
 const community=require('./community.cjs').community(db,accounts,store);
 const service=require('./helpdesk.cjs').helpdesk(db,accounts,community);
 const matching=require('./matching.cjs').matching(db,store,trust,record,community);
 const proof=require('./evidence.cjs').evidence(db);
 const social=require('./network.cjs').network(db,accounts,community,store);
 const query=(sql,...args)=>db.prepare(sql).get(...args);
 const run=(sql,...args)=>db.prepare(sql).run(...args);
 function atomic(fn){
  db.exec('BEGIN IMMEDIATE');
  try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}
 }
 function member(scope){
  return {...accounts.profile(scope),number:hash('member:'+scope).slice(0,10).toUpperCase(),secured:!!query('SELECT 1 FROM recoveries WHERE scope=?',scope)};
 }
 function backup(scope){
  const code=hex(16);
  run('INSERT OR REPLACE INTO recoveries VALUES(?,?)',scope,hash(code));
  return {code};
 }
 function restore(input){
  const code=String(input||'').toLowerCase().replace(/[\s-]/g,'');
  const target=/^[a-f0-9]{32}$/.test(code)&&query('SELECT scope FROM recoveries WHERE digest=?',hash(code));
  check(target,'恢复码无效或已更新');
  const session=hex(32);
  run('INSERT INTO devices VALUES(?,?)',hash(session),target.scope);
  return {session,number:member(target.scope).number};
 }
 function hall(scope,t){
  const me=accounts.profile(scope),prefs=trust.prefs(scope);check(me,'请先登录');
  run('DELETE FROM hall WHERE deadline<=?',t);
  return db.prepare(`SELECT h.id,h.card,h.deadline,i.owner FROM hall h
   JOIN invites i ON h.id=i.id WHERE i.owner<>? AND i.peer IS NULL
   ORDER BY h.deadline DESC LIMIT 100`).all(scope)
   .map(r=>({...r,card:JSON.parse(r.card)})).filter(r=>matching.allowed(r.id,scope,me.number,r.card.time))
   .map(r=>{
    const sender=accounts.profile(r.owner),{distance,approach,delivery}=campus.journey(prefs.location,r.card);
    return {id:r.id,card:r.card,deadline:r.deadline,distance,approach,delivery,preferred:campus.fit(prefs,r.card).preferred,sender:{...sender,info:community.extras(sender)}}
   }).sort((a,b)=>Number(b.preferred)-Number(a.preferred)||a.distance-b.distance||a.deadline-b.deadline)
 }
 async function create(s,o,scope,t,negotiate,input){
  if(o.hall){
   o.sender=accounts.profile(scope);check(o.sender,'请先登录');if(input?.show)community.change(o.sender,{show:input.show})
  }
  const ticket=hex(20);
  o.id='F'+hex(6).toUpperCase();o.side='owner';if(!o.hall){o.invite=ticket;o.deadline=t+600000}
  const plan=o.hall?await matching.start(scope,o,t,negotiate):null;
  transition(o,'dispatch');s.orders.unshift(o);journal(s,o,'me','pool','邀请好友，冻结积分',t);
  record(s,o,o.hall?'已发出求助 · 首轮匹配 '+plan.visible.length+' 位同学':'发出专属邀请，等待朋友接单',t);s.rev++;
  atomic(()=>{
   run('INSERT INTO invites VALUES(?,?,NULL,?)',o.id,scope,o.hall?null:hash(ticket));
   if(plan)matching.save(o,plan);
   if(o.hall)run('INSERT INTO hall VALUES(?,?,?)',o.id,o.deadline,JSON.stringify(o.card));
   store.save(scope,s,t);
  })
 }
 async function act(x,scope,t,negotiate){
  const claim=x.op==='claim';
  const invite=claim||['previewInvite','join'].includes(x.op);
  const row=invite&&!claim?query('SELECT * FROM invites WHERE ticket=?',hash(String(x.ticket))):query('SELECT * FROM invites WHERE id=?',x.id);
  check(row&& (invite||row.owner===scope||row.peer===scope),'邀请已失效或已被领取');
  const owner=store.load(row.owner),o=owner.orders.find(y=>y.id===row.id);
  if(invite){
   if(claim){
    const who=accounts.profile(scope);
    check(who&&o.hall&&query('SELECT 1 FROM hall WHERE id=?',o.id),'任务已被接走或已结束');
    check(matching.allowed(o.id,scope,who.number,o.card.time),'本轮尚未匹配到你');o.recipient=who;
   }
   check(o.status==='waiting'&&o.deadline>t&&!row.peer,'邀请已结束，未扣除你的积分');
   check(scope!==row.owner,'不能接自己的求助，请换一笔任务');
   if(x.op==='previewInvite')return {id:o.id,card:o.card,deadline:o.deadline};
  }
  check(x.confirm===true,'请先确认操作');
  const peerKey=invite?scope:row.peer;
  const peer=peerKey?(store.load(peerKey)||fresh()):null;
  const own=scope===row.owner;
  const rev=(own?owner:peer).rev;
  // Two open rating sheets write independent slots on a settled order.
  const pairedRating=x.op==='rate'&&o.status==='paid'&&x.rev===rev-1&&
   o[own?'helperStars':'ownerStars']&&!o[own?'ownerStars':'helperStars'];
  check(x.rev===rev||pairedRating,'状态已更新，请刷新再操作');
  const op=claim?'join':x.op;
  let events=[],message=labels[op],binary,photoId=o.id,newLocation;
  if(op==='join'){
   check(peer.orders.length<100,'订单记录已满');
   transition(o,'accept');o.peerJoined=true;delete o.invite;message=o.recipient?o.recipient.nick+' 已接单，等待求助人确认约定':'对方已接单，等待求助人确认约定';
  }else if(['moveStop','arrive','attach','note','orderTalk','picture'].includes(op)){
   check(peer&&['meeting','delivered','disputed'].includes(o.status),'请先确认交接约定');
   const who=own?'求助人':'接单人';
   if(o.sender&&o.recipient)check(!community.blocked(o.sender.number,o.recipient.number),'已停止交流，如需帮助请申请客服介入');
   if(op==='moveStop'){
    check(o.hall&&!own&&o.status==='meeting'&&o.card.pickup&&!o.arrivals?.peer,'仅接单人可在交接中更新行程');
    check(x.shareStop===true,'请先确认分享本次位置');
    const pickup=!o.trip;
    check(x.stop===(pickup?'pickup':'dropoff'),'请按顺序更新行程');
    newLocation=pickup?o.card.pickup:o.card.place;
    o.trip={...o.trip,stop:x.stop,place:newLocation,at:t};
    if(pickup)o.trip.pickupAt=t;
    else{ o.arrivals??={};o.arrivals.peer=t }
    message=(pickup?'接单人前往取货点 · ':'接单人抵达送货点 · ')+newLocation
   }else if(op==='orderTalk'){
    check(o.hall,'当前无法发起互聊');o.notes??=[];check(o.notes.length<=38,'本单聊天已满');
    const lines=await community.exchange(own?o.sender:o.recipient,own?o.recipient:o.sender,t,negotiate,o);
    events=lines.events;
    for(const {source,...line} of lines)o.notes.push({...line,at:t,side:source===o.sender.number?'owner':'peer'});
    message='双方豚豚已核对交接进度'
   }else if(op==='picture'){
    o.notes??=[];check(o.notes.length<40,'本单聊天已满');community.limit(accounts.profile(scope).number,t);
    binary=proof.finish(scope,o,x.key,t,true);photoId=o.id+'-'+hex(8);
    o.notes.push({at:t,side:own?'owner':'peer',image:photoId});message=who+'上传了聊天图片'
   }else if(op==='arrive'){
    check(own||!o.trip,'请使用抵达送货点更新行程');
    const field=own?'owner':'peer';o.arrivals??={};check(!o.arrivals[field],'已回报到场');
    o.arrivals[field]=t;message=who+'本人回报已到场'
   }else if(op==='attach'){
    check(!own,'仅接单人可提交交付照');binary=proof.finish(scope,o,x.key,t);o.proof=t;message='接单人已提交交付照'
   }else{
    o.notes??=[];check(o.notes.length<40,'留言已满');
    const text=require('./network.cjs').words(x.text);if(o.hall)community.limit(accounts.profile(scope).number,t);
    o.notes.push({at:t,side:own?'owner':'peer',text});message=who+'留言：'+text
   }
  }else if(op==='rate'){
   const field=own?'ownerStars':'helperStars';
   const values=x.dimensions===undefined?[x.stars,x.stars,x.stars]:x.dimensions;
   check(o.status==='paid'&&!o[field]&&Array.isArray(values)&&values.length===3&&values.every(n=>Number.isInteger(n)&&n>=1&&n<=5),'请为每项选择一至五星，每人只可评价一次');
   o[field+'Detail']=values;o[field]=(values[0]*4+values[1]*3+values[2]*3)/10;message=own?'发起人已评价':'接单人已评价';
   if(o.ownerStars&&o.helperStars){o.rated=t;message='双方已互评'}
  }else if(op==='challenge'||op==='confirm'||op==='deliver'){
   if(op==='deliver'){
    check(o.trip?.stop!=='pickup','请先回报抵达送货点');
    check(o.proof,'请先拍摄并上传本单交付照，再确认送达')
   }
   check(op==='challenge'||(op==='confirm'?own:!own),'请由另一方操作');
   transition(o,op);
   if(op==='challenge')o.issue=['未收到物品','物品不符','交接超时'].includes(x.issue)?x.issue:'请核实交接';
  }else if(['cancel','release','arbitrate','returnFunds'].includes(op)){
   check(own,'只有发起人可以取消或确认收货');
   close(owner,o,op,t);delete o.invite;
   if(peer?.auto)post(peer,o,t);
   if(o.status==='paid'){
    const n=o.card.amount;
    peer.balance+=n;peer.income=(peer.income||0)+n;
    peer.ledger.push({at:t,id:o.id,from:'friend',to:'me',n,why:'好友互助收入',held:peer.held,balance:peer.balance});
   }
  }else throw Error('好友单不支持该操作');
  record(owner,o,message,t);owner.rev++;
  if(peer){
   const copy={...o,side:'peer'};
   const index=peer.orders.findIndex(y=>y.id===row.id);
   if(index===-1)peer.orders.unshift(copy);else peer.orders[index]=copy;
   record(peer,copy,message,t);peer.rev++;
  }
  atomic(()=>{
   if(newLocation)run("INSERT INTO campus_settings VALUES(?,?,'[]') ON CONFLICT(scope) DO UPDATE SET location=excluded.location",scope,newLocation);
   if(['returnFunds','arbitrate'].includes(op))run('INSERT INTO oversight VALUES(?,?)',t,o.id+' · '+labels[op]+' · '+(x.reason||'客服处理'));
   for(const e of events)trail.write(e);
   if(o.hall&&['join','confirm','deliver','release','cancel','challenge','returnFunds','arbitrate','moveStop'].includes(op)){
    trail.write({ref:o.id,at:t,kind:op,reason:op==='join'?labels.accept:message,round:op==='join'?Math.max(1,o.routes.length):null,
     from:trail.actor(own?o.sender:o.recipient),to:trail.actor(own?o.recipient:o.sender)})
   }
   if(binary)proof.save(photoId,binary,t);
   if(o.hall&&['release','arbitrate','returnFunds','rate'].includes(op))trust.capture(o,t);
   if(o.hall&&['release','arbitrate'].includes(op)){social.automatic(row.owner,o,t);social.automatic(peerKey,o,t)}
   if(o.hall)run('DELETE FROM hall WHERE id=?',o.id);
   if(invite)run('UPDATE invites SET peer=?,ticket=NULL WHERE id=?',scope,row.id);
   if(o.status==='refunded')run('UPDATE invites SET ticket=NULL WHERE id=?',row.id);
   store.save(row.owner,owner,t);
   if(peer)store.save(peerKey,peer,t);
  });
  return null
 }
 return {service,trail,community,trust,proof,social,matching,accounts,hall,member,backup,restore,create,act,resolve:id=>query('SELECT scope FROM devices WHERE digest=?',id)?.scope||id};
}
module.exports={friends};
