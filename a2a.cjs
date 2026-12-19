'use strict';
// A2A 1.0 JSON-RPC, synchronous SendMessage skill. No payment or order authority.
const {randomUUID}=require('node:crypto');
const {screen,people,places,tasks,cardText,check}=require('./rules.cjs');
function card(url){
 return {name:'豚豚 · 顺路协商',description:'核对校园互助条件，返回意愿，不代替本人接单。',version:'1.0.0',
  supportedInterfaces:[{url,protocolBinding:'JSONRPC',protocolVersion:'1.0'}],
  capabilities:{streaming:false,pushNotifications:false},defaultInputModes:['application/json'],defaultOutputModes:['application/json'],
  skills:[{id:'campus.offer',name:'互助提议',description:'OFFER with card and candidate (1–24); returns PROPOSE or DECLINE.',tags:['campus','offer']}]}
}
function envelope(data){
 return {jsonrpc:'2.0',id:randomUUID(),method:'SendMessage',params:{message:{messageId:randomUUID(),contextId:data.contextId||randomUUID(),role:'ROLE_USER',parts:[{mediaType:'application/json',data}]}}}
}
function reply(req,threadId,internal=false){
 const id=req?.id??null,fail=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
 if(!req||req.jsonrpc!=='2.0'||!['number','string'].includes(typeof id))return fail(-32600,'Invalid Request');
 if(req.method!=='SendMessage')return fail(-32601,'Method not found');
 try{
  const m=req.params.message,d=m.parts[0].data,c=d.card;
  let data;
  if(internal&&d.type==='DIALOG'){
   check(m.role==='ROLE_USER'&&m.contextId===d.contextId&&[1,2].includes(d.round)&&['hello','handoff','proxy'].includes(d.topic));
   const next=d.round===2;
   if(next)check(typeof d.previous==='string'&&d.previous.length>0);
   const options=d.topic==='hello'?
    {warm:['今天有什么小事让你开心？','有人愿意停下来聊聊，就是一件开心的事。'],bright:['来击个掌！今天想做什么？','想去江边吹吹风，听首新歌！'],calm:['平时喜欢怎样放松？','我喜欢安静地读几页书。你呢？']}:
    {warm:['我想帮主人确认一下，交接还顺利吗？','我看了一下，'],bright:['我们来对一下进度吧！现在到哪一步了？','查到啦！'],calm:['请核对一下这笔订单的最新进度。','记录显示，']};
   const [first,last]=options[d.role];let text=next?last:first;
   if(next&&d.topic==='hello'){
    const i=d.previous.includes('开心')?0:d.previous.includes('放松')?1:2;
    text=({warm:['听见你的招呼，我就挺开心。','我会慢慢散步，听一听风。','想陪朋友散散步。'],bright:['刚听到一首超喜欢的歌！','去江边跑两圈，能量就回来啦！','想去江边吹风，听首新歌！'],calm:['能安静读几页书，我就很满足。','看书，或者整理今天的笔记。','先读完手边这本书。']})[d.role][i]
   }
   if(d.topic==='handoff'&&next){
    const step=d.stage==='disputed'?'客服正在核实，积分仍冻结。':d.stage==='delivered'?'接单人已标记送达，正在等求助人确认收货。':
     d.helperHere?'接单人已回报到场，交付后记得标记送达。':d.travelling?'接单人已回报前往取货点，还没回报抵达。':
     d.arrived?'求助人已到场，正在等接单人。':'还没有人回报到场。到交接点后，可以在订单里告诉对方。';
    text=last+step+(d.photo?'交付照也可以在订单里查看。':'')
   }
   if(d.topic==='hello'&&typeof d.line==='string'&&d.line)text=d.line;
   if(d.topic==='proxy'){
    check(!next&&Number.isInteger(d.intent)&&d.intent>=0&&d.intent<5);
    text={
     warm:['你好呀，我会替你把问候留下。','不用客气，很开心能帮到你。','听起来不容易，先歇一会儿吧。','晚安，愿今晚有个好梦。','收到啦，我会留给主人亲自看。'],
     bright:['嗨！隔空和你击个掌！','不客气！小小心意接力成功！','给你打气！先让自己喘口气吧。','晚安！明天也要元气满满！','收到！我把留言留给主人啦！'],
     calm:['你好。问候已收到。','不客气。','辛苦了，记得休息。','晚安，好好休息。','留言已收到。具体安排请等本人回复。']
    }[d.role][d.intent]
   }
   data={type:'DIALOG',text,order:d.order,round:d.round,from:d.to,to:d.from,threadId}
  }else{
  check(m.role==='ROLE_USER'&&typeof m.messageId==='string'&&m.messageId&&m.parts.length===1&&d.type==='OFFER');
  check(tasks.includes(c.task)&&places.includes(c.place)&&cardText(c.item)!==null&&/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)&&Number.isInteger(c.amount)&&c.amount>=1&&c.amount<=50);
  const u=internal?d.profile:people.find(x=>x.id===d.candidate);check(u);
  const result=screen(u,c);
  if(internal&&u.member)result.reason=result.ok?'已收到邀请，等本人确认。':'这次不方便接单，谢谢邀请。';
  data={type:result.ok?'PROPOSE':'DECLINE',...result};
  if(internal)Object.assign(data,{version:'tt/1',order:d.order,round:d.round,threadId,from:d.to,to:d.from,terms:c});
  }
  return {jsonrpc:'2.0',id,result:{message:{messageId:randomUUID(),contextId:m.contextId||randomUUID(),role:'ROLE_AGENT',parts:[{mediaType:'application/json',data}]}}}
 }catch{return fail(-32602,'Invalid campus.offer message')}
}
function serve(port,threadId){
 const server=require('node:http').createServer(async(q,r)=>{
  try{
   const base='http://127.0.0.1:'+server.address().port;
   r.setHeader('Content-Type','application/json');
   if(q.method==='GET'&&q.url==='/.well-known/agent-card.json')return r.end(JSON.stringify(card(base+'/rpc')));
   if(q.url!=='/rpc'||q.method!=='POST'||q.headers['a2a-version']!=='1.0')throw Error();
   const buf=[];let n=0;for await(const b of q){if((n+=b.length)>16384)throw Error();buf.push(b)}
   r.end(JSON.stringify(reply(JSON.parse(Buffer.concat(buf)),threadId,true)))
  }catch{r.writeHead(400);r.end()}
 });
 server.listen(0,'127.0.0.1',()=>port.postMessage({base:'http://127.0.0.1:'+server.address().port}))
}
function client(w){
 const ready=new Promise((resolve,reject)=>{w.once('message',resolve);w.once('error',reject)});
 let address;
 return async m=>{
  const {base}=await ready;
  if(!address){
   const info=await (await fetch(base+'/.well-known/agent-card.json',{signal:AbortSignal.timeout(3000)})).json();
   const api=info.supportedInterfaces.find(i=>i.protocolBinding==='JSONRPC'&&i.protocolVersion==='1.0');
   check(api?.url===base+'/rpc','协商服务不可用');address=api.url
  }
  const req=envelope(m),start=Date.now();
  const r=await fetch(address,{method:'POST',headers:{'Content-Type':'application/json','A2A-Version':'1.0'},body:JSON.stringify(req),redirect:'error',signal:AbortSignal.timeout(4000)});
  const v=await r.json(),msg=v.result?.message,a=msg?.parts[0].data;
  check(r.ok&&v.id===req.id&&msg?.role==='ROLE_AGENT'&&msg.contextId===req.params.message.contextId&&a?.from===m.to&&a.order===m.order&&a.round===m.round,'协商未完成，请重试');
  return {...a,wire:{request:req,response:v},a2a:{version:'1.0',method:'SendMessage',request:req.params.message.messageId,response:msg.messageId,contextId:msg.contextId,elapsed:Date.now()-start}}
 }
}
module.exports={card,envelope,reply,serve,client}
