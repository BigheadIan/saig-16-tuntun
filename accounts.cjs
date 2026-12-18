'use strict';
const {randomBytes,randomInt,scrypt,timingSafeEqual,createHash}=require('node:crypto');
const derive=require('node:util').promisify(scrypt);
const {check}=require('./rules.cjs');
const digest=s=>createHash('sha256').update(s).digest('hex');
const hex=n=>randomBytes(n).toString('hex');
const publicFields='number,nick,role,look';
function accounts(db,store,{fresh}){
 db.exec(`CREATE TABLE IF NOT EXISTS members(
   scope TEXT PRIMARY KEY, number TEXT UNIQUE NOT NULL, login TEXT UNIQUE NOT NULL,
   salt TEXT NOT NULL, secret BLOB NOT NULL, nick TEXT UNIQUE NOT NULL, role TEXT NOT NULL,
   look INTEGER NOT NULL, seen INTEGER NOT NULL);
`);
 const byScope=db.prepare('SELECT '+publicFields+' FROM members WHERE scope=?');
 const byLogin=db.prepare('SELECT scope,salt,secret FROM members WHERE login=?');
 const profile=scope=>byScope.get(scope);
 const failures=new Map();
 async function login({username,password},now){
  check(typeof username==='string'&&typeof password==='string','请输入账号和密码');
  const user=username.trim().normalize('NFKC').toLowerCase();
  check(user&&user.length<=48&&password.trim()&&password.length<=128,'账号和密码不能为空或过长');
  const key=digest('login:'+user);
  for(const [k,f] of failures)if(now>f.until)failures.delete(k);
  check((failures.get(key)?.n||0)<8,'尝试过多，请稍后再登录');
  const prev=byLogin.get(key),salt=prev?.salt||hex(16);
  const secret=await derive(password,salt,32,{N:16384,r:8,p:1});
  if(prev&&!timingSafeEqual(prev.secret,secret)){
   const f=failures.get(key)||{n:0,until:now+60000};f.n++;failures.set(key,f);
   throw Error('账号已存在，密码不正确')
  }
  failures.delete(key);
  const scope=prev?.scope||hex(32),session=hex(32);
  db.exec('BEGIN IMMEDIATE');
  try{
   if(!prev){
    const pick=values=>values[randomInt(values.length)];
    const number=digest('member:'+scope).slice(0,10).toUpperCase();
    const first=['雾里','星河','橘子','薄荷','晴天','浅湾','月光','晚风','湖畔','云朵','桃汽','海盐','柚子','听雨','青竹','落日'];
    const last=['豆包','小浪','汤圆','铃铛','小满','阿禾','竹叶','小鹿','布丁','松果','水花','七七','泡泡','雪团','贝壳','小鱼'];
    let nick;do{nick=pick(first)+pick(last)+randomInt(10,100)}while(db.prepare('SELECT 1 FROM members WHERE nick=?').get(nick));
    const recent=db.prepare('SELECT look FROM members ORDER BY seen DESC,rowid DESC LIMIT 3').all();
    let look;do{look=randomInt(1,25)}while(recent.some(m=>m.look===look));
    const role=['warm','bright','calm'][(look-1)%3];
    db.prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)').run(scope,number,key,salt,secret,nick,role,look,now);
    db.prepare("INSERT INTO campus_settings VALUES(?,?,'[]')").run(scope,require('./campus.cjs').initial(scope));
    const s=fresh();s.audit.push({at:now,id:'系统',text:'初次登录 · 赠送 300 虚拟积分'});
    store.save(scope,s,now)
   }else db.prepare('UPDATE members SET seen=? WHERE scope=?').run(now,scope);
   db.prepare('INSERT INTO devices VALUES(?,?)').run(digest(session),scope);
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  return {session,created:!prev}
 }
 return {login,profile,logout:key=>{db.prepare('DELETE FROM devices WHERE digest=?').run(key);return {ok:true}}}
}
module.exports={accounts}
