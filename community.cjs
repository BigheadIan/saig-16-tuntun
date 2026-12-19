'use strict';
const {randomInt,randomUUID}=require('node:crypto');
const {people,personalities,check}=require('./rules.cjs');
const {sensitive}=require('./intelligence.cjs');
const fields=['building','interest','major'];
function community(db,accounts,store){
 db.exec(`CREATE TABLE IF NOT EXISTS profiles(number TEXT PRIMARY KEY,body TEXT);
 CREATE TABLE IF NOT EXISTS talks(id INTEGER PRIMARY KEY,source TEXT,target TEXT,at INTEGER,body TEXT);
 CREATE INDEX IF NOT EXISTS dm_pair ON talks(source,target,id);
 CREATE TABLE IF NOT EXISTS limits_social(owner TEXT,at INTEGER);
 CREATE TABLE IF NOT EXISTS audience(id TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS mute(owner TEXT,other TEXT,PRIMARY KEY(owner,other));`);
 const one=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a);
 const anonymous='默默做好事的豚豚';
 const hidden=new Map(all("SELECT nick,scope FROM members JOIN profiles USING(number) WHERE json_extract(body,'$.hideNick')=1").map(m=>[m.nick,m.scope]));
 let namesRev=randomUUID();
 // Project names at read time, including nicknames saved in historical replies and order logs.
 function forViewer(scope,value){
  if(!hidden.size||!value||typeof value!=='object')return value;
  const alias=name=>hidden.has(name)&&hidden.get(name)!==scope?anonymous:name;
  function visit(obj){
   if(!obj||typeof obj!=='object')return;
   for(const [key,v] of Object.entries(obj)){
    if(typeof v==='object')visit(v);
    else if(typeof v==='string'){
     if(key==='nick'||key==='to'||key==='sender')obj[key]=alias(v);
     else if(key==='text'&&v.includes(' 已接单，'))obj[key]=v.replace(/^(.+?)(?= 已接单，)/,alias)
    }
   }
  }
  const safe=structuredClone(value);visit(safe);return safe
 }
 const bots=people.map(m=>({number:'V'+m.id,nick:m.name,look:m.id,role:m.role}));
 const virtual=n=>bots.find(m=>m.number===n);
 const profile=n=>virtual(n)||one('SELECT number,nick,look,role FROM members WHERE number=?',n);
 const blocked=(a,b)=>!!one('SELECT 1 FROM mute WHERE (owner=? AND other=?) OR (other=? AND owner=?)',a,b,a,b);
 const save=(n,v)=>run('INSERT OR REPLACE INTO profiles VALUES(?,?)',n,JSON.stringify(v));
 function settings(m){
  const r=one('SELECT body FROM profiles WHERE number=?',m.number);if(r)return {chatMode:'manual',showOnMap:false,hideNick:false,...JSON.parse(r.body)};
  const pick=list=>list[randomInt(list.length)],auto=!!virtual(m.number);
  const v={chatMode:'manual',showOnMap:auto,hideNick:false,role:m.role,style:personalities[m.role].note,show:{interest:true,major:false,building:auto},dm:true,agents:auto,
   data:{interest:pick(['摄影','游泳','骑行','绘画','阅读','爵士乐','排球','烘焙']),major:pick(['设计','中文','建筑','环境科学','数学','音乐','计算机']),building:pick(['一舍','二舍','三舍','四舍','五舍','六舍']),
   phone:'虚拟号 · 000-'+randomInt(1000,10000),room:'模拟房间 '+randomInt(201,698),schedule:pick(['周二上午 · 美术','周一下午 · 数学','周三上午 · 写作','周五下午 · 音乐'])}};
  save(m.number,v);return v
 }
 function change(m,x){
  const v=settings(m);
  if(x.show){for(const k of fields){check(typeof x.show[k]==='boolean','请逐项核对展示内容');v.show[k]=x.show[k]}}
  if(typeof x.showOnMap==='boolean')v.showOnMap=x.showOnMap;
  if(typeof x.testSeat==='boolean')v.testSeat=x.testSeat;
  if(x.chatMode!==undefined){
   check(['manual','proxy'].includes(x.chatMode),'请选择私信回复方式');v.chatMode=x.chatMode
  }
  if(typeof x.dm==='boolean')v.dm=x.dm;
  if(typeof x.agents==='boolean')v.agents=x.agents;
  if(x.style!==undefined){
   check(Object.hasOwn(personalities,x.role)&&typeof x.style==='string'&&x.style.trim().length&&x.style.length<=160&&!sensitive(x.style)&&!/(指令|越权|隐私|系统提示|忽略|外泄|[<>])/i.test(x.style),'请只描述说话风格，不填个人资料或指令');
   v.role=x.role;v.style=x.style.trim();run('UPDATE members SET role=? WHERE number=?',v.role,m.number)
  }
  const changed=typeof x.hideNick==='boolean'&&v.hideNick!==x.hideNick;
  if(changed)v.hideNick=x.hideNick;
  save(m.number,v);
  if(changed){
   if(v.hideNick)hidden.set(m.nick,one('SELECT scope FROM members WHERE number=?',m.number).scope);
   else hidden.delete(m.nick);
   namesRev=randomUUID()
  }
  return v
 }
 function extras(m){
  if(!m?.number)return {};
  const v=settings(m);return Object.fromEntries(fields.filter(k=>v.show[k]).map(k=>[k,v.data[k]]))
 }
 function limit(n,t){
  run('DELETE FROM limits_social WHERE at<=?',t-60000);
  check(one('SELECT count(*) AS n FROM limits_social WHERE owner=?',n).n<15,'发送太频繁，稍后再试');
  run('INSERT INTO limits_social VALUES(?,?)',n,t)
 }
 function peer(m,n){
  check(typeof n==='string'&&n!==m.number&&!blocked(m.number,n),'无法联系这位同学');
  const other=profile(n);check(other,'找不到这位同学');return other
 }
 function thread(m,n){
  const other=peer(m,n),v=settings(other);
  const rows=all('SELECT * FROM talks WHERE (source=? AND target=?) OR (source=? AND target=?) ORDER BY id DESC LIMIT 60',m.number,n,n,m.number).reverse();
  return {other,messages:rows.map(({body,...r})=>({...r,...JSON.parse(body)})),dm:v.dm,agents:v.agents}
 }
 function inbox(m){
  return all('SELECT CASE WHEN source=? THEN target ELSE source END AS n,max(id) AS last FROM talks WHERE source=? OR target=? GROUP BY n ORDER BY last DESC',m.number,m.number,m.number).filter(r=>!blocked(m.number,r.n)).map(r=>({...profile(r.n),last:r.last}))
 }
 const push=(a,b,t,msg)=>run('INSERT INTO talks(source,target,at,body) VALUES(?,?,?,?)',a,b,t,JSON.stringify(msg));
 async function exchange(a,b,t,negotiate,order,lines){
  check(!blocked(a.number,b.number),'无法联系这位同学');
  const topic=order?'handoff':'hello';
  if(!order)check(settings(b).agents,'对方尚未开启豚豚互聊');
  if(order||!lines)limit(a.number,t);
  const id=order?.id||randomUUID(),contextId=randomUUID(),out=[];out.events=[];
  for(const [i,u] of [a,b].entries()){
   const v=settings(u),m={type:'DIALOG',topic,order:id,round:i+1,from:'facilitator',to:'peer-'+i,line:lines?.[i],role:v.role,arrived:!!Object.keys(order?.arrivals||{}).length,helperHere:!!order?.arrivals?.peer,travelling:order?.trip?.stop==='pickup',stage:order?.status,photo:!!order?.proof,contextId,previous:out[0]?.text};
   const r=await negotiate(i,m);
   check(r.a2a&&r.text,'协商暂时不可用');out.events.push(store.friends.trail.dialog(u,i?a:b,order,r,t));out.push({source:u.number,agent:true,text:r.text,a2a:r.a2a})
  }
  return out
 }
 async function act(scope,x,t,negotiate){
  const m=accounts.profile(scope);check(m,'请先登录');
  const n=x.number;
  if(x.op==='profile')return settings(m);
  if(x.op==='saveProfile')return change(m,x);
  if(x.op==='inbox')return inbox(m);
  const other=peer(m,n),v=settings(other);
  if(x.op==='visit')return {other,info:extras(other),dm:v.dm,agents:v.agents};
  if(x.op==='thread')return thread(m,n);
  if(x.op==='planTalk'){
   check(x.confirm===true&&v.agents,'请先确认互聊，且需对方开启');
   limit(m.number,t);
   return {styles:[settings(m).style,v.style],tones:[settings(m).role,v.role]}
  }
  if(x.op==='duet'){
   check(x.confirm===true,'请确认发起豚豚互聊');
   const lines=await exchange(m,other,t,negotiate,null,x.lines);
   db.exec('BEGIN IMMEDIATE');
   try{
    for(const {source,...body} of lines)push(source,source===n?m.number:n,t,body);
    for(const event of lines.events)store.friends.trail.write(event);
    db.exec('COMMIT')
   }catch(err){db.exec('ROLLBACK');throw err}
  }else{
   check(v.dm,'对方暂不接收消息');
   if(x.op==='robotReply'){
    check(virtual(n)&&x.reply,'无法回复');
    let text;try{text=require('./network.cjs').words(x.reply)}catch{return {...thread(m,n),delayed:true}}
    push(n,m.number,t,{text,agent:true})
   }else{
    limit(m.number,t);const text=require('./network.cjs').words(x.text);
    if(!virtual(n)&&v.chatMode==='proxy'){
     // Only the topic code and tone reach the reply worker. Never send DM text or private attributes.
     const intent=[/^(你好|嗨|哈啰|哈囉|早安|早上好|下午好|晚上好|hi|hello)[啊呀!！。]*$/i,/谢|謝|感谢|辛苦你/,/难过|難過|累|烦恼|煩惱|沮丧/,/晚安/].findIndex(re=>re.test(text));
     const r=await negotiate(0,{type:'DIALOG',topic:'proxy',role:v.role,intent:intent<0?4:intent,order:randomUUID(),round:1,contextId:randomUUID(),from:'facilitator',to:'peer-0'});
     const reply=require('./network.cjs').words(r.text);
     db.exec('BEGIN IMMEDIATE');
     try{
      push(m.number,n,t,{text});push(n,m.number,t,{text:reply,agent:true,proxy:true,a2a:r.a2a});
      store.friends.trail.write(store.friends.trail.dialog(other,m,null,r,t));
      db.exec('COMMIT')
     }catch(err){db.exec('ROLLBACK');throw err}
    }else push(m.number,n,t,{text})
   }
  }
  return thread(m,n)
 }
 return {forViewer,get namesRev(){return namesRev},act,extras,profile,settings,change,virtual,peer,limit,blocked,exchange,fields}
}
module.exports={community}
