'use strict';
// The server supplies both the walking paths and the anonymous markers. Never attach a member id to the map.
function campusMap(data,selected,take){
 const {nodes,edges,paths,origin,location,markers,wanted}=data;
 const at=i=>nodes[i].x+','+nodes[i].y;
 const chain=path=>path.map(at).join(' ');
 const streets=edges.map(([a,b])=>'M'+at(a)+'L'+at(b)).join('');
 const focus=nodes.findIndex(n=>n.name===selected);
 const route=data.staff?null:paths[focus],dots=new Map();
 for(const m of markers){
  if(!dots.has(m.place))dots.set(m.place,[]);
  dots.get(m.place).push(m)
 }
 const short=n=>n.replace('大厅','').replace(/^第(.)教学楼$/,'$1教').replace('教学楼','主楼').replace('活动中心','活动馆');
 function landmark(name,i){
  if(name==='操场')return '<rect x="-37" y="-28" width="74" height="50" rx="24" fill="#df9371"/><rect x="-31" y="-23" width="62" height="40" rx="19" fill="none" stroke="#ffeacf" stroke-width="2"/><rect x="-24" y="-17" width="48" height="28" rx="12" fill="#83c991"/><path d="M0 -17v28" stroke="white" stroke-width="2"/>';
  if(name.endsWith('门'))return '<path d="M-23 17v-33h46v33M-29 -17h58" fill="none" stroke="#806952" stroke-width="7"/><path d="M-36 -19L-26 -31H26L36 -19Z" fill="#dc805c"/><rect x="-10" y="-15" width="20" height="9" rx="2" fill="#ffcd71"/>';
  const dorm=name.endsWith('大厅'),lib=name==='图书馆',roof=dorm?'#e88668':lib?'#f8bb50':i%3?'#64a4ba':'#539a88';
  const windows=Array.from({length:6},(_,j)=>'<rect x="'+(-20+j%3*14)+'" y="'+(-8+Math.floor(j/3)*13)+'" width="8" height="9" rx="1.5"/>').join('');
  return `<path d="M-29 19h49l12-7-3-27-58 4Z" fill="#fdf3d1"/><path d="M20 19l12-7v-29l-12 6Z" fill="#c6b99b"/>
   <path d="M-34 -13l13-15h45l12 7-13 9Z" fill="${roof}"/><path d="M-34 -13h57l13-8v5l-13 8h-57Z" fill="#386f70" opacity=".48"/>
   <g fill="#638b96">${windows}</g><rect x="-7" y="6" width="10" height="13" fill="#507c80"/>
   ${lib?'<path d="M-32 -12L-4 -34L24 -12Z" fill="#ffdb85"/><circle cx="-4" cy="-20" r="5" fill="#fff"/>':''}
   ${name==='校医院'?'<path d="M-12 -21h16m-8 -8v16" stroke="#fff" stroke-width="5"/>':''}`
 }
 const trees=Array.from({length:5},(_,i)=>Array.from({length:3},(_,j)=>{
  const x=100+i*100,y=110+j*110;
  if(i>=3&&j===2)return '';
  return `<g transform="translate(${x} ${y})"><use href="#sapling" x="-13" y="5"/><use href="#sapling" x="9" y="-4"/><use href="#sapling" x="18" y="12"/></g>`
 }).join('')).join('');
 const pin=nodes.map(({name,x,y},i)=>{
  const group=dots.get(name)||[],here=name===origin;
  const amount=group.length;
  const avatars=group.map((m,j)=>{
   const cols=Math.min(amount,Math.ceil(Math.sqrt(amount*1.4))),rows=Math.ceil(amount/cols);
   const size=data.staff?Math.min(53,94/cols,56/rows):amount===1?78:Math.min(60,103/cols,72/rows);
   const across=Math.min(cols,amount-Math.floor(j/cols)*cols);
   return `<span class="mapPet" style="left:${(data.staff&&amount===1?65:50)+(j%cols-(across-1)/2)*size*.76}%;top:${(data.staff?48:40)+(Math.floor(j/cols)-(rows-1)/2)*size*.74}%;width:${size}%;--lag:-${(m.look%8)*.37}s">${riverArt('mini','idle',m.role,m.look)}</span>`
  }).join('');
  return `<button type="button" class="mapPlace${here?' origin':''}${focus===i?' chosen':''}" data-op="campusPoint" data-key="${i}" style="left:${x/6}%;top:${y/4.4}%" aria-label="${name}，${paths[i].metres}米，${amount}只豚豚" aria-pressed="${focus===i}">${avatars}<span class="mapName">${data.staff?name+' · '+amount:short(name)}</span></button>`
 }).join('');
 const path=route&&route.metres?`<polyline points="${chain(route.path)}" fill="none" stroke="#0d897a" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${chain(route.path)}" fill="none" stroke="#eaffde" stroke-width="3" stroke-dasharray="5 9"/>`:'';
 const detail=route?nodes[focus].name+' · '+(route.metres?'步行 '+route.metres+' 米，约 '+Math.ceil(route.metres/75)+' 分钟':'就在这里'):'点地点看步行距离';
 const filters=wanted.length?wanted.slice(0,2).join('、')+(wanted.length>2?'等':''):'全部任务';
 const board=`<div class="campusBoard" role="group" aria-label="校园步行地图">
   <svg viewBox="0 0 600 440" aria-hidden="true">
    <defs>
     <linearGradient id="lawn" x2=".8" y2="1"><stop stop-color="#caeac4"/><stop offset="1" stop-color="#a4dcbc"/></linearGradient>
     <linearGradient id="water" x2=".2" y2="1"><stop stop-color="#8dd9db"/><stop offset="1" stop-color="#67bccb"/></linearGradient>
     <g id="sapling"><ellipse cx="4" cy="7" rx="11" ry="6" fill="#5aab88" opacity=".5"/><rect x="-2" y="0" width="4" height="12" rx="2" fill="#9a805a"/><ellipse cy="-4" rx="10" ry="13" fill="#62b486"/><ellipse cx="-3" cy="-8" rx="6" ry="8" fill="#91ce89"/></g>
    </defs>
    <rect width="600" height="440" fill="url(#lawn)"/>
    <path d="M-15 190Q120 115 205 196T380 182T640 183V-5H-15Z" fill="#f0f3ce" opacity=".46"/>
    <path d="M449 460Q389 440 408 370T408 278Q393 228 442 223Q493 214 492 285T493 360T506 460Z" fill="url(#water)" stroke="#dff2c7" stroke-width="9"/>
    <path d="M432 272h31m-16 8h25m-46 77h26m3 9h17m-31 46h25" stroke="#bbeced" stroke-width="4" stroke-linecap="round"/>
    <path d="${streets}" stroke="#d2d8b6" stroke-width="23"/><path d="${streets}" stroke="#fff8df" stroke-width="18"/>
    ${trees}${path}
    ${nodes.map(({name,x,y},i)=>`<g transform="translate(${x} ${y-9})"><ellipse cy="14" rx="36" ry="13" fill="#699b75" opacity=".35"/>${data.staff?'<g transform="translate(-16 -12) scale(.68)">'+landmark(name,i)+'</g>':dots.has(name)?'<ellipse cy="7" rx="39" ry="30" fill="#fffef2" opacity=".8"/>':landmark(name,i)}</g>`).join('')}
   </svg>${pin}
  </div>`;
 if(data.staff)return board;
 return `<section class="campus">
  <div class="campusHead"><b>附近的豚豚 <em>${markers.length}</em></b><button class="bare" data-op="moveCampus" type="button">${icon('pin')}${location}${icon('next')}</button></div>
  ${board}
  <div class="campusFoot"><span aria-live="polite">${detail}</span><a href="#prefs">${filters} ${icon('settings')}</a></div>
  ${origin!==location?'<small>按取货点「'+origin+'」查找帮手</small>':''}
  ${take?'<small>地图展示附近同学，可接的求助见下方。</small>':''}
 </section>`
}
