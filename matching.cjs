'use strict';
const {people,tasks,places,check}=require('./rules.cjs'),campus=require('./campus.cjs');
// Eligibility is enforced both when listing and when claiming, never by a hidden button alone.
function matching(db,store,trust,record,community){
 db.exec('CREATE TABLE IF NOT EXISTS routing(id TEXT PRIMARY KEY,plan TEXT,next INTEGER)');
 db.exec(`CREATE TABLE IF NOT EXISTS auto_replies(
   number TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(number,id));
   CREATE INDEX IF NOT EXISTS auto_replies_owner ON auto_replies(number)`);
 const declined=db.prepare('SELECT 1 FROM auto_replies WHERE number=? AND id=?');
 const log=db.prepare('INSERT INTO auto_replies VALUES(?,?,?,?)');
 function replies(scope,before){
  const me=store.friends.accounts.profile(scope);check(me,'请先登录');
  const cursor=Number.isSafeInteger(before)&&before>0?before:Number.MAX_SAFE_INTEGER;
  const rows=db.prepare('SELECT rowid AS seq,id,at,body FROM auto_replies WHERE number=? AND rowid<? ORDER BY rowid DESC LIMIT 21').all(me.number,cursor);
  return {entries:rows.slice(0,20).map(({body,...r})=>({...r,...JSON.parse(body)})),more:rows.length>20}
 }
 function save(o,plan){
  for(const {number,at,...body} of plan.pending)log.run(number,o.id,at,JSON.stringify(body));
  for(const event of plan.events)store.friends.trail.write(event);
  delete plan.pending;delete plan.events;
  write.run(o.id,JSON.stringify(plan),o.nextAt)
 }
 const lookup=db.prepare('SELECT plan FROM routing WHERE id=?');
 const active=db.prepare('SELECT h.id,i.owner,r.plan FROM routing r JOIN hall h ON h.id=r.id JOIN invites i ON i.id=r.id WHERE r.next<=? AND h.deadline>?');
 const write=db.prepare('INSERT OR REPLACE INTO routing VALUES(?,?,?)');
 function roster(scope,c,t){
  const owner=store.friends.accounts.profile(scope);
  return trust.roster().filter(m=>m.scope!==scope&&!community.blocked(owner.number,m.number)&&m.open&&t-m.seen<120000)
   .map(m=>{
    const {distance}=campus.journey(m.location,c);
    const factors={walk:+Math.max(0,30-distance/25).toFixed(1),intent:campus.fit(m,c).points,credit:+(m.score*.2).toFixed(1),online:t-m.seen<45000?28:8,free:trust.busy(m.number,c.time)?0:2};
    const points=Object.values(factors).reduce((a,b)=>a+b,0);
    return {factors,number:m.number,role:m.role,nick:m.nick,look:m.look,points:+points.toFixed(1),distance}
   }).sort((a,b)=>b.points-a.points||a.number.localeCompare(b.number))
 }
 function nearby(scope,x,t,offers){
  const me=store.friends.accounts.profile(scope);check(me,'请先登录');
  const p=trust.prefs(scope),take=x.mode==='take';
  const origin=!take&&places.includes(x.place)?x.place:p.location;
  const wanted=take?p.likes:tasks.includes(x.task)?[x.task]:p.requests;
  const pool=[];
  function add(m,place,tags,priority=1,area=place){
   if(community.blocked(me.number,m.number)||!campus.overlap(wanted,tags))return;
   if(take&&p.areas.length&&!p.areas.includes(area))return;
   pool.push({number:m.number,role:m.role,look:m.look,place,metres:campus.distance(origin,place),priority})
  }
  if(take){
   for(const o of offers)add(o.sender,o.card.pickup||o.card.place,[o.card.task],0,o.card.place)
  }else{
   for(const m of trust.roster()){
    if(!m.open||m.number===me.number||t-m.seen>=120000||!community.settings(m).showOnMap||m.areas.length&&!m.areas.includes(places.includes(x.destination)?x.destination:origin))continue;
    add(m,m.location,m.likes,0)
   }
  }
  // The existing campus classmates populate the map only; they never create or claim real requests.
  for(const [i,m] of people.entries()){
   const point=campus.sampleLocation(i);
   const tags=[0,2,4,6].map(delta=>tasks[(i+delta+(take?1:0))%tasks.length]);
   add({number:'V'+m.id,look:m.id,role:m.role},point,tags)
  }
  const used=new Set(),markers=[];
  for(const m of pool.sort((a,b)=>a.metres-b.metres||a.priority-b.priority)){
   if(used.has(m.number))continue;
   used.add(m.number);markers.push({look:m.look,role:m.role,place:m.place,metres:m.metres});
   if(markers.length===10)break
  }
  return {...campus.layout(origin),origin,location:p.location,wanted,markers}
 }
 async function ask(o,plan,users,negotiate,t){
  let remaining=3;
  const {remark,...terms}=o.card; // Notes are for people, not the A2A negotiation log.
  const from=store.friends.trail.actor(o.sender);
  plan.pending=[];plan.events=[];
  if(!o.routes.length)plan.events.push({ref:o.id,at:t,kind:'dispatch',from,reason:(o.card.item||o.card.task)+' · '+o.card.place+' · '+o.card.time+' · '+o.card.amount+' 积分'});
  if(!users.length)plan.events.push({ref:o.id,at:t,kind:'empty',reason:plan.step===3?'已开放大厅，不再主动推送':'没有新增可询问的同学，等待下一轮'});
  // Replace a declined invitation without waiting for the next expansion round.
  let offset=0;
  do{
   const batch=[],round=o.routes.length+1;
   const wave=users.slice(offset,offset+remaining);
   const results=await Promise.all(wave.map(async(u,i)=>{
    const blocked=trust.busy(u.number,o.card.time);
    const data={type:'OFFER',order:o.id,round,from:'owner',to:'candidate-'+round+'-'+(offset+i),card:terms,profile:{member:true,role:u.role,min:1,from:0,to:24,blocked}};
    const a=await negotiate(i,data);
    check(a.a2a&&a.type===(a.ok?'PROPOSE':'DECLINE')&&a.ok===!blocked,'未能确认匹配条件');
    return {u,a}
   }));
   offset+=wave.length;
   for(const [i,{u,a}] of results.entries()){
    const {factors,...candidate}=u;
    const rank=offset-wave.length+i+1;
    const reason=(offset>wave.length?'婉拒后递补':round===1?'首轮择优':'等待超时扩围')+' · 第 '+rank+' / '+users.length+' 名';
    plan.events.push({ref:o.id,at:t,kind:a.type,from,to:store.friends.trail.actor(u),round,reason,
     distance:u.distance,points:u.points,factors,answer:a.ok?'条件符合，等待本人接单':'时间冲突，自动婉拒',wire:a.wire});
    if(!a.ok){
     plan.pending.push({number:u.number,at:t,sender:o.sender.nick,task:o.card.task,item:o.card.item,time:o.card.time,amount:o.card.amount,reason:'交接时间与忙碌时段冲突',reply:a.reason,response:a.a2a.response});
     continue
    }
    plan.visible.push(u.number);
    batch.push({...candidate,a2a:a.a2a,reason:a.reason})
   }
   remaining-=batch.length;
   o.routes.push({round,at:t,attempts:wave.length,batch})
  }while(remaining>0&&offset<users.length);
 }
 async function start(scope,o,t,negotiate){
  const pool=roster(scope,o.card,t),plan={visible:[],step:0,interval:o.deadline-t<=15000?4000:20000};
  o.routes=[];await ask(o,plan,pool,negotiate,t);
  o.nextAt=t+plan.interval;return plan
 }
 function allowed(id,scope,number,time){
  if(!trust.prefs(scope).open||declined.get(number,id))return false;
  const from=db.prepare('SELECT number FROM members JOIN invites ON members.scope=invites.owner WHERE invites.id=?').get(id);
  if(from&&community.blocked(from.number,number))return false;
  const r=lookup.get(id);if(!r)return true;
  const p=JSON.parse(r.plan);return p.visible.includes(number)||(p.step>=3&&!trust.busy(number,time))
 }
 async function expand(t,negotiate){
  for(const {id,owner,plan} of active.all(t,t)){
   const s=store.load(owner),o=s.orders.find(y=>y.id===id);
   if(!o||o.status!=='waiting')continue;
   const p=JSON.parse(plan);p.step=Math.min(3,Math.floor((t-o.at)/p.interval));
   const more=roster(owner,o.card,t).filter(m=>!p.visible.includes(m.number)&&!declined.get(m.number,id));
   await ask(o,p,more,negotiate,t);
   o.openToAll=p.step===3;o.nextAt=o.openToAll?null:o.at+(p.step+1)*p.interval;
   record(s,o,o.openToAll?'已开放给所有可接单的同学':'扩大匹配 · 已通知 '+p.visible.length+' 位同学',t);
   s.rev++;
   db.exec('BEGIN IMMEDIATE');try{store.save(owner,s,t);save(o,p);db.exec('COMMIT')}catch(err){db.exec('ROLLBACK');throw err}
  }
  db.prepare('DELETE FROM routing WHERE id NOT IN (SELECT id FROM hall WHERE deadline>?)').run(t)
 }
 return {start,allowed,expand,save,replies,nearby}
}
module.exports={matching}
