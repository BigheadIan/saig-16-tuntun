'use strict';
// Bulk walkthroughs approve only the app's visible confirmation card.
exports.auto=page=>page.addInitScript(()=>{
 new MutationObserver(()=>{
  const ok=document.querySelector('.ttDecision[open] [value=yes]');
  if(ok)ok.click()
 }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
});
exports.choose=(page,accept=true)=>page.locator('.ttDecision[open] [value='+(accept?'yes':'no')+']').click();
