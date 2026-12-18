const {parentPort,threadId}=require('node:worker_threads');
const {screen}=require('./rules.cjs');
if(typeof self==='undefined'&&require('node:worker_threads').workerData?.rpc)require('./a2a.cjs').serve(parentPort,threadId);else parentPort.on('message', m=>{
 const answer=screen(m.profile,m.card);
 parentPort.postMessage({version:'tt/1',order:m.order,round:m.round,threadId,from:m.to,to:m.from,type:answer.ok?'PROPOSE':'DECLINE',terms:m.card,...answer})
});
