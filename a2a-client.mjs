// Node 22+. An offer only: no login, account creation, order or points transfer.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const base=new URL(process.argv[2]||'http://127.0.0.1:46116/');
assert(base.protocol==='https:'||base.hostname==='127.0.0.1');
if(!base.pathname.endsWith('/'))base.pathname+='/';
async function request(url,options){
  const r=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
  assert.equal(r.status,200);
  return r.json()
}
const card=await request(new URL('.well-known/agent-card.json',base));
const api=card.supportedInterfaces.find(i=>i.protocolBinding==='JSONRPC'&&i.protocolVersion==='1.0');
assert(api&&new URL(api.url).origin===base.origin);
const data={type:'OFFER',candidate:1,card:{task:'带饭',item:'热干面',time:'12:30',place:'三舍大厅',amount:5}};
const id=randomUUID(),contextId=randomUUID();
const body={jsonrpc:'2.0',id,method:'SendMessage',params:{message:{
  messageId:randomUUID(),contextId,role:'ROLE_USER',parts:[{mediaType:'application/json',data}]
}}};
const response=await request(api.url,{method:'POST',headers:{'A2A-Version':'1.0','Content-Type':'application/json'},body:JSON.stringify(body)});
assert.equal(response.id,id);
assert(!response.error,response.error?.message);
const answer=response.result.message;
assert.equal(answer.contextId,contextId);
assert.equal(answer.role,'ROLE_AGENT');
const offer=answer.parts[0].data;
assert(['PROPOSE','DECLINE'].includes(offer.type));
console.log('A2A 1.0 · SendMessage · '+offer.type+' · '+offer.reason);
