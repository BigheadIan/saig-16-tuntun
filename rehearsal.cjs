'use strict';
// Ephemeral stage accounts are never resolved against the ordinary user or operator database.
const {randomBytes,randomInt}=require('node:crypto');
const {hub}=require('./hub.cjs');
const roles={
 A:'dispatch cancel confirm challenge release rate limits trial policy probe decision drill circle',
 B:'voices decline next accept deliver',
 C:'circle publish removePost respond like comment uncomment policy probe decision drill'
};
const seats=['A','B','C'];
const hex=()=>randomBytes(32).toString('hex');
function rehearsal(now=Date.now){
 const rooms=new Map(),sessions=new Map(),storage=new Map();
 let engine,attempts=0,windowEnd=0;
 function dashboard(room){
  return {until:room.until,seats:seats.map(role=>{
   const p=room[role];return {role,online:!!p.key&&now()-p.seen<15000,paired:!!p.key,code:!p.key&&p.deadline>now()?p.code:''}
  })}
 }
 function renew(room,role){
  const prev=room[role];if(prev)sessions.delete(prev.key);
  const used=new Set([...rooms.values()].flatMap(r=>seats.map(k=>r[k]?.code)));
  let code;do{code=String(randomInt(10000000,100000000))}while(used.has(code));
  room[role]={code,deadline:now()+600000};
 }
 function close(room){
  rooms.delete(room.id);storage.delete(room.id);sessions.delete(room.host);
  for(const r of seats)sessions.delete(room[r].key);
 }
 function expire(){for(const r of rooms.values())if(now()>=r.until)close(r)}
 const cleanup=setInterval(expire,30000);cleanup.unref();
 function start(){
  if(!engine)engine=hub(':memory:',now,()=>({
   load:id=>storage.get(id),save:(id,v)=>{if(rooms.has(id))storage.set(id,v)},
   due:()=>[],friends:{resolve:id=>id,member:()=>null}
  }));
  if(rooms.size>=24)throw Error('演示房已满，请稍后再试');
  const room={id:hex(),host:hex(),until:now()+7200000};
  rooms.set(room.id,room);sessions.set(room.host,{room,role:'host'});
  for(const role of seats)renew(room,role);
  return {token:room.host,...dashboard(room)}
 }
 function pair(code){
  if(now()>=windowEnd){windowEnd=now()+60000;attempts=0}
  if(++attempts>60)throw Error('配对次数过多，请稍候');
  for(const room of rooms.values())for(const role of seats){
   const p=room[role];
   if(!p.key&&p.deadline>now()&&code===p.code){
    p.key=hex();p.seen=now();sessions.set(p.key,{room,role});return {token:p.key,role}
   }
  }
  throw Error('配对码无效或已使用，请在电脑换码')
 }
 function route(x,token){
  expire();
  if(x.op==='create')return {response:start()};
  if(x.op==='pair')return {response:pair(x.code)};
  const session=sessions.get(token);if(!session)return {status:401,response:{error:'演示已结束或已换码，请重新配对'}};
  const {room,role}=session;
  if(role==='host'){
   if(x.op==='end'){close(room);return {response:{ended:true}}}
   if(x.op==='renew'&&seats.includes(x.role)){renew(room,x.role);return {response:dashboard(room)}}
   if(['get','ticket','arbitrate','returnFunds'].includes(x.op))return {engine,key:room.id,host:true,meta:dashboard(room)}
  }else{
   room[role].seen=now();
   if(['get','chat','parse','rank','history',...roles[role].split(' ')].includes(x.op)&&!x.friend)
    return {engine,key:room.id}
  }
  return {status:403,response:{error:'请由对应角色操作'}}
 }
 return {route,stop(){clearInterval(cleanup);return engine?.stop()}}
}
module.exports={rehearsal};
