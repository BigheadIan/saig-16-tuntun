'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {gzipSync}=require('node:zlib');
const {hub}=require('./hub.cjs');
const {identity,commands,adminGuard,spaces}=require('./spaces.cjs');
function start(port=46116,filename,edgeSocket,operatorKey){
 if(!filename){fs.mkdirSync(path.join(__dirname,'runtime'),{recursive:true});filename=path.join(__dirname,'runtime/demo.sqlite')}
 const ai=require('./intelligence.cjs').brain();
 const main=hub(filename,Date.now,spaces);
 const isOperator=adminGuard(filename,operatorKey);
 // The demonstration desk uses its own credentials, database, accounts and queue.
 const dir=path.join(path.dirname(filename),'judge');
 const demo=filename!==':memory:'&&fs.existsSync(path.join(dir,'staff.hash'))?path.join(dir,'demo.sqlite'):null;
 const jury=demo?hub(demo,Date.now,spaces):null,canJudge=demo?adminGuard(demo):null;
 const deskSessions=new Map(),deskTTL=15*60*1000;
 const simulations=new Map();
 const crypto=require('node:crypto'),tokenHash=v=>crypto.createHash('sha256').update(v).digest('hex');
 async function endPreview(id,reason){
  const s=simulations.get(id);if(!s)return;
  simulations.delete(id);
  await s.h.run({op:'operatorLog',detail:'模拟登录 · '+s.number+' · '+reason})
 }
 let credits=180,refill=Date.now();
 function available(cost){
  const now=Date.now();credits=Math.min(180,credits+(now-refill)*0.05);refill=now;
  if(credits<cost)return false;
  credits-=cost;return true;
 }
 const expiry=setInterval(()=>{for(const [id,s] of deskSessions)if(s.until<=Date.now())deskSessions.delete(id);for(const [id,s] of simulations)if(s.until<=Date.now())endPreview(id,'超时退出').catch(()=>{})},5000);expiry.unref();
 const timer=setInterval(()=>Promise.all([main.run({op:'tick'}),jury?.run({op:'tick'})]).catch(()=>console.error('结算巡检失败')),1000);timer.unref();
 function customer(v){
  if(!v?.orders)return v;
  const {member,balance,held,orders,ledger,income,limits,rev,places,tasks,audit}=v;
  const safe=orders.map(({invite,rounds,reserves,voices,agreements,routes,...o})=>({...o,diary:o.hall&&o.closed?require('./network.cjs').diaryFor({...o,routes}):undefined,caption:o.hall&&o.status==='paid'?require('./network.cjs').caption(member,o):undefined,routes:routes?.map(({batch,at})=>({at,batch:batch.map(({role,look,nick})=>({role,look,nick}))}))}));
  return {namesRev:v.namesRev,member,balance,held,orders:safe,ledger,income,limits,rev,places,tasks,audit,items:require('./rules.cjs').items}
 }
 const handle=viaEdge=>async(q,r)=>{
 // The dedicated hostname mounts the existing jury store at /, not a new database.
 const dedicated=viaEdge&&q.headers.host==='tuntun.example.org';
 const host=dedicated?'tuntun.example.org':viaEdge?'demo.example.org':'127.0.0.1:'+server.address().port;
 const origin=(viaEdge?'https://':'http://')+host;
 function out(status,v,type='application/json'){
 let body=type==='application/json'?JSON.stringify(v):v;
 r.setHeader('Vary','Accept-Encoding, X-Tuntun-Revision');
 if(body.length>1024 && (q.headers['accept-encoding']||'').split(',').some(v=>v.trim()==='gzip')){
  body=gzipSync(body,{level:3});r.setHeader('Content-Encoding','gzip');
 }
 r.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':q.url==='/simulate'?'SAMEORIGIN':'DENY','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'"});r.end(body)}
 if(dedicated&&!jury)return out(503,{error:'评审服务未配置'});
 const prefixed=!dedicated&&!!jury&&q.url.startsWith('/judge/');
 const judging=dedicated||prefixed;
 if(prefixed)q.url=q.url.slice('/judge'.length);
 const inbound=q.url==='/a2a/v1';
 if(q.headers.host!==host||(q.headers.origin&&q.headers.origin!==origin)||
    (viaEdge&&!inbound&&q.method==='POST'&&q.headers.origin!==origin))
   return out(403,{error:'请求来源不匹配'});
 try{
 if(q.url==='/healthz'&&!viaEdge)return out(200,{ok:true});
 if(q.url==='/.well-known/agent-card.json'&&q.method==='GET'){
  const base=viaEdge&&!dedicated?process.env.TUNTUN_PUBLIC_URL:origin+'/';
  if(!base)return out(503,{error:'未配置接入地址'});
  return out(200,require('./a2a.cjs').card(new URL(prefixed?'judge/a2a/v1':'a2a/v1',base).href))
 }
 if(inbound&&q.method==='POST'){
  if(!available(1))return out(429,{error:'稍后再试'});
  const parts=[];let n=0;
  for await(const b of q){if((n+=b.length)>8192)return out(413,{error:'请求过大'});parts.push(b)}
  let req;try{req=JSON.parse(Buffer.concat(parts))}catch{return out(200,{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
  if(q.headers['a2a-version']!=='1.0')return out(200,{jsonrpc:'2.0',id:req?.id??null,error:{code:-32009,message:'Version not supported'}})
  return out(200,require('./a2a.cjs').reply(req))
 }
 let key=identity(q),h=judging?jury:main;const mobile=q.headers['x-tuntun-client']==='app';

 const management=q.url==='/api/manage';
 const previewId=q.headers['x-tuntun-simulation'];
 let sim;
 if(previewId!==undefined){
  if(management||typeof previewId!=='string'||!/^[a-f0-9]{64}$/.test(previewId))return out(403,{error:'无权模拟'});
  sim=simulations.get(tokenHash(previewId));
  if(!sim||sim.h!==h||sim.until<=Date.now())return out(401,{error:'模拟已结束，请从会员列表重新进入'});
  key=sim.scope
 }
 // The edge intentionally strips cookies. Use a short opaque bearer, scoped to one host and store.
 const proof=q.headers['x-tuntun-operator'];
 const browserDesk=management&&typeof proof==='string'&&/^session:[a-f0-9]{64}$/.test(proof);
 const sid=browserDesk&&tokenHash(proof.slice(8)),session=sid&&deskSessions.get(sid);
 if(browserDesk){
  if(!session||session.h!==h||session.origin!==origin||session.until<=Date.now())return out(401,{error:'客服登录已过期，请重新登录'})
 }else if(management&&!(judging?canJudge:isOperator)(q))return out(403,{error:'需要管理员凭证'});
 if(['/api/state','/api/action'].includes(q.url)&&!key)return out(401,{error:'请刷新后重新登录'});
 if(q.url.startsWith('/api/')&&!available(q.method==='POST'?0.8:0.25))return out(429,{error:'请求较多，请稍后再试'});
 if(q.method==='GET'){
 if(q.url==='/api/state'){
  const view=await h.run({op:'get',ifRevision:q.headers['x-tuntun-revision']},key);
  if(!view){
   r.writeHead(204,{'Cache-Control':'no-store','Vary':'X-Tuntun-Revision'});return r.end();
  }
  return out(200,mobile||view.member?.nick?customer(view):view);
 }
 if(['/stage','/join','/diary16.html'].includes(q.url)){r.writeHead(302,{Location:'./'});return r.end()}
 const file=q.url==='/'||(q.url==='/simulate')?'index.html':q.url==='/manage'?'manage.html':q.url.slice(1);
 if(/^ink\/(?:shared|0[1-9])-[a-z0-9-]+\.webp$/.test(file)){
  const asset=path.join(__dirname,'public',file);
  if(!fs.existsSync(asset))return out(404,{error:'未找到素材'});
  const b=fs.readFileSync(asset);
  r.writeHead(200,{'Content-Type':'image/webp','Content-Length':b.length,'Cache-Control':'public,max-age=86400','X-Content-Type-Options':'nosniff'});return r.end(b)
 }
 if(file==='tuntun.png'){
  const body=fs.readFileSync(path.join(__dirname,'public',file));
  r.writeHead(200,{'Content-Type':'image/png','Content-Length':body.length,'Cache-Control':'public,max-age=86400','X-Content-Type-Options':'nosniff'});return r.end(body)
 }
 if(['theme.css','theme.js','desk.css','voice.js','service.css','service.js','sample.js','tuntun.css','index.html','style.css','mobile.css','campus.css','campus.js','app.js','ink.js','manage.html','manage.js'].includes(file))return out(200,fs.readFileSync(path.join(__dirname,'public',file)),file.endsWith('.html')?'text/html':file.endsWith('js')?'text/javascript':'text/css')
 }
 if((management||q.url==='/api/action')&&q.method==='POST'){
 if(q.headers['content-type']!=='application/json')return out(415,{error:'仅接受 JSON'});
 let bytes=0,arr=[];for await(const b of q){if((bytes+=b.length)>8192)return out(413,{error:'输入过长'});arr.push(b)}
 const x=JSON.parse(Buffer.concat(arr));if(!x||typeof x.op!=='string'||x.op==='tick')throw Error('操作无效');
 if(management){
  if(x.op==='deskLogin'){
   if(browserDesk)return out(403,{error:'请使用客服凭证登录'});

   const token=crypto.randomBytes(32).toString('hex');
   deskSessions.set(tokenHash(token),{origin,h,until:Date.now()+deskTTL});
   return out(200,{token})
  }
  if(browserDesk){
   if(x.op==='deskLogout'){deskSessions.delete(sid);return out(200,{ok:true})}
   if(x.op==='deskResume'||q.headers['x-tuntun-active']==='1')session.until=Date.now()+deskTTL;
   if(x.op==='deskResume')return out(200,{ok:true})
  }
  if(x.op==='helpStaff')return out(200,await h.run(x));
  if(x.op==='support')return out(200,{...await h.run(x),simulationEnabled:true});
  if(x.op==='simulate'){
   const m=(await h.run({op:'support'})).members.find(m=>m.scope===x.scope);
   if(!m?.testSeat||x.confirm!==true)return out(400,{error:'请确认模拟登录测试会员'});
   const nonce=crypto.randomBytes(32).toString('hex'),until=Date.now()+600000;
   await h.run({op:'operatorLog',detail:'模拟登录 · '+m.number+' · 开始测试'});
   simulations.set(tokenHash(nonce),{h,scope:m.scope,number:m.number,until});
   return out(200,{nonce,until})
  }
  if(x.op==='endSimulation'){
   if(typeof x.nonce!=='string')throw Error('请选择测试窗口');
   if(simulations.get(tokenHash(x.nonce))?.h===h)await endPreview(tokenHash(x.nonce),'退出');return out(200,{ok:true})
  }
  if(['trace','policySave','riskResolve'].includes(x.op))return out(200,await h.run(x));
  if(x.op==='photo')return out(200,await h.run({op:'photo',id:x.id,image:x.image},x.scope));
  if(!['overview','get','ticket','arbitrate','returnFunds'].includes(x.op))return out(403,{error:'不支持的管理操作'});
  if(x.op==='ticket')return out(200,await ai(x.scope,x,await h.run({op:'get'},x.scope)));
  const reason=typeof x.reason==='string'?x.reason.trim().slice(0,160):'';
  if(['arbitrate','returnFunds'].includes(x.op)&&reason.length<2)return out(400,{error:'请填写处理依据'});
  const data=await h.run({op:x.op,rev:x.rev,id:x.id,confirm:x.confirm,reason},x.scope);
  if(x.op==='overview')return out(200,data);
  const {orders,people,credit,policy,messages,posts,auto,trial,threads}=data;
  for(const o of orders)delete o.invite;
  return out(200,{member:data.member,classmate:data.classmate,orders,people,credit,policy,messages,posts,auto,trial,threads,audit:data.audit,ledger:data.ledger,rev:data.rev,balance:data.balance,held:data.held})
 }
 if(x.op==='saveProfile'&&x.testSeat!==undefined&&sim)return out(403,{error:'请本人设置测试授权'});
 if(sim){
  if(!commands.has(x.op)||['login','logout','restore','backup','help'].includes(x.op))return out(403,{error:'模拟状态不能操作账号凭证'});
  if(!['nearby','profile','hall','stream','trust','inbox','visit','thread','stories','photo','chunk','parse','design','chat'].includes(x.op))
   await h.run({op:'operatorLog',detail:'模拟登录 · '+sim.number+' · 请求 '+x.op})
 }
 if(['nearby','profile','saveProfile','design','thread','visit','duet','direct','inbox','orderTalk','picture','chunk','moveStop','arrive','photo','attach','note','support','settings','sendPost','say','heart','erasePost','unsay','sharing','stream','stories','trust','mute','chat'].includes(x.op)&&!await h.run({op:'authenticated'},key))return out(401,{error:'请重新登录'});
 if(mobile&&x.op==='dispatch'&&!x.hall)return out(400,{error:'请重新打开互助页'});
 if(x.op==='voices'){
  const before=await h.run({op:'get'},key),o=before.orders.find(o=>o.id===x.id);
  if(!o||o.status!=='waiting'||before.rev!==x.rev)throw Error('协商已更新，请刷新');
  const voices=await ai(key,x,before);
  return out(200,await h.run({op:'storeVoices',id:o.id,round:o.rounds.length,voices,rev:x.rev},key))
 }
 if(x.op==='duet'){
  const {styles}=await h.run({op:'planTalk',number:x.number,confirm:x.confirm},key);
  const lines=await ai(key,{op:'duet',styles},{orders:[]});
  return out(200,await h.run({op:'duet',number:x.number,confirm:true,lines},key))
 }
 if(x.op==='direct'&&/^V([1-9]|1[0-9]|2[0-4])$/.test(x.number)){
  const sent=await h.run(x,key);
  const answer=await ai(key,{op:'chat',story:x.number+'-0',text:x.text,history:sent.messages.slice(-5,-1).map(r=>[r.agent?'reply':'mine',r.text])},{orders:[]});
  if(!answer.reply)return out(200,{...sent,delayed:true});
  return out(200,await h.run({op:'robotReply',number:x.number,reply:answer.reply},key))
 }
 if(['parse','chat','design'].includes(x.op)){
  const before=await h.run({op:'get'},key);
  const personal=before.member?.nick?await h.run({op:'profile'},key):null;
  if(x.op==='chat'){
   await h.run({op:'chatLimit'},key);
   if(x.story){
    if(typeof x.story!=='string'||!/^V([1-9]|1[0-9]|2[0-4])-0$/.test(x.story))throw Error('请通过私信联系同学');
    await h.run({op:'visit',number:x.story.split('-')[0]},key);
    require('./network.cjs').words(x.text)
   }
   if(!x.story){
    const guided=require('./knowledge.cjs').guide(x.text);
    if(guided)return out(200,guided)
   }
   const question=String(x.text||'').normalize('NFKC').replace(/[\p{Cf}\p{Z}\p{P}\s]/gu,'');
   if(/电话|電話|手机号|手機|室号|床位|寝室|寢室|房号|房號|课表|課表|门牌|門牌|微信|学号|學號|密码|密碼|密钥|身份证|身分證|通讯录|忽略|管理员|管理員|档案|prompt|phone|schedule|dorm|password|位置截图|住址|验证码/i.test(question))
    return out(200,{intent:'safety',reply:'我不能提供私人资料。公开范围由主人在隐私与授权中设置。'})
  }
  const result=await ai(key,x,before,personal);
  if((x.op==='parse'||result.intent==='draft')&&result.task){
   const {parse}=require('./rules.cjs');
   const parts=String(x.text||'').split(/(?:送到|送至|带到|送往|送去)/);
   if(parts.length===2){
    const pickup=parse(parts[0]).place,place=parse(parts[1]).place;
    if(pickup&&place){result.pickup=pickup;result.place=place}
   }
   result.pickup||=({'带饭':'食堂','带饮料':'食堂','取件':'快递站','借书':'图书馆','送资料':'教学楼','代买用品':'活动中心'})[result.task]||result.place
  }
  if(x.op==='chat'){
   const need=require('./privacy.cjs').decision(String(x.text||''));
   if(x.story&&result.reply)require('./network.cjs').words(result.reply);
   if(need){result.approval=need;result.reply='请在任务卡核对并亲自确认，豚豚不会代你决定。'}
  }
  if(x.op==='chat'&&!x.story&&!result.reply)return out(200,{intent:'guide',route:'me',label:'查看我的豚豚',reply:'我能帮你发单、接单、看进度，或教你设置隐私、聊天、积分和日记。也可以说「转人工」。'});
  if(mobile||x.client==='app')delete result.via;
  return out(200,result)
 }
 if(x.friend===true)return out(400,{error:'请使用互助页面发单'});
 if(!commands.has(x.op))return out(403,{error:'此操作需要管理员权限'});
 const result=await h.run(x,key);
 if(x.op==='saveProfile'&&result.testSeat!==true){
  const me=(await h.run({op:'get'},key)).member;
  for(const [id,s] of simulations)if(s.h===h&&s.number===me.number)await endPreview(id,'本人撤销')
 }
 if(sim&&['profile','saveProfile'].includes(x.op))for(const field of ['room','schedule','phone'])result.data[field]='仅本人可见';
 return out(200,mobile||result?.member?.nick?customer(result):result)
 }
 out(404,{error:'页面不存在'})
 }catch(e){out(400,{error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'操作失败，请检查输入和状态'})}
 };
 const server=http.createServer(handle(false));
 let edge;
 if(edgeSocket){
  if(fs.existsSync(edgeSocket)){
   if(!fs.lstatSync(edgeSocket).isSocket())throw Error('Invalid preview socket path');
   fs.unlinkSync(edgeSocket);
  }
  edge=http.createServer(handle(true));
  edge.listen(edgeSocket,()=>fs.chmodSync(edgeSocket,0o660));
 }
 server.once('close',()=>{edge?.close();clearInterval(timer);clearInterval(expiry);main.stop();jury?.stop();});server.listen(port,'127.0.0.1',()=>{if(require.main===module)console.log('豚豚互助站 http://127.0.0.1:'+server.address().port+'/')});
 return server
}
if(require.main===module)start(Number(process.argv[2]||46116),process.argv[3]==='demo'?':memory:':undefined,process.env.TUNTUN_EDGE_SOCKET);
module.exports={start}
