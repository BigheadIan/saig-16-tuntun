const {attachPhoto}=require('./handoff.cjs');
const test=require('node:test'),a=require('node:assert/strict'),{hub}=require('../hub.cjs'),{spaces}=require('../spaces.cjs'),{parse}=require('../rules.cjs');
async function rig(t,count=3){
 let time=Date.now();const h=hub(':memory:',()=>time,spaces);t.after(()=>h.stop());
 const keys=[],users=[];
 for(let i=0;i<count;i++){
  const res=await h.run({op:'login',username:'classmate'+i,password:'abc'},'a'.repeat(64));
  keys.push(require('node:crypto').createHash('sha256').update(res.session).digest('hex'))
 }
 const run=(i,op,x={})=>h.run({op,...x},keys[i]);
 const act=async(i,op,x={})=>{const s=await run(i,'get');return run(i,op,{rev:s.rev,confirm:true,id:s.orders[0]?.id,...x})};
 const send=(i=0)=>act(i,'dispatch',{card:parse('咖啡送到图书馆 12:30，5积分'),money:true,location:true,hall:true,publishCard:true});
 const staff=(op='support',x={})=>h.run({op,...x});
 return {act,send,run,staff,advance:ms=>time+=ms}
}
test('真实 A2A 消息标识、三人首轮、扩散、抢单权限和新邀请停止',async t=>{
 const {run,act,send,advance}=await rig(t,9);
 await act(8,'settings',{area:'图书馆',likes:'带饮料',open:true});
 const o=(await send()).orders[0],batch=o.routes[0].batch;
 a.equal(batch.length,3);a.equal(batch[0].number,(await run(8,'get')).member.number);
 a.equal(new Set(batch.map(m=>m.a2a.response)).size,3);
 const who=async()=>Promise.all(Array.from({length:8},(_,i)=>run(i+1,'hall').then(x=>x.length?i+1:null)));
 const initial=await who();a.equal(initial.filter(Boolean).length,3);
 const alerts=await run(8,'hall',{alertsOnly:true});
 a.deepEqual(alerts,[{id:o.id,deadline:o.deadline,item:o.card.item,time:o.card.time,amount:o.card.amount}]);
 a.deepEqual(await run(0,'hall',{alertsOnly:true}),[]);
 a.deepEqual(await run(initial.indexOf(null)+1,'hall',{alertsOnly:true}),[]);
 await a.rejects(act(initial.indexOf(null)+1,'claim',{id:o.id}));
 advance(20000);a.equal((await who()).filter(Boolean).length,6);
 advance(40001);a.equal((await who()).filter(Boolean).length,8);
 await act(1,'claim',{id:o.id});advance(10000);a.equal((await who()).filter(Boolean).length,0)
});
test('同单留言、双方回报、复核、共享边界和风控工单持久裁定',async t=>{
 const {act,run,send,staff}=await rig(t);
 await run(0,'sharing',{on:true});
 for(let i=0;i<3;i++){
  const id=(await send()).orders[0].id;
  await act(1,'claim',{id});await act(0,'confirm');
  await act(1,'arrive');await a.rejects(act(1,'arrive'));await act(0,'arrive');
  await act(0,'note',{text:'我在门口'});a.equal((await run(1,'get')).orders[0].notes.length,1);
  await a.rejects(act(2,'chunk',{id,index:0,data:'invalid'}));await a.rejects(act(2,'photo',{id}));
  await attachPhoto(act,1);await act(1,'deliver');await act(0,'release');await act(0,'rate',{stars:5});await act(1,'rate',{stars:4});
 }
 const v=await staff();a.equal(v.virtual.length,24);a.ok(v.orders.some(o=>o.virtual&&o.status==='disputed'));
 const ticket=v.cases.find(x=>x.origin==='member');a.equal(ticket.ids.length,3);
 for(const id of ticket.ids){
  const matches=v.orders.filter(o=>o.id===id);a.equal(matches.length,1);
  const {review}=matches[0];a.equal(review.sender,(await run(0,'get')).member.number);
  a.equal(review.recipient,(await run(1,'get')).member.number);
  a.equal(review.ownerStars,5);a.equal(review.helperStars,4);
  a.ok(review.closed);a.equal(review.place,'图书馆');a.equal(review.notes,undefined)
 }
 a.ok(v.orders.filter(o=>o.virtual).every(o=>!o.review));
 a.equal((await run(1,'trust')).mine.count,3);
 await staff('riskResolve',{id:ticket.id,result:'confirmed',confirm:true,note:'已回访双方'});
 a.equal((await run(1,'trust')).mine.count,0);a.equal((await run(1,'get')).balance,315);
 await a.rejects(staff('riskResolve',{id:ticket.id,result:'cleared',confirm:true,note:'不能重复'}));
 await a.rejects(staff('policySave',{policy:{repeat:1},confirm:true}));
 a.equal((await staff('policySave',{policy:{...v.policy,repeat:5},confirm:true})).policy.repeat,5);
 const posts=(await run(1,'stream')).posts;a.equal(posts.length,3);a.equal(posts[0].ref,undefined);
 a.equal((await run(2,'stream')).posts.length,0);await a.rejects(run(2,'say',{id:posts[0].id,text:'问候'}));
 await run(1,'say',{id:posts[0].id,text:'谢谢你'});a.equal((await run(0,'stream')).posts[0].replies.length,1);
 await run(0,'erasePost',{id:posts[0].id,confirm:true});a.equal((await run(1,'stream')).posts.length,2)
});
test('A2A 1.0 card + JSON-RPC SendMessage，不允许 A2A 直接放款',async t=>{
 const server=require('../server.cjs').start(0,':memory:');await require('node:events').once(server,'listening');t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const card=await (await fetch(root+'/.well-known/agent-card.json')).json();
 const msg=require('../a2a.cjs').envelope({type:'OFFER',candidate:1,card:parse('咖啡送到图书馆 12:30，5积分')});
 async function send(x){return (await fetch(card.supportedInterfaces[0].url,{method:'POST',headers:{'A2A-Version':'1.0','Content-Type':'application/json'},body:JSON.stringify(x)})).json()}
 const res=await send(msg);a.equal(res.id,msg.id);a.equal(res.result.message.role,'ROLE_AGENT');a.equal(res.result.message.parts[0].data.type,'PROPOSE');
 a.equal((await send({...msg,method:'release'})).error.code,-32601)
})
test('忙碌邀请有本人可见的 A2A 回执，自动递补，扩散后不重复且不影响信用',async t=>{
 const {run,act,send,advance,staff}=await rig(t,5);
 const busy=[['12:15','12:45']];
 const set=x=>act(1,'settings',{area:'图书馆',likes:'带饮料',open:true,busy:x});
 const replies=(i,x={})=>run(i,'hall',{repliesOnly:true,...x});
 await set(busy);
 a.deepEqual((await run(1,'trust')).prefs.busy,busy);
 const before=(await run(1,'trust')).mine;
 const o=(await send()).orders[0];
 a.equal(o.routes.flatMap(r=>r.batch).length,3);a.equal(o.routes.length,2);
 for(const i of [2,3,4])a.equal((await run(i,'hall'))[0].id,o.id);
 const inbox=await run(1,'hall',{withReplies:true});
 a.equal(inbox.offers.length,0);
 const r=inbox.latest;
 a.equal(r.id,o.id);a.equal(r.sender,o.sender.nick);a.equal(r.time,'12:30');a.equal(r.amount,5);
 a.ok(r.response);a.match(r.reply,/不方便/);a.match(r.reason,/忙碌/);
 a.doesNotMatch(JSON.stringify(o),/12:15|忙碌|不方便/);
 a.doesNotMatch(JSON.stringify((await staff()).members),/12:15/);
 for(const i of [0,2])a.deepEqual((await replies(i,{number:(await run(1,'get')).member.number})).entries,[]);
 await set([]);advance(21000);await run(1,'hall');advance(40000);
 a.equal((await run(1,'hall')).length,0);
 await a.rejects(act(1,'claim',{id:o.id}));
 await act(2,'claim',{id:o.id});
 a.deepEqual((await replies(1)).entries,[r]);
 a.deepEqual((await run(1,'trust')).mine,before);
 const s=await run(1,'get');a.equal(s.orders.length,0);a.equal(s.balance,300);a.equal(s.held,0)
});
test('时段精确到分钟、可跨午夜，结束时可接；仅记录实际收到的邀请',async t=>{
 const {run,act,send,advance}=await rig(t,2);
 const set=(busy,open=true)=>act(1,'settings',{open,busy});
 for(const bad of [[['09:00','09:00']],[['24:30','13:00']],['随意'],null])await a.rejects(set(bad));
 await set([['12:00','12:30']]);
 const normal=(await send()).orders[0];a.equal(normal.routes[0].batch.length,1);
 await act(0,'cancel',{id:normal.id});
 await set([['12:30','13:00']],false);await send();
 const records=()=>run(1,'hall',{repliesOnly:true});
 a.equal((await records()).entries.length,0);
 await set([['12:30','13:00']]);advance(20000);await run(1,'hall');
 a.equal((await records()).entries.length,1);
 await set([['22:00','13:00']]);
 const o=(await send()).orders[0];a.equal(o.routes[0].batch.length,0);
 advance(601000);await run(0,'get');const list=await records();
 a.equal(list.entries.length,2);a.equal(list.entries[0].id,o.id);
 a.deepEqual((await run(1,'hall',{repliesOnly:true,before:list.entries[0].seq})).entries,list.entries.slice(1))
});

test('交付照必须由接单人在本单独立上传，聊天图片不算，上传后仍须本人确认',async t=>{
 const {act,run,send}=await rig(t);
 const id=(await send()).orders[0].id;
 await act(1,'claim',{id});await act(0,'confirm');
 const {data}=require('./handoff.cjs');
 await a.rejects(act(1,'deliver',{proof:true}),/交付照/);
 await a.rejects(act(0,'chunk',{index:0,data}));
 const {key}=await act(1,'chunk',{index:0,data,picture:true});
 await act(1,'picture',{key});
 await a.rejects(act(1,'deliver'),/交付照/);
 const before=await attachPhoto(act,1);
 a.equal(before.orders[0].status,'meeting');a.ok(before.orders[0].proof);
 a.equal((await run(0,'photo',{id})).image,'data:image/jpeg;base64,'+data);
 await a.rejects(run(2,'photo',{id}));
 await a.rejects(act(0,'deliver'));await a.rejects(act(0,'release'));
 a.equal((await act(1,'deliver')).orders[0].status,'delivered');
 a.equal((await run(0,'get')).held,5)
});
