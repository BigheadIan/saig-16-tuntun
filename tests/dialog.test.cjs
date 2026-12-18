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
