const a=require('node:assert/strict'),{chromium}=require(process.env.PW_MODULE||'playwright'),random=()=>require('node:crypto').randomBytes(32).toString('hex');
async function run(){
 const admin=process.env.TT_URL?process.env.TT_STAFF:random();
 const server=process.env.TT_URL?null:require('../server.cjs').start(0,':memory:',null,admin);
 if(server)await require('node:events').once(server,'listening');
 const url=process.env.TT_URL||'http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({channel:'chrome'});let A,B,C,D;const errors=[];
 async function page(w,h,path=''){
  const p=await browser.newPage({viewport:{width:w,height:h},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  p.on('pageerror',err=>{errors.push(err.message);console.log('PAGE',err.message.slice(0,100))});
  p.on('response',async r=>{if(r.status()>=400&&r.url().endsWith('/api/action'))console.log('api',r.request().postDataJSON()?.op,r.status(),(await r.json().catch(()=>({}))).error)});
  p.setDefaultTimeout(24000);
  await p.goto(url+path);return p
 }
 const wait=(p,v)=>p.waitForFunction(v=>s?.orders[0]?.status===v,v);
 const act=async(p,key)=>{await p.locator('[data-op="'+key+'"]').first().click();await p.waitForFunction(()=>typeof loading==='undefined'||!loading)};
 async function fit(p,id){
  await p.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.inkLayer')].map(i=>i.decode()))});
  a(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' overflow');
  if(p!==D){
   a.equal(await p.locator('nav a').count(),4);
   a(await p.evaluate(()=>Math.abs(document.querySelector('nav').getBoundingClientRect().bottom-innerHeight)<1),'bottom '+id);
   let copy=await p.locator('body').innerText();
   if(await p.locator('#testSeat').count()){
    const consent=await p.locator('section:has(#testSeat)').innerText();
    a.match(consent,/允许客服模拟这个测试账号/);a.match(consent,/结算积分/);a.match(consent,/关闭并保存即结束模拟/);
    copy=copy.replace(consent,'')
   }
   a(!/演示|试算|[单單]机模[拟擬]|单机|测试账号|模型|调试|本地规则|比赛|刷分|预筛|套话|tt\/1|qwen/i.test(copy),id+' internal copy')
  }
 }
 const go=async(p,id)=>{
  await p.locator('a[href="#'+id+'"]').first().click();await p.waitForFunction(id=>page===id&&!app.inert,id);
  await p.waitForTimeout(180)
 };
 const login=async(p,who)=>{
  const cred=creds[who];await p.fill('#username',cred[0]);await p.fill('#password',cred[1]);await p.click('#accountLogin button');
  await p.waitForSelector('#sentence');await fit(p,'start');a.deepEqual(await p.evaluate(()=>[s.balance,s.held]),[300,0])
 }
 const creds=[0,1,2].map(()=>[random().slice(0,12),random().slice(0,18)]);
 async function publish(){
  await act(A,'example');await act(A,'parse');await A.waitForSelector('#fields');
  a.equal(await A.locator('#money').count(),0);await A.check('#location');await act(A,'dispatch');await wait(A,'waiting');await A.waitForSelector('.inkPond');
  const id=await A.evaluate(()=>s.orders[0].id);console.log('published');return id
 }
 const yes=p=>require('./decisions.cjs').choose(p);
 try{
 [A,B,C]=await Promise.all([page(390,844),page(375,812),page(320,720)]);
 await Promise.all([login(A,0),login(B,1),login(C,2)]);
 if(admin){
  D=await page(1920,1080,'manage');if(process.env.TT_ACCOUNT)await D.fill('#operator',process.env.TT_ACCOUNT);await D.fill('#access',admin);await D.click('#enter');await D.waitForSelector('#desk:visible');
  await require('./desk-nav.cjs')(D,1);await D.waitForFunction(()=>!busy&&tab===1);await D.selectOption('#space','ai');await D.waitForFunction(()=>!busy&&virtual&&info.virtual.length===24&&!!view?.classmate);await fit(D,'admin');await D.selectOption('#space','real');await D.waitForFunction(()=>!virtual&&!busy);await require('./desk-nav.cjs')(D,0)
 }
 console.log('3 members, 4 tabs and staff access OK');
 for(const id of ['me','14','me','persona','me','prefs','me','12','me','13','16','moments']){
  await go(C,id);await C.waitForSelector('nav a[aria-current]');await fit(C,id)
 }
 a.deepEqual(await C.locator('nav a').allTextContents(),['互助','日记','朋友圈','我的豚豚']);
 await go(C,'12');await C.click('a[aria-label=返回]');await C.waitForFunction(()=>page==='moments'&&document.querySelector('.cover'));

 await C.waitForSelector('.post');a(await C.locator('.post').count()>=24);await fit(C,'social');
 if(server){
  let tries=0;
  await C.route('**/api/action',async route=>{
   if(route.request().postDataJSON().op!=='chat')return route.continue();
   if(tries++===0)await new Promise(resolve=>setTimeout(resolve,350));
   return route.fulfill({json:tries===1?{reply:''}:{intent:'chat',reply:'我也喜欢这里的风。'}})
  });
  await go(C,'11');await C.click('#buoy');await C.fill('#askText','江边的风大吗？');await C.click('#ask button');
  await C.waitForSelector('#chatStatus');await C.waitForSelector('#ask button:has-text("重试")');
  a.equal(await C.inputValue('#askText'),'江边的风大吗？');
  await C.click('#ask button');await C.waitForSelector('#chat .reply');a.equal(await C.locator('#chat .mine').count(),1);
  await act(C,'close');await C.unroute('**/api/action');
  console.log('chat unavailable / original retained / one retry OK')
 }
 await go(C,'11');await go(C,'take');await go(B,'take');
 await go(C,'prefs');await act(C,'addBusy');
 await C.locator('.busySlot input').first().fill('12:15');
 await C.locator('.busySlot input').nth(1).fill('12:45');
 await fit(C,'busy 320');await act(C,'savePrefs');await go(C,'take');
 if(server)await A.route('**/api/action',async route=>{if(route.request().postDataJSON().op==='parse')await new Promise(r=>setTimeout(r,400));return route.continue()});
 await act(A,'example');const parse=act(A,'parse');
 await A.waitForSelector('#buoy [data-tuntun-animation-state=thinking] .tt-signal i:visible');
 await parse;if(server)await A.unroute('**/api/action');
 await A.fill('#amount','8');await A.check('#location');await act(A,'parse');a(!await A.isChecked('#location'));a.equal(await A.inputValue('#amount'),'5');
 await A.fill('#sentence','');a.equal(await A.locator('#fields').count(),0);
 const id=await publish();await fit(A,'pending');
 await B.waitForSelector('[data-key="'+id+'"]',{timeout:72000});
 await C.waitForSelector('a[href="#replies"]:has-text("已婉拒")');
 a.equal(await C.locator('[data-key="'+id+'"]').count(),0);
 await go(C,'replies');await C.waitForSelector('.replyQuote');await fit(C,'reply 320');
 a.match(await C.locator('.replyCard').first().innerText(),/不方便接单/);
 a.equal(await C.evaluate(()=>s.orders.length),0);
 if(server){
  await C.setViewportSize({width:390,height:844});
  await C.waitForSelector('#toast',{state:'hidden'});
  await C.screenshot({path:'output/playwright/auto-reply.png'});
 }
 await go(C,'prefs');await act(C,'removeBusy');await act(C,'savePrefs');
 await go(C,'me');await go(C,'replies');await C.waitForSelector('.replyCard');await go(C,'11');await go(C,'take');
 a.equal(await C.locator('[data-key="'+id+'"]').count(),0);
 console.log('live private decline, saved reply, busy preferences and no reoffer OK');
 await Promise.all([yes(B),B.locator('[data-key="'+id+'"]').click()]);await wait(B,'accepted');await wait(A,'accepted');await C.waitForSelector('[data-key="'+id+'"]',{state:'detached'});
 await Promise.all([yes(A),act(A,'confirm')]);await wait(B,'meeting');await Promise.all([yes(B),act(B,'moveStop')]);await A.waitForFunction(()=>s.orders[0].trip?.stop==='pickup');
 a.equal(await A.evaluate(()=>s.orders[0].trip.place),'食堂');
 if(server&&D){
  await require('./desk-nav.cjs')(D,5);await D.waitForSelector('.campusDesk');
  await D.waitForFunction(()=>!busy&&info.members.length+info.virtual.length===document.querySelectorAll('.mapPet').length);
  await fit(D,'campus');await D.screenshot({path:'output/playwright/campus-desk.png'});
  await D.locator('.mapPlace:has-text("食堂")').click();await D.waitForSelector('.campusPerson:has-text("前往取货")');
  await D.click('[data-op="allPlaces"]')
 }
 await Promise.all([yes(B),act(B,'moveStop')]);await A.waitForFunction(()=>s.orders[0].arrivals?.peer);
 a.deepEqual(await A.evaluate(()=>[s.orders[0].trip.place,s.orders[0].status,s.held]),['三舍大厅','meeting',5]);
 if(server&&D){
  await D.waitForSelector('.campusPerson:has-text("抵达送货"):has-text("三舍大厅")',{timeout:12000});
  await A.evaluate(()=>window.scrollTo(0,0));await A.screenshot({path:'output/playwright/campus-arrival.png'});
  await require('./desk-nav.cjs')(D,0);await D.waitForFunction(()=>!busy&&tab===0)
 }
 console.log('pickup and arrival synced on both devices and staff map; no automatic payment')
 await A.fill('#message','我在门口');await act(A,'note');await B.waitForFunction(()=>s.orders[0].notes?.length===1);
 await fit(A,'meeting');await Promise.all([yes(A),act(A,'orderTalk')]);await B.waitForFunction(()=>s.orders[0].notes?.length===3);
 await fit(B,'handoff');
 const buf=await B.evaluate(()=>{const c=document.createElement('canvas');c.width=650;c.height=450;const g=c.getContext('2d');g.fillStyle='#0b7562';g.fillRect(0,0,650,450);g.fillStyle='white';g.font='44px system-ui';g.fillText('交付照片 · 校验用',78,205);return c.toDataURL('image/jpeg').split(',')[1]});
 console.log('photo');const pick=async (op,retake=false)=>{
  const picker=B.waitForEvent('filechooser');await B.locator((retake?'#sheet ':'')+'[data-op='+op+']').first().click();
  await (await picker).setFiles({name:'sample.jpg',mimeType:'image/jpeg',buffer:Buffer.from(buf,'base64')});await B.waitForSelector('#sheet img.proof');
 };
 await pick('attach');a(!await B.evaluate(()=>s.orders[0].proof));await pick('attach',true);await act(B,'upload');
 await B.waitForFunction(()=>!!s.orders[0].proof||(!loading&&!!document.getElementById('toast').textContent),null,{timeout:15000});if(!await B.evaluate(()=>!!s.orders[0].proof))throw Error(await B.locator('#toast').textContent());await A.waitForFunction(()=>!!s.orders[0].proof);
 a(await C.evaluate(async id=>{try{await api('photo',{id});return false}catch{return true}},id));
 await act(A,'photo');await A.waitForSelector('img.proof');await act(A,'close');
 await pick('picture');await act(B,'upload');await A.waitForFunction(()=>s.orders[0].notes.some(n=>n.image));
 const img=await A.evaluate(()=>s.orders[0].notes.at(-1).image);a(await A.evaluate(async image=>!!(await api('photo',{id:selected,image})).image,img));
 a(await C.evaluate(async ([id,image])=>{try{await api('photo',{id,image});return false}catch{return true}},[id,img]));
 await Promise.all([yes(B),act(B,'deliver')]);await wait(A,'delivered');
 if(D){
  await D.click('#refresh');await D.waitForFunction(()=>!busy);const record=D.locator('[data-op=order][data-key="'+id+'"]').first();await record.click();
  await D.waitForSelector('[data-op=photo]');await act(D,'photo');await D.waitForSelector('#lightbox img');await D.click('#lightbox button');
  await D.getByText('查看聊天图片').first().click();await D.waitForSelector('#lightbox img');await D.click('#lightbox button');await fit(D,'photo review')
 }
 console.log('claim, arrival, message, photo, nonparticipant denied, staff verification OK');
 await Promise.all([yes(A),act(A,'release')]);await wait(B,'paid');
 a.deepEqual(await A.evaluate(()=>[s.balance,s.held]),[295,0]);a.equal(await B.evaluate(()=>s.balance),305);
 await act(A,'rate');
 a.deepEqual(await A.locator('.score').evaluateAll(inputs=>inputs.map(x=>x.getAttribute('aria-label'))),['守约 · 40%','沟通 · 30%','守时 · 30%']);
 await A.locator('.score').nth(1).press('ArrowLeft');
 await A.waitForSelector('#average:has-text("4.7")');
 await A.locator('.score').nth(2).press('ArrowLeft');
 await A.locator('.score').nth(2).press('ArrowLeft');
 await A.waitForSelector('#average:has-text("4.1")');
 await act(A,'submitRating');
 await go(B,'me');await go(B,'14');
 await B.getByText('逐笔查看评分',{exact:true}).click();
 await B.getByText('守约 5 · 沟通 4 · 守时 3',{exact:true}).waitFor({state:'visible'});
 await B.getByText('我的分数怎么算',{exact:true}).click();
 await B.getByText('守约 40%、沟通 30%、守时 30%').waitFor({state:'visible'});
 await fit(B,'rating history');
 console.log('rating labels, weighted average 4.1, recipient history and rules OK');
 await go(A,'16');await A.waitForSelector('[data-op=sendPost]');await act(A,'sendPost');await A.click('[data-scope=friends]');await A.waitForSelector('.post');
 await go(B,'moments');await B.waitForSelector('.post');await act(B,'more');await act(B,'heart');await A.waitForSelector('.likes');await act(B,'more');await act(B,'reply');await B.fill('#comment','谢谢你');await act(B,'say');await A.waitForSelector('.reply');
 const post=await A.evaluate(()=>stream.posts.find(p=>p.mine).id);a(!await C.evaluate(async id=>(await api('stream')).posts.some(p=>p.id===id),post));
 console.log('settlement 295/305, partner-only feed / like / reply OK');
 await B.locator('.post .visitFace').first().click();await B.waitForFunction(()=>page==='visit'&&!app.inert);await B.waitForSelector('.chatLink');await B.locator('.chatLink').first().click();await B.waitForSelector('#direct');
 await B.fill('#direct','多谢帮忙');await act(B,'direct');await go(A,'moments');await go(A,'inbox');
 const recipient=await B.evaluate(()=>member.number);
 await A.locator('a[href="#thread/'+recipient+'"]').click();await A.waitForSelector('#messages .bubble');await A.fill('#direct','有空再聊');await act(A,'direct');
 await B.waitForFunction(()=>document.querySelectorAll('#messages .bubble').length===2);
 await go(A,'me');await go(A,'persona');await A.waitForSelector('#styleText');
 await act(A,'design');console.log('style generation',await A.locator('#styleNotice').innerText());await A.fill('#styleText','句子短一点，像江风一样轻。');await act(A,'saveStyle');
 await go(A,'me');await go(A,'12');
 await A.waitForSelector('#sharebuilding');await A.check('#sharebuilding');await A.check('#allowAgents');await act(A,'privacy');
 await B.click('a[aria-label=返回]');await B.waitForFunction(()=>page==='visit'&&!app.inert);await B.waitForSelector('a.chatLink');await B.locator('.chatLink').first().click();
 await B.waitForSelector('[data-op=duet]');await Promise.all([yes(B),act(B,'duet')]);a.equal(await B.locator('#messages .bubble').count(),4);
 console.log('avatar visit, direct messages, style, disclosure and consented duet OK');
 await go(A,'11');await go(B,'11');await go(B,'take');
 const dispute=await publish();await Promise.all([yes(B),B.locator('[data-key="'+dispute+'"]').click({timeout:72000})]);await wait(A,'accepted');await Promise.all([yes(A),act(A,'confirm')]);await act(A,'challenge');await act(A,'report');await wait(B,'disputed');
 if(D){
  await D.click('#refresh');await D.waitForFunction(()=>!busy);await D.locator('[data-op=order][data-key="'+dispute+'"]').first().click();await act(D,'ticket');await D.waitForSelector('.case p');
  await D.fill('#reason','双方确认尚未交接');await Promise.all([yes(D),act(D,'returnFunds')]);await wait(A,'refunded');await wait(B,'refunded');a.deepEqual(await A.evaluate(()=>[s.balance,s.held]),[295,0]);
  console.log('dispute, support summary, manual refund and synchronized ledgers OK')
 }else throw Error('staff credential required to exercise disputes');
 await go(B,'moments');await B.locator('.post .visitFace').first().click();await B.waitForSelector('[data-op=mute]');await Promise.all([yes(B),act(B,'mute')]);
 await B.waitForSelector('.cover');a(!await B.evaluate(async n=>{try{await api('visit',{number:n});return true}catch{return false}},await A.evaluate(()=>member.number)));
 a.deepEqual(errors,[])
 }catch(err){for(const p of [A,B,C,D])if(p)console.log(await p.evaluate(()=>[location.hash,document.querySelector('#toast:not([hidden]),#notice,#loginError')?.textContent?.slice(0,80),document.querySelector('h1')?.innerText,typeof busy==="undefined"?null:[busy,virtual,tab,info?.virtual?.length,!!view?.classmate]]).catch(()=>''));throw err}
 finally{await browser.close();server?.close()}
}
run().catch(e=>{console.error(e.message.split('\n')[0].slice(0,130),e.stack.split('\n').filter(x=>x.includes('product.cjs')).slice(0,3));process.exitCode=1})
