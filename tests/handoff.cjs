'use strict';
// Exercise the same two-stage upload as the mobile client.
const file=require.resolve('./handoff.jpg');
const data=require('node:fs').readFileSync(file,'base64');
async function attachPhoto(act,user,fields={}){
 const {key}=await act(user,'chunk',{...fields,index:0,data});
 return act(user,'attach',{...fields,key})
}
async function pickPhoto(page,selector='[data-op=attach]'){
 const picker=page.waitForEvent('filechooser');
 await page.locator(selector).first().click();
 await (await picker).setFiles(file);
 await page.waitForSelector('#sheet img.proof')
}
module.exports={attachPhoto,pickPhoto,data};
