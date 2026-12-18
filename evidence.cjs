'use strict';
const {check}=require('./rules.cjs');
const {randomUUID}=require('node:crypto');
function evidence(db){
 db.exec('CREATE TABLE IF NOT EXISTS proof(id TEXT PRIMARY KEY,body BLOB,at INTEGER)');
 const uploads=new Map();
 function chunk(scope,o,x,t){
  for(const [k,v] of uploads)if(v.until<t)uploads.delete(k);
  check((x.picture===true||o?.side==='peer'&&!o.proof)&&['meeting','delivered','disputed'].includes(o.status),'当前不能提交照片');
  check(Number.isInteger(x.index)&&x.index>=0&&x.index<48&&typeof x.data==='string'&&/^[A-Za-z0-9+/]{1,6000}={0,2}$/.test(x.data),'照片数据无效');
  if(x.index===0){check(uploads.size<50,'请稍候再试');uploads.set(scope,{id:o.id,key:randomUUID(),picture:x.picture===true,s:'',index:0,until:t+180000})}
  const v=uploads.get(scope);check(v&&v.id===o.id&&v.index===x.index&&(!x.index||v.key===x.key),'请重新选择照片');
  v.s+=x.data;v.index++;
  return {key:v.key}
 }
 function finish(scope,o,key,t,picture=false){
  const v=uploads.get(scope);check(v&&v.id===o.id&&key===v.key&&t<v.until&&v.picture===picture&&(picture||!o.proof),'照片已失效');
  const b=Buffer.from(v.s,'base64');
  check(b.length<=214000&&b.length>100&&b.readUInt16BE()===0xffd8&&b.readUInt16BE(b.length-2)===0xffd9,'请上传清晰的照片');
  let p=2,ok=false;
  while(p<b.length-4&&b[p]===255){
   const tag=b[p+1],n=b.readUInt16BE(p+2);
   check(n>=2&&n+p+2<b.length&&!(tag>=225&&tag<=239)&&tag!==254,'照片格式不支持');
   if([192,194].includes(tag)){check(b.readUInt16BE(p+5)<=1200&&b.readUInt16BE(p+7)<=1200,'图片太大');ok=true}
   if(tag===218)break;p+=n+2
  }
  check(ok,'请选择 JPEG 照片');
  uploads.delete(scope);return b
 }
 return {chunk,finish,save:(id,b,t)=>db.prepare('INSERT INTO proof VALUES(?,?,?)').run(id,b,t),
  read(id){const v=db.prepare('SELECT body FROM proof WHERE id=?').get(id);check(v,'照片不存在');return {image:'data:image/jpeg;base64,'+Buffer.from(v.body).toString('base64')}}}
}
module.exports={evidence}
