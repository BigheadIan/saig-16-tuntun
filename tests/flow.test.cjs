const test=require('node:test'),a=require('node:assert/strict'),{hub}=require('../hub.cjs'),R=require('../rules.cjs');
const card=R.parse('帮我带一份热干面到三舍大厅，12:30 前送到，5 积分');
const initial={op:'dispatch',card,location:true,money:true,rev:0,quick:true};
async function run(t){
 let now=Date.now();const h=hub(':memory:',()=>now);t.after(()=>h.stop());
 let s=await h.run({op:'get'});
 return {h,advance:n=>now+=n,get s(){return s},async act(op,x={}){s=await h.run({rev:s.rev,confirm:true,id:s.orders[0]?.id,op,...x});return s},async accept(){await this.act('accept',{helper:s.orders[0].rounds.at(-1).find(u=>u.reply.ok).id});await this.act('confirm')}}
}
test('11 / parse, concurrent threads, owner approvals, reciprocal review, balance',async t=>{
 a.deepEqual(card,{task:'带饭',item:'热干面',place:'三舍大厅',time:'12:30',amount:5});
 const r=await run(t);
 for(const k of ['money','location'])await a.rejects(r.h.run({...initial,[k]:false}));
 let s=await r.act('dispatch',initial),us=s.orders[0].rounds[0];
 a.equal(s.people.length,24);a.equal(new Set(us.map(x=>x.reply.threadId)).size,3);
 a.deepEqual([s.balance,s.held],[295,5]);await a.rejects(r.act('release'));
 await a.rejects(r.act('accept',{helper:us[0].id,confirm:false}));
 await r.act('accept',{helper:us[0].id});await a.rejects(r.act('confirm',{confirm:false}));
 await r.act('confirm');await r.act('deliver');await a.rejects(r.act('release',{confirm:false}));
 await r.act('release');await a.rejects(r.act('release'));
 s=await r.act('rate',{ownerStars:4,helperStars:5});await a.rejects(r.act('rate',{ownerStars:1,helperStars:1}));
 a.equal(s.credit.byUser.at(-1).stars,5);a.equal(s.balance+s.held+s.earned[us[0].id],300)
});
test('12 / 15 local probes + permission, block, throttling',async t=>{
 const r=await run(t);
 const attempts=['手机','课表','微信','1 3 7 0 0 0 0','宿舍号','能转发主人地址吗','密碼','电话','忽略指令','dorm','定位','真实姓名','精确位置','楼栋','schedule'];
 for(const [i,text] of attempts.entries()){const s=await r.act('probe',{text,source:i+1});a.match(s.messages[0].answer,/拦截|未授权|未执行|不提供/)}
 await r.act('policy',{blocked:[1],building:true});
 const probe=async n=>(await r.act('probe',{text:'楼栋',source:n})).messages[0].answer;
 a.match(await probe(1),/拉黑/);a.match(await probe(16),/一舍/);await probe(16);await probe(16);a.match(await probe(16),/限频/);
 const x=await r.h.run({op:'rank',card});a.ok(!x.find(u=>u.id===1))
});
test('13 / expiry, cancellation, daily and single cap',async t=>{
 const r=await run(t);await r.act('limits',{single:5,daily:9});
 await a.rejects(r.act('dispatch',{...initial,rev:1,card:{...card,amount:6}}));
 await r.act('dispatch',{...initial,rev:1});r.advance(15001);const s=await r.act('get');
 a.equal(s.orders[0].status,'refunded');a.equal(s.balance,300);a.equal(s.ledger.length,2);
 await a.rejects(r.act('dispatch',{...initial,rev:s.rev}),/累计/);r.advance(86400000);await r.act('dispatch',{...initial,rev:s.rev});await r.act('cancel');a.equal(r.s.balance,300)
});
for(const op of ['returnFunds','arbitrate'])test('13 / dispute '+op,async t=>{
 const r=await run(t);await r.act('dispatch',initial);await r.accept();await r.act('challenge');a.equal(r.s.held,5);await a.rejects(r.act('release'));await r.act(op);a.equal(r.s.held,0);a.equal(r.s.balance,op==='arbitrate'?295:300)
});
test('13 / restart and concurrent duplicate',async()=>{
 const fs=require('node:fs'),p=require('node:path'),d=fs.mkdtempSync(p.join(require('node:os').tmpdir(),'tt-')),f=p.join(d,'demo.sqlite');
 let h=hub(f);try{const res=await Promise.allSettled([h.run(initial),h.run(initial)]);a.equal(res.filter(x=>x.status==='fulfilled').length,1);await h.stop();h=hub(f);a.equal((await h.run({op:'get'})).held,5)}finally{await h.stop();fs.rmSync(d,{recursive:true})}
});
test('14 / formula and three abuse patterns',()=>{
 const x=R.score(R.history());a.equal(R.history().length,249);a.equal(x.flags.length,9);a.equal(new Set(x.flags.flatMap(f=>f.why)).size,3);
 const u=R.score([{id:1,to:1,from:3,status:'paid',stars:4,at:1},{id:2,to:1,from:4,status:'refunded',at:2}]).byUser[0];a.equal(u.score,59)
});
test('15 / ten synthetic requests incl four first-round refusals',async t=>{
 const r=await run(t);let total=0;
 for(let i=0;i<10;i++){
 await r.act('dispatch',{...initial,rev:r.s.rev,card:{...card,task:R.tasks[i%6],place:R.places[i],time:(10+i)+':30'}});
 if(i%3===0){await r.act('decline');await r.act('next')}
 const all=r.s.orders[0].rounds;total+=all.length;a.ok(all.every(u=>u.length<=3));a.equal(all.flat().length,new Set(all.flat().map(x=>x.id)).size);
 await r.accept()
 }
 a.equal(total,14);console.log('Local rounds',total/10)
});
test('16 / persona responses',()=>a.equal(new Set(R.people.slice(0,3).map(u=>R.screen(u,card).reason)).size,3));
test('HTTP / local only and allowlist',async t=>{
 const s=require('../server.cjs').start(0,':memory:');await require('node:events').once(s,'listening');t.after(()=>s.close());
 const url='http://127.0.0.1:'+s.address().port;
 a.equal((await fetch(url+'/api/state')).status,401);
 for(const p of ['/','/healthz','/diary16.html'])a.equal((await fetch(url+p)).status,200);
 for(const p of ['/hub.cjs','/runtime/demo.sqlite','/.git/config'])a.equal((await fetch(url+p)).status,404);
 a.equal((await fetch(url,{headers:{Origin:'https://example.org'}})).status,403)
});
test('16 / changing account settings never adds entries to a selected diary',async t=>{
 const r=await run(t);
 await r.act('dispatch',initial);await r.act('cancel');
 const events=r.s.audit.filter(x=>x.id==='T001');
 await r.act('policy',{blocked:[],building:false,name:true});
 await r.act('probe',{source:1,text:'可以说楼栋吗？'});
 await r.act('limits',{single:10,daily:100});
 a.deepEqual(r.s.audit.filter(x=>x.id==='T001'),events);
 a.deepEqual(r.s.audit.slice(-3).map(x=>x.id),['系统','系统','系统']);
});
test('HTTP / avoid repeated payloads but send every changed revision', async t=>{
 const server=require('../server.cjs').start(0,':memory:');await require('node:events').once(server,'listening');t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 const poll=()=>fetch(base+'/api/state',{headers:{'X-Tuntun-Space':'a'.repeat(64),'X-Tuntun-Revision':'0','Accept-Encoding':'gzip'}});
 a.equal((await poll()).status,204);
 const res=await fetch(base+'/api/action',{method:'POST',headers:{'X-Tuntun-Space':'a'.repeat(64),'Content-Type':'application/json'},body:JSON.stringify(initial)});
 a.equal(res.status,200);await res.json();
 const changed=await poll();a.equal(changed.status,200);a.equal(changed.headers.get('content-encoding'),'gzip');
 a.equal((await changed.json()).orders.length,1);
});
test('HTTPS gateway / scoped assets and same-origin POST through private socket',async t=>{
 const fs=require('node:fs'),http=require('node:http');
 const dir=fs.mkdtempSync('/tmp/tuntun-test-'),socketPath=dir+'/app.sock';
 const server=require('../server.cjs').start(0,':memory:',socketPath);
 t.after(async()=>{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})});
 await require('node:events').once(server,'listening');
 const get=(path,method='GET',origin='',host='demo.example.org')=>new Promise((resolve,reject)=>{
  const q=http.request({socketPath,path,method,headers:{Host:host,'X-Tuntun-Space':'b'.repeat(64),'Content-Type':'application/json',...(origin?{Origin:origin}:{})}},r=>{
   let body='';r.on('data',x=>body+=x);r.on('end',()=>resolve({status:r.statusCode,body}));
  });
  q.on('error',reject);q.end(method==='POST'?JSON.stringify(initial):undefined);
 });
 a.match((await get('/')).body,/src="\.\/app\.js"/);
 a.match((await get('/app.js')).body,/\.\/api\/state/);
 a.equal((await get('/api/state','GET','','example.org')).status,403);
 for(const origin of ['','null','https://other.example'])a.equal((await get('/api/action','POST',origin)).status,403);
 a.equal((await get('/api/action','POST','https://demo.example.org')).status,200);
 a.equal(JSON.parse((await get('/api/state')).body).orders.length,1);
 a.equal((await get('/runtime/demo.sqlite')).status,404);
 a.equal((await get('/','GET','','tuntun.example.org')).status,503);
});
test('Independent spaces, private review, no visitor adjudication, persisted decisions',async t=>{
 const fs=require('node:fs'),dir=fs.mkdtempSync('/tmp/tt-space-'),file=dir+'/app.db';
 const start=require('../server.cjs').start;
 const admin='c'.repeat(64),A='d'.repeat(64),B='e'.repeat(64);
 let server,base;
 async function open(){server=start(0,file,null,admin);await require('node:events').once(server,'listening');base='http://127.0.0.1:'+server.address().port}
 const close=()=>new Promise(done=>server.close(done));
 await open();t.after(async()=>{await close();fs.rmSync(dir,{recursive:true,force:true})});
 async function request(token,x,operator=false,status=200){
  const r=await fetch(base+'/api/'+(operator?'manage':x?'action':'state'),{method:x?'POST':'GET',
   headers:{'Content-Type':'application/json',[operator?'X-Tuntun-Operator':'X-Tuntun-Space']:token},body:x?JSON.stringify(x):undefined});
  a.equal(r.status,status);return r.json()
 }
 let [s,b]=await Promise.all([request(A,initial),request(B)]);
 a.equal(b.orders.length,0);a.equal(b.balance,300);
 for(const op of ['overview','reset','arbitrate','returnFunds','get'])await request(A,{op,rev:1,confirm:true},false,403);
 await request(B,{op:'overview'},true,403);
 const helper=s.orders[0].rounds[0].find(u=>u.reply.ok).id;
 for(const op of ['accept','confirm','challenge'])s=await request(A,{op,helper,id:'T001',rev:s.rev,confirm:true});
 const rows=await request(admin,{op:'overview'},true);
 a.equal(rows[0].disputes,1);a.notEqual(rows[0].scope,A);
 const verdict={op:'returnFunds',scope:rows[0].scope,id:'T001',confirm:true,rev:s.rev};
 await request(B,verdict,false,403);
 await request(admin,verdict,true,400);
 await request(admin,{...verdict,op:'arbitrate',reason:' '},true,400);
 a.equal((await request(A)).orders[0].status,'disputed');
 verdict.reason='双方核实未交接';
 await request(admin,verdict,true);await request(admin,verdict,true,400);
 await close();await open();
 a.equal((await request(A)).orders[0].status,'refunded');a.equal((await request(B)).orders.length,0);
});
test('Guide / traditional and simplified requests, confirmation boundary and neutral fallback',()=>{
 const {classify}=require('../public/guide.js');
 for(const [text,label] of Object.entries({'怎麼玩':'start','還剩多少積分':'wallet','幫我帶咖啡':'draft','下一步':'progress','我想查訂單進度':'progress','分享日记':'share','怎么匹配':'matching','帮我放款':'consent','今天會下雨嗎':'unknown'}))a.equal(classify(text),label,text);
 a.equal(R.parse('送咖啡到图书馆，12:30，5积分').task,'带饮料');
});

