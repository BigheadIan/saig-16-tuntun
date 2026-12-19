'use strict';
const {people,places,history,score,check}=require('./rules.cjs');
const {randomUUID}=require('node:crypto');
const campus=require('./campus.cjs'),{tasks}=require('./rules.cjs');
const preset={repeat:3,hours:24,reverseMinutes:10,burst:4,burstMinutes:5};
const bands={repeat:[2,30],hours:[1,168],reverseMinutes:[1,180],burst:[2,30],burstMinutes:[1,180]};
const samples=history(),baseline=score(samples);
function trust(db,store){
 db.exec(`CREATE TABLE IF NOT EXISTS controls(k TEXT PRIMARY KEY,body TEXT);
 CREATE TABLE IF NOT EXISTS risk(id TEXT PRIMARY KEY,kind TEXT,body TEXT,status TEXT,at INTEGER,note TEXT,decided INTEGER);
 CREATE TABLE IF NOT EXISTS oversight(at INTEGER, detail TEXT);
 CREATE TABLE IF NOT EXISTS outcomes(id TEXT PRIMARY KEY,owner TEXT,peer TEXT,at INTEGER,state TEXT,stars INTEGER,back INTEGER);
 CREATE TABLE IF NOT EXISTS busy_hours(number TEXT PRIMARY KEY, periods TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS campus_settings(scope TEXT PRIMARY KEY,location TEXT NOT NULL,requests TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS preferences(scope TEXT PRIMARY KEY,area TEXT,likes TEXT,open INTEGER,listed INTEGER);`);
 const get=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a);
 const settings=()=>JSON.parse(get("SELECT body FROM controls WHERE k='policy'")?.body||'null')||preset;
 function list(v){return !v?[]:v.startsWith('[')?JSON.parse(v):[v]}
 function prefs(scope){
  const p=get('SELECT area,likes,open,listed FROM preferences WHERE scope=?',scope)||{open:1,listed:0};
  const c=get('SELECT location,requests FROM campus_settings WHERE scope=?',scope);
  const areas=list(p.area);
  return {...p,areas,area:areas[0]||'',likes:list(p.likes),location:c?.location||campus.initial(scope),requests:list(c?.requests)}
 }
 function choices(value,allowed){
  const items=Array.isArray(value)?value:value===''?[]:[value];
  check(items.length<=allowed.length&&items.every(v=>allowed.includes(v)),'请检查偏好');
  return [...new Set(items)]
 }
 function periods(number){
  return JSON.parse(get('SELECT periods FROM busy_hours WHERE number=?',number)?.periods||'[]')
 }
 function busy(number,time){
  return periods(number).some(([start,end])=>start<end?start<=time&&time<end:time>=start||time<end)
 }
 function alert(kind,rows,t,origin='member'){
  const ids=rows.map(x=>x.id).sort(),id=require('node:crypto').createHash('sha256').update(origin+kind+ids.join(',')).digest('hex').slice(0,20);
  run("INSERT OR IGNORE INTO risk VALUES(?,?,?,'pending',?,'',NULL)",id,kind,JSON.stringify({origin,ids,rows}),t)
 }
 function detect(t){
  const cfg=settings();
  // Inspect both directions separately: two ordinary ratings of ONE order are not reciprocal trading.
  for(const rows of [
   all("SELECT * FROM outcomes WHERE state='paid' AND stars>0 ORDER BY at,id"),
   all("SELECT id,peer AS owner,owner AS peer,at,back AS stars FROM outcomes WHERE state='paid' AND back>0 ORDER BY at,id")
  ]){
  for(let i=0;i<rows.length;i++){
   const m=rows[i],prev=[];for(let j=i;j>=0&&m.at-rows[j].at<=Math.max(cfg.hours*60,cfg.reverseMinutes,cfg.burstMinutes)*60000;j--)prev.push(rows[j]);
   const pair=prev.filter(r=>m.at-r.at<=cfg.hours*3600000&&r.owner===m.owner&&r.peer===m.peer);
   if(pair.length>=cfg.repeat)alert('同向重复',pair,t);
   if(m.stars!==5)continue;
   const rev=prev.filter(r=>m.at-r.at<=cfg.reverseMinutes*60000&&r.owner===m.peer&&r.peer===m.owner&&r.stars===5);
   if(rev.length)alert('双向满星',[m,...rev],t);
   const burst=prev.filter(r=>m.at-r.at<=cfg.burstMinutes*60000&&r.peer===m.peer&&r.stars===5);
   if(new Set(burst.map(r=>r.owner)).size>=cfg.burst)alert('集中满星',burst,t)
  }
  }
 }
 function capture(o,t,scan=true){
  if(!o?.recipient||!o.sender||!['paid','refunded'].includes(o.status))return;
  run('INSERT OR REPLACE INTO outcomes VALUES(?,?,?,?,?,?,?)',o.id,o.sender.number,o.recipient.number,o.closed,o.status,o.ownerStars||0,o.helperStars||0);
  if(scan&&(o.ownerStars||o.helperStars))detect(t)
 }
 if(!get("SELECT k FROM controls WHERE k='import'")){
  for(const {body} of all('SELECT body FROM previews WHERE orders>0'))for(const o of JSON.parse(body).orders)if(o.side==='owner')capture(o,Date.now(),false);
  for(const kind of new Set(baseline.flags.flatMap(x=>x.why)))alert(kind,baseline.flags.filter(f=>f.why.includes(kind)),Date.now(),'virtual');
  detect(Date.now());run("INSERT INTO controls VALUES('import','1')")
 }
 function stats(){
  const excluded=new Set(all("SELECT body FROM risk WHERE status='confirmed'").flatMap(x=>JSON.parse(x.body).ids));
  const out=new Map();
  for(const r of all('SELECT * FROM outcomes')){
   for(const [user,rating] of [[r.owner,r.back],[r.peer,r.stars]]){
    const a=out.get(user)||{done:0,total:0,n:0,sum:0};a.total++;
    if(r.state==='paid'){a.done++;if(rating&&!excluded.has(r.id)){a.n++;a.sum+=rating}}
    out.set(user,a)
   }
  }
  return user=>{
   const a=out.get(user)||{done:0,total:0,n:0,sum:0},avg=a.n?a.sum/a.n:3;
   return {done:a.done,total:a.total,count:a.n,sum:+a.sum.toFixed(2),stars:a.n?+avg.toFixed(2):null,score:a.total?Math.round(70*a.done/a.total+6*avg+1e-10):80}
  }
 }
 function sampleScores(){
  const excluded=new Set(all("SELECT body FROM risk WHERE status='confirmed' AND json_extract(body,'$.origin')='virtual'").flatMap(r=>JSON.parse(r.body).ids));
  return baseline.byUser.map(u=>{
   const valid=samples.filter(r=>r.to===u.id&&r.status==='paid'&&r.stars&&!excluded.has(r.id));
   const mean=valid.length?valid.reduce((n,r)=>n+r.stars,0)/valid.length:3;
   return {...u,stars:+mean.toFixed(2),valid:valid.length,score:Math.round(70*u.done/u.total+6*mean+1e-10)}
  })
 }
 function roster(){
  const calc=stats();
  return all('SELECT scope,number,nick,role,look,seen FROM members ORDER BY seen DESC').map(m=>({...m,...prefs(m.scope),...calc(m.number)}))
 }
 function top(scope){
  const members=roster(),me=members.find(m=>m.scope===scope);
  check(me,'请先登录');
  const allowed=n=>!store.friends.community.blocked(me.number,n);
  const ignored=new Set(all("SELECT body FROM risk WHERE status='confirmed'").flatMap(x=>JSON.parse(x.body).ids));
  const orders=store.load(scope).orders;
  const history=all('SELECT * FROM outcomes WHERE owner=? OR peer=? ORDER BY at DESC',me.number,me.number).map(r=>{
   const o=orders.find(o=>o.id===r.id),fromOwner=r.peer===me.number;
   const stars=fromOwner?r.stars:r.back;
   return {id:r.id,at:r.at,status:r.state,stars,ignored:!!stars&&ignored.has(r.id),dimensions:o?.[fromOwner?'ownerStarsDetail':'helperStarsDetail']}
  });
  const list=members.filter(m=>m.listed&&m.total&&allowed(m.number)).sort((a,b)=>b.score-a.score||b.done-a.done).slice(0,10).map(({nick,look,role,score,done})=>({nick,look,role,score,done}));
  return {list,history,mine:stats()(me.number),prefs:{...prefs(scope),busy:periods(me.number)},virtual:sampleScores().filter(m=>allowed('V'+m.id)).map(m=>({...m,number:'V'+m.id,nick:m.name,look:m.id,role:people[m.id-1].role})).sort((a,b)=>b.score-a.score||b.done-a.done).slice(0,10)}
 }
 function support(x,t){
  if(x.op==='policySave'){
   const obj={};for(const [key,[min,max]] of Object.entries(bands)){
    const v=x.policy?.[key];check(Number.isInteger(v)&&v>=min&&v<=max,'请检查规则范围');obj[key]=v
   }
   check(x.confirm===true,'请确认规则');
   run("INSERT OR REPLACE INTO controls VALUES('policy',?)",JSON.stringify(obj));
   run('INSERT INTO oversight VALUES(?,?)',t,'更新预警规则 '+JSON.stringify(obj));detect(t)
  }
  if(x.op==='riskResolve'){
   check(x.confirm===true&&['confirmed','cleared'].includes(x.result)&&typeof x.note==='string'&&x.note.trim().length>=2&&x.note.length<=160,'请填写复核依据');
   check(run("UPDATE risk SET status=?,note=?,decided=? WHERE id=? AND status='pending'",x.result,x.note.trim(),t,x.id).changes===1,'工单已经处理');
   run('INSERT INTO oversight VALUES(?,?)',t,'风险复核 '+x.id+' '+x.result)
  }
  const members=roster(),scores=sampleScores(),virtual=require('./classmates.cjs').profiles().map((m,i)=>({...m,...scores[i],location:campus.sampleLocation(i)}));
  for(const m of members)m.testSeat=store.friends.community.settings(m).testSeat===true;
  const cases=all("SELECT * FROM risk ORDER BY status='pending' DESC,at DESC").map(({body,...r})=>({...r,...JSON.parse(body)}));
  // Index only the member orders referenced by review tickets. A risk row's
  // owner/peer are the rating direction, not necessarily the ordering parties.
  const flagged=new Set(cases.filter(c=>c.origin==='member').flatMap(c=>c.ids));
  const orders=[];
  for(const {scope,body} of all('SELECT scope,body FROM previews WHERE orders>0 ORDER BY updated DESC')){
   for(const o of JSON.parse(body).orders)if(o.side==='owner'||o.virtual)orders.push({virtual:!!o.virtual,scope,id:o.id,at:o.at,status:o.status,from:o.sender?.nick||virtual.find(m=>m.scope===scope)?.name,to:o.recipient?.nick||people.find(u=>u.id===o.helper)?.name,item:o.card.item||o.card.task,amount:o.card.amount,
    place:o.card.place,pickup:o.card.pickup,asked:o.routes?.some(r=>r.batch?.length>0)||false,
    ...(flagged.has(o.id)?{review:{
     pickup:o.card.pickup,place:o.card.place,time:o.card.time,closed:o.closed,
     sender:o.sender?.number,recipient:o.recipient?.number,
     ownerStars:o.ownerStars,helperStars:o.helperStars,ownerDetail:o.ownerStarsDetail,helperDetail:o.helperStarsDetail
    }}:{}),trip:o.trip,recipient:o.recipient?.number,arrivals:o.arrivals,proof:o.proof,issue:o.issue})
  }
  return {safety:store.friends.trail.safety(t),campus:campus.layout('食堂'),members,virtual,orders:orders.sort((a,b)=>b.at-a.at),cases,policy:settings(),log:all('SELECT * FROM oversight ORDER BY at DESC LIMIT 60')}
 }
 return {support,roster,top,stats,capture,prefs,busy,
  save(scope,x){
   const old=prefs(scope),location=x.location??old.location;
   check(places.includes(location),'请选择校内位置');
   const areas=choices(x.areas??x.area??old.areas,places),likes=choices(x.likes??old.likes,tasks),requests=choices(x.requests??old.requests,tasks);
   if(x.busy!==undefined){
    const valid=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
    check(Array.isArray(x.busy)&&x.busy.length<=12&&x.busy.every(p=>Array.isArray(p)&&p.length===2&&p.every(valid)&&p[0]!==p[1]),'请填写不同的开始和结束时间，最多设置 12 段')
   }
   db.exec('BEGIN IMMEDIATE');
   try{
    if(x.busy!==undefined)run('INSERT OR REPLACE INTO busy_hours VALUES(?,?)',store.friends.accounts.profile(scope).number,JSON.stringify(x.busy));
    run('INSERT OR REPLACE INTO campus_settings VALUES(?,?,?)',scope,location,JSON.stringify(requests));
    run('INSERT OR REPLACE INTO preferences VALUES(?,?,?,?,?)',scope,JSON.stringify(areas),JSON.stringify(likes),+!!(x.open??old.open),+!!(x.listed??old.listed));
    db.exec('COMMIT')
   }catch(err){db.exec('ROLLBACK');throw err}
  },
  touch(scope,t){run('UPDATE members SET seen=? WHERE scope=? AND seen<?',t,scope,t-15000)}}
}
module.exports={trust}
