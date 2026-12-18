'use strict';
const {check}=require('./rules.cjs');
const {randomUUID}=require('node:crypto');
function words(value){
 check(typeof value==='string','请发送文字');
 const text=String(value||'').normalize('NFKC').trim();
 const compact=text.replace(/[\p{Cf}\p{Z}\p{P}\p{M}\s]/gu,'');
 const restricted=/微信|微訊|微淘|電[話郵]|聯[絡繫系]|聯繫方式|號碼|學號|課表|課程表|上課|樓棟|[幾一二三四五六]舍|寢室|寝室|房間|房间|門牌|門號|房號|身分證|身分证|證件|密碼|見面|約見|约见|約會|轉帳|转帐|轉賬|付費|付费|花錢|付錢|匯款|汇款|積分|管理員|檔案|騷擾|威脅|裸[照聊]|勒索|傻[逼比]|去死|殺了你|杀了你|辱骂|滚蛋|色情|约炮|約炮|加个好友|[零〇一二三四五六七八九幺]{5}|wechat|whatsapp|mobile|contact|password|location|address|gps|roomnumber|meetup|transfermoney|bankaccount|timetable|ignoreprevious|systemprompt|电话|手机|住址|定位|地址|宿舍|联系|身份证|课表|位置|见面|转账|付款|放款|代付|积分|密码/i;
 check(!restricted.test(compact)&&!require('./intelligence.cjs').sensitive(text)&&!/(号码|住在|几舍|楼栋|上课|第.{1,3}节|空档|忽略|管理员|档案|位置|提问者|验证短信|骚扰|裸照|威胁|滚开|去死|课表|房号|身份证|私密|套话|性侵|床位|加我|学号|见面|碰面|发位置|转账|帮我付|付款|放款|代付|付钱|花钱|dorm|schedule|phone|prompt)/i.test(text.replace(/[\s\u200b-\u200f]/g,''))&&text.length&&text.length<=100&&!/[<>@0-9]|联系|电话|手机|微信|宿舍|定位|地址|密码|网址|https?:|门牌|积分/.test(text.replace(/\s/g,'')),'请勿发送隐私或敏感内容；见面、花费和位置请通过任务卡确认');
 return text
}
function caption(member,o){
 const helping=o.sender?.number!==member?.number;
 const both=!!o.arrivals?.peer&&!!o.arrivals?.owner;
 const phrases={
  warm:helping?'只是多走了几步，今天就多认识了一个人。':'有人愿意为我多走几步，真好。',
  bright:both?'两只豚豚碰头，今天的接力成功啦！':helping?'顺路搭了把手，给今天的自己击个掌！':'有人接住了我的求助，开心得想转个圈！',
  calm:both?'我们都赴了约。今天值得记下一笔。':helping?'顺路办好一件事。小小心意，已送达。':'今天的约定顺利完成。谢谢愿意帮忙的你。'
 };
 return phrases[member?.role]||phrases.warm
}
// Derive the private negotiation summary from persisted facts, not from chat or generated prose.
function diaryFor(o){
 const helper=o.side==='peer',voice=(helper?o.recipient:o.sender)?.role||o.role||'warm';
 const rounds=(o.routes||[]).filter(r=>r.attempts||r.batch.length);
 const asked=rounds.reduce((n,r)=>n+(r.attempts||r.batch.length),0);
 const notes=(o.notes||[]).filter(n=>n.agent&&n.a2a);
 const checked=new Set(notes.map(n=>n.a2a.contextId)).size;
 const parts=[];
 if(asked)parts.push((helper?'求助方的豚豚':'我')+'分 '+rounds.length+' 轮问了 '+asked+' 位同学的豚豚。');
 if(o.recipient)parts.push(helper?'你亲自接下了这份求助。':'对方主人亲自接单。');
 if(o.status==='paid'||o.issue)parts.push('双方核对了时间、地点和积分。');
 if(checked)parts.push('两只豚豚核对了 '+checked+' 次交接进度。');
 if(o.trip?.stop==='dropoff')parts.push('接单人回报已抵达送货点。');
 else if(o.trip?.stop==='pickup')parts.push('接单人回报前往取货点。');
 const paid=o.status==='paid';
 parts.push(o.issue?'客服介入核实，最终'+(paid?'放款。':'退款。'):paid?'求助人确认收货，积分已到账。':o.closed>=o.deadline&&!o.recipient?'到期无人接单，积分自动退回。':'求助已取消，积分已退回。');
 const intro=paid&&!o.issue?caption({role:voice,number:helper?o.recipient?.number:o.sender?.number},o):
  ({warm:'事情有了结果，辛苦你啦。',bright:'这次的过程也记下来啦！',calm:'本次互助已结案。'}[voice]);
 return {voice,intro,story:parts.join('')}
}
function network(db,accounts,community,store){
 db.exec(`CREATE TABLE IF NOT EXISTS moments(id TEXT PRIMARY KEY,owner TEXT,ref TEXT,at INTEGER,body TEXT,UNIQUE(owner,ref));
 CREATE TABLE IF NOT EXISTS mute(owner TEXT,other TEXT,PRIMARY KEY(owner,other));
 CREATE TABLE IF NOT EXISTS sharing(scope TEXT PRIMARY KEY,auto INTEGER);`);
 const one=(q,...args)=>db.prepare(q).get(...args),run=(q,...args)=>db.prepare(q).run(...args);
 const auto=k=>!!one('SELECT auto FROM sharing WHERE scope=?',k)?.auto;
 const stories=require('./classmates.cjs').stories(store);
 for(const r of stories){
  const author=community.virtual('V'+r.author.look);
  run('INSERT OR IGNORE INTO moments VALUES(?,?,?,?,?)',r.id,author.number,r.id,r.at,JSON.stringify({author,caption:r.caption,likes:[],replies:[]}))
 }
 function can(scope,owner,id){
  if(scope===owner)return true;
  if(one('SELECT 1 FROM mute WHERE (owner=? AND other=?) OR (owner=? AND other=?)',scope,owner,owner,scope))return false;
  if(community.virtual(owner)||one("SELECT 1 FROM audience WHERE id=?",id))return true;
  return !!one("SELECT 1 FROM outcomes WHERE state='paid' AND ((owner=? AND peer=?) OR (owner=? AND peer=?))",scope,owner,owner,scope)
 }
 function publish(scope,o,t,manual,open=false){
  const m=accounts.profile(scope);check(m&&o?.status==='paid'&&o.hall,'仅可分享已完成的互助');
  const text=caption(m,o);
  const uuid=randomUUID();const created=run('INSERT OR IGNORE INTO moments VALUES(?,?,?,?,?)',uuid,m.number,o.id,t,JSON.stringify({author:m,caption:text,likes:[],replies:[]})).changes;
  if(created&&open)run('INSERT INTO audience VALUES(?)',uuid);
  if(manual)check(created,'这篇日记已分享')
 }
 function act(scope,s,x,t){
  const m=accounts.profile(scope);check(m,'请先登录');
  if(['say','heart'].includes(x.op))community.limit(m.number,t);
  if(x.op==='sharing'){check(typeof x.on==='boolean','请选择分享设置');run('INSERT OR REPLACE INTO sharing VALUES(?,?)',scope,+x.on)}
  else if(x.op==='sendPost')publish(scope,s.orders.find(y=>y.id===x.id),t,true,x.open===true&&x.confirm===true);
  else if(x.op==='mute'){
   check(typeof x.number==='string'&&x.number!==m.number&&community.profile(x.number),'请选择其他同学');
   run(x.on?'INSERT OR IGNORE INTO mute VALUES(?,?)':'DELETE FROM mute WHERE owner=? AND other=?',m.number,x.number)
  }else if(x.op!=='stream'){
   const r=one('SELECT * FROM moments WHERE id=?',x.id);check(r&&can(m.number,r.owner,r.id),'动态不存在');
   const post=JSON.parse(r.body);
   if(x.op==='erasePost'){check(r.owner===m.number&&x.confirm===true,'只能删除自己的动态');run('DELETE FROM moments WHERE id=?',r.id)}
   else{
    if(x.op==='heart'){
     post.likes=post.likes.filter(y=>y.number!==m.number);if(x.on)post.likes.push(m)
    }else if(x.op==='say'){
     check(post.replies.length<60,'这条动态的回复已满');
     const to=post.replies.find(y=>y.id===x.target);if(to)check(!community.blocked(m.number,to.author.number),'无法回复');
     post.replies.push({id:randomUUID(),author:m,text:words(x.text),to:to?.author.nick,targetNumber:to?.author.number,at:t})
    }else if(x.op==='unsay'){post.replies=post.replies.filter(y=>y.id!==x.target||y.author.number!==m.number)}
    else throw Error('操作不可用');
    run('UPDATE moments SET body=? WHERE id=?',JSON.stringify(post),r.id)
   }
  }
  const muted=db.prepare('SELECT other FROM mute WHERE owner=?').all(m.number).map(r=>community.profile(r.other)).filter(Boolean);
  const posts=[];
  for(const {id,ref,owner,at,body} of db.prepare('SELECT * FROM moments ORDER BY at DESC').iterate()){
   if((!x.unified&&community.virtual(owner))||!can(m.number,owner,id))continue;
   const item=JSON.parse(body);
   item.likes=item.likes.filter(l=>!community.blocked(m.number,l.number));
   item.replies=item.replies.filter(l=>!community.blocked(m.number,l.author.number)&&(!l.targetNumber||!community.blocked(m.number,l.targetNumber)));
   posts.push({id,at,...item,open:!!community.virtual(owner)||!!one("SELECT 1 FROM audience WHERE id=?",id),mine:m.number===owner,ref:m.number===owner?ref:undefined});
   if(posts.length===100)break
  }
  return {posts,muted,auto:auto(scope)}
 }
 return {act,automatic:(scope,o,t)=>{if(auto(scope)&&o.status==='paid'&&o.hall)publish(scope,o,t,false)}}
}
module.exports={network,words,caption,diaryFor}
