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
 const out='output/playwright/work';fs.mkdirSync(out,{recursive:true});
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
 const cta='#workNotice [data-op=workAction]';
 const step=async(p,key)=>{
  await p.waitForSelector(cta);
  await p.waitForFunction(k=>workNotice.dataset.step?.endsWith(':'+k),key);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 };
 const approve=async(p,key,accept=true)=>{
  await step(p,key);
  await p.click(cta);
  const msg=await p.textContent('.ttDecision[open] #decisionText');
  await require('./decisions.cjs').choose(p,accept);
  await p.waitForFunction(()=>!loading);
  assert.doesNotMatch(msg,/\\n|\/n|&amp;|&gt;/);
  if(key==='confirm:')assert.match(msg,/\n按这份约定交接/)
 };
 try{
  const [A,B]=await Promise.all([phone(),phone()]);
  const peer=await B.evaluate(()=>member.number);
  for(const name of ['11','take','replies','orders','16','me','moments','12','13','14','prefs','persona','visit/'+peer,'thread/'+peer,'inbox']){
   await go(A,name);await A.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
   assert.equal(await A.evaluate(()=>getComputedStyle(document.querySelector('#buoy')).position),'fixed');
   await A.click('#buoy');await A.waitForSelector('#askText');await A.click('#sheet [data-op=close]');
   if(name.startsWith('thread'))await snap(A,'thread')
  }
  console.log('guest guide + floating chat across all non-order routes');
  await go(A,'11');await A.click('[data-op=example]');await A.click('[data-op=parse]');
  await A.fill('#item','咖啡 & 牛奶');await A.check('#location');await A.click('[data-op=dispatch]');
  await A.waitForFunction(()=>page==='order'&&current()?.status==='waiting');
  const id=await A.evaluate(()=>current().id);
  await go(A,'prefs');await B.waitForSelector('#offerNotice');
  await B.click('[data-op=acceptOffer]');await require('./decisions.cjs').choose(B,true);
  await B.waitForFunction(()=>current()?.status==='accepted'&&!app.inert);
  await step(A,'confirm:');await snap(A,'handoff');
  assert.equal(await B.isVisible('#workNotice'),false);
  await A.click('#buoy');await A.waitForSelector('#askText');await A.keyboard.press('Escape');
  await approve(A,'confirm:',false);await step(A,'confirm:');
  await approve(A,'confirm:');await step(A,'arrive:');await step(B,'moveStop:pickup');
  assert.equal(await A.evaluate(()=>page),'prefs');
  await A.click('[data-op=laterWork]');await go(A,'orders');await A.reload();await A.waitForSelector('#buoy');
  await A.waitForTimeout(1400);assert.equal(await A.isVisible('#workNotice'),false);
  await go(A,'order/'+id);await A.click('#buoy');await A.waitForSelector('#askText');await A.keyboard.press('Escape');
  await A.click('.workCard [data-op=arrive]');await require('./decisions.cjs').choose(A,true);await A.waitForFunction(()=>!!current().arrivals?.owner);
  await B.waitForFunction(()=>!!current().arrivals?.owner);await go(B,'moments');
  await approve(B,'moveStop:pickup');await approve(B,'moveStop:dropoff');
  await step(B,'attach:');await snap(B,'proof');
  assert.equal(await B.evaluate(async id=>{try{await api('deliver',{id,rev:s.rev,confirm:true});return false}catch(e){return e.message.includes('交付照')}},id),true);
  const pick=()=>require('../tests/handoff.cjs').pickPhoto(B,cta);
  await pick();await B.click('#sheet [data-op=close]');await step(B,'attach:');
  await pick();await B.click('#sheet [data-op=upload]');await step(B,'deliver:');
  assert.equal(await B.evaluate(()=>s.orders[0].status),'meeting');
  await go(A,'11');await A.fill('#sentence','未完成的下一单');
  await approve(B,'deliver:');await step(A,'release:');
  assert.equal(await A.inputValue('#sentence'),'未完成的下一单');
  await approve(A,'release:');await step(A,'rate:');await step(B,'rate:');
  assert.equal(await A.inputValue('#sentence'),'未完成的下一单');
  for(const p of [A,B]){
   await p.click(cta);await p.click('[data-op=submitRating]');await p.waitForSelector('#workNotice',{state:'hidden'})
  }
  // The open order is not necessarily the one on the floating card.
  await go(A,'order/'+id);await A.waitForFunction(()=>current()?.helperStars);
  const next=await A.evaluate(async()=>{
   const r=await api('dispatch',{card:{...current().card,item:'另一单'},money:true,location:true,publishCard:true,hall:true,rev:s.rev});
   return r.orders[0].id
  });
  await B.waitForSelector('#offerNotice');await B.click('[data-op=acceptOffer]');await require('./decisions.cjs').choose(B,true);
  await approve(A,'confirm:');
  assert.equal(await A.evaluate(()=>current().id),id);
  assert.equal(await A.evaluate(ref=>s.orders.find(o=>o.id===ref).status,next),'meeting');
  await A.click('#workNotice a');await A.waitForFunction(ref=>current().id===ref&&!app.inert,next);
  await A.waitForSelector('#workNotice',{state:'hidden'});
  assert.deepEqual(errors,[]);console.log('PASS consent and line breaks, snooze, pickup, dropoff, proof, delivery, release, both reviews, drafts')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
