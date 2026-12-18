// Node 22+ · isolated virtual account · no credentials printed
import {randomBytes} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
const root=new URL(process.argv[2]||'http://127.0.0.1:46116/');
if(!root.pathname.endsWith('/'))root.pathname+='/';
const headers={'Content-Type':'application/json',Origin:root.origin,'X-Tuntun-Space':randomBytes(32).toString('hex')};
async function api(data){
 const r=await fetch(new URL(data?'api/action':'api/state',root),{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,redirect:'error'});
 const v=await r.json();if(!r.ok)throw Error(r.status+' '+v.error);return v
}
let s=await api();
const {task,item,time,amount,place,via}=await api({op:'parse',text:'帮忙带热干面到三舍大厅，12:30，五积分'});
const card={task,item,time,amount,place};
console.log(via,card);
console.table((await api({op:'rank',card})).slice(0,3).map(({name,distance,rank})=>({name,distance,rank})));
if(!process.argv.includes('--interactive')){console.log('只做试算，没有发送邀请。');process.exit(0)}
const ui=createInterface({input:process.stdin,output:process.stdout});
const ask=async text=>(await ui.question(text+' [yes/no] ')).trim()==='yes';
async function act(op,fields={}){
 s=await api({op,id:s.orders[0]?.id,rev:s.rev,...fields});
 console.log(s.orders[0].status,'可用',s.balance,'冻结',s.held)
}
try{
 if(await ask('核对任务卡，同意冻结积分？')&&await ask('同意公开本单交接点？')){
  await act('dispatch',{card,money:true,location:true});
  const us=s.orders[0].rounds[0];
  for(const u of us)console.log(u.request,u.reply);
  const u=us.find(v=>v.reply.ok);
  if(u&&await ask('模拟 '+u.name+' 的主人，同意任务与约定？')){
   await act('accept',{helper:u.id,confirm:true});
   if(await ask('求助主人确认见面、时间和积分？')){
    await act('confirm',{confirm:true});
    console.log(s.orders[0].agreements);
    if(await ask('模拟接单主人确认送达？')){
     await act('deliver',{confirm:true});
     if(await ask('求助主人已收到并同意放款？'))await act('release',{confirm:true})
    }
   }
  }
 }
}finally{ui.close()}
