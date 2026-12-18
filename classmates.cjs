'use strict';
const {people,places,items,history,score}=require('./rules.cjs');
const {createHash}=require('node:crypto');
const timeline=[
 ['waiting','图书馆快闭馆了，有人经过东门吗？','课本','借书'],
 ['accepted','今天刚好有人顺路，等我下课确认时间。','文件','送资料'],
 ['meeting','说好了在大厅见。蓝色封面的就是那一本。','图书','借书'],
 ['meeting','我到栈桥边了，等一位一起回去的同学。','雨伞','代买用品'],
 ['delivered','资料放在约好的交接点了。','打印资料','送资料'],
 ['disputed','袋子上的标记好像不一样，先核对一下。','便当','带饭'],
 ['refunded','下雨了，今天的计划改到明天。','咖啡','带饮料'],
 ['paid','这碗热干面来得刚好，赶上了早八。','热干面','带饭'],
 ['paid','刚还完书，湖边的芦苇都变成金色了。','图书','借书'],
 ['refunded','刚才没等到顺路的人，积分已经回来了。','包裹','取件'],
 ['paid','雨停了，伞还留在门口，等下一位需要的人。','雨伞','代买用品'],
 ['disputed','说好在门口交接，我还没看到东西。','快递','取件']
];
const scores=score(history()).byUser;
const scope=id=>createHash('sha256').update('tuntun:classmate:'+id).digest('hex');
function build(store,engine){
 const now=Date.now();
 for(const u of people){
  const key=scope(u.id);if(store.load(key))continue;
  const s=engine.fresh();s.classmate=u.id;
  for(const j of [2,1,0]){
   const n=(u.id-1+j*3)%timeline.length;
   const [status,caption,item,task]=timeline[n],helper=people[(u.id+3+j)%24];
   const at=now-((j*600+u.id+10)*60000);
   const card={item,task,place:places[(u.id+j)%places.length],time:['08:30','11:40','14:00','16:20','18:10','20:30'][(u.id+j)%6],amount:3+(u.id*3+j)%10};
   const o={id:'V'+u.id+'-'+j,at,card,role:u.role,rounds:[],status:'draft',deadline:at+600000,caption,virtual:true};
   if(status==='waiting')o.deadline=now+86400000*(1+u.id%7);
   const log=(text,offset)=>engine.record(s,o,text,at+offset*1000);
   engine.transition(o,'dispatch');engine.journal(s,o,'me','pool','冻结积分',at);log(u.name+' 发出求助',0);
   o.rounds.push([helper,people[(u.id+7)%24],people[(u.id+10)%24]].map((m,k)=>({...m,distance:95+100*k+u.id*5,rank:88-k*4,reply:{ok:k!==2,type:k===2?'DECLINE':'PROPOSE',reason:k===2?'要去上课，今天不方便。':'我会经过这里。'}})));
   log('向三位同学发出邀请',2);
   if(status==='refunded'){
    engine.close(s,o,n===9?'expire':'cancel',at+(n===9?600000:90000));log(n===9?'未接单超时退回':'求助人取消，积分退回',n===9?600:90)
   }else if(status!=='waiting'){
    o.helper=helper.id;engine.transition(o,'accept');log(helper.name+' 确认接单',40);
    if(status!=='accepted'){
     engine.transition(o,'confirm');log(u.name+' 确认时间与交接点',72);
     if(n!==2){o.arrivals={peer:at+155000};log('接单人本人回报到场',155)}
     if(!['meeting'].includes(status)){
      engine.transition(o,'deliver');log('接单人标记已送达',190);
      if(status==='paid'){engine.close(s,o,'release',at+240000);log('确认收货并放款',240);o.ownerStars=4+j%2;o.helperStars=5;o.rated=at+251000;log('双方已评价',251)}
      if(status==='disputed'){o.issue=n===5?'物品不符':'未收到物品';engine.transition(o,'challenge');log('申请客服介入：'+o.issue,230)}
     }
    }
   }
   s.orders.unshift(o)
  }
  s.rev=1;store.save(key,s,now)
 }
}
const profiles=()=>people.map((m,i)=>({...m,...scores[i],scope:scope(m.id),nick:m.name,look:m.id,area:places[m.home],recent:history().filter(r=>r.to===m.id||r.from===m.id).slice(-12)}));
function stories(store){
 return profiles().map(m=>{
  const o=store.load(m.scope).orders[0];
  return {id:o.id,author:{nick:m.name,role:m.role,look:m.id},caption:o.caption,at:o.at,status:o.status,card:o.card,virtual:true}
 })
}
module.exports={build,profiles,stories,topic:id=>timeline[(id-1)%timeline.length][1]}
