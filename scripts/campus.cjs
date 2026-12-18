'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.env.PW_MODULE||'playwright');
const out='output/playwright/';
async function main(){
 const server=require('../server.cjs').start(0,':memory:');
 await require('node:events').once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const errors=[];
  const login=async name=>{
   const p=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
   await p.goto(url);await p.fill('#username',name);await p.fill('#password','test');await p.click('#accountLogin button');await p.waitForSelector('.mapPet');return p
  };
  const [a,b]=await Promise.all([login('mapAnna'),login('mapBrian')]);
  const go=async(p,id)=>{await p.locator('a[href="#'+id+'"]').first().click();await p.waitForFunction(id=>page===id&&!app.inert,id)};
  const op=async(p,id)=>{await p.locator('[data-op="'+id+'"]').first().click();await p.waitForFunction(()=>!loading)};
  const shot=async(p,id)=>{
   await p.waitForSelector('#toast',{state:'hidden'});await p.evaluate(()=>window.scrollTo(0,0));
   await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()))});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.screenshot({path:out+'campus-'+id+'.png'})
  };
  const who=await b.evaluate(()=>member);
  assert.equal(await a.locator('.mapPet').count(),10);assert.equal(await a.locator('.mapPlace').count(),22);
  await op(a,'moveCampus');await a.selectOption('#currentPlace','食堂');await op(a,'setLocation');
  await a.waitForSelector('.origin:has-text("食堂")');await shot(a,'ask');
  await go(a,'take');await a.locator('.mapPlace:has-text("三舍")').click();
  assert.match(await a.locator('.campusFoot').innerText(),/210 米/);await shot(a,'take');
  await go(a,'prefs');await a.selectOption('#currentPlace','第一教学楼');
  for(const id of ['areas','likes','requests'])for(const i of [0,2])await a.locator('#'+id+' input').nth(i).check();
  await shot(a,'prefs');await op(a,'savePrefs');await go(a,'take');
  await a.waitForFunction(()=>campusData?.location==='第一教学楼');
  assert.deepEqual(await a.evaluate(()=>campusData.wanted),['带饭','借书']);
  await go(a,'11');await a.waitForSelector('.campus');await op(a,'example');await op(a,'parse');
  await a.waitForFunction(()=>campusData?.origin==='食堂');await a.selectOption('#pickup','第三教学楼');
  await a.waitForFunction(()=>campusData?.origin==='第三教学楼');
  assert.equal(await a.inputValue('#pickup'),'第三教学楼');
  await go(b,'me');await go(b,'12');assert.equal(await b.isChecked('#hideNick'),false);
  await a.goto(url+'#visit/'+who.number);await a.waitForSelector('.chatLink');
  assert((await a.locator('main').innerText()).includes(who.nick));
  await b.check('#hideNick');await op(b,'privacy');await a.waitForSelector('h2:has-text("默默做好事的豚豚")');
  assert(!(await a.locator('main').innerText()).includes(who.nick));
  await shot(b,'privacy');
  await b.uncheck('#hideNick');await op(b,'privacy');await a.waitForFunction(n=>document.querySelector('main').innerText.includes(n),who.nick);
  assert.deepEqual(errors,[]);console.log('Campus map, route, location, multi-select, task, live privacy toggles OK')
 }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
