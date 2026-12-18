const test=require('node:test'),a=require('node:assert/strict'),{rehearsal}=require('../rehearsal.cjs');
test('演示房：临时码单次使用、隔离、新码踢掉旧设备、结束后不可重进',async t=>{
 let now=100000;const r=rehearsal(()=>now);t.after(()=>r.stop());
 const start=()=>r.route({op:'create'}).response;
 const one=start(),two=start(),pair=code=>r.route({op:'pair',code}).response;
 const A=pair(one.seats[0].code),B=pair(one.seats[1].code),C=pair(one.seats[2].code);
 a.throws(()=>pair(one.seats[0].code));
 for(const who of [A,B,C])for(const op of ['ticket','renew','end','overview','backup','restore','arbitrate','returnFunds','reset','storeVoices'])a.equal(r.route({op},who.token).status,403);
 for(const [who,op] of [[A,'accept'],[B,'confirm'],[B,'release'],[C,'dispatch'],[C,'accept']])a.equal(r.route({op},who.token).status,403);
 const get=token=>r.route({op:'get'},token);a.notEqual(get(one.token).key,get(two.token).key);
 const {engine,key}=get(A.token);a.equal(key,get(C.token).key);
 await engine.run({op:'circle',on:true,rev:0},key);
 a.equal((await engine.run({op:'get'},get(two.token).key)).rev,0);
 const seat=r.route({op:'renew',role:'B'},one.token).response.seats[1];
 a.equal(get(B.token).status,401);a.equal(pair(seat.code).role,'B');
 now+=600001;a.throws(()=>pair(two.seats[0].code));r.route({op:'end'},one.token);a.equal(get(A.token).status,401);
 now+=7200000;a.equal(get(two.token).status,401)
});
