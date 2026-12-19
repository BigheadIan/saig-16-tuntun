const {attachPhoto}=require('./handoff.cjs');
const test=require('node:test'),a=require('node:assert/strict'),{hub}=require('../hub.cjs'),{spaces}=require('../spaces.cjs'),{parse}=require('../rules.cjs');
const A='a'.repeat(64),B='b'.repeat(64),C='c'.repeat(64);
const dispatch={op:'dispatch',card:parse('咖啡送到图书馆 12:30，5积分'),money:true,location:true,friend:true,rev:0};
function fixture(t){
 let now=Date.now();const h=hub(':memory:',()=>now,spaces);t.after(()=>h.stop());
 const run=(scope,op,x={})=>h.run({op,confirm:true,...x},scope);
 return {run,advance:ms=>now+=ms}
}
test('Friends: single recipient, roles, version checks, settlement, independent ratings',async t=>{
 const {run}=fixture(t);
 const sent=await run(A,'dispatch',dispatch),{id,invite:ticket}=sent.orders[0];
 const preview=await run(B,'previewInvite',{ticket});a.deepEqual(Object.keys(preview).sort(),['card','deadline','id']);
 await a.rejects(run(A,'join',{ticket,rev:1}));
 const claims=await Promise.allSettled([B,C].map(k=>run(k,'join',{ticket,rev:0})));
 a.deepEqual(claims.map(x=>x.status),['fulfilled','rejected']);a.equal(claims[0].value.orders[0].invite,undefined);
 await a.rejects(run(C,'previewInvite',{ticket}));await a.rejects(run(B,'confirm',{id,rev:1}));
 await run(A,'confirm',{id,rev:2});await a.rejects(run(A,'deliver',{id,rev:3}));
 await attachPhoto(run,B,{id,rev:2});await run(B,'deliver',{id,rev:3});await a.rejects(run(B,'release',{id,rev:4}));
 await run(A,'release',{id,rev:5});await a.rejects(run(A,'release',{id,rev:6}));
 let s=await run(A,'rate',{id,rev:6,stars:4});a.equal(s.balance,295);a.equal(s.held,0);
 a.equal((await run(B,'get')).orders[0].ownerStars,undefined);
 const b=await run(B,'rate',{id,rev:6,stars:5});
 a.equal(b.balance,305);a.equal(b.orders[0].ownerStars,4);a.equal(b.orders[0].helperStars,5);
 a.equal((await run(C,'get')).orders.length,0);await run(B,'dispatch',{...dispatch,rev:b.rev});
});
test('Friends: cancellation, expiry, both ledgers updated on dispute refund',async t=>{
 const {run,advance}=fixture(t);let s=await run(A,'dispatch',dispatch);
 const dead=s.orders[0].invite;advance(600001);await a.rejects(run(B,'join',{ticket:dead,rev:0}));
 s=await run(A,'get');a.equal(s.balance,300);
 s=await run(A,'dispatch',{...dispatch,rev:s.rev});const {id,invite}=s.orders[0];
 await run(B,'join',{rev:0,ticket:invite});await run(A,'confirm',{id,rev:4});
 s=await run(B,'challenge',{id,rev:2});a.equal(s.orders[0].status,'disputed');
 await run(A,'returnFunds',{id,rev:6});a.equal((await run(B,'get')).orders[0].status,'refunded');
 a.equal((await run(A,'get')).balance,300);
 s=await run(A,'dispatch',{...dispatch,rev:7});await run(A,'cancel',{id:s.orders[0].id,rev:s.rev});await a.rejects(run(C,'join',{rev:0,ticket:s.orders[0].invite}));
});
test('Member restore transfers only the requested account and invalidates rotated code',async t=>{
 const {run}=fixture(t);const owner=await run(A,'dispatch',dispatch);
 const {code}=await run(A,'backup');a.equal(code.length,32);
 const {session}=await run(C,'restore',{code});
 const digest=require('node:crypto').createHash('sha256').update(session).digest('hex');
 a.equal((await run(digest,'get')).member.number,owner.member.number);
 a.equal((await run(digest,'get')).orders[0].id,owner.orders[0].id);
 await run(digest,'backup');await a.rejects(run(B,'restore',{code}));
});
async function signed(t){
 const fixtureState=fixture(t),keys={};
 for(const k of [A,B,C]){
  const res=await fixtureState.run(k,'login',{username:k[0],password:'test'});
  keys[k]=require('node:crypto').createHash('sha256').update(res.session).digest('hex')
 }
 return {...fixtureState,run:(who,...args)=>fixtureState.run(keys[who],...args)}
}
test('大厅：明确授权、匿名最小字段、并发仅一位成功、双端各有日记和独立账本',async t=>{
 const {run}=await signed(t);
 const card={...dispatch,friend:false,hall:true,audience:'public',rev:1};
 await run(A,'circle',{rev:0,on:true});await run(B,'circle',{rev:0,on:true});
 await a.rejects(run(A,'dispatch',card));
 const s=await run(A,'dispatch',{...card,publishCard:true}),{id}=s.orders[0];
 a.equal(s.orders[0].invite,undefined);a.deepEqual(Object.keys(s.orders[0].sender).sort(),['look','nick','number','role']);
 a.deepEqual(await run(A,'hall'),[]);a.equal((await run(C,'hall'))[0].id,id);
 const list=await run(B,'hall');a.deepEqual(Object.keys(list[0]).sort(),['card','deadline','id','sender']);
 await a.rejects(run(A,'claim',{id,rev:2}));
 await a.rejects(run(B,'claim',{id,rev:1,confirm:false}));
 const r=await Promise.allSettled([run(B,'claim',{id,rev:1}),run(C,'claim',{id,rev:0})]);
 a.deepEqual(r.map(x=>x.status),['fulfilled','rejected']);a.deepEqual(await run(C,'hall'),[]);
 await a.rejects(run(A,'deliver',{id,rev:3}));await a.rejects(run(B,'release',{id,rev:2}));
 await run(A,'confirm',{id,rev:3});await attachPhoto(run,B,{id,rev:3});await run(B,'deliver',{id,rev:4});
 const paid=await run(A,'release',{id,rev:6}),b=await run(B,'get');
 a.deepEqual([paid.balance,paid.held,b.balance,b.income],[295,0,305,5]);
 for(const state of [paid,b])a.equal(state.posts[0].id,id);
 await run(A,'like',{id,rev:7});a.equal((await run(B,'get')).posts[0].liked,undefined);
 const second=await run(B,'dispatch',{...card,publishCard:true,rev:b.rev});
 a.equal((await run(A,'claim',{id:second.orders[0].id,rev:8})).orders[0].side,'peer')
});
test('大厅：未公开订单不出现，撤回或超时后无法接单，退款不重复',async t=>{
 const {run,advance}=await signed(t);
 const privateOrder=(await run(A,'dispatch',dispatch)).orders[0];
 await a.rejects(run(B,'claim',{id:privateOrder.id,rev:0}));a.deepEqual(await run(B,'hall'),[]);
 await run(A,'cancel',{id:privateOrder.id,rev:1});
 const opts={...dispatch,hall:true,audience:'public',friend:false,publishCard:true,quick:true};
 const x=await run(A,'dispatch',{...opts,rev:2});
 await run(A,'cancel',{id:x.orders[0].id,rev:3});a.deepEqual(await run(C,'hall'),[]);
 const y=await run(A,'dispatch',{...opts,rev:4});advance(16000);a.deepEqual(await run(C,'hall'),[]);
 await a.rejects(run(C,'claim',{id:y.orders[0].id,rev:0}));
 a.equal((await run(A,'get')).balance,300)
})
test('注册仅赠送一次，换机重登、重启后保留余额和外观；退出撤销本机',async t=>{
 const dir=require('node:fs').mkdtempSync('/tmp/tt-member-');
 let h=hub(dir+'/state.db',Date.now,spaces);
 t.after(async()=>{await h.stop();require('node:fs').rmSync(dir,{recursive:true,force:true})});
 const login=password=>h.run({op:'login',username:'测试同学',password},A);
 const key=r=>require('node:crypto').createHash('sha256').update(r.session).digest('hex');
 const first=await login('a');a.equal(first.created,true);
 const one=await h.run({op:'get'},key(first));a.equal(one.balance,300);a.ok(one.member.nick);
 await h.run(dispatch,key(first));
 await h.stop();h=hub(dir+'/state.db',Date.now,spaces);
 await a.rejects(login('wrong'));
 const second=await login('a');a.equal(second.created,false);
 const back=await h.run({op:'get'},key(second));
 a.deepEqual([back.balance,back.held,back.member],[295,5,one.member]);
 await h.run({op:'logout'},key(first));
 a.equal((await h.run({op:'get'},key(first))).member.nick,undefined);
 a.equal((await h.run({op:'get'},key(second))).balance,295)
});

test('同时打开双方评分卡可各提交一次，其他过期请求仍拒绝',async t=>{
 const {run}=fixture(t);
 const {id,invite:ticket}=(await run(A,'dispatch',dispatch)).orders[0];
 await run(B,'join',{ticket,rev:0});await run(A,'confirm',{id,rev:2});await attachPhoto(run,B,{id,rev:2});await run(B,'deliver',{id,rev:3});
 await run(A,'release',{id,rev:5});
 const ar=(await run(A,'get')).rev,br=(await run(B,'get')).rev;
 await a.rejects(run(A,'rate',{id,rev:ar-1,stars:3}));
 const [b,v]=await Promise.all([run(B,'rate',{id,rev:br,stars:5}),run(A,'rate',{id,rev:ar,dimensions:[5,4,3]})]);
 a.deepEqual([v.orders[0].ownerStars,v.orders[0].helperStars,v.balance,b.balance],[4.1,5,295,305]);
 await a.rejects(run(A,'rate',{id,rev:v.rev,stars:2}));await a.rejects(run(B,'rate',{id,rev:b.rev,stars:2}));
});
