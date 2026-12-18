'use strict';
const campus=require('./campus.cjs');
const {check}=require('./rules.cjs');
// Private, append-only operational events. No profile snapshots, private text or full wire payload in order state.
function trace(db,trust){
 db.exec(`CREATE TABLE IF NOT EXISTS negotiation(seq INTEGER PRIMARY KEY, ref TEXT, at INTEGER, kind TEXT, body TEXT, rpc TEXT);
 CREATE INDEX IF NOT EXISTS negotiation_order ON negotiation(ref,seq);
 CREATE INDEX IF NOT EXISTS negotiation_kind ON negotiation(kind,seq)`);
 db.exec('CREATE TABLE IF NOT EXISTS safety_counts(day INTEGER,kind TEXT,n INTEGER,PRIMARY KEY(day,kind))');
 const bucket=t=>Math.floor((t+28800000)/86400000);
 function count(error,t){
  const kind=/频繁/.test(error)?'rate':/敏感|隐私/.test(error)?'sensitive':/无法联系|停止交流|不接收|尚未开启/.test(error)?'blocked':'';
  if(kind)db.prepare('INSERT INTO safety_counts VALUES(?,?,1) ON CONFLICT(day,kind) DO UPDATE SET n=n+1').run(bucket(t),kind)
 }
 function safety(t){
  const counts=Object.fromEntries(db.prepare('SELECT kind,n FROM safety_counts WHERE day=?').all(bucket(t)).map(r=>[r.kind,r.n]));
  return {...counts,mutes:db.prepare('SELECT count(*) AS n FROM mute').get().n}
 }
 const insert=db.prepare('INSERT INTO negotiation(ref,at,kind,body,rpc) VALUES(?,?,?,?,?)');
 const loc=db.prepare('SELECT scope FROM members WHERE number=?');
 function actor(m){
  if(!m)return null;
  const scope=loc.get(m.number)?.scope;
  return {nick:m.nick,place:scope?trust.prefs(scope).location:campus.sampleLocation(m.look-1)}
 }
 function write({ref,at,kind,wire,...data}){
  if(wire){
   wire=structuredClone(wire);
   const ask=wire.request.params.message.parts[0].data,reply=wire.response.result.message.parts[0].data;
   delete ask.profile;
   if(ask.type==='DIALOG'){
    for(const k of ['previous','line','role','arrived','photo','intent'])delete ask[k];
    delete reply.text
   }
  }
  insert.run(ref,at,kind,JSON.stringify(data),wire?JSON.stringify(wire):null)
 }
 function dialog(a,b,order,r,t){
  const d=r.wire.request.params.message.parts[0].data;
  // Private chat is deliberately unlinked to people, even for a staff replay.
  return {ref:order?.id||d.order,kind:'DIALOG',at:t,wire:r.wire,round:d.round,
   from:order?actor(a):null,to:order?actor(b):null,reason:order?'双方核对交接进度':'私聊协商 · 不展示双方身份、位置或内容'}
 }
 function read(x){
  if(x.seq){
   check(Number.isSafeInteger(x.seq),'请选择消息');
   const row=db.prepare('SELECT rpc FROM negotiation WHERE seq=?').get(x.seq);
   check(row?.rpc,'没有协议记录');return JSON.parse(row.rpc)
  }
  const args=[],where=[];
  if(x.ref){check(typeof x.ref==='string'&&x.ref.length<=64,'单号无效');where.push('ref=?');args.push(x.ref)}
  for(const [field,op] of [['after','>'],['before','<']])if(x[field]){
   check(Number.isSafeInteger(x[field]),'无效的事件序号');where.push('seq'+op+'?');args.push(x[field])
  }
  const rows=db.prepare('SELECT seq,ref,at,kind,body,rpc IS NOT NULL AS json FROM negotiation '+(where.length?'WHERE '+where.join(' AND '):'')+' ORDER BY seq '+(x.after?'ASC':'DESC')+' LIMIT 101').all(...args);
  const events=rows.slice(0,100).map(({body,...row})=>({...row,...JSON.parse(body)}));
  if(!x.after)events.reverse();
  const since=Number.isSafeInteger(x.since)&&x.since>=0?x.since:null;
  const recent=db.prepare(`SELECT ref,(SELECT json_extract(c.body,'$.round') FROM negotiation c WHERE c.ref=d.ref AND c.kind='join') AS turns
    FROM negotiation d WHERE kind='dispatch' AND d.seq>? ORDER BY d.seq ${since===null?'DESC':'ASC'} LIMIT 10`).all(since||0);
  const turns=recent.map(r=>r.turns).filter(Boolean);
  return {events,latest:db.prepare('SELECT max(seq) AS n FROM negotiation').get().n||0,more:rows.length>100,total:recent.length,taken:turns.length,mean:turns.length?(turns.reduce((a,b)=>a+b)/turns.length).toFixed(1):null}
 }
 return {write,read,actor,dialog,count,safety}
}
module.exports={trace}
