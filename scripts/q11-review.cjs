'use strict';
// Local disposable databases only: five fictional students and one staff desk.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require(process.env.PW_MODULE||'playwright');
const dir=process.env.TT_SHOTS||'output/playwright/q11/shots';
fs.mkdirSync(dir,{recursive:true});
const random=()=>require('node:crypto').randomBytes(32).toString('hex'),admin=random();
const path=require('node:path'),tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'judge-ui-'));
fs.mkdirSync(path.join(tmp,'judge'));fs.writeFileSync(path.join(tmp,'judge/staff.hash'),require('node:crypto').createHash('sha256').update(admin).digest('hex'));
const server=require('../server.cjs').start(0,path.join(tmp,'base.sqlite'),null,random());
async function main(){
 await require('node:events').once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/judge/';
 const browser=await chromium.launch({channel:'chrome'}),errors=[];
 try{
 async function create(staff=false){
  const p=await browser.newPage({viewport:staff?{width:1920,height:1080}:{width:390,height:844},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  p.on('pageerror',err=>{console.log(err.message);errors.push(err.message)});await require('./decisions.cjs').auto(p);p.setDefaultTimeout(9000);
  await p.goto(url+(staff?'manage':''));
  if(staff){await p.fill('#access',admin);await p.click('#enter');await p.waitForSelector('#desk:visible')}
  else{await p.fill('#username',random().slice(0,8));await p.fill('#password',random().slice(0,8));await p.click('#accountLogin button');await p.waitForSelector('#sentence')}
  return p
 }
 const api=(p,op,fields={})=>p.evaluate(([op,x])=>api(op,x),[op,fields]);

 const go=async(p,hash)=>{await p.goto(url+'#'+hash);await p.reload();await p.waitForFunction(h=>typeof page!=='undefined'&&page===h&&!app.inert&&member&&app.querySelector('section'),hash.split('/')[0])};
 const click=async(p,op)=>{await p.locator('[data-op="'+op+'"]').first().click();await p.waitForFunction(()=>!loading)};
 async function shot(p,name,focus){
  if(focus)await p.locator(focus).first().evaluate(n=>n.scrollIntoView({block:'center'}));
  await p.waitForTimeout(260);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow');
  await p.screenshot({path:dir+'/'+name+'.png'});console.log(name)
 }
 const [A,B,C,E,F]=await Promise.all(Array.from({length:5},()=>create()));
 const users=[A,B,C,E,F];
 for(const [i,p] of users.entries())await api(p,'settings',{location:['南门','食堂','食堂','教学楼','东门'][i],open:true,likes:i===2?['带饭','取件']:[],areas:i===2?['三舍大厅']:[],busy:i===2?[['12:00','13:00']]:[]});

 const D=await create(true);
 await require('./desk-nav.cjs')(D,5);await D.waitForFunction(()=>tab===5&&!busy);
 await D.click('.selectedGroup .groupTrigger');await shot(D,'15');await D.keyboard.press('Escape');
 assert.equal(await D.locator('.groupChoices:visible').count(),0);
 await go(A,'11');await go(B,'11');await go(C,'prefs');await shot(C,'06');
 await A.click('#buoy');await A.fill('#askText','帮我从食堂带一份热干面到三舍大厅，12:30 前送到，5 积分');
 await shot(A,'07');await A.click('#ask button');await A.waitForSelector('#fields');
 assert.equal(await A.inputValue('#amount'),'5');assert.equal(await A.inputValue('#place'),'三舍大厅');
 await A.check('#location');await A.fill('#amount','6');assert(!await A.isChecked('#location'));
 await A.fill('#amount','5');assert.equal((await api(A,'')).held,0);
 await A.check('#location');await shot(A,'01','#fields');await click(A,'dispatch');
 await A.waitForSelector('.timeline');const id=await A.evaluate(()=>current().id);
 await B.waitForSelector('#offerNotice');await shot(B,'02');
 assert.equal((await api(B,'')).orders.length,0);assert.equal((await api(A,'')).held,5);
 await D.waitForFunction(()=>document.querySelector('.DECLINE')&&document.querySelector('#events').innerText.includes('递补'));
 await D.click('.DECLINE [data-op=wire]');await D.waitForSelector('.event pre');await shot(D,'03');
 await D.click('.DECLINE [data-op=wire]');await D.click('[data-op=replay]');await D.waitForSelector('.flight');await shot(D,'08');
 await click(B,'acceptOffer');await B.waitForFunction(id=>page==='order'&&current()?.id===id,id);
 await A.waitForSelector('[data-op=confirm]');await A.click('header a[href="#orders"]');await A.waitForSelector('.jobNext.todo');await shot(A,'09');
 await click(A,'open');await A.waitForSelector('[data-op=confirm]');await shot(A,'10');
 await click(A,'confirm');await B.waitForSelector('[data-op=moveStop]');
 await click(B,'moveStop');await B.waitForSelector('[data-key=dropoff]');await click(B,'moveStop');
 await A.waitForFunction(()=>current().trip?.stop==='dropoff');await click(A,'arrive');
 await B.waitForFunction(()=>current().arrivals?.owner);await B.fill('#message','我已经到了，热干面还是热的！');await B.press('#message','Enter');
 await A.waitForSelector('.bubble');await A.fill('#message','看到你了，谢谢！');
 await click(A,'orderTalk');assert.equal(await A.inputValue('#message'),'看到你了，谢谢！');
 await shot(A,'11','#orderChat');await click(A,'note');
 await B.waitForFunction(()=>current().notes.length===4);
 await require('../tests/handoff.cjs').pickPhoto(B);await click(B,'upload');await B.waitForSelector('[data-op=deliver]');
 await click(B,'deliver');await A.waitForSelector('[data-op=release]');assert.equal((await api(A,'')).held,5);
 await A.evaluate(()=>scrollTo(0,0));await shot(A,'04');
 await A.click('#buoy');await A.click('[data-op=helpAsk][data-key="现在到哪了"]');await A.waitForSelector('#chat .reply:has-text("待收货")');
 assert.match(await A.innerText('#chat'),/待收货/);await shot(A,'12');await click(A,'close');
 await click(A,'release');await B.waitForSelector('[data-op=rate]');
 for(const p of [A,B]){
  await p.waitForFunction(()=>current().status==='paid');await click(p,'rate');await click(p,'submitRating');
  if(p===A){assert.equal(await A.evaluate(()=>current().ownerStars),5);assert.equal(await B.evaluate(()=>current().ownerStars),undefined)}
 }
 await A.waitForFunction(()=>current().helperStars>0);
 assert.deepEqual(await A.evaluate(()=>[s.balance,s.held]),[295,0]);assert.deepEqual(await B.evaluate(()=>[s.balance,s.held]),[305,0]);
 await A.evaluate(()=>scrollTo(0,0));await shot(A,'05');await A.click('#pastSteps summary');await shot(A,'13','.timeline');
 await D.click('#recentOrders [data-key="'+id+'"]');
 await D.waitForSelector('.event.release');assert.equal(await D.locator('#events article:not([data-ref="'+id+'"])').count(),0);
 await D.click('[data-op=replay]');
 const step=k=>D.click('#player [data-key="'+k+'"]');
 await D.waitForSelector('#player[data-phase=event]');await step('pause');
 const phases=new Set();
 for(let i=0;i<48;i++){
  const seq=await D.getAttribute('#player','data-seq'),phase=await D.getAttribute('#player','data-phase');
  assert.equal(await D.locator('.currentFrame').getAttribute('id'),'evt'+seq);
  const raw=JSON.parse(await D.innerText('#player pre'));
  if(phase==='event')phases.add(raw.kind);
  else{
   const data=(raw.params||raw.result).message.parts[0].data;
   assert.equal(data.order,id);phases.add(data.type);
   if(data.type==='DIALOG')assert.ok(!('text' in data||'previous' in data||'line' in data))
  }
  if(await D.isDisabled('#player [data-key=next]'))break;
  await step('next');await D.waitForFunction(([seq,phase])=>{
   const panel=document.getElementById('player');return panel.dataset.seq!==seq||panel.dataset.phase!==phase
  },[seq,phase])
 }
 for(const type of ['dispatch','OFFER','PROPOSE','DECLINE','join','confirm','DIALOG','deliver','release'])assert.ok(phases.has(type),type);
 await step('end');console.log('replay phases',Array.from(phases).join(','));
 await require('./desk-nav.cjs')(D,0);await D.waitForFunction(()=>tab===0&&!busy);
 await D.click('[data-op=order][data-key="'+id+'"]');await D.waitForSelector('#board:has-text("结案事实")');await shot(D,'14','section:has(> h2:text-is("积分明细"))');
 assert.deepEqual(errors,[]);console.log('PASS',id,'300/300 => 295/305, both rated');
 }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close(()=>fs.rmSync(tmp,{recursive:true,force:true})));
