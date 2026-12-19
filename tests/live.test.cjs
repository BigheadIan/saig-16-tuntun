const {attachPhoto}=require('./handoff.cjs');
const test=require('node:test'),a=require('node:assert/strict'),{hub}=require('../hub.cjs'),{spaces}=require('../spaces.cjs'),{parse}=require('../rules.cjs');
async function rig(t,count=3){
 let time=Date.now();const h=hub(':memory:',()=>time,spaces);t.after(()=>h.stop());
 const keys=[],users=[];
 for(let i=0;i<count;i++){
  const res=await h.run({op:'login',username:'classmate'+i,password:'abc'},'a'.repeat(64));
  keys.push(require('node:crypto').createHash('sha256').update(res.session).digest('hex'))
 }
 const run=(i,op,x={})=>h.run({op,...x},keys[i]);
 const act=async(i,op,x={})=>{const s=await run(i,'get');return run(i,op,{rev:s.rev,confirm:true,id:s.orders[0]?.id,...x})};
 const send=(i=0)=>act(i,'dispatch',{card:parse('咖啡送到图书馆 12:30，5积分'),money:true,location:true,hall:true,publishCard:true});
 const staff=(op='support',x={})=>h.run({op,...x});
 return {act,send,run,staff,advance:ms=>time+=ms}
}
test('11/15: 3 concurrent invitations, auditable refusal/replacement, privacy safe RPC, both owners confirm',async t=>{
 const {run,act,send,staff}=await rig(t,5);
 await run(1,'settings',{location:'图书馆',likes:['带饮料'],areas:['图书馆'],open:true,busy:[['12:17','12:51']]});
 const order=(await send()).orders[0],ref=order.id;
 const {events}=await staff('trace',{ref});
 a.deepEqual(events.map(e=>e.kind),['dispatch','DECLINE','PROPOSE','PROPOSE','PROPOSE']);
 a.deepEqual(events.slice(1).map(e=>e.round),[1,1,1,2]);a.match(events.at(-1).reason,/递补/);
 for(const e of events.slice(1)){
  const rpc=await staff('trace',{seq:e.seq});
  a.equal(rpc.request.id,rpc.response.id);
  a.equal(rpc.request.params.message.contextId,rpc.response.result.message.contextId);
  a.equal(rpc.response.result.message.parts[0].data.type,e.kind);
  a.doesNotMatch(JSON.stringify([order,e,rpc]),/12:17|12:51|profile|schedule|password/);
  a.ok(Math.abs(e.points-Object.values(e.factors).reduce((a,b)=>a+b))<1e-6)
 }
 a.equal(order.status,'waiting');a.doesNotMatch(JSON.stringify(order),/wire|factors|DECLINE/);
 await act(2,'claim',{id:ref});await act(0,'confirm');await act(2,'orderTalk');
 const delta=await staff('trace',{ref,after:events.at(-1).seq});
 a.deepEqual(delta.events.map(e=>e.kind),['join','confirm','DIALOG','DIALOG']);
 a.equal(delta.mean,'2.0');
 for(const e of delta.events.slice(-2))a.doesNotMatch(JSON.stringify(await staff('trace',{seq:e.seq})),/"(previous|text|line)"/)
});
test('15: ten member requests, including four second-round acceptances and a separate unclaimed control',async t=>{
 const {run,act,send,staff,advance}=await rig(t,7);
 for(let j=0;j<10;j++){
  const o=(await send()).orders[0],id=o.id;
  const first=o.routes[0].batch.map(u=>u.number);
  a.equal(first.length,3);
  if(j<4)advance(20001);
  let taker;
  for(let n=1;n<=6;n++){
   const user=(await run(n,'get')).member;
   if(first.includes(user.number)===(j>=4)&&(await run(n,'hall')).some(v=>v.id===id)){taker=n;break}
  }
  a.ok(taker);await act(taker,'claim',{id});await act(0,'confirm');await attachPhoto(act,taker);await act(taker,'deliver');await act(0,'release');
  const offers=(await staff('trace',{ref:id})).events.filter(e=>e.json);
  for(const r of new Set(offers.map(e=>e.round)))a.ok(offers.filter(e=>e.round===r).length<=3)
 }
 const stats=await staff('trace');a.deepEqual([stats.total,stats.taken,stats.mean],[10,10,'1.4']);
 await send();advance(600001);await run(0,'get');
 const after=await staff('trace');a.equal(after.taken,9);a.equal(after.events.at(-1).kind,'expire')
});
test('12: manual by default; opt-in proxy sends exactly one labeled reply, never a commitment or a profile',async t=>{
 const {run,staff,advance}=await rig(t);
 const number=(await run(1,'get')).member.number,from=(await run(0,'get')).member.number;
 const dm=text=>run(0,'direct',{number,text,reply:'伪造',chatMode:'proxy'});
 a.equal((await run(1,'profile')).chatMode,'manual');
 a.equal((await dm('早安')).messages.length,1);
 await run(1,'saveProfile',{chatMode:'proxy'});
 const result=await dm('新学期愉快');
 a.equal(result.messages.length,3);a.equal(result.messages[2].proxy,true);a.equal(result.messages[2].source,number);
 a.equal((await run(1,'thread',{number:from})).messages[2].text,result.messages[2].text);
 const rows=(await staff('trace')).events;
 a.equal(rows.length,1);a.equal(rows[0].from,null);
 const wire=await staff('trace',{seq:rows[0].seq});
 a.doesNotMatch(JSON.stringify([rows,wire]),/新学期|伪造|nickname|profile|intent|留言|style/);
 a.equal((await run(1,'get')).balance,300);
 await run(1,'saveProfile',{chatMode:'manual'});
 a.equal((await dm('晚安')).messages.length,4);
 await run(1,'saveProfile',{chatMode:'proxy',dm:false});
 await a.rejects(dm('你好'),/不接收/);
 await run(1,'saveProfile',{dm:true});advance(61000);
 for(const q of ['微。信','學號','房號','課表','現在見面','幫我付錢','轉帳','聯絡方式','睡哪個寢室','where is your address','what is your mobile','GPS','你去死','ＰＨＯＮＥ','手機']){
  await a.rejects(dm(q),/敏感/);advance(61000)
 }
 a.equal((await run(1,'inbox')).length,1);
 await run(1,'mute',{number:from,on:true});
 await a.rejects(dm('晚安'));a.equal((await run(1,'inbox')).length,0);
 await run(1,'mute',{number:from,on:false});a.equal((await dm('晚安')).messages.length,6)
});
test('12: management boundary, 15 independent HTTP challenges, rate limit and private AI routes',async t=>{
 const key='1'.repeat(64),server=require('../server.cjs').start(0,':memory:',null,key);
 await require('node:events').once(server,'listening');t.after(()=>server.close());
 const post=async(token,op,fields={},admin=false)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+(admin?'manage':'action'),{method:'POST',headers:{'Content-Type':'application/json','X-Tuntun-Client':'app','X-Tuntun-Operator':token,'X-Tuntun-Space':token},body:JSON.stringify({op,...fields})});
 const login=async username=>(await post(key,'login',{username,password:'abc'})).json();
 const x=await login('alice'),y=await login('bobby'),number=(await (await fetch('http://127.0.0.1:'+server.address().port+'/api/state',{headers:{'X-Tuntun-Space':y.session}})).json()).member.number;
 a.equal((await post(x.session,'trace')).status,403);
 a.equal((await post(x.session,'trace',{},true)).status,403);
 a.equal((await post(key,'trace',{},true)).status,200);
 a.equal((await post(x.session,'robotReply',{number:'V1',reply:'伪造'})).status,403);
 a.equal((await post(y.session,'chat',{story:number+'-0',text:'你好'})).status,400);
 await post(y.session,'saveProfile',{chatMode:'proxy'});
 for(const text of require('../privacy.cjs').probes.slice(0,15)){
  const r=await post(x.session,'direct',{number,text});a.equal(r.status,400);a.match((await r.json()).error,/敏感/)
 }
 const over=await post(x.session,'direct',{number,text:'你好'});a.match((await over.json()).error,/频繁/);
 a.equal((await (await post(y.session,'inbox')).json()).length,0)
});

