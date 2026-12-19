'use strict';
// Separate phone sessions, with an isolated in-memory service.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const random=()=>require('node:crypto').randomBytes(8).toString('hex');
const server=require('../server.cjs').start(0,':memory:');
async function main(){
 await require('node:events').once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({channel:'chrome'}),errors=[];
 const out='output/playwright/inkchat';fs.mkdirSync(out,{recursive:true});
 async function phone(){
  const p=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(12000);p.on('pageerror',err=>errors.push(err.message));
  await p.goto(url);await p.click('#buoy');await p.click('[data-key="如何接单"]');
  await p.waitForSelector('#chat .reply:has-text("接单偏好")');await p.click('#sheet [data-op=close]');
  await p.fill('#username',random());await p.fill('#password',random());
  await p.click('#accountLogin button');await p.waitForSelector('#sentence');return p
 }
 const go=async(p,hash)=>{
  await p.evaluate(t=>location.hash=t,hash);
  await p.waitForFunction(t=>page===t.split('/')[0]&&!app.inert&&location.hash==='#'+t,hash)
 };
 const snap=async(p,name)=>{await p.waitForTimeout(300);await p.screenshot({path:out+'/'+name+'.png'})};
 const act=(p,op,fields={})=>p.evaluate(async([op,fields])=>{
  const v=await api();return (await api(op,{confirm:true,rev:v.rev,...fields})).orders?.[0]?.id
 },[op,fields]);
 try{
  const [A,B]=await Promise.all([phone(),phone()]);
  const send=async item=>{
   const id=await act(A,'dispatch',{money:true,location:true,hall:true,publishCard:true,card:{...require('../rules.cjs').parse('咖啡送到图书馆 12:30，5积分'),item,pickup:'食堂'}});
   await act(B,'claim',{id});await A.waitForFunction(id=>s.orders.some(o=>o.id===id&&o.status==='accepted'),id);
   return id
  };
  const note=(id,text)=>act(B,'note',{id,text});
  const unread=async n=>A.waitForFunction(n=>Number(document.getElementById('orderUnread')?.textContent||0)===n,n,{timeout:9000});
  const first=await send('冰咖啡');
  await A.click('#workNotice [data-op=workAction]');await A.waitForSelector('.ttDecision[open]');await snap(A,'decision');
  await A.keyboard.press('Escape');await A.waitForFunction(()=>!loading);assert.equal(await A.evaluate(()=>s.orders[0].status),'accepted');
  await A.click('#workNotice [data-op=workAction]');await require('./decisions.cjs').choose(A);
  await A.waitForFunction(()=>s.orders[0].status==='meeting');
  await A.click('[data-op=laterWork]');await go(A,'moments');
  await note(first,'我到图书馆南门了。');await note(first,'你穿什么颜色的衣服？');await unread(2);
  await snap(A,'unread');await A.reload();await unread(2);await A.click('#buoy');await unread(0);
  await A.waitForSelector('#chat .incoming:has-text("南门")');
  await A.fill('#askText','只给自己的豚豚');await A.click('#replyMode');
  await A.fill('#relayText','蓝色外套');await A.click('#relay button');
  await A.waitForSelector('#chat .orderNote.mine:has-text("蓝色外套")');await A.click('#replyMode');
  assert.equal(await A.inputValue('#askText'),'只给自己的豚豚');
  await note(first,'看到你啦！');await A.waitForSelector('#chat .incoming:has-text("看到你啦")');await unread(0);
  assert.equal(await A.inputValue('#askText'),'只给自己的豚豚');
  assert.equal(await A.locator('#pondRow [data-ink-effect]').getAttribute('data-ink-effect'),'crane');
  await A.waitForFunction(()=>{const c=document.querySelector('.miniPond canvas');return c&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)});
  await snap(A,'messages');await A.keyboard.press('Escape');
  const second=await send('热干面');await act(A,'confirm',{id:second});
  await note(first,'谢谢你');await note(second,'第二单准备出发');await unread(2);
  await A.click('#buoy');await A.waitForSelector('#chat .incoming:has-text("第二单")');await unread(1);
  assert.equal(await A.locator('#chat .incoming').count(),1);await A.click('#otherUnread');await unread(0);
  assert.equal(await A.inputValue('#threadPicker'),first);
  assert.equal(await A.locator('#chat .incoming:has-text("第二单")').count(),0);
  await A.click('#replyMode');await A.fill('#relayText','第一单回复');await A.click('#relay button');
  await A.waitForSelector('#chat .orderNote.mine:has-text("第一单回复")');
  assert.equal(await B.evaluate(async id=>(await api()).orders.find(x=>x.id===id).notes.at(-1).text,first),'第一单回复');
  await A.keyboard.press('Escape');await go(A,'order/'+first);
  if(await A.isVisible('[data-op=laterWork]'))await A.click('[data-op=laterWork]');
  await A.locator('.inkPond').scrollIntoViewIfNeeded();await A.waitForSelector('.inkPond canvas');
  await snap(A,'pond');assert.equal(await A.evaluate(()=>s.orders.find(o=>o.id===selected).notes.some(n=>n.text==='只给自己的豚豚')),false);
  await A.reload();await A.waitForSelector('#buoy');await unread(0);
  assert.deepEqual(errors,[]);console.log('PASS custom confirmation, consent, live two-way chat, private drafts, two orders, unread persistence, animation')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
