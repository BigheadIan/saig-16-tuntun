'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const random=()=>require('node:crypto').randomBytes(32).toString('hex');
const staff=random(),server=require('../server.cjs').start(0,':memory:',null,staff);
async function main(){
 await require('node:events').once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({channel:'chrome'}),errors=[];
 const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
 ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000)});
 const out='output/playwright/theme-check';fs.mkdirSync(out,{recursive:true});
 async function shot(p,name){
  await p.waitForTimeout(320);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow');
  await p.screenshot({path:out+'/'+name+'.png'})
 }
 const theme=async(p,value)=>p.waitForFunction(v=>document.documentElement.dataset.theme===v,value);
 try{
  const phone=await ctx.newPage();await phone.goto(url);await theme(phone,'light');
  await phone.click('[data-theme-toggle]');await theme(phone,'dark');await phone.reload();await theme(phone,'dark');
  await shot(phone,'login');
  await phone.fill('#username',random().slice(0,10));await phone.fill('#password',random().slice(0,12));await phone.click('#accountLogin button');
  await phone.waitForSelector('#sentence');await shot(phone,'home');
  await phone.fill('#sentence','我想喝咖啡');await phone.click('[data-theme-toggle]');await theme(phone,'light');
  assert.equal(await phone.inputValue('#sentence'),'我想喝咖啡');
  await shot(phone,'day');await phone.click('[data-theme-toggle]');
  for(const id of ['take','me','prefs','12','14','moments','16']){
   await phone.evaluate(id=>location.hash=id,id);await phone.waitForFunction(id=>page===id&&!app.inert,id);
   await theme(phone,'dark');await shot(phone,id)
  }
  const desk=await ctx.newPage();await desk.setViewportSize({width:1920,height:1080});await desk.goto(url+'manage');await theme(desk,'dark');
  await desk.fill('#access',staff);await desk.click('#enter');await desk.waitForSelector('#desk:visible');
  await shot(desk,'orders');
  for(const id of [5,2,7]){
   await desk.click('[data-op=tab][data-key="'+id+'"]');await desk.waitForFunction(id=>tab===id&&!busy,id);
   if(id===2)await desk.locator('.riskEvidence summary').first().click();
   await shot(desk,'staff-'+id)
  }
  await desk.click('[data-theme-toggle]');await theme(phone,'light');await theme(desk,'light');await shot(desk,'staff-day');
  assert.deepEqual(errors,[]);console.log('light and dark: mobile + desk, persistence, draft, shared preference, layout OK')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
