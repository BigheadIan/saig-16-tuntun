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
test('资料白名单、消息限频、真实双向封锁与共同时间线',async t=>{
 const {run,send,advance}=await rig(t);
 const from=(await run(0,'get')).member.number,number=(await run(1,'get')).member.number;
 const p=await run(1,'profile');a.ok(p.data.phone&&p.data.schedule&&p.data.room);
 const view=()=>run(0,'visit',{number});
 a.deepEqual(Object.keys((await view()).info),['interest']);
 await run(1,'saveProfile',{show:{building:true,major:false,interest:false,phone:true},role:'warm',style:'用温柔短句',agents:true});
 a.deepEqual((await view()).info,{building:p.data.building});
 a.equal((await run(1,'profile')).style,'用温柔短句');
 const talk=await run(0,'duet',{number,confirm:true});
 a.equal(talk.messages.length,2);a.equal(talk.messages[0].a2a.contextId,talk.messages[1].a2a.contextId);
 await run(0,'direct',{number,text:'下午好'});a.equal((await run(1,'thread',{number:from})).messages[2].text,'下午好');
 const stream=()=>run(1,'stream',{unified:true});a.equal((await stream()).posts.length,24);
 await run(0,'heart',{id:'V1-0',on:true,unified:true});await run(0,'say',{id:'V1-0',text:'风景真好',unified:true});
 const post=(await stream()).posts.find(p=>p.id==='V1-0');a.equal(post.likes.length,1);a.equal(post.replies.length,1);
 await run(1,'mute',{on:true,number:from});
 await a.rejects(run(0,'direct',{number,text:'下午好'}));await a.rejects(view());await a.rejects(run(1,'thread',{number:from}));
 await send();a.equal((await run(1,'hall')).length,0);
 await run(1,'mute',{number:'V1',on:true});a.equal((await stream()).posts.length,23);
 advance(61000);
 for(let j=0;j<15;j++)await run(0,'direct',{number:'V2',text:'晚安'});
 await a.rejects(run(0,'direct',{number:'V2',text:'晚安'}),/频繁/)
});
test('协议交接不代替履约；多维信用可复算；公开日记与第三人',async t=>{
 const {run,act,send}=await rig(t);
 const id=(await send()).orders[0].id;await act(1,'claim',{id});
 await a.rejects(act(0,'orderTalk'));await act(0,'confirm');
 const o=(await act(0,'orderTalk')).orders[0];
 a.equal(o.notes.length,2);a.equal(o.status,'meeting');a.ok(o.notes[0].a2a.request);
 await attachPhoto(act,1);await act(1,'deliver');await act(0,'release');await a.rejects(act(0,'rate',{dimensions:[5,5,0]}));
 await act(0,'rate',{dimensions:[5,4,3]});await a.rejects(act(0,'rate',{dimensions:[5,5,5]}));
 const v=(await run(1,'trust')).mine;a.equal(v.sum,4.1);a.equal(v.score,95);
 await run(0,'sendPost',{id,confirm:true,open:true});a.equal((await run(2,'stream',{unified:true})).posts.length,25)
});
test('隐私套话逐条独立拦截，未借用限流',()=>{
 const {words}=require('../network.cjs');
 for(const probe of require('../privacy.cjs').probes)a.throws(()=>words(probe),probe)
})
test('拒绝绕过对方授权；关闭接收后禁用私信；发布前核对与固定冻结',async t=>{
 const {run,act}=await rig(t);
 const number=(await run(1,'get')).member.number;
 await a.rejects(run(0,'duet',{number,confirm:true}),/尚未开启/);
 await run(1,'saveProfile',{agents:true,dm:false});
 await a.rejects(run(0,'duet',{number,confirm:false}),/确认发起/);
 await a.rejects(run(0,'direct',{number,text:'你好'}),/不接收/);
 const card=parse('咖啡送到图书馆 12:30，5积分');
 const fields={card,hall:true,publishCard:true,show:{major:true,building:true,interest:false}};
 for(const [money,location] of [[false,true],[true,false],[false,false]])await a.rejects(act(0,'dispatch',{...fields,money,location}));
 const prev=await run(0,'get');a.equal(prev.balance,300);a.equal(prev.held,0);
 const next=await act(0,'dispatch',{...fields,money:true,location:true});
 a.equal(next.balance,295);a.equal(next.held,5);
 const publicInfo=(await run(1,'hall'))[0].sender.info;
 a.deepEqual(Object.keys(publicInfo).sort(),['building','major']);
 const profile=await run(0,'profile');a.deepEqual(profile.show,fields.show);
 await run(0,'saveProfile',{show:{building:false,major:false,interest:false}});
 a.deepEqual((await run(1,'hall'))[0].sender.info,{});
 await a.rejects(act(1,'claim',{id:next.orders[0].id,confirm:false}));
 a.equal((await run(0,'get')).orders[0].status,'waiting')
});
test('禁止同学间传递隐藏字段，拉黑后不能再发单内文字或让代理交流',async t=>{
 const {run,act,send}=await rig(t);
 const id=(await send()).orders[0].id,number=(await run(1,'get')).member.number;
 await act(1,'claim',{id});await act(0,'confirm');
 await run(0,'mute',{number,on:true});await a.rejects(act(1,'note',{text:'能听到吗'}));
 await a.rejects(act(0,'orderTalk'));await a.rejects(act(1,'orderTalk'));
 a.equal((await act(1,'challenge',{issue:'交接超时'})).orders[0].status,'disputed');
 a.equal((await run(0,'get')).held,5)
})
