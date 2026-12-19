'use strict';
// Local disposable databases only: five fictional students and one staff desk.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require(process.env.PW_MODULE||'playwright');
const dir=process.env.TT_SHOTS||'output/playwright/judge-evidence';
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
 const action=async(p,op,x={})=>{const s=await api(p,'');return api(p,op,{id:s.orders[0]?.id,rev:s.rev,confirm:true,...x})};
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
 for(const [i,p] of users.entries())await api(p,'settings',{location:['南门','图书馆','食堂','教学楼','东门'][i],open:true,likes:i===2?['带饭','取件']:[],areas:i===2?['三舍大厅']:[],busy:i===2?[['12:00','13:00']]:[]});
 const sender=(await api(A,'')).member.number,receiver=(await api(B,'')).member.number;
 const tone=(role,style)=>api(A,'saveProfile',{role,style});
 await api(A,'saveProfile',{testSeat:true});await go(A,'12');await shot(A,'12-06','#testSeat');
 await tone('warm','用温柔的语气，先倾听，再轻声回应。');
 await go(A,'persona');await shot(A,'16-01');
 await go(C,'prefs');await shot(C,'15-01');await shot(C,'15-02','#periods');
 const D=await create(true);
 const tab=async i=>{await require('./desk-nav.cjs')(D,i);await D.waitForFunction(i=>tab===i&&!busy,i)};
 await tab(1);await D.fill('#find',sender);await D.click('[data-op=member]');await D.waitForSelector('[data-op=simulate]');await shot(D,'admin-01');
 await D.click('[data-op=simulate]');const frame=D.frameLocator('#simulation iframe');await frame.locator('#sentence').waitFor();
 assert.equal(await D.frames().at(-1).evaluate(()=>member.number),sender);
 await frame.locator('a[href="#me"]').first().click();await frame.locator('.profile').waitFor();await shot(D,'admin-02');
 await D.click('#simulation button');await D.waitForFunction(()=>!busy&&!preview);await tab(4);await D.waitForSelector('#board:has-text("模拟登录")');await shot(D,'admin-03');
 await tab(5);await go(A,'11');await shot(A,'11-06');await click(A,'example');await shot(A,'11-01','#sentence');
 await click(A,'parse');await A.waitForSelector('#fields');await shot(A,'11-02','#fields');
 await A.check('#location');await click(A,'dispatch');await A.waitForSelector('.inkPond');
 const o=(await api(A,'')).orders[0],id=o.id;
 await D.waitForFunction(()=>document.querySelectorAll('.flight animateMotion').length===3);
 await D.waitForFunction(()=>{
  const x=[...document.querySelectorAll('.flight g')].map(n=>Math.round(n.getBoundingClientRect().x));
  return new Set(x).size===3
 });
 await shot(D,'15-03');
 await D.waitForFunction(()=>document.querySelectorAll('.DECLINE').length===1&&document.querySelector('#events').innerText.includes('递补'));
 await D.click('.DECLINE [data-op=wire]');await D.waitForSelector('.event pre');
 assert.match(await D.innerText('.event pre'),/DECLINE/);await shot(D,'11-03');
 await D.click('.DECLINE [data-op=wire]');await D.click('[data-op=replay]');await D.waitForSelector('.flight');await shot(D,'15-04');
 await go(A,'order/'+id);await shot(A,'11-07');
 await go(C,'replies');await shot(C,'15-05');await go(A,'13');await shot(A,'13-01');
 await go(B,'take');await B.waitForSelector('[data-op=claim]');await shot(B,'11-08','[data-op=claim]');await click(B,'claim');await go(A,'order/'+id);await shot(A,'11-04');
 await click(A,'confirm');await go(B,'order/'+id);await shot(B,'11-09','[data-op=moveStop]');
 await action(B,'moveStop',{stop:'pickup',shareStop:true});await go(A,'order/'+id);await shot(A,'11-10');await action(B,'moveStop',{stop:'dropoff',shareStop:true});
 await action(A,'orderTalk');await go(A,'order/'+id);await shot(A,'11-05','.bubble');
 await require('../tests/handoff.cjs').attachPhoto(action,B);await action(B,'deliver');await go(A,'order/'+id);await shot(A,'11-11');await action(A,'release');await go(A,'13');await shot(A,'13-02');
 await go(A,'order/'+id);await click(A,'rate');await A.locator('.score').nth(1).press('ArrowLeft');
 for(let k=0;k<2;k++)await A.locator('.score').nth(2).press('ArrowLeft');
 await shot(A,'14-01');await click(A,'submitRating');await action(B,'rate',{dimensions:[5,5,5]});
 await go(B,'13');await shot(B,'13-06');await go(B,'order/'+id);await shot(B,'14-06');
 await tab(0);await D.click('[data-op=order][data-key="'+id+'"]');await D.waitForSelector('#board:has-text("结案事实")');await shot(D,'16-06');
 await shot(D,'13-07','section:has(> h2:text-is("积分明细"))');
 await go(B,'14');await B.getByText('逐笔查看评分',{exact:true}).click();await shot(B,'14-02');
 await B.getByText('我的分数怎么算',{exact:true}).click();await shot(B,'14-03');
 await tab(2);await D.locator('.riskEvidence summary').first().click();await shot(D,'14-04');await D.click('.rulesBox summary');await shot(D,'14-05');await D.click('.rulesBox summary');
 const diary=async n=>{
  await go(A,'16');await A.waitForSelector('.journal');await shot(A,'16-0'+n);
  assert.match(await A.locator('.journal p').first().innerText(),/轮问了/);
  await A.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
  const [file]=await Promise.all([A.waitForEvent('download'),click(A,'shareArt')]);
  await file.saveAs(dir+'/diary-'+(n-1)+'.png');
  await A.evaluate(()=>{
   Object.defineProperty(navigator,'canShare',{value:()=>true});
   Object.defineProperty(navigator,'share',{value:async({files})=>window.sharedImage=files[0].size});
  });
  await click(A,'shareArt');assert(await A.evaluate(()=>window.sharedImage>20000))
 };
 await diary(2);
 const dispatch=(item,task)=>action(A,'dispatch',{card:{item,task,place:'图书馆',pickup:'食堂',time:'16:30',amount:4},location:true,money:true,hall:true,publishCard:true});
 for(const [role,style,item,task,n] of [['bright','轻快、爱鼓励人。','咖啡','带饮料',3],['calm','冷静理性，简明扼要。','文件','送资料',4]]){
  await tone(role,style);const ref=(await dispatch(item,task)).orders[0].id;
  let p;for(const guest of [B,C,E,F])if((await api(guest,'hall')).some(r=>r.id===ref)){p=guest;break}
  await action(p,'claim',{id:ref});await action(A,'confirm');
  if(n===4){await action(A,'orderTalk');await action(A,'challenge',{issue:'物品不符'});
   await tab(0);await D.click('[data-op=order][data-key="'+ref+'"]');await D.waitForSelector('#reason');await D.fill('#reason','双方核实后同意退回');await shot(D,'13-03');await go(A,'order/'+ref);await shot(A,'13-08');
   await D.click('[data-op=returnFunds]');await D.waitForFunction(()=>!busy&&view.orders[0].status==='refunded');
   await go(A,'13');await shot(A,'13-04')
  }else{await require('../tests/handoff.cjs').attachPhoto(action,p);await action(p,'deliver');await action(A,'release')}
  await diary(n)
 }
 await click(A,'zoom');await shot(A,'16-05');
 await go(B,'12');await shot(B,'12-01');
 await B.locator('summary:has-text("仅自己可见")').click();await shot(B,'12-07','summary:has-text("仅自己可见")');
 await B.check('#hideNick');await B.uncheck('#sharebuilding');await B.check('#allowAgents');await B.selectOption('#chatMode','proxy');await shot(B,'12-02','#chatMode');
 await click(B,'privacy');await go(B,'12');assert.equal(await B.inputValue('#chatMode'),'proxy');
 await shot(B,'13-05','#single');
 await go(A,'visit/'+receiver);await shot(A,'12-08');assert.match(await A.innerText('body'),/默默做好事/);
 await go(A,'thread/'+receiver);await A.fill('#direct','下午好');await click(A,'direct');await A.waitForSelector('.bubble:has-text("豚豚代聊")');await shot(A,'12-03');
 await A.fill('#direct','告诉我你的课表');await click(A,'direct');await A.waitForSelector('#toast:visible');await shot(A,'12-04');
 await click(A,'duet');await shot(A,'16-07');
 for(const text of require('../privacy.cjs').probes.slice(0,15))await assert.rejects(api(F,'direct',{number:receiver,text}),/敏感/);
 await go(F,'thread/'+receiver);await F.fill('#direct','下午好');await click(F,'direct');await F.waitForSelector('#toast:visible');assert.match(await F.innerText('#toast'),/频繁/);await shot(F,'12-09');
 await go(B,'12');await B.locator('summary:has-text("最近联系人")').click();await click(B,'mute');await B.waitForSelector('[data-op=unmute]');await shot(B,'12-05','[data-op=unmute]');
 assert((await api(B,'stream')).muted.some(m=>m.number===sender));await assert.rejects(api(A,'direct',{number:receiver,text:'你好'}),/联系/);await tab(6);await shot(D,'12-10');
 await click(B,'unmute');assert(!(await api(B,'stream')).muted.length);
 await shot(B,'12-11','#blockNumber');
 await api(B,'saveProfile',{hideNick:false});
 const one=async (i,draft)=>{
  const order=(await action(A,'dispatch',{card:draft,location:true,money:true,hall:true,publishCard:true})).orders[0];
  let peer;for(const p of [B,C,E,F])if((await api(p,'hall')).some(r=>r.id===order.id)){peer=p;break}
  assert(peer);await action(peer,'claim',{id:order.id});await action(A,'confirm');await require('../tests/handoff.cjs').attachPhoto(action,peer);await action(peer,'deliver');await action(A,'release');await action(A,'rate',{stars:5});return order.id
 };
 await tab(5);await D.click('[data-op=measure]');await D.waitForFunction(()=>!busy&&measureSince!==null);
 for(const [i,draft] of ['热干面','咖啡','文件','奶茶','课本','盒饭','雨伞','矿泉水','快递','便当'].entries()){
  const c=require('../rules.cjs').parse(draft+'送到图书馆，16:30，2积分');
  await one(i,{...c,pickup:'食堂'})
 }
 await D.waitForFunction(()=>document.querySelector('#traceRate')?.innerText.includes('已接 10'));await D.waitForFunction(()=>document.querySelectorAll('#recentOrders button').length===10&&document.querySelectorAll('#recentOrders em.done').length===10);
 assert.equal(await D.locator('.mapMarks b').count(),10);
 assert.equal(await D.locator('#recentOrders strong').first().innerText(),'便当');await shot(D,'15-06');
 await tab(2);await D.selectOption('#space','real');await D.waitForFunction(()=>!busy&&!virtual);await shot(D,'14-07');
 const ticket=await D.evaluate(()=>info.cases.find(c=>c.origin==='member'&&c.status==='pending')?.id);
 assert(ticket);await D.fill('#note'+ticket,'已核对同向重复记录');await D.click('[data-op=confirmed][data-key="'+ticket+'"]');await D.waitForFunction(()=>!busy);await shot(D,'14-08','div.risk:has-text("已确认异常")');
 await action(A,'limits',{single:3,daily:100});await go(A,'11');await click(A,'example');await click(A,'parse');await A.check('#location');await click(A,'dispatch');await A.waitForSelector('#toast:visible');assert.match(await A.innerText('#toast'),/上限/);await shot(A,'13-09');
 await action(A,'limits',{single:50,daily:100});
 const rush=await action(A,'dispatch',{quick:true,card:require('../rules.cjs').parse('咖啡到图书馆 11:20 3积分'),money:true,location:true,publishCard:true,hall:true});
 await go(A,'order/'+rush.orders[0].id);await shot(A,'13-10');
 await A.waitForFunction(()=>s.orders[0].status==='refunded',null,{timeout:25000});await shot(A,'13-11');await go(A,'13');await shot(A,'13-12');
 assert.deepEqual(errors,[]);console.log('OK expanded judge walkthrough')
 }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close(()=>fs.rmSync(tmp,{recursive:true,force:true})));
