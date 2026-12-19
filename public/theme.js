'use strict';
// Load before body paint. Only the display preference is shared across tabs.
(()=>{
 const key='tuntun.appearance';
 let dark=false;
 function apply(value){
  dark=value==='dark';
  document.documentElement.dataset.theme=dark?'dark':'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#0d1d21':'#f2f7f4');
  for(const button of document.querySelectorAll('[data-theme-toggle]')){
   button.setAttribute('aria-pressed',String(dark));
   button.title=dark?'切换到亮色主题':'切换到暗色主题'
  }
 }
 function read(){try{return localStorage.getItem(key)}catch{return null}}
 apply(read());
 document.addEventListener('DOMContentLoaded',()=>apply(read()));
 document.addEventListener('click',event=>{
  if(!event.target.closest('[data-theme-toggle]'))return;
  apply(dark?'light':'dark');
  try{localStorage.setItem(key,dark?'dark':'light')}catch{}
 });
 window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue)});
 window.addEventListener('pageshow',()=>apply(read()))
})();

window.legacyDesk=location.hostname==='demo.example.org'&&!/\/judge(?:\/|$)/.test(location.pathname);
if(window.legacyDesk)document.addEventListener('DOMContentLoaded',()=>{
 const link=document.createElement('a');
 link.className='legacyEntry';link.href='https://tuntun.example.org/'+(document.getElementById('desk')?'manage':'');
 link.textContent='当前是旧站，订单和接单提醒不互通。前往新版互助站 →';
 document.body.prepend(link)
});
