'use strict';
const {randomUUID}=require('node:crypto');
const {check}=require('./rules.cjs');
function helpdesk(db,accounts,community){
 db.exec(`CREATE TABLE IF NOT EXISTS help_cases(id TEXT PRIMARY KEY,member TEXT UNIQUE,state TEXT,updated INTEGER);
 CREATE TABLE IF NOT EXISTS help_messages(seq INTEGER PRIMARY KEY,ref TEXT,at INTEGER,sender TEXT,body TEXT);
 CREATE INDEX IF NOT EXISTS help_thread ON help_messages(ref,seq)`);
 const one=(sql,...args)=>db.prepare(sql).get(...args),run=(sql,...args)=>db.prepare(sql).run(...args);
 const add=(r,t,who,text)=>run('INSERT INTO help_messages(ref,at,sender,body) VALUES(?,?,?,?)',r.id,t,who,text);
 const log=(r,t,text)=>run('INSERT INTO oversight VALUES(?,?)',t,'客服 · '+r.id.slice(0,8)+' · '+text);
 const update=(r,t,state)=>{r.state=state;r.updated=t;run('UPDATE help_cases SET state=?,updated=? WHERE id=?',state,t,r.id)};
 const calls=new Map();
 const byId=id=>one('SELECT * FROM help_cases WHERE id=?',id);
 const current=n=>one('SELECT * FROM help_cases WHERE member=?',n);
 function end(c,t,reason){
  calls.delete(c.ref);const r=byId(c.ref);
  add(r,t,'system',reason);log(r,t,reason);
  update(r,t,r.state)
 }
 function tick(t){
  for(const c of calls.values()){
   if(!c.staff&&t-c.at>45000)end(c,t,'无人接听，可留言或重新呼叫');
   else if(t-c.userSeen>12000||c.staff&&t-c.agentSeen>12000)end(c,t,'连接已中断，通话结束')
  }
 }
 function summary(r){
  if(!r)return null;
  const c=calls.get(r.id);
  return {id:r.id,state:r.state,updated:r.updated,voice:c?(c.staff?'live':'ringing'):'',callId:c?.id}
 }
 function transcript(r){
  return !r?{messages:[]}:{...summary(r),messages:db.prepare('SELECT seq,at,sender,body FROM help_messages WHERE ref=? ORDER BY seq DESC LIMIT 80').all(r.id).reverse()}
 }
 function queue(){
  return db.prepare("SELECT * FROM help_cases ORDER BY state='closed',updated DESC").all().map(r=>({...summary(r),
   nick:community.settings(community.profile(r.member)).hideNick?'默默做好事的豚豚':community.profile(r.member).nick,
   last:one('SELECT body FROM help_messages WHERE ref=? ORDER BY seq DESC LIMIT 1',r.id)?.body||''}))
 }
 function supportText(raw){
  check(typeof raw==='string'&&raw.trim()&&raw.length<=100,'请输入 1–100 字的留言');
  const text=raw.normalize('NFKC').trim();
  // Support can discuss points and existing references, never ask for contact details.
  const stripped=text.replace(/\bF[A-F0-9]{12}\b/gi,'订单').replace(/\d{1,3}(?=\s*(?:积|積)分)/g,'');
  check(!require('./intelligence.cjs').sensitive(stripped)&&!/[<>@]|密碼|聯絡|验证码|驗證碼|联系方式|銀行卡|银行卡|門牌|住址|學號|学号|电话|電話|手機|房号|房號|裸照|去死|威胁|威脅|weixin|wechat|password|verificationcode/i.test(stripped.replace(/[\p{Cf}\p{Z}\p{P}\s]/gu,''))&&!/[<>@]/.test(text),'请勿发送隐私或敏感内容');
  return text
 }
 function act(x,scope,t,staff){
  tick(t);
  const me=staff?null:accounts.profile(scope);
  check(staff||me,'请先登录');
  const event=x.event||'read';
  if(staff&&event==='list'){
   const orders=[];
   for(const row of db.prepare('SELECT body FROM previews WHERE disputes>0').iterate()){
    for(const o of JSON.parse(row.body).orders)if(o.side==='owner'&&o.status==='disputed')
     orders.push({id:o.id,item:o.card.item||o.card.task,issue:o.issue,at:o.at})
   }
   return {queue:queue(),orders}
  }
  let r=staff?(typeof x.ref==='string'?byId(x.ref):null):current(me.number);
  if(event==='read')return transcript(r);
  if(event==='badge')return summary(r)||{};
  if(!staff&&['open','send','ring'].includes(event)){
   if(event==='ring'){
    check(x.confirm===true&&(!r||!calls.has(r.id)),'请确认呼叫且不要重复拨打');
    check(typeof x.device==='string'&&/^[a-f0-9-]{36}$/.test(x.device),'请重新打开客服窗口');
   }
   community.limit(me.number,t);
   if(event==='open'&&r&&r.state!=='closed')return transcript(r);
  }
  const text=event==='send'?supportText(x.text):'';
  if(!staff&&['open','send','ring'].includes(event)&&(!r||r.state==='closed')){
   if(!r){
    r={id:randomUUID(),member:me.number,state:'waiting',updated:t};
    run('INSERT INTO help_cases VALUES(?,?,?,?)',r.id,r.member,r.state,t)
   }else update(r,t,'waiting');
   add(r,t,'system','已转人工，等待客服接待');log(r,t,'请求人工接待')
  }
  check(r&&r.state!=='closed','当前会话已结束');
  const c=calls.get(r.id);
  if(event==='open'&&!staff)return transcript(r);
  if(event==='send'){
   add(r,t,staff?'staff':'user',text);update(r,t,staff?'answered':'waiting')
  }else if(event==='close'){
   check(!c,'请先挂断通话');
   update(r,t,'closed');add(r,t,'system',staff?'客服已结束会话':'用户已结束会话');log(r,t,'结束会话')
  }else if(event==='take'&&staff){
   check(r.state==='waiting','会话状态已更新');
   update(r,t,'active');add(r,t,'system','客服已接入');log(r,t,'客服接入')
  }else if(event==='ring'&&!staff){
   calls.set(r.id,{userDevice:x.device,id:randomUUID(),ref:r.id,at:t,userSeen:t,up:[],down:[]});
   update(r,t,'waiting');add(r,t,'system','正在呼叫客服语音');log(r,t,'语音呼入')
  }else{
   check(c&&c.id===x.callId,'通话已结束');
   if(!staff)check(c.userDevice===x.device,'请使用拨号设备');
   if(staff)check(typeof x.device==='string'&&/^[a-f0-9-]{36}$/.test(x.device),'请重新登录工作台');
   if(staff&&event==='answer'){
    check(!c.staff,'其他客服已接听');
    c.staff=x.device;c.agentSeen=t;update(r,t,'active');add(r,t,'system','语音已接通');log(r,t,'语音接听')
   }else{
    if(staff&&c.staff)check(c.staff===x.device,'由其他客服接听');
    if(event==='hang')end(c,t,c.staff?'语音已挂断':staff?'客服暂时无法接听，请留言':'已取消呼叫');
    else if(event==='audio'){
     if(staff)check(c.staff,'请先接听');
     if(staff)c.agentSeen=t;else c.userSeen=t;
     if(!c.staff)return {voice:'ringing',frames:[]};
     // Never write microphone samples to disk. Bound each direction to the latest second.
     const out=staff?c.down:c.up,inc=staff?c.up:c.down;
     if(x.frame){
      check(typeof x.frame==='string'&&x.frame.length===4268&&/^[A-Za-z0-9+/]+=$/.test(x.frame),'语音片段无效');
      out.push({t,frame:x.frame});if(out.length>5)out.shift()
     }
     return {voice:'live',frames:inc.splice(0).filter(a=>t-a.t<1200).map(a=>a.frame)}
    }else throw Error('操作无效')
   }
  }
  return transcript(r)
 }
 return {act,tick}
}
module.exports={helpdesk};
