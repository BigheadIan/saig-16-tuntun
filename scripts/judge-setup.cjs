'use strict';
// Create a dedicated staff verifier once. No credentials are embedded in the repository.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=path.join(__dirname,'../runtime/judge');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
const name='review-'+crypto.randomBytes(3).toString('hex'),pass=crypto.randomBytes(15).toString('base64url');
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
fs.writeFileSync(path.join(dir,'staff.hash'),digest(digest('tt-staff:'+name+':'+pass)),{flag:'wx',mode:0o600});
console.log('Local judge desk: /judge/manage\nAccount: '+name+'\nPassword: '+pass);
