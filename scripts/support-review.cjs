'use strict';
const fs=require('node:fs'),{chromium}=require(process.env.PW_MODULE||'playwright'),a=require('node:assert/strict');
const random=()=>require('node:crypto').randomBytes(32).toString('hex');
const staff=random(),server=require('../server.cjs').start(0,':memory:',null,staff);
const dir='output/playwright/help-review';fs.mkdirSync(dir,{recursive:true});
(async()=>{
 await require('node:events').once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
 const errors=[];
 async function page(i){
  const p=await b.newPage({viewport:i===2?{width:1920,height:1080}:{width:390,height:844},permissions:['microphone'],locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(14000);p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
  await require('./decisions.cjs').auto(p);
  p.on('response',r=>{if(r.status()>=400)console.log('response',r.status(),r.request().postDataJSON()?.op)});
  await p.addInitScript(()=>{
   window.pcm={played:0,sound:0};
   const orig=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...params){if(this.buffer?.length===1600){
    window.pcm.played++;if(this.buffer.getChannelData(0).some(v=>Math.abs(v)>.001))window.pcm.sound++
   }return orig.apply(this,params)}
  });
  await p.goto(url+(i===2?'manage':''));
  if(i===2){await p.fill('#access',staff);await p.click('#enter');await p.waitForSelector('#desk:visible')}
  else{await p.fill('#username','qa'+i);await p.fill('#password',random().slice(0,12));await p.click('#accountLogin button');await p.waitForSelector('#sentence')}
  return p
 }
 const shot=async(p,file)=>{
  await p.waitForTimeout(350);
  a(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+file);
  await p.screenshot({path:dir+'/'+file+'.png'});console.log(file)
 };
 const ask=async(p,text)=>{if(!await p.locator('#askText').isVisible())await p.click('#buoy');await p.fill('#askText',text);await p.click('#ask button')};
 const act=async(p,op,x={})=>p.evaluate(async([op,x])=>{const v=await api();return api(op,{id:v.orders[0]?.id,rev:v.rev,confirm:true,...x})},[op,x]);
 let A,B,D;
 try{
  [A,B,D]=await Promise.all([page(0),page(1),page(2)]);
  await ask(A,'怎么接单');await A.waitForSelector('#chat a[href="#take"]');await shot(A,'01');
  await ask(A,'我想关闭昵称');await A.waitForSelector('[data-op=goNick]');await shot(A,'02');
  await A.click('[data-op=goNick]');await A.waitForSelector('[data-op=applyNick]');await shot(A,'03');
  a(!(await A.evaluate(async()=>(await api('profile')).hideNick)));await A.click('[data-op=applyNick]');await A.waitForFunction(()=>personal.hideNick);
  await A.click('a[href="#11"]');await A.waitForSelector('#sentence');await ask(A,'我想打开昵称');await A.click('[data-op=goNick]');await A.click('[data-op=applyNick]');await A.waitForFunction(()=>!personal.hideNick);
  await A.click('a[href="#11"]');await A.waitForSelector('#sentence');
  await ask(A,'我想找人帮我12:30去买一碗热干面，我愿意花十积分。');await A.waitForSelector('#fields');
  a.deepEqual(await A.evaluate(()=>[...['place','time','amount','item'].map(i=>document.getElementById(i).value),s.held,s.orders.length]),['','12:30','10','热干面',0,0]);
  await A.waitForSelector('#toast',{state:'hidden'});await shot(A,'04');
  await A.selectOption('#place','图书馆');await A.check('#location');await A.click('[data-op=dispatch]');await A.waitForFunction(()=>s.orders[0]?.status==='waiting');
  const id=await A.evaluate(()=>s.orders[0].id);await act(B,'claim',{id});await act(A,'confirm');await act(B,'challenge',{issue:'物品不符'});
  await ask(A,'转人工');await A.waitForSelector('#chat [data-op=staffHelp]');await A.click('#chat [data-op=staffHelp]');await A.waitForSelector('#careInput');
  await A.fill('#careInput','这笔互助有争议，冻结的10积分会怎样？');await A.click('#careForm button');await A.waitForSelector('#careLog:has-text("10积分")');await shot(A,'05');
  await D.click('#bell');await D.waitForSelector('[data-op=alertChat]');await D.waitForSelector('[data-op=alertOrder]');
  await shot(D,'bell');await D.click('[data-op=alertChat]');await D.waitForSelector('[data-op=serviceOrder]');await D.waitForSelector('[data-care=take]');await shot(D,'06');
  await D.click('[data-care=take]');await D.waitForSelector('#careLog:has-text("客服已接入")');
  await D.fill('#careInput','核实期间积分保持冻结，双方可以补充交接证据。');await D.click('#careForm button');
  await A.waitForSelector('#careLog:has-text("核实期间")');await shot(A,'07');
  await A.click('[data-care=ring]');await D.waitForSelector('[data-care=answer]');await shot(D,'08');
  await D.click('#bell');await D.waitForSelector('.pendingItem.urgent');
  a.equal(await D.locator('[data-op=alertChat]').count(),1);await D.keyboard.press('Escape');
  await D.click('[data-care=answer]');await D.waitForSelector('#callStatus:has-text("已接通")');await A.waitForSelector('#callStatus:has-text("已接通")');
  for(const p of [A,D]){await p.waitForFunction(()=>window.pcm.played>=4&&window.pcm.sound>0);console.log('audio playback',await p.evaluate(()=>window.pcm))}
  await shot(A,'09');await shot(D,'10');await A.click('[data-care=hang]');await D.waitForFunction(()=>!window.serviceUI.active);
  await D.click('[data-care=close]');await A.waitForSelector('#careState:has-text("已结束")');
  await D.click('[data-op=serviceOrder]');await D.waitForSelector('#reason');await shot(D,'11');
  a.deepEqual(errors,[])
 }catch(e){
  for(const p of [A,D])if(p)console.log(await p.evaluate(()=>[location.hash,...['careWarning','callStatus','notice','toast','careState'].map(id=>document.getElementById(id)?.textContent?.slice(0,45)),window.pcm]));
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
