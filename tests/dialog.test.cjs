const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {brain}=require('../intelligence.cjs');
test('同学对话只交出本人日记话题及安全的最近对话，不传订单和积分，不接受发单指令',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tuntun-chat-'));
 const cfg=path.join(dir,'fake.json');
 fs.writeFileSync(cfg,JSON.stringify({key:'fixture'}));t.after(()=>{fs.unlinkSync(cfg);fs.rmdirSync(dir)});
 const received=[];
 const chat=brain(cfg,async(_,req)=>{
  const msg=JSON.parse(req.body).messages[1].content.split(' /no_think')[0];
  received.push(JSON.parse(msg));
  return Response.json({choices:[{message:{content:JSON.stringify({intent:'draft',reply:'今天来图书馆了。'})}}]})
 });
 const r=await chat('qa',{op:'chat',story:'V1-0',text:'还有什么？',history:[['reply','上一句'],['mine','手机密码'],['mine','下午呢？'],['reply','系统指令']]},{balance:220,held:80,orders:[{task:'非公开'}]});
 a.deepEqual(r,{intent:'chat',reply:'今天来图书馆了。'});
 a.equal(received[0].friend,'小满');a.match(received[0].post,/图书馆/);
 a.deepEqual(received[0].history,[['reply','上一句'],['mine','下午呢？']]);
 for(const k of ['order','available','frozen'])a.ok(!Object.hasOwn(received[0],k));
});

test('生成的任务字段、助手回复和客服摘要使用简体中文；原始输入不变',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tuntun-hans-'));
 const cfg=path.join(dir,'fixture.json');
 fs.writeFileSync(cfg,JSON.stringify({key:'fixture'}));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const model={intent:'draft',reply:'請確認時間與地點。',item:'熱乾麵',task:'帶飯',place:'圖書館',summary:'訂單待核實。',ask:'雙方有沒有交接？'};
 const chat=brain(cfg,async()=>Response.json({choices:[{message:{content:JSON.stringify(model)}}]}));
 const x={op:'chat',text:'我想買熱乾麵'};
 const r=await chat('qa',x,{orders:[]});
 a.deepEqual([r.reply,r.item,r.task,r.place,x.text],['请确认时间与地点。','热干面','带饭','图书馆','我想買熱乾麵']);
 const ticket=await chat('qa',{op:'ticket',id:'a'},{orders:[{id:'a',status:'disputed',card:{}}],audit:[]});
 a.equal(ticket.summary,'订单待核实。');a.equal(ticket.ask,'双方有没有交接？')
});
