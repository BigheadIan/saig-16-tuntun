'use strict';
// Drive the same two levels as a desk operator, including after refresh.
module.exports=async function selectDeskPage(page,id){
 const group=page.locator('#tabs .deskGroup').filter({has:page.locator('[data-op=tab][data-key="'+id+'"]')});
 const item=group.locator('[data-op=tab][data-key="'+id+'"]');
 if(!await item.isVisible())await group.locator('.groupTrigger').click();
 await item.click();
 await page.waitForFunction(id=>tab===id&&!busy,id)
};
