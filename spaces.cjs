'use strict';
// One queue and one worker pool serve all workspaces. Only a hash is persisted.
const {createHash, timingSafeEqual, randomBytes}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const hash=value=>createHash('sha256').update(value).digest('hex');
const commands=new Set(['help','nearby','profile','saveProfile','thread','visit','duet','direct','inbox','orderTalk','picture','stories','moveStop','arrive','chunk','photo','attach','note','trust','settings','stream','sharing','heart','say','unsay','erasePost','sendPost','mute','login','logout','hall','claim','like','comment','uncomment','decision','drill','circle','publish','removePost','respond','trial','backup','restore','parse','history','rank','dispatch','limits','policy','probe','next','decline','accept','confirm','deliver','release','rate','challenge','cancel']);
function identity(req){
 const token=req.headers['x-tuntun-space'];
 return typeof token==='string'&&/^[0-9a-f]{64}$/.test(token)?hash(token):null;
}
function adminGuard(file,testKey){
 let key=testKey;
 if(!key && file!==':memory:'){
  const f=path.join(path.dirname(file),'operator.key');
  if(!fs.existsSync(f))fs.writeFileSync(f,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});
  key=fs.readFileSync(f,'utf8').trim();
 }
 const expected=hash(key||randomBytes(32));
 const staffFile=path.join(path.dirname(file),'staff.hash');
 const staff=file!==':memory:'&&fs.existsSync(staffFile)?fs.readFileSync(staffFile,'utf8').trim():'';

 return q=>{
  const auth=q.headers['x-tuntun-operator'];
  if(typeof auth!=='string'||auth.length!==64)return false;
  const proof=Buffer.from(hash(auth));
  return timingSafeEqual(proof,Buffer.from(expected))||staff.length===64&&timingSafeEqual(proof,Buffer.from(staff));
 };
}
function spaces(db,engine){
 db.exec(`CREATE TABLE IF NOT EXISTS previews (
   scope TEXT PRIMARY KEY, body TEXT NOT NULL, due INTEGER, updated INTEGER NOT NULL,
   orders INTEGER, disputes INTEGER);
   CREATE INDEX IF NOT EXISTS due_previews ON previews(due);`);
 const read=db.prepare('SELECT body FROM previews WHERE scope=?');
 const write=db.prepare('INSERT OR REPLACE INTO previews VALUES(?,?,?,?,?,?)');
 const due=db.prepare('SELECT scope FROM previews WHERE due<=? LIMIT 100');
 const list=db.prepare('SELECT scope,updated,orders,disputes FROM previews ORDER BY disputes DESC, updated DESC');
 const size=db.prepare('SELECT count(*) AS n FROM previews');
 const simKeys=new Set(require('./classmates.cjs').profiles().map(m=>m.scope));
 const store={
  load(scope){const row=read.get(scope);return row?JSON.parse(row.body):null},
  save(scope,s,now){
   const waiting=s.orders.filter(o=>o.status==='waiting');
   const body=JSON.stringify(s);
   if(body.length>1000000)throw Error('订单记录已满，请联系管理员');
   if(!read.get(scope)&&size.get().n>=2000)throw Error('暂时无法注册，请稍后再试');
   write.run(scope,body,waiting.length?Math.min(...waiting.map(o=>o.deadline)):null,
     now,s.orders.length,s.orders.filter(o=>o.status==='disputed'&&o.side!=='peer').length);
  },
  due:now=>due.all(now).map(r=>r.scope),
  list:()=>list.all().filter(r=>!simKeys.has(r.scope))
 };
 require('./classmates.cjs').build(store,engine);
 store.friends=require('./friends.cjs').friends(db,store,engine);return store;
}
module.exports={commands,identity,adminGuard,spaces};
