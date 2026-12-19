'use strict';
// Only a disposable in-memory site. No remote accounts or external test data.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PW_MODULE||'playwright');
const random=()=>require('node:crypto').randomBytes(32).toString('hex');
const staff=random(),server=require('../server.cjs').start(0,':memory:',null,staff);
const out='output/playwright/desk-check';
fs.mkdirSync(out,{recursive:true});
async function main(){
 await require('node:events').once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/';
 async function client(){
  let token=random();
  async function request(op,fields={}){
   const headers={'Content-Type':'application/json','X-Tuntun-Space':token,'X-Tuntun-Client':'app'};
   const r=await fetch(url+'api/'+(op?'action':'state'),op?
    {method:'POST',headers,body:JSON.stringify({op,client:'app',...fields})}:{headers});
   const data=await r.json();
   if(!r.ok)throw Error(op+': '+data.error);
   return data
  }
  token=(await request('login',{username:random().slice(0,10),password:random().slice(0,8)})).session;
  return async(op,fields={})=>{
   const s=await request();
   return request(op,{rev:s.rev,id:s.orders[0]?.id,confirm:true,...fields})
  }
 }
 const browser=await chromium.launch({channel:'chrome'});
 const D=await browser.newPage({viewport:{width:1920,height:1080},timezoneId:'Asia/Shanghai',locale:'zh-CN'});
 const errors=[];
 await require('./decisions.cjs').auto(D);D.on('pageerror',e=>errors.push(e.message));D.setDefaultTimeout(15000);
 const wait=()=>D.waitForFunction(()=>!busy);
 const counts=nums=>D.waitForFunction(expected=>[...document.querySelectorAll('.countRow.members b')].map(n=>n.innerText).join(',')===expected,nums.join(','));
 const tab=async i=>{await require('./desk-nav.cjs')(D,i);await wait()};
 const snap=async name=>{await D.evaluate(()=>scrollTo(0,0));await D.screenshot({path:out+'/'+name+'.png'})};
 try{
  await D.goto(url+'manage');await D.fill('#access',staff);await D.click('#enter');await D.waitForSelector('#desk:visible');
  await D.reload();await D.waitForSelector('#desk:visible');
  await counts([0,0,0,0]);
  assert.deepEqual(await D.locator('.samples b').allTextContents(),['24','72','12','3']);
  assert.match(await D.innerText('.sourceNote'),/V\d+ 是预置同学编号/);
  await tab(7);
  const A=await client(),B=await client();
  async function pair(){
   const card={...require('../rules.cjs').parse('热干面送到三舍大厅 12:30，5积分'),pickup:'食堂'};
   const id=(await A('dispatch',{card,money:true,location:true,publishCard:true,hall:true})).orders[0].id;
   await B('claim',{id});await A('confirm');return id
  }
  const id=await pair();await A('challenge',{issue:'物品不符'});
  await counts([2,1,1,0]);console.log('workbench: member disputes 0 -> 1');
  await D.click('#bell');await D.click('[data-op=alertOrder]');await wait();
  assert.ok((await D.innerText('.caseHead')).includes(id));await D.selectOption('#filter','disputed');await wait();
  assert.ok((await D.innerText('.caseHead')).includes(id));await snap('dispute');
  await D.fill('#reason','已核实双方同意退款');await D.click('[data-op=returnFunds]');await wait();await counts([2,1,0,0]);
  await tab(2);assert.equal(await D.locator('.rulesBox[open],.riskEvidence[open]').count(),0);
  await D.selectOption('#space','real');await wait();assert.equal(await D.locator('.samples').count(),0);
  await D.click('.rulesBox summary');await D.fill('#repeat','3');await D.click('[data-op=policySave]');await wait();
  assert.match(await D.innerText('#notice'),/已保存/);await D.click('.rulesBox summary');await D.click('#refresh');await wait();
  for(let i=0;i<3;i++){
   await pair();await require('../tests/handoff.cjs').attachPhoto((user,op,x)=>user(op,x),B);await B('deliver');await A('release');await A('rate',{dimensions:[5,4,3]})
  }
  await counts([2,4,0,1]);await D.waitForSelector('.riskEvidence');
  assert.equal(await D.locator('.riskEvidence[open]').count(),0);await D.click('.riskEvidence summary');
  assert.equal(await D.locator('tbody tr').count(),3);
  assert.match(await D.innerText('tbody'),/5 \/ 4 \/ 3/);await snap('review');
  await D.fill('.riskActions input','已向双方核对');await client();await counts([3,4,0,1]);
  assert.equal(await D.inputValue('.riskActions input'),'已向双方核对');
  await D.click('#refresh');await wait();
  assert.equal(await D.locator('.riskEvidence[open]').count(),1);assert.equal(await D.inputValue('.riskActions input'),'已向双方核对');
  await D.locator('tbody [data-op=order]').first().click();await wait();assert.match(await D.innerText('.caseHead'),/积分/);
  await D.click('#bell');await D.click('[data-op=alertRisk]');await wait();
  assert.equal(await D.inputValue('.riskActions input'),'已向双方核对');
  await D.click('[data-op=cleared]');await wait();await counts([3,4,0,0]);
  await D.waitForSelector('#bellCount',{state:'hidden'});
  assert.match(await D.innerText('.risk'),/已排除/);assert.deepEqual(errors,[]);
  await D.click('#logout');await D.waitForSelector('#login:visible');await D.reload();await D.waitForSelector('#enter:enabled');
  assert.equal(await D.isVisible('#desk'),false);
  console.log('source filters, refund, policy, linked evidence, pending alerts 0 -> 1 -> 0 and draft preservation OK');
 }catch(e){console.error(await D.innerText('#totals'),await D.innerText('#notice'),errors);throw e}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
