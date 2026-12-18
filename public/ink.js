(()=>{
const marks={idle:'♥',asking:'?',listening:'♥',recommend:'⌖',keep:'✓',swap:'⟳',result:'✦'};
const signal=state=>['thinking','replying'].includes(state)?'<i></i><i></i><i></i>':'<b>'+marks[state]+'</b>';
// Pilot 9: original art by the competition team. Keep all coordinates on the source canvas.
const packed={};
const inkSrc=name=>packed[name]||'./ink/'+name+'.webp';
const layer=(name,css='')=>'<img draggable="false" alt="" aria-hidden="true" class="inkLayer '+css+'" data-layer="'+name+'" src="'+inkSrc(name)+'">';
const wardrobe=[[7],[6],[4],[5],[5,6],[4,5],[],[4,6],[6,7],[4,7],[4,5,6],[5,7]];
function parts(role,number){
 const face=({warm:'01',bright:'02',calm:'03'})[role]||'01';
 const fit=number?wardrobe[(Math.floor((number-1)/3)+(number-1)%3)%wardrobe.length]:[7];
 return ['shared-body',face+'-face',...[5,7,6,4].filter(i=>fit.includes(i)).map(i=>'0'+i+'-item'),face+'-left',face+'-right']
}
function art(id,state='idle',role='warm',number=0){
 const layers=parts(role,number).map(name=>layer(name,name.endsWith('-left')?'tt-fin tt-left':name.endsWith('-right')?'tt-fin tt-right':role==='warm'&&['04-item','06-item'].includes(name)?'inkTilt':'')).join('');
 return '<span aria-hidden="true" class="tt-stage tt-'+id+(['river','story'].includes(id)?' tt-hero':'')+'"><span data-tuntun-original-design="true" data-tuntun-animation-state="'+state+'" class="tt-orbit"><span class="tt-float"><span class="tt-pose">'+layers+'</span></span><span class="tt-signal">'+signal(state)+'</span><span class="tt-glint"></span><span class="tt-glint"></span></span></span>'
}
window.inkCover=()=>['sky','mountains','river','foreground'].map(n=>layer('08-'+n,'inkLandscape')).join('');
window.inkStage=(s,o)=>{
 const people=o?.rounds?.at(-1)||[],mode=o?.status||'idle';
 const settled=['paid','refunded'].includes(mode),idle=!o||settled;
 const actor=m=>({id:m.look,name:m.nick,role:m.role});
 const group=o?.side?(o.recipient?[actor(o.recipient)]:(o.routes?.at(-1)?.batch||[]).map(actor)):o?people:s.people.slice(0,3);
 const safe=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 function player(i,u){
  const picked=!!o?.helper&&o.helper===u.id;
  if(o?.helper&&i!==2&&!picked&&!idle)return '';
  const away=mode==='waiting'&&o?.declined&&o.declined===o.rounds?.length&&i!==2;
  const state=idle?(mode==='paid'?'result':'idle'):away?'swap':mode==='disputed'?'thinking':i===2?'asking':picked?'keep':u.reply?.ok?'replying':'listening';
  return '<div class="inkPlayer pos'+i+(away?' leaving':'')+'" style="--lag:'+(i===2?0:(i+1)*120)+'ms"><b>'+safe(u.name)+(u.distance?' · '+u.distance+' m':'')+'</b>'+art('pond',state,u.role,u.id)+'</div>'
 }
 const cast=player(2,o?.virtual?{id:s.classmate,name:s.people[s.classmate-1].name,role:o.role}:o?.sender?actor(o.sender):s.member?.look?actor(s.member):{name:'小舟 · 发起人',role:o?.role||'warm',id:0})+group.map((u,i)=>player([0,1,3][i],u)).join('');
 const caption={idle:'自由巡游',waiting:o?.side?'等同学接单':'排队接单',accepted:'等待确认',meeting:'约定完成',delivered:'等待收货',paid:'已放款',refunded:'已退回',disputed:'客服复核'}[mode];
 const order=o?'<span>'+safe(o.card.item||o.card.task)+'</span><small>'+o.card.amount+' 积分</small>':'<span>江上互助站</span>';
 return '<div class="inkPond '+mode+'" role="group" aria-label="实时协商">'+['water','shadow','seat-1','seat-2','seat-3','seat-4','table'].map(n=>layer('09-'+n)).join('')+'<div class="pondSlip">'+order+'</div>'+cast+'<b class="pondStatus">'+caption+'</b></div>'
};
window.riverArt=art;if(document.getElementById('desk'))return;
const stamps=new Map();
window.ttStamp=async(ctx,x,y,width,role='warm',number=0)=>{
 const names=parts(role,number);
 const imgs=await Promise.all(names.map(n=>{
  if(!stamps.has(n)){
   const img=new Image();img.src=inkSrc(n);
   stamps.set(n,img.decode().then(()=>img))
  }
  return stamps.get(n)
 }));
 imgs.forEach((img,i)=>{
  ctx.save();ctx.translate(x,y);
  if(role==='warm'&&['04-item','06-item'].includes(names[i])){
   ctx.translate(width*.5,width*.4033);ctx.rotate(Math.PI/30);ctx.translate(-width*.5,-width*.4033)
  }
  ctx.drawImage(img,0,0,width,width);ctx.restore()
 })
};
})();