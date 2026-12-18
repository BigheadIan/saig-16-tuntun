(function(root){
'use strict';
// 离线规则引擎：没有网络、没有 LLM、没有真实 A2A。两只豚豚的“商量”是本地状态机按设定生成的。
const personalities={
 warm:{name:'温柔陪伴',lead:'慢慢来，',end:'我会陪你一起留意。',close:'没关系，我们尊重彼此的安排。',note:'先照顾感受，再温和确认；不替主人答应。'},
 bright:{name:'元气行动',lead:'好呀！',end:'我们一步一步来！',close:'说清楚也很重要，下次有机会再聊！',note:'积极、短句、有行动感；热情不等于越权。'},
 calm:{name:'理性可靠',lead:'确认一下：',end:'以双方确认的记录为准。',close:'本次不再继续安排。',note:'事实优先，明确条件与状态；不夸大结果。'}
};
// 拒绝 / 收尾时，预设性格不用“好呀”等肯定开头，避免把拒绝说成答应。
const boundaryLead={warm:'谢谢你愿意沟通。',bright:'这次先按暂停！',calm:'状态说明：'};
const LIMITS={name:8,lead:12,end:18,close:18};
const fixtures=[
 {id:'A',name:'午餐互助 · 顺利确认',a:'warm',b:'bright',task:'帮忙带一份合成示例午餐',place:'虚构校园 A 栋大厅',time:'12:20',available:'12:10',willing:true,decision:'accept',finish:true},
 {id:'B',name:'借书互助 · 改约后确认',a:'bright',b:'calm',task:'归还一本虚构的自然笔记',place:'虚构校园图书角',time:'15:00',available:'15:30',willing:true,decision:'accept',finish:false},
 {id:'C',name:'散步邀请 · 尊重拒绝',a:'calm',b:'warm',task:'一起进行虚构校园散步',place:'虚构校园湖边入口',time:'17:00',available:'17:00',willing:false,decision:'accept',finish:false}
];
// 自动演示使用的“自拟性格”合成案例（主人自己写口头禅），全部为虚构内容。
const demoCase={id:'D',name:'自拟性格 · 改约后完成',a:'custom',customA:{name:'慢热书虫',lead:'嗯……我翻翻小本子，',end:'就这么夹好书签啦。',close:'这页先合上，不勉强。'},b:'bright',task:'一起把虚构社团海报贴到公告栏',place:'虚构校园二楼公告栏',time:'16:00',available:'16:30',willing:true,decision:'accept',finish:true};
function clean(v){return typeof v==='string'?v.trim():v;}
function validCustom(p){
 if(!p||typeof p!=='object')throw Error('请完整填写自拟性格。');
 for(const k of Object.keys(LIMITS)){const v=clean(p[k]);if(typeof v!=='string'||!v||v.length>LIMITS[k])throw Error(`自拟性格：名称 1–${LIMITS.name} 字，开头 1–${LIMITS.lead} 字，结尾与收尾各 1–${LIMITS.end} 字。`);}
}
function validate(c){
 for(const k of ['a','b']){
  if(c[k]==='custom')validCustom(c[k==='a'?'customA':'customB']);
  else if(!Object.prototype.hasOwnProperty.call(personalities,c[k]))throw Error('请选择有效的性格。');
 }
 for(const [k,max] of [['task',60],['place',32]])if(typeof c[k]!=='string'||!c[k].trim()||c[k].length>max)throw Error('任务需为 1–60 字，地点需为 1–32 字。');
 for(const k of ['time','available'])if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(c[k]))throw Error('请填写有效的当日时间。');
 if(typeof c.willing!=='boolean')throw Error('请设置对方意愿。');
}
function copyCustom(p){return {name:clean(p.name),lead:clean(p.lead),end:clean(p.end),close:clean(p.close)};}
function create(c){validate(c);const config={a:c.a,b:c.b,task:c.task.trim(),place:c.place.trim(),time:c.time,available:c.available,willing:c.willing};
 if(c.a==='custom')config.customA=copyCustom(c.customA);if(c.b==='custom')config.customB=copyCustom(c.customB);
 return {version:2,config,status:'ready',events:[],agreedTime:null};}
// 返回某一方本次固定的性格档案（预设或自拟）。
function profile(config,side){const key=config[side];
 if(key==='custom'){const p=config[side==='a'?'customA':'customB'];return {key,custom:true,name:p.name,lead:p.lead,end:p.end,close:p.close,boundary:p.lead,note:'主人自拟：开头、结尾与收尾语全程固定。'};}
 const p=personalities[key];return {key,custom:false,...p,boundary:boundaryLead[key]};}
const BOUNDARY_KINDS=['decline','close'];
function say(p,fact,kind){return BOUNDARY_KINDS.includes(kind)?p.boundary+fact+p.close:p.lead+fact+p.end;}
// 规则一致性检查：每句是否用本次固定性格的开头与结尾。不是语言质量评分。
function consistent(event,config){if(event.speaker==='owner')return null;const p=profile(config,event.speaker);
 const end=BOUNDARY_KINDS.includes(event.kind)?p.close:p.end,start=BOUNDARY_KINDS.includes(event.kind)?p.boundary:p.lead;
 return event.text===start+event.fact+end;}
function add(s,speaker,kind,fact){const p=speaker==='owner'?null:profile(s.config,speaker);
 s.events.push({id:'E'+String(s.events.length+1).padStart(2,'0'),speaker,kind,persona:p?p.key:null,personaName:p?p.name:null,fact,text:p?say(p,fact,kind):fact});}
function step(state,action){
 const s=JSON.parse(JSON.stringify(state)),c=s.config; validate(c);
 if(action==='request'&&s.status==='ready') {add(s,'a','request',`想请你协助「${c.task}」，希望 ${c.time} 在「${c.place}」会合，可以吗？`);s.status='requested';}
 else if(action==='respond'&&s.status==='requested'){
  if(!c.willing){add(s,'b','decline','这次不方便参与，暂时不能答应。');s.status='declined';}
  else{const t=c.available>c.time?c.available:c.time;add(s,'b','proposal',t===c.time?`我可以在 ${t} 到「${c.place}」，协助「${c.task}」。请主人确认，当前还未达成约定。`:`${c.time} 我还没空，改到 ${t} 到「${c.place}」协助「${c.task}」可以吗？请主人确认，当前还未达成约定。`);s.status='awaiting';s.proposedTime=t;}
 }
 else if(action==='accept'&&s.status==='awaiting') {s.agreedTime=s.proposedTime;add(s,'owner','approve',`主人在本机模拟中确认：${s.agreedTime}，${c.place}，${c.task}。`);add(s,'a','confirm',`主人同意 ${s.agreedTime} 的安排，我已记下；事情还没有完成。`);add(s,'b','ack',`收到，约定 ${s.agreedTime} 在「${c.place}」会合；尚待履行。`);s.status='agreed';}
 else if(action==='reject'&&s.status==='awaiting'){add(s,'owner','reject','主人不同意这个方案，本次协商结束，没有达成约定。');add(s,'a','close','主人这次不采纳，我们不继续安排。');s.status='cancelled';}
 else if(action==='cancel'&&['requested','agreed'].includes(s.status)){add(s,'owner','cancel','主人取消了本次模拟安排；没有完成互助。');add(s,'a','close','已按主人的意思取消，不再继续。');s.status='cancelled';}
 else if(action==='finish'&&s.status==='agreed'){add(s,'owner','complete','主人标记：合成案例中的互助已模拟完成，不代表发生了真实互助。');add(s,'a','done','这次模拟互助已标记完成，过程已经留在日记里。');s.status='completed';}
 else throw Error('当前阶段不能执行这个操作。');
 return s;
}
const statusNames={ready:'尚未发起',requested:'等待对方回应',awaiting:'等待主人确认',declined:'对方婉拒 · 未达成',agreed:'已约定 · 尚未完成',cancelled:'已取消 · 未完成',completed:'模拟完成'};
const TERMINAL=['declined','cancelled','completed'];
// 自动演示下一步：完全由当前状态推导，因此手动接管后可以从任意状态继续。
function nextAction(s){if(!s)return 'request';return {ready:'request',requested:'respond',awaiting:'accept',agreed:'finish'}[s.status]||null;}
function diary(s){const pa=profile(s.config,'a'),pb=profile(s.config,'b');
 return {title:'一件小事，也值得记住',synthetic:true,offlineRuleSimulation:true,status:s.status,statusLabel:statusNames[s.status],personalities:[pa.name+(pa.custom?'（自拟）':''),pb.name+(pb.custom?'（自拟）':'')],task:s.config.task,place:s.config.place,requestedTime:s.config.time,agreedTime:s.agreedTime,
 summary:`我和伙伴商量了「${s.config.task}」。希望时间 ${s.config.time}；${s.agreedTime?'曾确认时间 '+s.agreedTime:'还没有确认时间'}。当前：${statusNames[s.status]}。`,
 entries:s.events.map(e=>({source:e.id,speaker:e.speaker,text:e.fact})),dialogue:s.events.map(e=>({...e}))};}
function sample(f){let s=create(f);s=step(s,'request');s=step(s,'respond');if(s.status==='awaiting')s=step(s,f.decision);if(f.finish&&s.status==='agreed')s=step(s,'finish');return s;}
// 从保存的事件重放合法操作恢复状态，不信任可被改写的已存文本。
function replay(saved){if(!saved||![1,2].includes(saved.version)||!Array.isArray(saved.events)||!statusNames[saved.status])throw Error('invalid');
 let r=create(saved.config);const map={request:'request',proposal:'respond',decline:'respond',approve:'accept',reject:'reject',cancel:'cancel',complete:'finish'};
 for(const e of saved.events)if(map[e.kind])r=step(r,map[e.kind]);if(r.status!==saved.status)throw Error('invalid');return r;}
const api={personalities,fixtures,demoCase,LIMITS,validate,create,profile,consistent,step,nextAction,TERMINAL,diary,sample,replay,statusNames};
if(typeof module!=='undefined')module.exports=api;root.Tuntun=api;
})(typeof window!=='undefined'?window:globalThis);
