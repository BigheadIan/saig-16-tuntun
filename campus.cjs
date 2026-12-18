'use strict';
// Coordinates are metres on the fictional campus. The two empty cells are the lake.
const grid=[
 ['一舍大厅','二舍大厅','三舍大厅','北门','第一教学楼','第二教学楼'],
 ['四舍大厅','五舍大厅','六舍大厅','食堂','图书馆','第三教学楼'],
 ['西门','快递站','活动中心','教学楼',null,'东门'],
 ['操场','体育馆','校医院','南门',null,'实验楼']
];
const nodes=grid.flatMap((row,j)=>row.flatMap((name,i)=>name?[{name,x:50+i*100,y:55+j*110}]:[]));
const names=nodes.map(n=>n.name);
const edges=[];
const routes=nodes.map((_,i)=>nodes.map((_,j)=>({metres:i===j?0:Infinity,path:[i]})));
for(const [i,a] of nodes.entries())for(const [j,b] of nodes.entries()){
 if(j<=i)continue;
 const metres=Math.hypot(a.x-b.x,a.y-b.y);
 if(metres>110)continue;
 edges.push([i,j]);
 routes[i][j]={metres,path:[i,j]};routes[j][i]={metres,path:[j,i]}
}
for(const k of nodes.keys())for(const i of nodes.keys())for(const j of nodes.keys()){
 const a=routes[i][k],b=routes[k][j],metres=a.metres+b.metres;
 if(metres<routes[i][j].metres)routes[i][j]={metres,path:a.path.concat(b.path.slice(1))}
}
function distance(from,to){return routes[names.indexOf(from)]?.[names.indexOf(to)]?.metres??Infinity}
function layout(origin){return {nodes,edges,paths:routes[names.indexOf(origin)]}}
// Registration clusters around the library, dining hall and central residences.
const core=['三舍大厅','六舍大厅','食堂','图书馆','教学楼','活动中心'];
const initial=scope=>core[parseInt(scope.slice(0,6),16)%core.length]||'食堂';
const overlap=(a,b)=>!a.length||!b.length||a.some(t=>b.includes(t));
function fit(m,c){
 const area=!m.areas.length||m.areas.includes(c.place),task=!m.likes.length||m.likes.includes(c.task);
 return {preferred:area&&task,points:(m.areas.length?(area?10:0):5)+(m.likes.length?(task?20:0):10)}
}
const sampleLocation=i=>names[(i*7)%names.length];
function journey(from,card){
 const pickup=card.pickup||card.place;
 const approach=distance(from,pickup),delivery=distance(pickup,card.place);
 return {approach,delivery,distance:approach+delivery}
}
module.exports={sampleLocation,journey,names,distance,initial,layout,overlap,fit};