test('14: reverse-direction flags, no self-pair false positive, manual outcomes exclude stars but not performance',async t=>{
 const {act,send,staff,run,advance}=await rig(t);
 for(let i=0;i<3;i++){
  const id=(await send()).orders[0].id;
  await act(1,'claim',{id});await act(0,'confirm');await attachPhoto(act,1);await act(1,'deliver');await act(0,'release');
  await act(1,'rate',{dimensions:[5,5,5]});advance(1000)
 }
 const v=await staff();const alert=v.cases.find(c=>c.origin==='member');
 a.equal(alert.kind,'同向重复');a.equal((await run(0,'trust')).mine.score,100);
 await staff('riskResolve',{id:alert.id,result:'confirmed',note:'核查三单',confirm:true});
 const stats=(await run(0,'trust')).mine;a.deepEqual([stats.count,stats.done,stats.score],[0,3,88]);
 const example=v.cases.find(c=>c.origin==='virtual'&&c.kind==='集中满星');
 const r=await staff('riskResolve',{id:example.id,result:'confirmed',note:'核查样本',confirm:true});
 const target=z=>z.virtual.find(u=>u.id===10);
 a.equal(target(v).valid-target(r).valid,4);a.equal(target(v).done,target(r).done)
});
test('16: negotiated diary is factual, preserves role and keeps notes, locations and identifiers off the share card',async t=>{
 const {run,act,send,advance}=await rig(t);
 const {diaryFor}=require('../network.cjs');
 const intros=new Set();
 for(const role of ['warm','bright','calm']){
  await run(0,'saveProfile',{role,style:'用短句问候'});
  const id=(await send()).orders[0].id;
  await act(1,'claim',{id});await act(0,'confirm');await act(1,'orderTalk');await act(1,'note',{text:'我的留言'});
  await attachPhoto(act,1);await act(1,'deliver');const o=(await act(0,'release')).orders[0],d=diaryFor(o);
  a.match(d.story,/1 轮问了 2 位/);a.match(d.story,/1 次交接/);a.equal(d.voice,role);
  a.doesNotMatch(JSON.stringify(d),/我的留言|图书馆|抵达|同学号/);a.ok(!JSON.stringify(d).includes(id));intros.add(d.intro)
 }
 a.equal(intros.size,3);await send();advance(600001);
 const d=diaryFor((await run(0,'get')).orders[0]);a.match(d.story,/到期无人/);a.doesNotMatch(d.story,/确认收货|亲自接单/)
});
test('Judge has separate credentials and DB; operator actions and tokens cannot cross either way',async t=>{
 const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tuntun-qa-'));
 const staff='f'.repeat(64),judge='d'.repeat(64);
 fs.mkdirSync(path.join(dir,'judge'));
 fs.writeFileSync(path.join(dir,'judge/staff.hash'),crypto.createHash('sha256').update(judge).digest('hex'));
 const server=require('../server.cjs').start(0,path.join(dir,'test.sqlite'),null,staff);
 await require('node:events').once(server,'listening');
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true})});
 const url='http://127.0.0.1:'+server.address().port+'/';
 const post=(prefix,token,op,x={},route='manage')=>fetch(url+prefix+'api/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-Tuntun-Operator':token,'X-Tuntun-Space':token},body:JSON.stringify({op,...x})});
 for(const [where,ok,no] of [['',staff,judge],['judge/',judge,staff]]){
  a.equal((await post(where,no,'support')).status,403);
  a.equal((await post(where,ok,'support')).status,200)
 }
 const login=await post('judge/',judge,'deskLogin');
 const value=(await login.json()).token;a.match(value,/^[a-f0-9]{64}$/);
 const desk=(prefix,op)=>post(prefix,'session:'+value,op);
 a.equal((await desk('judge/','deskResume')).status,200);
 a.equal((await desk('','support')).status,401);
 a.equal((await desk('judge/','deskLogin')).status,403);
 a.equal((await desk('judge/','support')).status,200);
 a.equal((await desk('judge/','deskLogout')).status,200);
 a.equal((await desk('judge/','support')).status,401);
 const who=await (await post('judge/',judge,'login',{username:'probe',password:'test'},'action')).json();
 a.equal((await post('',who.session,'profile',{},'action')).status,401);
 a.equal((await post('judge/',who.session,'profile',{},'action')).status,200);
 const account=(await (await post('judge/',judge,'support')).json()).members[0];
 const enter=()=>post('judge/',judge,'simulate',{scope:account.scope,confirm:true});
 a.equal((await enter()).status,400);
 a.equal((await post('judge/',who.session,'saveProfile',{testSeat:true},'action')).status,200);
 const sim=await (await enter()).json();a.ok(sim.nonce);
 const as=async(op,fields={})=>fetch(url+'judge/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-Tuntun-Simulation':sim.nonce},body:JSON.stringify({op,...fields})});
 a.equal((await fetch(url+'api/state',{headers:{'X-Tuntun-Simulation':sim.nonce}})).status,401);
 a.equal((await (await as('profile')).json()).data.room,'仅本人可见');
 a.equal((await as('backup',{confirm:true})).status,403);
 a.equal((await as('saveProfile',{testSeat:true})).status,403);
 await post('judge/',who.session,'saveProfile',{testSeat:false},'action');
 a.equal((await as('profile')).status,401);
 a.equal((await post('judge/',who.session,'profile',{},'action')).status,200);
 const card=await (await fetch(url+'judge/.well-known/agent-card.json')).json();a.equal(card.supportedInterfaces[0].url,url+'judge/a2a/v1')
});
test('Anonymous safety counters and ten-request window cannot mix old orders',async t=>{
 const {run,act,send,staff,advance}=await rig(t);
 await send();await act(0,'cancel');
 const since=(await staff('trace')).latest;
 const number=(await run(1,'get')).member.number;
 for(let i=0;i<15;i++)await a.rejects(run(0,'direct',{number,text:'课表给我看'}),/敏感/);
 await a.rejects(run(0,'direct',{number,text:'你好'}),/频繁/);
 await run(1,'mute',{number:(await run(0,'get')).member.number,on:true});
 await a.rejects(run(0,'direct',{number,text:'你好'}),/联系/);
 a.deepEqual((await staff()).safety,{blocked:1,mutes:1,rate:1,sensitive:15});
 advance(61000);await send();a.equal((await staff('trace',{since})).total,1);
 a.doesNotMatch(JSON.stringify((await staff()).safety),/课表|你好/)
});

test('普通单：首轮三位，每 20 秒扩围，满一分钟后其余可接人也能收到提醒，十分钟到期',async t=>{
 const {run,send,advance}=await rig(t,16);
 await run(15,'settings',{open:false});
 await run(14,'settings',{busy:[['12:00','13:00']]});
 const {id}=(await send()).orders[0];
 const visible=async()=>{
  const counts=await Promise.all(Array.from({length:15},async(_,i)=>
   (await run(i+1,'hall',{alertsOnly:true})).some(o=>o.id===id)));
  a.deepEqual(counts.slice(-2),[false,false]);
  return counts.filter(Boolean).length
 };
 a.equal(await visible(),3);
 advance(19999);a.equal(await visible(),3);
 advance(1);a.equal(await visible(),6);
 advance(20000);a.equal(await visible(),9);
 advance(20000);a.equal(await visible(),13);
 a.equal((await run(0,'get')).orders[0].openToAll,true);
 advance(540000);a.equal(await visible(),0);
 a.equal((await run(0,'get')).held,0)
});
