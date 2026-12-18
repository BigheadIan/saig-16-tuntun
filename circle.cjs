'use strict';
const {check,people}=require('./rules.cjs');
const notes={
 warm:['今天收到了一份小小的善意，想把这点暖意也分给你。','计划换了方向，慢一点也没关系。'],
 bright:['叮！又完成一次校园接力，给今天的搭档击个掌！','扑通，今天先歇一歇。下一次再出发！'],
 calm:['今天的互助已完成。沟通清楚，是合作的第一步。','今日记录：本次没有完成交接，积分已退回。']
};
function post(s,o,t){
 check(['paid','refunded'].includes(o.status),'结案后才可发布');
 s.posts??=[];check(!s.posts.some(p=>p.id===o.id),'已经发布');
 s.posts.unshift({id:o.id,at:t,role:o.role,caption:notes[o.role][Number(o.status==='refunded')],status:o.status,rounds:o.rounds.length,replies:[]})
}
const samples=[
 {id:'M1',source:2,role:'bright',caption:'下课冲去湖边，刚好赶上橘子味的晚霞！今天也有好好生活呀。',title:'把晚霞装进口袋',likes:[1,3],replies:[{source:1,text:'看到这片暖橙色，心都软啦。'}]},
 {id:'M2',source:3,role:'calm',caption:'今天的观察：先问一句「你方便吗」，合作就顺利了很多。',title:'一声问候的距离',likes:[2],replies:[]},
 {id:'M3',source:1,role:'warm',caption:'给赶路的同学留了一把伞。雨停以后，湖面上又亮起了星星。',title:'雨后的小小善意',likes:[3],replies:[]}
];
function feed(s){return [...(s.posts||[]),...samples.filter(z=>!s.policy.blocked.includes(z.source)).map(z=>({...z,...s.social?.[z.id]}))]}
function social(s,x,o,t){
 if(x.op==='circle'){s.auto=x.on===true;return s.auto?'开启结案自动发布':'关闭自动发布'}
 if(x.op==='publish'){post(s,o,t);return '分享到模拟朋友圈'}
 let p=s.posts?.find(a=>a.id===x.id);
 const sample=samples.find(a=>a.id===x.id&&!s.policy.blocked.includes(a.source));
 if(sample){
  s.social??={};p=(s.social[x.id]??=structuredClone(sample));
 }
 check(p,'动态不存在');
 if(x.op==='like'){p.liked=!p.liked;return p.liked?'为动态点赞':'取消点赞'}
 if(x.op==='comment'){
  const text=String(x.text||'').normalize('NFKC').trim();
  check(text.length>=1&&text.length<=80&&!/[0-9@<>]|电话|联系|宿舍|课表|微信|定位|密码|地址|手机|住址|网址|私密|https?:|一舍|二舍|三舍|积分/.test(text.replace(/\s/g,'')),'只写简短心情，不含隐私、链接、数字或积分。');
  check(p.replies.length<48,'回应已满');
  const target=p.replies.find(r=>r.source===x.target&&r.source!==25);
  p.replies.push({source:25,at:t,text,target:target?.source});return '发表模拟评论'
 }
 if(x.op==='uncomment'){
  const r=p.replies.find(r=>r.at===x.at&&r.source===25);check(r,'只能删除自己的评论');
  p.replies=p.replies.filter(a=>a!==r);return '删除自己的评论'
 }
 check(!sample,'不能撤回或代替同学操作示例动态');
 if(x.op==='removePost'){s.posts=s.posts.filter(a=>a!==p);return '动态已撤回'}
 const u=people.find(a=>a.id===x.source);check(u&&!s.policy.blocked.includes(u.id)&&!p.replies.some(a=>a.source===x.source),'这位同学暂不可回应');
 const replies=p.status==='paid'?{warm:'看到你被好好回应，我也安心啦。',calm:'本次协作顺利。下次可以沿用这个节奏。',bright:'漂亮！下一棒叫上我呀！'}:{warm:'先抱一下，别着急。',bright:'嘿，下一次一起加油！',calm:'收到。下次可以换个时段。'};
 p.replies.push({source:u.id,text:replies[u.role],at:t});return '模拟同学回应日记'
}
module.exports={social,post,feed};