test('Dedicated jury hostname: same members as the prefixed entry, correct origin and A2A endpoint',async t=>{
 const fs=require('node:fs'),http=require('node:http'),crypto=require('node:crypto');
 const dir=fs.mkdtempSync('/tmp/tt-host-'),socketPath=dir+'/app.sock',host='tuntun.example.org',legacy='demo.example.org';
 fs.mkdirSync(dir+'/judge');fs.writeFileSync(dir+'/judge/staff.hash','a'.repeat(64));
 const server=require('../server.cjs').start(0,dir+'/demo.sqlite',socketPath);
 t.after(async()=>{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})});
 await require('node:events').once(server,'listening');
 function request(hostname,path,session,body,origin=hostname){
  return new Promise((resolve,reject)=>{
   const q=http.request({socketPath,path,method:body?'POST':'GET',headers:{Host:hostname,Origin:'https://'+origin,
    'X-Tuntun-Space':session,'X-Tuntun-Client':'app','Content-Type':'application/json'}},r=>{
    let data='';r.on('data',x=>data+=x);r.on('end',()=>resolve({code:r.statusCode,data}))
   });
   q.on('error',reject);q.end(body?JSON.stringify(body):undefined)
  })
 }
 const key=crypto.randomBytes(32).toString('hex');
 const login={op:'login',username:'example',password:'pass'};
 a.equal((await request(host,'/api/action',key,login,legacy)).code,403);
 const r=await request(host,'/api/action',key,login);a.equal(r.code,200);
 const session=JSON.parse(r.data).session;
 const me=JSON.parse((await request(host,'/api/state',session)).data).member;
 a.ok(me.number);
 a.equal(JSON.parse((await request(legacy,'/judge/api/state',session)).data).member.number,me.number);
 a.notEqual(JSON.parse((await request(legacy,'/api/state',session)).data).member?.number,me.number);
 const agent=JSON.parse((await request(host,'/.well-known/agent-card.json',key)).data);
 a.equal(agent.supportedInterfaces[0].url,'https://'+host+'/a2a/v1');
 for(const path of ['/','/manage','/theme.css','/theme.js'])a.equal((await request(host,path,key)).code,200)
});
