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
 const out='output/playwright/desk-check';fs.mkdirSync(out,{recursive:true});
 async function phone(){
  const p=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(12000);p.on('pageerror',err=>errors.push(err.message));
  await p.goto(url);await p.fill('#username',random());await p.fill('#password',random());
  await p.click('#accountLogin button');await p.waitForSelector('#sentence');return p
 }
 const goto=async(p,target)=>{await p.evaluate(t=>location.hash=t,target);await p.waitForFunction(t=>page===t&&!app.inert,target)};
 const checkHidden=async p=>assert.equal(await p.isVisible('#offerNotice'),false);
 const publish=async p=>{
  await goto(p,'11');await p.click('[data-op=example]');await p.click('[data-op=parse]');await p.check('#location');await p.click('[data-op=dispatch]');
  await p.waitForFunction(()=>page==='order'&&current()?.status==='waiting');return p.evaluate(()=>current().id)
 };
 try{
  const [A,B,C,D]=await Promise.all([phone(),phone(),phone(),phone()]);
  await C.evaluate(()=>api('settings',{busy:[['12:00','13:00']]}));
  await D.evaluate(()=>api('settings',{open:false}));
  await B.fill('#sentence','想请人帮我带杯咖啡。');
  await goto(A,'orders');await A.click('#buoy');await A.fill('#askText','帮我从食堂带一份麻辣香锅到第一教学楼，12:30 前送到，5 积分');
  await A.click('#ask button');await A.waitForSelector('#fields');
  await A.waitForFunction(()=>document.getElementById('fields').getBoundingClientRect().top<130);
  assert.equal(await A.inputValue('#item'),'麻辣香锅');
  await A.fill('#item','藤椒鸡肉卷');await A.check('#location');await A.fill('#remark','少辣，酱料分装');
  assert.ok(!await A.isChecked('#location'));await A.check('#location');
  await A.screenshot({path:out+'/custom-card.png'});
  await A.click('[data-op=dispatch]');await A.waitForFunction(()=>page==='order'&&current()?.status==='waiting');
  const first=await A.evaluate(()=>current().id);await B.waitForSelector('#offerNotice');
  assert.equal(await B.inputValue('#sentence'),'想请人帮我带杯咖啡。');
  assert.equal(await B.evaluate(()=>document.activeElement.id),'sentence');
  assert.match(await B.innerText('#offerNotice'),/少辣，酱料分装/);
  assert.match(await B.innerText('#offerNotice'),/藤椒鸡肉卷 · 12:30 · 5 积分/);
  assert.equal(await B.getAttribute('#offerLink','href'),'#take/'+first);
  assert.equal(await B.innerText('.switch .pending'),'1');
  assert.equal(await B.evaluate(()=>s.orders.length),0);
  await B.evaluate(()=>document.activeElement.blur());await B.waitForTimeout(400);
  await B.screenshot({path:out+'/invite.png'});
  assert.match(await B.innerText('#offerLink'),/主人/);
  await B.click('[data-op=acceptOffer]');await require('./decisions.cjs').choose(B,false);await B.waitForFunction(()=>!loading);
  assert.equal(await B.evaluate(()=>s.orders.length),0);
  await B.click('#dismissOffer');await B.waitForTimeout(2400);
  for(const p of [A,B,C,D])await checkHidden(p);
  assert.equal((await C.evaluate(()=>api('hall',{repliesOnly:true}))).entries.length,1);
  assert.equal(await B.innerText('nav .pending'),'1');
  await A.evaluate(()=>api('cancel',{id:current().id,rev:s.rev,confirm:true}));
  await B.waitForSelector('nav .pending',{state:'detached'});
  console.log('eligible only, draft, dismiss, busy, opt-out and withdrawal OK');
  await goto(B,'16');await goto(D,'take');await D.evaluate(()=>api('settings',{open:true}));
  const second=await publish(A);await B.waitForSelector('#offerNotice');await D.waitForSelector('#offerNotice');
  await B.click('#offerLink');await B.waitForSelector('#offer-'+second+'.invited');
  assert.equal(await B.evaluate(()=>s.orders.length),0);
  await B.screenshot({path:out+'/invite-open.png'});
  await B.click('[data-op=claim]');await require('./decisions.cjs').choose(B,false);await B.waitForFunction(()=>!loading);
  assert.equal(await B.evaluate(()=>s.orders.length),0);
  await B.click('[data-op=claim]');await require('./decisions.cjs').choose(B,true);
  await B.waitForFunction(()=>current()?.status==='accepted');
  await D.waitForSelector('#offerNotice',{state:'hidden'});await D.waitForSelector('[data-op=claim]',{state:'detached'});
  await A.waitForSelector('.workCard [data-op=confirm]');
  const third=await publish(A);
  await B.waitForSelector('[data-op=acceptOffer]');await B.click('[data-op=acceptOffer]');await require('./decisions.cjs').choose(B);await B.waitForFunction(id=>current()?.id===id&&current().status==='accepted',third);
  await A.waitForSelector('.workCard [data-op=confirm]');
  assert.equal(await A.evaluate(()=>current().id),third);
  assert.deepEqual(errors,[]);console.log('cross-page, live hall, exact target, explicit consent and removal after claim OK')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
