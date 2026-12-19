const {attachPhoto}=require('./handoff.cjs');
'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{hub}=require('../hub.cjs'),{spaces}=require('../spaces.cjs'),{parse,places}=require('../rules.cjs'),campus=require('../campus.cjs');
async function rig(t,count=4){
 const h=hub(':memory:',Date.now,spaces);t.after(()=>h.stop());
 const keys=[];
 for(let i=0;i<count;i++){
  const login=await h.run({op:'login',username:'user'+i,password:'test'},'a'.repeat(64));
  keys.push(require('node:crypto').createHash('sha256').update(login.session).digest('hex'))
 }
 const run=(i,op,x={})=>h.run({op,...x},keys[i]);
 const act=async(i,op,x={})=>{const s=await run(i,'get');return run(i,op,{rev:s.rev,confirm:true,id:s.orders[0]?.id,...x})};
 const send=(i=0,place='图书馆')=>act(i,'dispatch',{card:{...parse('咖啡 12:30，5积分'),place},money:true,location:true,hall:true,publishCard:true});
 return {run,act,send}
}
test('22 个地点共享步行图，按步道绕湖；教学楼和宿舍不混淆',()=>{
 a.equal(places.length,22);a.deepEqual(new Set(places),new Set(campus.names));
 for(const from of places)for(const to of places){
  const d=campus.distance(from,to),{nodes,paths}=campus.layout(from);
  a.ok(Number.isFinite(d));a.equal(d,campus.distance(to,from));a.equal(d===0,from===to);
  const points=paths[campus.names.indexOf(to)].path.map(i=>nodes[i]);
  a.equal(points[0].name,from);a.equal(points.at(-1).name,to);
  a.equal(d,points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0))
 }
 a.equal(campus.distance('三舍大厅','食堂'),210);a.equal(campus.distance('教学楼','东门'),420);
 a.equal(parse('咖啡送到第二教学楼').place,'第二教学楼');a.equal(parse('咖啡送到二舍大厅').place,'二舍大厅')
});
test('注册集中在校园核心区；两端附近十只匿名、按步行米数排序和多选筛选',async t=>{
 const {run}=await rig(t);
 for(let i=0;i<4;i++)a.ok(campus.distance((await run(i,'trust')).prefs.location,'食堂')<=210);
 await run(0,'settings',{location:'食堂',likes:['取件','带饭'],requests:['借书','带饮料']});
 for(const mode of ['ask','take']){
  const r=await run(0,'nearby',{mode});
  a.deepEqual(r.wanted,mode==='ask'?['借书','带饮料']:['取件','带饭']);a.equal(r.markers.length,10);
  for(const [j,m] of r.markers.entries()){
   a.deepEqual(Object.keys(m).sort(),['look','metres','place','role']);
   a.equal(m.metres,campus.distance(r.origin,m.place));if(j)a.ok(m.metres>=r.markers[j-1].metres)
  }
 }
 const d=await run(0,'nearby',{mode:'ask',task:'带饭',place:'三舍大厅'});
 a.equal(d.origin,'三舍大厅');a.deepEqual(d.wanted,['带饭']);
 await run(0,'settings',{areas:['三舍大厅','食堂']});
 const near=await run(0,'nearby',{mode:'take'});a.ok(near.markers.every(m=>['三舍大厅','食堂'].includes(m.place)));
 await a.rejects(run(0,'settings',{location:'校外'}));await a.rejects(run(0,'settings',{likes:['未知']}));
 a.equal((await run(0,'trust')).prefs.location,'食堂')
});
test('派单使用校内位置；接单按多选交接点和任务优先，再按步行距离',async t=>{
 const {run,send}=await rig(t);
 for(const [i,location] of ['西门','第一教学楼','图书馆'].entries())await run(i+1,'settings',{location});
 const first=(await send()).orders[0],batch=first.routes[0].batch;
 a.deepEqual(batch.map(x=>x.distance),[0,110,510]);
 await send(0,'西门');await send(0,'第一教学楼');
 const hall=async()=> (await run(3,'hall',{withReplies:true})).offers;
 a.deepEqual((await hall()).map(x=>x.distance),[0,110,510]);
 await run(3,'settings',{likes:['带饭','带饮料'],areas:['食堂','西门']});
 a.equal((await hall())[0].card.place,'西门');
 await run(3,'settings',{location:'食堂'});a.equal((await hall()).find(x=>x.id===first.id).distance,100);
 a.deepEqual((await run(3,'trust')).prefs.likes,['带饭','带饮料'])
});
test('昵称默认公开；手动隐藏后覆盖历史订单、接单日志、主页、私信、榜单和动态，关闭后恢复',async t=>{
 const {run,act,send}=await rig(t);
 const user=(await run(1,'get')).member,number=user.number,alias='默默做好事的豚豚';
 a.equal((await run(1,'profile')).hideNick,false);
 a.equal((await run(0,'visit',{number})).other.nick,user.nick);
 await run(1,'settings',{listed:true});await run(0,'direct',{number,text:'你好'});
 const id=(await send()).orders[0].id;await act(1,'claim',{id});await act(0,'confirm');await attachPhoto(act,1);await act(1,'deliver');await act(0,'release');
 await act(1,'sendPost',{open:true});await run(1,'heart',{id:'V1-0',on:true,unified:true});await run(1,'say',{id:'V1-0',text:'你好',unified:true});
 const old=await run(0,'get');await run(1,'saveProfile',{hideNick:true});
 a.ok(await run(0,'get',{ifRevision:old.rev+':'+old.namesRev}));
 for(const op of ['get','visit','thread','inbox','trust','stream']){
  const json=JSON.stringify(await run(0,op,{number,unified:true}));a.ok(!json.includes(user.nick),op);a.ok(json.includes(alias),op)
 }
 a.equal((await run(1,'get')).member.nick,user.nick);
 await send(1);a.equal((await run(0,'hall'))[0].sender.nick,alias);
 await run(1,'saveProfile',{hideNick:false});a.equal((await run(0,'get')).orders[0].recipient.nick,user.nick)
});
test('取货和抵达须本人逐次同意；位置只取自双方的任务卡，回报不放款',async t=>{
 const {run,act}=await rig(t,3);
 const card={...parse('热干面送到三舍大厅 12:30，5积分'),pickup:'食堂'};
 const send=card=>act(0,'dispatch',{card,money:true,location:true,hall:true,publishCard:true});
 await a.rejects(send({...card,pickup:'校外'}));
 const id=(await send(card)).orders[0].id;
 const who=(await run(1,'get')).member;
 const status=async()=> (await run(0,'get')).orders[0];
 const move=(i,stop,x={})=>act(i,'moveStop',{id,stop,shareStop:true,...x});
 const staff=async()=> (await run(0,'support')).members.find(m=>m.number===who.number);
 await act(1,'claim',{id});await a.rejects(move(1,'pickup'));
 await act(0,'confirm');await a.rejects(move(2,'pickup'));await a.rejects(move(0,'pickup'));
 await a.rejects(move(1,'dropoff'));await a.rejects(move(1,'pickup',{shareStop:false}));await a.rejects(move(1,'pickup',{confirm:false}));
 a.equal((await status()).trip,undefined);
 await move(1,'pickup',{place:'西门'});a.equal((await status()).trip.place,'食堂');
 a.equal((await staff()).location,'食堂');a.equal((await run(1,'trust')).prefs.location,'食堂');
 await a.rejects(move(1,'pickup'));await a.rejects(act(1,'deliver'));await a.rejects(act(0,'release'));
 await move(1,'dropoff');await a.rejects(move(1,'dropoff'));
 a.equal((await staff()).location,'三舍大厅');a.equal((await status()).trip.place,'三舍大厅');
 a.equal((await status()).status,'meeting');a.equal((await run(0,'get')).held,5);
 a.equal((await run(2,'get')).orders.length,0);
 await attachPhoto(act,1);await act(1,'deliver');await act(0,'release');a.equal((await run(1,'get')).balance,305)
});
test('地图授权与昵称分别保存，屏蔽后移除；后台包含全部 24 位预置同学',async t=>{
 const {run}=await rig(t,2);
 const b=(await run(1,'get')).member;
 await run(0,'settings',{location:'食堂'});await run(1,'settings',{location:'食堂'});
 const map=async()=> (await run(0,'nearby')).markers;
 const staff=await run(0,'support');
 a.equal(staff.virtual.length,24);a.equal(staff.members.length,2);a.ok([...staff.members,...staff.virtual].every(m=>places.includes(m.location)));
 const original=await map();
 a.equal((await run(1,'profile')).showOnMap,false);
 await run(1,'saveProfile',{showOnMap:true,hideNick:true});
 const after=await map();a.equal(after[0].look,b.look);a.equal(after[0].metres,0);a.ok(!JSON.stringify(after).includes(b.nick));
 await run(1,'saveProfile',{showOnMap:false});a.deepEqual(await map(),original);
 await run(1,'saveProfile',{showOnMap:true});await run(0,'mute',{number:b.number,on:true});a.deepEqual(await map(),original)
});
