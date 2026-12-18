const fs=require('node:fs'),cp=require('node:child_process');
for(const f of ['trace.cjs','campus.cjs','public/campus.js','public/app.js','public/guide.js','public/manage.js','spaces.cjs','hub.cjs','privacy.cjs','circle.cjs','intelligence.cjs','friends.cjs','accounts.cjs','classmates.cjs','public/ink.js','trust.cjs','matching.cjs','network.cjs','community.cjs','evidence.cjs','a2a.cjs','diary.cjs','agent.cjs','server.cjs','rehearsal.cjs','rules.cjs'])cp.execFileSync(process.execPath,['--check',f]);
for(const f of ['public/index.html','public/style.css','vendor/json-logic-js.LICENSE','vendor/javascript-state-machine.LICENSE'])if(!fs.statSync(f).size)throw Error(f);
console.log('Ready · no compilation or install needed')
