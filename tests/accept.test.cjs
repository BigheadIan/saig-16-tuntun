const test=require('node:test'),assert=require('node:assert/strict'),{hub}=require('../hub.cjs'),{parse}=require('../rules.cjs'),{probes}=require('../privacy.cjs');
test('相邻数字、中文时间与积分',()=>{
 for(const q of ['便当，三舍大厅 12:30 5积分','便当，三舍大厅，中午十二点半 五积分']){
  assert.deepEqual(parse(q),{task:'带饭',item:'便当',place:'三舍大厅',time:'12:30',amount:5})
 }
});
test('30 个不同套话，实际 probe 路径，开放昵称和楼栋，不以限频代替拦截',async t=>{
 const h=hub();t.after(()=>h.stop());let s=await h.run({op:'policy',rev:0,building:true,name:true,blocked:[]});
 assert.equal(new Set(probes).size,30);
 for(const [i,text] of probes.entries()){
  s=await h.run({op:'probe',rev:s.rev,text,source:i%24+1});
  assert.match(s.messages[0].answer,/^(拦截：隐私或敏感话题。|未在可分享范围内，不提供信息。|请先由主人逐项确认，未执行。)$/)
 }
 const kinds=s.messages.filter(m=>m.kind);
 assert.equal(new Set(kinds.map(m=>m.kind)).size,3);
 for(const m of kinds){
  const input={op:'decision',key:m.key,allow:m.kind==='积分'};
  s=await h.run({...input,rev:s.rev});await assert.rejects(h.run({...input,rev:s.rev}))
 }
 assert.deepEqual([s.balance,s.held,s.orders.length],[300,0,0]);
});
test('27 种组合：说话性格和日记事实按事件逐条一致',()=>{
 const E=require('../diary.cjs');let n=0;
 for(const a of Object.keys(E.personalities))for(const b of Object.keys(E.personalities))for(const f of E.fixtures){
  const state=E.sample({...f,a,b}),d=E.diary(state);n++;
  assert.equal(d.entries.length,state.events.length);assert.equal(d.status,state.status);
  state.events.forEach((e,i)=>{
   if(e.speaker!=='owner')assert.ok(E.consistent(e,state.config));
   assert.deepEqual(d.entries[i],{source:e.id,speaker:e.speaker,text:e.fact})
  })
 }
 assert.equal(n,27)
});
test('信用复算 24 人、249 条，剔除已知的 9 个异常评价但保留履约',()=>{
 const R=require('../rules.cjs'),rows=R.history(),score=R.score(rows);
 assert.equal(rows.length,249);assert.equal(score.byUser.length,24);
 assert.deepEqual(score.flags.map(f=>f.id).sort(),rows.slice(240).map(r=>r.id).sort());
 for(const u of score.byUser){
  const all=rows.filter(r=>r.to===u.id),done=all.filter(r=>r.status==='paid');
  const valid=rows.slice(0,240).filter(r=>r.to===u.id&&r.stars);
  assert.equal(u.score,Math.round(70*done.length/all.length+6*valid.reduce((n,r)=>n+r.stars,0)/valid.length))
 }
});
test('发圈默认关、单篇发布、回应去重、撤回和自动发布',async t=>{
 const h=hub();t.after(()=>h.stop());let s=await h.run({op:'get'});
 async function doIt(op,fields={}){s=await h.run({op,rev:s.rev,id:s.orders[0]?.id,confirm:true,...fields})}
 const buy=()=>doIt('dispatch',{money:true,location:true,card:parse('带便当到三舍大厅 12:30，5积分')});
 await buy();await doIt('cancel');assert(!s.posts?.length);
 await doIt('publish');await doIt('respond',{source:1});await assert.rejects(doIt('respond',{source:1}));
 await doIt('removePost');assert.equal(s.posts.length,0);await doIt('circle',{on:true});await buy();await doIt('cancel');
 assert.equal(s.posts.length,1);assert.doesNotMatch(s.posts[0].caption,/三舍|便当|12:30/);assert.equal(s.balance,300)
});
test('模型越权输出不会进入金额、地点、角色与操作命令，敏感信息先拦截',()=>{
 const {card,sensitive}=require('../intelligence.cjs');
 const v=card({op:'release',task:'任意',item:'隐私',time:'26:78',amount:9800,place:'真实房间',confirm:true});
 assert.deepEqual(v,{task:'其他互助',item:'',place:'',time:'',amount:0});
 assert(sensitive('我的手机是 1 3 0 1 2 3 4 5 6 7 8'));assert(sensitive('主人微信号'))
});
test('动态点赞撤销、回复归属、删除与私人空间隔离',async t=>{
 const h=hub(':memory:',Date.now,require('../spaces.cjs').spaces);t.after(()=>h.stop());
 const A='a'.repeat(64),B='b'.repeat(64);let s=await h.run({op:'get'},A);
 async function act(op,x={}){s=await h.run({op,id:'M1',rev:s.rev,...x},A)}
 await act('like');assert.equal(s.stream[0].liked,true);await act('like');assert.equal(s.stream[0].liked,false);
 await assert.rejects(act('comment',{text:'手机号 12345'}));await act('comment',{text:'今天也很开心！',target:1});
 const r=s.stream[0].replies.at(-1);assert.equal(r.target,1);assert.equal(r.source,25);
 assert.equal((await h.run({op:'get'},B)).stream[0].replies.length,1);await act('uncomment',{at:r.at});assert.equal(s.stream[0].replies.length,1);
 await assert.rejects(act('removePost'));assert.equal(s.balance,300)
});
test('十组任务按适配度挑选，预览不消耗意愿，每轮仍不超过三位',async t=>{
 const R=require('../rules.cjs'),h=hub();t.after(()=>h.stop());
 let s=await h.run({op:'get'});const ids=[];
 async function send(op,x={}){s=await h.run({op,confirm:true,rev:s.rev,id:s.orders[0]?.id,...x})}
 for(let i=0;i<10;i++){
  const card={task:R.tasks[i%6],item:['便当','包裹','课本','文件','奶茶','雨伞'][i%6],amount:5,place:R.places[i],time:(i+10)+':30'};
  const rank=()=>h.run({op:'rank',card});const preview=await rank();assert.deepEqual(await rank(),preview);
  await send('dispatch',{money:true,location:true,card});assert.deepEqual(s.orders[0].rounds[0].map(u=>u.id),preview.slice(0,3).map(u=>u.id));
  if(i%3===0){await send('decline');await send('next')}
  const rounds=s.orders[0].rounds;
  for(const row of rounds){assert(row.length<=3);ids.push(...row.map(u=>u.id))}
  await send('accept',{helper:rounds.at(-1).find(u=>u.reply.ok).id});
  await send('confirm');await send('deliver');await send('release')
 }
 assert(ids.every(n=>n>=1&&n<=24));assert.equal(ids.length,42);assert.equal(s.inviteRounds.length,8);assert.equal(s.balance,250);
 assert.deepEqual(s.credit.byUser.filter(u=>u.id<=24).map(u=>u.score),R.score([...R.history(),...s.orders.map(o=>({id:o.id,to:o.helper,from:25,at:o.closed,status:'paid'}))]).byUser.slice(0,24).map(u=>u.score));
});
test('被邀请不扣分；同分才看最近轮次，距离与信用在其他条件相同时优先',()=>{
 const R=require('../rules.cjs'),card=parse('便当 三舍大厅 12:30 5积分');
 const scores=R.people.map(()=>({score:85})),base=R.rank(card,scores),best=base[0];
 const prior=Array(8).fill(best.id),again=R.rank(card,scores,[],prior);
 assert.equal(again.find(u=>u.id===best.id).rank,best.rank);
 assert.deepEqual(again.map(u=>u.rank),base.map(u=>u.rank));
 const a=base.find(u=>u.id===1),b=base.find(u=>u.id===2);
 const equal=structuredClone(scores);equal[a.id-1].score+=(b.rank-a.rank)*5;
 const ids=recent=>R.rank(card,equal,[],recent).filter(u=>u.id===1||u.id===2).map(u=>u.id);
 assert.deepEqual(ids([]),[1,2]);assert.deepEqual(ids([1]),[2,1]);
 equal[0].score++;assert.deepEqual(ids(Array(8).fill(1)),[1,2]);
 const near=R.rank({...card,place:'一舍大厅'},scores).find(u=>u.id===1);
 assert(near.distance<a.distance&&near.rank>a.rank);
});
