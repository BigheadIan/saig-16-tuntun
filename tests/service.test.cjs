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
test('Help routes and drafts do not authorize any action, including the mixed-script noodle request',()=>{
 const {guide,book}=require('../knowledge.cjs');
 a.ok(book.length>=18);
 const d=guide('我想找人帮我12:30去买一碗热干面，我愿意花十積分。');
 a.deepEqual([d.intent,d.item,d.time,d.amount,d.place,d.pickup],['draft','热干面','12:30',10,'','食堂']);
 a.equal(guide('我要關閉暱稱').hide,true);a.equal(guide('我想打開暱稱').hide,false);
 a.equal(guide('如何关闭昵称').intent,'guide');a.equal(guide('我的信用怎么算').route,'14');
 a.equal(guide('如何开启自动接收新的求助？').route,'prefs');
 a.equal(guide('如何关闭自动婉拒').route,'replies');a.equal(guide('转人工').intent,'service');
 a.equal(guide('怎么放款').route,'orders');a.notEqual(guide('不要帮我下单').intent,'draft')
});
test('Isolated help requests, persisted replies, dispute inbox, no voice recordings and explicit call pickup',async t=>{
 const {run,staff,act,send,advance}=await rig(t);
 const user=(event,x={})=>run(0,'help',{event,...x});
 const agent=(event,x={})=>staff('helpStaff',{event,...x});
 await a.rejects(user('ring',{confirm:false}));a.equal((await agent('list')).queue.length,0);
 const {id:ref}=await user('open');a.ok(ref);
 await user('send',{text:'请问冻结的5积分怎么退回？'});
 await a.rejects(user('send',{text:'手机号码13812345678'}));
 a.equal((await agent('list')).queue.length,1);
 a.equal((await run(1,'help',{event:'read',ref})).messages.length,0);
 await a.rejects(run(1,'help',{event:'close',ref}));
 await agent('take',{ref});await agent('send',{ref,text:'请从订单详情核对。'});
 a.equal((await user('read')).messages.at(-1).sender,'staff');
 const device=require('node:crypto').randomUUID(),desk=require('node:crypto').randomUUID();
 const {callId}=await user('ring',{device,confirm:true});
 const arg={callId,device},other={ref,callId,device:desk},frame=Buffer.alloc(3200,44).toString('base64');
 a.equal((await user('audio',{...arg,frame})).voice,'ringing');
 await a.rejects(agent('audio',other));await agent('answer',other);await a.rejects(agent('answer',other));
 await a.rejects(user('audio',{...arg,device:desk}));
 a.deepEqual((await agent('audio',other)).frames,[]);
 await user('audio',{...arg,frame});a.deepEqual((await agent('audio',{...other,frame})).frames,[frame]);
 a.deepEqual((await user('audio',arg)).frames,[frame]);await user('hang',arg);
 await a.rejects(agent('audio',other));a.ok(!JSON.stringify(await user('read')).includes(frame));
 await agent('close',{ref});a.equal((await user('read')).state,'closed');
 await user('ring',{device,confirm:true});advance(13000);a.equal((await user('read')).voice,'');
 const id=(await send()).orders[0].id;await act(1,'claim',{id});await act(0,'confirm');await act(1,'challenge');
 a.equal((await agent('list')).orders[0].id,id);
 await act(0,'returnFunds',{reason:'已复核'});a.equal((await agent('list')).orders.length,0)
});

test('Traditional prompts and guide topics resolve without a model or an account',()=>{
 const {guide}=require('../knowledge.cjs');
 for(const prompt of guide('系統怎麼用').topics)a.ok(guide(prompt)?.reply,prompt);
 a.equal(guide('我想轉接真人').intent,'service');
 a.equal(guide('我想打語音電話').voice,true);
 a.equal(guide('怎麼用積分發單').route,'11');
 a.equal(guide('為什麼接不到單').route,'take');
 a.equal(guide('怎麼申請客服介入').route,'orders');
 a.equal(guide('不想關掉暱稱').intent,'guide');
 a.equal(guide('請幫我關掉暱稱').hide,true);
 a.equal(guide('我想開啟暱稱').hide,false);
 const d=guide('請幫我12:30從食堂帶熱乾麵到圖書館，十積分');
 a.deepEqual([d.intent,d.pickup,d.place,d.amount],['draft','食堂','图书馆',10])
});

test('Each FAQ leads to its own answer rather than the generic menu',()=>{
 const {book,guide}=require('../knowledge.cjs');
 const questions=['如何联系人工客服？', '交接时没收到东西怎么办？', '取消后能退积分吗？', '到场后会自动放款吗？', '5、4、3 为什么是 4.1 星？', '积分限额是多少？', '积分从哪里来？', '如何拉黑？', '如何设置代聊？', '怎么隐藏昵称？', '在哪里看自动婉拒？', '如何开启自动接收新的求助？', '怎么改位置和接单偏好？', '怎么匹配？', '为什么没有接单提醒？', '怎么接单？', '朋友圈能做什么？', '如何分享日记？', '如何修改性格？', '怎么看订单进度？', '如何注册？', '怎么发单？'];
 a.equal(questions.length,book.length);
 questions.forEach((q,i)=>a.equal(guide(q)?.reply,book[i][3],q))
});

test('一句话求助：句尾的「前送到」不丢失取送点，也不把地点倒置',()=>{
 const {guide}=require('../knowledge.cjs');
 for(const start of ['从食堂','']){
  const d=guide('帮我'+start+'带一份热干面到三舍大厅，12:30 前送到，5 积分');
  a.deepEqual([d.pickup,d.place,d.time,d.amount],['食堂','三舍大厅','12:30',5])
 }
 a.equal(guide('帮我从食堂带份热干面，12:30 前送到，5 积分').place,'')
});

test('Free-form item comes from the request; remarks reach helpers but not protocol traces',async t=>{
 const {act,run,staff}=await rig(t);
 const card=parse('帮我买一杯杨枝甘露送到图书馆，14:00，5积分');
 a.equal(card.item,'杨枝甘露');
 a.equal(parse('买一杯芋泥波波奶茶送到图书馆').item,'芋泥波波奶茶');
 const post=remark=>act(0,'dispatch',{card:{...card,remark},money:true,location:true,hall:true,publishCard:true});
 for(const bad of ['微信 abc','１３８-００００-００００','x'.repeat(121),'<script>'])await a.rejects(post(bad),/隐私/);
 const order=(await post('少糖去冰')).orders[0];
 a.equal(order.card.remark,'少糖去冰');
 a.equal((await run(1,'hall'))[0].card.remark,'少糖去冰');
 const event=(await staff('trace')).events.find(e=>e.json);
 a.ok(event);
 a.ok(!JSON.stringify(await staff('trace',{seq:event.seq})).includes('少糖去冰'))
});
