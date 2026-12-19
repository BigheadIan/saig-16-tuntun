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
/* 豚豚国画版 | 仅供本次比赛使用。坐标按舞台宽、高归一化。 */
const decodedExtras=new Map();
function inkEffects(host){
 const ids='lantern crane cloud lotus koi pad plum ginkgo jade'.split(' '),ms=[2200,2500,2400,2100,2700,1900,2200,2900,2400]
 const art=[]
 const load=async i=>{
  if(!decodedExtras.has(i)){
   const a=new Image();a.src=inkSrc('09-extra-'+ids[i]);
   decodedExtras.set(i,a.decode().then(()=>a).catch(err=>{decodedExtras.delete(i);throw err}))
  }
  art[i]=await decodedExtras.get(i)
 }
 const c=document.createElement('canvas'),g=c.getContext('2d')
 c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2'
 c.setAttribute('aria-hidden','true');host.append(c)
 let frame=0,seq=0
 function stop(){seq++;cancelAnimationFrame(frame);g.clearRect(0,0,c.width,c.height)}
 async function play(id,{x,y,still=false,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
  let i=ids.indexOf(id);if(i<0)throw Error('未知装饰 '+id)
  stop();let token=seq;await Promise.all((i===3?[3,5]:[i]).map(load));if(token!==seq)return
  const pond=!host.classList.contains('miniPond'),X=x??(pond?.5:.64),Y=y??(pond?.225:.46)
  let scale=Math.min(2,devicePixelRatio||1),w=c.width=Math.max(1,Math.round(host.clientWidth*scale)),h=c.height=Math.max(1,Math.round(host.clientHeight*scale)),s=h*(pond?.25:.31),start=performance.now()
  const pi=Math.PI,sin=Math.sin,cos=Math.cos,cl=v=>Math.max(0,Math.min(1,v))
  function draw(now){
   if(token!==seq)return
   let elapsed=now-start,t=still||reduced?.5:cl(elapsed/ms[i]),fade=still||reduced?1:cl(t*7)*cl((1-t)*5)
   g.clearRect(0,0,w,h);if(!still&&elapsed>=(reduced?1000:ms[i]))return
   g.save();g.translate(X*w,Y*h);g.scale(s,s);g.globalAlpha=fade
   function stamp(j,x,y,k,a=0,opacity=1,pivot=.5){
    g.save();g.globalAlpha*=opacity;g.translate(x,y+(pivot-.5)*k);g.rotate(a);g.drawImage(art[j],-k/2,-pivot*k,k,k);g.restore()
   }
   function light(x,y,r,color='255,217,108'){
    let b=g.createRadialGradient(x,y,0,x,y,r);b.addColorStop(0,'rgba('+color+',.88)');b.addColorStop(1,'rgba('+color+',0)');g.fillStyle=b;g.fillRect(x-r,y-r,r*2,r*2)
   }
   function sparkle(x,y,k){
    g.save();g.translate(x,y);g.scale(k,k);g.fillStyle='#fff7bf';g.strokeStyle='#d18935';g.lineWidth=.08;g.beginPath()
    for(let j=0;j<8;j++){let a=j*pi/4,r=j%2?.23:1;g.lineTo(cos(a)*r,sin(a)*r*1.35)}g.closePath();g.fill();g.stroke();g.restore()
   }
   if(still||reduced)stamp(i,0,0,1)
   else{
    let u=.5-.5*cos(t*pi),pulse=sin(t*pi),a=2*pi*t
    switch(i){
     case 0:light(0,-.09,.4+.32*pulse);stamp(0,0,0,1,.27*sin(2*a)*(1-t),1,.04);light(0,-.1,.28*pulse+.01);break
     case 1:for(let j=1;j<=8;j++){let q=cl(u-j*.04);sparkle((q-.5)*1.85-.21,.23*cos(q*pi*2)+.15,.034*(1-j/10))}stamp(1,(u-.5)*1.85,.23*cos(u*pi*2),.91+.1*sin(2*a),-.22*sin(a));break
     case 2:stamp(2,.38-.78*u,.18,.72,0,.57);stamp(2,u-.5,-.09+.055*sin(a),1.14);break
     case 3:stamp(5,0,.21,.88,0,.9);light(0,0,.56*pulse+.01);stamp(3,0,.12*(1-pulse),.2+.82*(1-Math.pow(1-cl(t*2),3)),.16*(1-pulse));break
     case 4:for(let j=1;j<9;j++){let q=u-j*.044;if(q>0)light((q-.5)*2.08-.28,.21*sin(q*2*pi),.04,'232,255,240')}stamp(4,(u-.5)*2.08,.21*sin(a),.98,.45*cos(a));break
     case 5:stamp(5,0,.08+.055*sin(2*a),1,.11*sin(a));for(let j=0;j<3;j++){let q=cl((t-.09*j)*2.15),x=(j-1)*.17,y=-.68+.75*q-.13*Math.abs(sin(q*pi*2));light(x,y,.09,'211,255,255');sparkle(x,y,.035)}break
     case 6:stamp(6,0,.04,1,-.23*(1-pulse));for(let j=0;j<10;j++){let q=(t+j*.23)%1;g.save();g.translate(.47*cos(j*4)+.2*sin(q*4),q-.48);g.rotate(q*6+j);g.fillStyle='#ffb5a1';g.beginPath();g.ellipse(0,0,.03,.062,0,0,pi*2);g.fill();g.restore()}break
     case 7:for(let j=0;j<5;j++){let q=(t+j*.39)%1;stamp(7,.44*cos(j*3)+.22*sin(6*q+j),1.8*q-.9,.26+.055*j,5*q+j,sin(pi*q))}break
     case 8:light(0,0,.54,'255,242,199');stamp(8,0,-.7*(1-cl(t*3))**2,.98,.34*sin(a*1.6)*(1-t),1,.04);break
    }
    if(![1,4,7].includes(i))for(let j=0;j<7;j++){let b=j*2.4,r=.4+.18*u;sparkle(cos(b)*r,sin(b)*r-.09*u,.048*Math.abs(sin(a+j)))}
   }
   g.restore();if(!still)frame=requestAnimationFrame(draw)
  }
  draw(start)
 }
 return {play,stop,destroy(){stop();c.remove()}}
}

// Reuse the supplied transparent art over live order participants, not the demo bitmap.
const scenes=new Map();
const onScreen=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  const scene=scenes.get(target);
  if(scene&&isIntersecting&&scene.pending)scene.replay()
 }
});
window.refreshInk=()=>{
 for(const [host,scene] of scenes)if(!host.isConnected){
  onScreen.unobserve(host);scene.fx?.destroy();scenes.delete(host)
 }
 for(const host of document.querySelectorAll('[data-ink-effect]')){
  if(scenes.has(host))continue;
  const scene={pending:true,replay(){
   scene.pending=false;
   scene.fx??=inkEffects(host);
   scene.fx.play(host.dataset.inkEffect,{x:.5,y:host.classList.contains('miniPond')?.5:.2}).catch(()=>scene.fx.stop())
  }};
  scenes.set(host,scene);onScreen.observe(host);
  host.addEventListener('click',scene.replay)
 }
};
window.orderMoment=(s,o)=>{
 const log=s.audit.filter(a=>a.id===o.id).at(-1),note=o.notes?.at(-1);
 if(['meeting','delivered','disputed'].includes(o.status)&&note&&note.at>=(log?.at||0)){
  return [note.agent?'plum':'crane',note.agent?'两只豚豚核对了进度':(note.side===o.side?'已发送':'收到')+(note.image?'图片':'留言')]
 }
 if(o.status==='meeting'){
  if(o.proof)return ['lantern','交付照已上传'];
  if(o.arrivals?.owner&&o.arrivals?.peer)return ['lotus','双方都到了'];
  if(o.arrivals?.peer)return ['pad','接单人已到场'];
  if(o.arrivals?.owner)return ['pad','求助人已到场'];
  if(o.trip?.stop==='pickup')return ['cloud','前往取货点'];
 }
 return ({waiting:['lantern','等待接单'],accepted:['koi','已接单 · 待确认约定'],meeting:['lotus','约定已确认'],delivered:['ginkgo','已送达 · 待收货'],paid:['jade','已完成 · 谢谢你'],refunded:['cloud','积分已退回'],disputed:['lantern','客服核实中']})[o.status]||['pad','等待回应']
};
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
 const cast=player(2,o?.virtual?{id:s.classmate,name:s.people[s.classmate-1].name,role:o.role}:o?.sender?actor(o.sender):s.member?.look?actor(s.member):{name:'小舟 · 发起人',role:o?.role||'warm',id:0})+group.map((u,i)=>player(o?.side&&group.length===1?1:[0,1,3][i],u)).join('');
 const moment=o?.side?orderMoment(s,o):null;
 const caption=moment?moment[1]:{idle:'自由巡游',waiting:o?.side?'等同学接单':'排队接单',accepted:'等待确认',meeting:'约定完成',delivered:'等待收货',paid:'已放款',refunded:'已退回',disputed:'客服复核'}[mode];
 const order=o?'<span>'+safe(o.card.item||o.card.task)+'</span><small>'+o.card.amount+' 积分</small>':'<span>江上互助站</span>';
 return '<div class="inkPond '+mode+'" '+(moment?'data-ink-effect="'+moment[0]+'" ':'')+'role="group" aria-label="实时协商">'+['water','shadow','seat-1','seat-2','seat-3','seat-4','table'].map(n=>layer('09-'+n)).join('')+'<div class="pondSlip">'+order+'</div>'+cast+'<b class="pondStatus">'+caption+'</b></div>'
};
// Shared, non-blocking confirmation for the app, support calls and the desk.
window.ttConfirm=(message,label='确认',title='请确认这次操作')=>new Promise(resolve=>{
 if(document.querySelector('.ttDecision[open]'))return resolve(false);
 const dialog=document.createElement('dialog');
 dialog.className='ttDecision';
 dialog.setAttribute('aria-labelledby','decisionTitle');
 dialog.setAttribute('aria-describedby','decisionText');
 dialog.innerHTML='<div class="decHead">'+art('mini','asking')+'<div><small>豚豚互助站</small><strong id="decisionTitle"></strong></div></div><p id="decisionText"></p><form method="dialog"><button autofocus value="no">返回</button><button value="yes"></button></form>';
 dialog.querySelector('strong').textContent=title;
 dialog.querySelector('p').textContent=message;
 dialog.querySelector('[value=yes]').textContent=label;
 document.body.append(dialog);
 dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='yes')};
 dialog.showModal()
});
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