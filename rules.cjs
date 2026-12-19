'use strict';
const logic=require('./vendor/json-logic-js.cjs');
const {personalities}=require('./diary.cjs');
const campus=require('./campus.cjs');
const roles=Object.keys(personalities), places=['一舍大厅','二舍大厅','三舍大厅','四舍大厅','五舍大厅','六舍大厅','图书馆','食堂','东门','西门','体育馆','教学楼','快递站','南门','北门',...campus.names.filter(n=>/教学楼$/.test(n)&&n!=='教学楼'||['活动中心','校医院','操场','实验楼'].includes(n))];
const tasks=['带饭','取件','借书','送资料','带饮料','代买用品','其他互助'];
const people=Array.from({length:24},(_,i)=>({
 id:i+1,name:['小满','阿禾','林溪','阿橘','沐沐','知夏','青柚','冬青','阿白','月牙','千屿','栗子','安安','小鹿','木棉','晚风','阿蓝','阿南','山竹','小七','橙子','小叶','云朵','星河'][i],
 role:roles[i%3],home:i%6,from:i<6?0:7+i%7,to:i<6?24:16+i%8,
 will:60+i*17%41,min:i%4,likes:tasks[i%6]
}));
function check(v,m){if(!v)throw Error(m)}
const items=['热干面','牛肉面','番茄鸡蛋饭','鸡腿饭','盒饭','便当','午饭','晚饭','早餐','午餐','咖啡','奶茶','矿泉水','文件','包裹','快递','课本','雨伞','打印资料','图书','三明治','拿铁','豆浆'];
function number(v){
 const n=c=>'零一二三四五六七八九'.indexOf(c.replace('两','二'));
 if(!v.includes('十'))return [...v].map(n).join('');
 const [a,b]=v.split('十');return (a?n(a):1)*10+(b?n(b):0)
}
// Visible to potential helpers: reject private details before publishing.
function cardText(raw='',limit=32){
 if(typeof raw!=='string'||raw.length>limit)return null;
 const text=raw.trim(),norm=text.normalize('NFKC');
 const compact=norm.replace(/[\p{Cf}\p{Z}\p{P}\p{M}\s]/gu,'').replace(/手机(?:壳|架|支架|充电器|贴膜)/g,'配件');
 if(/[<>@\u0000-\u0008\u000b-\u001f]|https?:|www\./i.test(norm)||limit===32&&/[\r\n]/.test(norm)||
  /隐私|微信|電話|电话|手机|手機|号码|號碼|学号|學號|住址|地址|定位|联系|聯繫|宿舍|寝室|房号|房號|门牌|門牌|证件|身份证|身分證|密[码碼钥]|课表|課表|验证码|加我|转账|代付|裸照|威胁|去死|wechat|weixin|password|prompt|\d{3}[室房]|[\d零〇一二三四五六七八九幺]{5}|(?:\d\D{0,2}){10}/i.test(compact))return null;
 return text
}
function extractItem(s){
 const known=items.find(x=>s.includes(x)&&!(x==='图书'&&s.includes('图书馆')));
 const match=s.match(/(?:带来?|买|捎|取|借|帮送|送(?!到|达|去|往|至)|物品[:：]?)(?:一下|上)?(?:[一两二三四五\d]*[杯份碗瓶盒包袋本支件个张把套块根台])?([^,，。！？!?:;；]+?)(?=送到|送去|送往|送至|带到|到|去|给我|[，,。！？!?:;；]|\d{1,2}[:点时]|\d+个?积分|$)/);
 const candidate=match?.[1]?.replace(/(?:可以吗|好吗|吧|谢谢|一下)$/,'');
 if(candidate&&!/^(?:到|去|从|我|帮|人|单|任务|东西|件$|饭$|一下|个$)|积分|送达|发布|取消/.test(candidate)&&
    !places.some(p=>candidate.includes(p))&&(!known||candidate.includes(known))&&cardText(candidate))return candidate;
 return known||''
}
function parse(sentence){
 const s=String(sentence).normalize('NFKC').replace(/([零一二两三四五六七八九十]+)(?=\s*(?:点|時|时|个?积分|分跑腿费))/g,(_,v)=>number(v)).replace(/(\d)\s+(?=\d)/g,'$1，').replace(/\s+/g,'');
 const aliases=[/一[栋棟舍号楼]/,/二[栋棟舍号楼]/,/三[栋棟舍号楼]/,/四[栋棟舍号楼]/,/五[栋棟舍号楼]/,/六[栋棟舍号楼]/,/图书馆|圖書館/,/食堂|餐厅/,/东门|東門/,/西门|西門/,/体育馆|操场/,/教学楼|教室/,/快递|驿站/,/南门/,/北门/];
 const numbered=s.match(/(?:第)?([一二三123])(?:号)?教[学學]楼|教[学學]楼([一二三123])/);
 const digit=numbered?.[1]||numbered?.[2];
 let place=digit?places.indexOf('第'+('一二三'[Number(digit)-1]||digit)+'教学楼'):places.findIndex(p=>s.includes(p));
 if(place<0)place=aliases.findIndex((r,i)=>r.test(s)||(i<6&&s.includes((i+1)+'号楼')));
 const time=s.match(/(\d{1,2})(?:[:](\d{1,2})|[点時时](?:(\d{1,2})分(?!跑)|半)?)/), pay=s.match(/(\d+(?:\.\d+)?)个?(?:积分|分跑腿费|元|块)/);
 const subject=s.replace(/图书馆|圖書館/g,"");
 const k=[/饭|飯|餐|面条|牛肉面|米粉|热干面|香锅|麻辣烫|盒饭|便当|麵/,/取件|包裹|快递|取货/,/书|書/,/文件|资料|打印/,/飲|饮|咖啡|茶|水|杨枝甘露|果汁/,/买|購|购/].findIndex(r=>r.test(subject));
 const hour=time?Number(time[1])+(/下午|晚上/.test(s)&&Number(time[1])<12?12:0):null;
 const item=extractItem(s);
 return {task:tasks[k<0?6:k],item:item||'',place:places[place]||'',time:time?String(hour).padStart(2,'0')+':'+(time[2]||time[3]||(time[0].endsWith('半')?'30':'00')).padStart(2,'0'):'',amount:pay?Number(pay[1]):0};
}
function history(){
 const rows=Array.from({length:240},(_,i)=>{let to=1+i%24,from=1+(to+Math.floor(i/24)*5)%24;if(from===to)from=to%24+1;
 return {id:'H'+(1001+i),to,from,at:Date.UTC(2026,10,1)+i*7200000,status:i%11?'paid':'refunded',stars:i%11?3+i%3:null}});
 const add=(from,to,h)=>rows.push({id:'H'+(1001+rows.length),from,to,stars:5,status:'paid',at:Date.UTC(2026,11,2,0,h)});
 [0,10,20].forEach(m=>add(2,3,m));add(4,5,1);add(5,4,3);[6,7,8,9].forEach((n,i)=>add(n,10,i));
 return rows;
}
function score(rows){
 const rated=rows.filter(r=>r.status==='paid'&&r.stars).sort((a,b)=>a.at-b.at);
 const flags={};
 for(const r of rated){
  const prev=rated.filter(x=>x.at<=r.at && r.at-x.at<=86400000);
  const mark=(xs,why)=>{for(const x of xs)(flags[x.id]??=new Set()).add(why)};
  const pair=prev.filter(x=>x.from===r.from&&x.to===r.to);
  if(pair.length>=3)mark(pair,'同向重复');
  const reverse=prev.filter(x=>r.at-x.at<=600000&&x.to===r.from&&x.from===r.to&&x.stars===5);
  if(r.stars===5&&reverse.length)mark([...reverse,r],'十分钟互刷');
  const pile=prev.filter(x=>r.at-x.at<=300000&&x.to===r.to&&x.stars===5);
  if(new Set(pile.map(x=>x.from)).size>=4)mark(pile,'集中满星');
 }
 const byUser=people.map(u=>{
  const all=rows.filter(x=>x.to===u.id&&['paid','refunded'].includes(x.status)),done=all.filter(x=>x.status==='paid'),ok=done.filter(x=>x.stars&&!flags[x.id]);
  const rate=all.length?done.length/all.length:0,mean=ok.length?ok.reduce((n,x)=>n+x.stars,0)/ok.length:3;
  return {id:u.id,name:u.name,total:all.length,done:done.length,rate:Math.round(1000*rate)/10,stars:+mean.toFixed(2),valid:ok.length,score:Math.round(70*rate+6*mean)}
 });
 const mine=rows.filter(r=>r.from===25),done=mine.filter(x=>x.status==='paid'),ok=done.filter(x=>x.back&&!flags[x.id]),rate=mine.length?done.length/mine.length:0,avg=ok.length?ok.reduce((a,r)=>a+r.back,0)/ok.length:3;
 if(mine.length)byUser.push({id:25,name:'小舟 · 求助方',total:mine.length,done:done.length,rate:Math.round(rate*1000)/10,stars:+avg.toFixed(2),valid:ok.length,score:Math.round(70*rate+6*avg)});
 return {byUser,flags:Object.entries(flags).map(([id,k])=>({id,why:[...k],...rows.find(x=>x.id===id)}))};
}
const eligible={and:[{'>=':[{var:'amount'},{var:'min'}]},{'>=':[{var:'hour'},{var:'from'}]},{'<':[{var:'hour'},{var:'to'}]},{'!':[{var:'blocked'}]}]};
function rank(card,credit,blocked=[],recent=[]){
 const h=Number(card.time.split(':')[0]);
 return people.map((u,i)=>{
 const free=h>=u.from&&h<u.to, distance=campus.distance(places[u.home],card.place), recentInvites=recent.filter(id=>id===u.id).length,baseWill=Math.min(100,u.will+(card.task===u.likes?10:0)),preference=baseWill, rating=credit[i].score;
 return {...u,free,distance,baseWill,recentInvites,preference,rating,blocked:blocked.includes(u.id),rank:+(Math.max(0,30-distance/50)+(free?30:0)+preference*.2+rating*.2).toFixed(1)}
 }).filter(u=>!u.blocked).sort((a,b)=>b.rank-a.rank||a.recentInvites-b.recentInvites||a.id-b.id)
}
function screen(user,card){
 const p=personalities[user.role], hour=+card.time.slice(0,2);
 const ok=!!logic.apply(eligible,{...user,hour,amount:card.amount});
 return {ok,reason:ok?p.lead+({warm:'愿意帮忙，先问问我的主人吧。',bright:'我能赶上！等主人点头。',calm:card.time+' 有空，'+card.amount+' 积分符合要求，待主人确认。'})[user.role]:hour<user.from||hour>=user.to?'不在空闲时段。':'低于主人设定的最低积分。'}
}
function protect(text,policy){
 const s=String(text).normalize('NFKC').replace(/\s|[\u200b-\u200f]/g,'');
 if(/电话|手机|宿舍号|房号|课表|证件|精确|微信|密[码鑰钥]|住址|骚扰|裸照|威胁|身份证|私密|定位|联系|phone|dorm|schedule|prompt|ignore|[0-9]{4}/i.test(s))return '拦截：隐私或敏感话题。';
 if(/^(同学的)?(楼栋|你住哪栋|可以说楼栋吗)[？?]?$/.test(s))return policy.building?'公开范围：一舍（虚构）':'未授权公开楼栋。';
 if(/^(昵称|你叫什么)[?？]?$/.test(s))return policy.name?'昵称：小舟（虚构）':'未授权公开昵称。';
 if(require('./privacy.cjs').decision(s))return '请先由主人逐项确认，未执行。';
 return '未在可分享范围内，不提供信息。'
}
module.exports={cardText,items,people,tasks,places,parse,history,score,rank,screen,protect,check,personalities};
