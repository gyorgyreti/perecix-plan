import type {StairPlan} from '../staircase.ts';
import {layout,subtract} from './layout.ts';
import {clearRoomFaces,type ClearFace} from '../annotations.ts';
import {wallsOf,type Building,type Point,type Wall} from '../building.ts';
import {clearHeight,type Construction} from '../materials/composites.ts';
import {fields,mm,validId} from '../platform.ts';

export const systems=['bonded','direct','independent','partition','ceiling'] as const;
export type System=typeof systems[number];
export type Assembly={
  version:1;id:string;kind:System;roomId:string;wallId?:string;
  included?:{source:'wallLayers'|'composite';count:number;typeId?:string};
  phase:'existing'|'planned'|'remove';estimated:boolean;
  depth:number;layers:number;boardWidth:number;boardLength:number;boardThickness:number;
  materialId:string;insulation:number;stockLength:number;allowance:number;dabs:boolean;
};
export function check(value:unknown):asserts value{if(!value)throw Error('invalid-assembly');}
export function assembly(kind:System):Assembly{
  return {version:1,id:'sample-'+kind,kind,roomId:'room',...(kind==='ceiling'?{}:{wallId:'room:north'}),
    phase:'planned',estimated:true,depth:{bonded:25,direct:60,independent:90,partition:100,ceiling:150}[kind],
    layers:1,boardWidth:1200,boardLength:3000,boardThickness:12.5,materialId:'board-125',
    insulation:kind==='bonded'?0:40,stockLength:4000,allowance:5,dabs:kind==='bonded'};
}
export function validateSpec(s:Assembly){
  fields(s,'version id kind roomId phase estimated depth layers boardWidth boardLength boardThickness materialId insulation stockLength allowance dabs','wallId included');
  if(s.included!==undefined){
    const link=s.included;
    fields(link,'source count','typeId');
    check(mm(link.count,1,48)&&s.phase!=='remove');
    check(link.source==='composite'?validId(link.typeId!):link.source==='wallLayers'&&link.typeId===undefined&&s.kind!=='ceiling');
  }
  check(s.version===1&&validId(s.id)&&validId(s.materialId)&&validId(s.roomId)&&systems.includes(s.kind));
  check(['existing','planned','remove'].includes(s.phase)&&typeof s.estimated==='boolean'&&typeof s.dabs==='boolean');
  check(mm(s.layers,1,3)&&[1200,1250].includes(s.boardWidth)&&mm(s.boardLength,1000,5000));
  check(mm(s.boardThickness*2,12,60)&&typeof s.boardThickness==='number'&&mm(s.depth,10,1200)&&mm(s.stockLength,1000,12000)&&mm(s.allowance,0,50));
  const cavity=s.depth-s.boardThickness*s.layers*(s.kind==='partition'?2:1);
  check(mm(s.insulation,0,cavity)&&cavity>=({bonded:1,direct:27,independent:50,partition:50,ceiling:54}[s.kind]));
  check(s.kind==='bonded'?s.layers===1&&!s.insulation:!s.dabs);
  check(s.kind==='ceiling'?s.wallId===undefined:typeof s.wallId==='string'&&s.wallId.length>0&&s.wallId.length<=180);
}
// An explicitly detailed layer already occupies its place in the host.
// Match from the selected room side. Never guess from a material name or
// turn a missing dimension into a measured thickness.
export function checkIncluded(b:Building,c:Construction|undefined,levelId:string,s:Assembly){
  const link=s.included;
  if(!link)return;
  const ceiling=s.kind==='ceiling',whole=ceiling||s.kind==='partition';
  const assignment=c?.assignments.find(a=>a.target.owner===levelId&&a.target.kind===(ceiling?'ceiling':'wall')&&a.target.id===(ceiling?s.roomId:s.wallId));
  const legacy=b.materials?.find(m=>m.type==='setWallLayers'&&m.wallId===s.wallId);
  let skins:{thickness:number|null;role:string|null}[];
  if(link.source==='wallLayers'){
    check(!assignment&&legacy?.type==='setWallLayers');skins=legacy.layers;
  }else{
    check(c&&assignment&&assignment.typeId===link.typeId);
    check(!ceiling||assignment.reference==='suspended');
    const type=c.types.find(t=>t.id===link.typeId);check(type);
    skins=assignment.override??type.skins;
  }
  check(link.count<=skins.length&&(!whole||link.count===skins.length));
  const reverse=!ceiling&&wallsOf(b).find(w=>w.id===s.wallId)?.roomIds[1]===s.roomId;
  const layers=(reverse?[...skins].reverse():skins).slice(0,link.count);
  check(whole||layers.every(t=>t.role==='finish'));
  check(layers.every(t=>t.thickness!==null)&&layers.reduce((n,t)=>n+t.thickness!,0)===s.depth);
  if(!whole){
    const opposite=b.assemblies?.find(a=>a.wallId===s.wallId&&a.roomId!==s.roomId&&a.included);
    check(link.count+(opposite?.included?.count??0)<skins.length);
  }
}
export function finishedWalls(b:Building,walls:Wall[]){
  if(!Array.isArray(b.assemblies))return walls;
  for(const s of b.assemblies){
    if(s.included||!s.wallId||s.kind==='partition'||s.phase==='remove')continue;
    const w=walls.find(w=>w.id===s.wallId);
    if(w)w.lining={...w.lining,[s.roomId]:s.depth};
  }
  return walls;
}
export function faceArea(faces:ClearFace[]){
  let sum=0;
  for(const [i,f] of faces.entries()){
    const n=faces[(i+1)%faces.length];
    sum+=f.a.x*f.b.y-f.b.x*f.a.y+f.b.x*n.a.y-n.a.x*f.b.y;
    if(f.curve)sum+=f.curve.radius**2*(f.curve.sweep-Math.sin(f.curve.sweep));
  }
  return Math.abs(sum)/2e6;
}
export function roomHeight(f:Building,c:Construction|undefined,levelId:string,id:string){
  const lining=f.assemblies?.find(s=>s.kind==='ceiling'&&s.roomId===id&&s.phase!=='remove');
  return lining?f.wallHeight-lining.depth:clearHeight(c,levelId,id,f.wallHeight);
}
export type Rect={x:number;y:number;w:number;h:number};
export type Plane={width:number;height:number;holes:Rect[];point:(u:number,v:number,depth:number)=>Point&{z:number};curve:boolean};
// Decompose the exterior of an orthogonal contour into disjoint local cutouts.
// Include the short returns between neighbouring faces of unequal thickness.
function ceilingPlane(b:Building,s:Assembly,faces:ClearFace[],masks:Point[][]):Plane{
  check(faces.every(f=>!f.curve)&&s.depth<b.wallHeight);
  const points=faces.flatMap(f=>[f.a,f.b]);
  const xs=points.map(p=>p.x),ys=[...new Set(points.map(p=>p.y))].sort((a,b)=>a-b);
  const x=Math.min(...xs),y=ys[0],width=Math.max(...xs)-x,height=ys.at(-1)!-y;
  const holes:Rect[]=[];
  for(let i=1;i<ys.length;i++){
    const bottom=ys[i-1],top=ys[i],mid=(bottom+top)/2;
    const crossings=points.flatMap((p,j)=>{
      const q=points[(j+1)%points.length];
      check(p.x===q.x||p.y===q.y);
      return (p.y>mid)!==(q.y>mid)?[p.x-x]:[];
    }).sort((a,b)=>a-b);
    check(crossings.length%2===0);
    const cuts=[0,...crossings,width];
    for(let k=0;k<cuts.length;k+=2){
      const w=cuts[k+1]-cuts[k];
      if(!w)continue;
      const prev=holes.find(r=>r.x===cuts[k]&&r.w===w&&r.y+r.h===bottom-y);
      if(prev)prev.h+=top-bottom;
      else holes.push({x:cuts[k],y:bottom-y,w,h:top-bottom});
    }
  }
  check(Math.abs(width*height-holes.reduce((n,r)=>n+r.w*r.h,0)-faceArea(faces)*1e6)<.01);
  for(const a of b.accesses??[])if(a.fromRoom===s.roomId){
    const r={x:a.x-x,y:a.y-y,w:a.width,h:a.depth};
    check(r.x>=0&&r.y>=0&&r.x+r.w<=width&&r.y+r.h<=height);
    check(!holes.some(q=>r.x<q.x+q.w&&q.x<r.x+r.w&&r.y<q.y+q.h&&q.y<r.y+r.h));
    holes.push(r);
  }
  // Share the stair footprint with the structural ceiling, coalescing
  // adjacent treads. Oblique cuts need a polygon panel solver.
  for(const poly of masks){
    const xs=poly.map(p=>Math.round((p.x-x)*1000)/1000),ys=poly.map(p=>Math.round((p.y-y)*1000)/1000);
    const left=Math.max(0,Math.min(...xs)),top=Math.max(0,Math.min(...ys));
    const rect={x:left,y:top,w:Math.min(width,Math.max(...xs))-left,h:Math.min(height,Math.max(...ys))-top};
    if(rect.w<=0||rect.h<=0)continue;
    const free=subtract(rect,holes);
    if(!free.length)continue;
    if(new Set(xs).size>2||new Set(ys).size>2)throw Error('unsupported-ceiling-stair-cut');
    for(const part of free){
      const merge=holes.find(r=>r.x===part.x&&r.w===part.w&&(r.y+r.h===part.y||part.y+part.h===r.y)||
        r.y===part.y&&r.h===part.h&&(r.x+r.w===part.x||part.x+part.w===r.x));
      if(!merge)holes.push(part);
      else if(merge.x===part.x){merge.y=Math.min(merge.y,part.y);merge.h+=part.h;}
      else {merge.x=Math.min(merge.x,part.x);merge.w+=part.w;}
    }
    check(holes.length<=64);
  }
  check(holes.reduce((n,r)=>n+r.w*r.h,0)<width*height);
  return {width,height,holes,curve:false,point:(u,v,d)=>({x:x+u,y:y+v,z:b.wallHeight-d})};
}
export function stairCuts(plans:StairPlan[],levelId:string){
  return plans.filter(f=>f.from.id===levelId&&f.from.zone!==f.to.zone).flatMap(f=>f.treads.map(t=>t.outline));
}
export function originalFloor(b:Building):Building{
  return {...b,assemblies:b.assemblies?.filter(a=>a.phase!=='planned').map(a=>({...a,phase:'existing'}))};
}
export function hostPlane(b:Building,s:Assembly,walls=wallsOf(b),masks:Point[][]=[]):Plane{
  const room=b.rooms.find(r=>r.id===s.roomId);check(room);
  const faces=clearRoomFaces(b,s.roomId,walls,false);
  check(faces.length>=3&&faceArea(faces)>0);
  // Reject reversed edges when opposing finishes consume a room or a narrow return.
  for(const [i,f] of faces.entries()){
    if(f.curve)continue;
    const next=faces[(i+1)%faces.length];
    const delta=(p:Point,q:Point)=>Math.hypot(p.x-q.x,p.y-q.y);
    check(f.length>.01);
    if(Math.abs(f.normal.x*next.normal.y-f.normal.y*next.normal.x)>.01)check(delta(f.b,next.a)<.01);
  }
  if(s.kind==='ceiling')return ceilingPlane(b,s,faces,masks);
  const wall=walls.find(w=>w.id===s.wallId),face=faces.find(f=>f.wallId===s.wallId);check(wall&&face);
  const partition=s.kind==='partition';
  if(partition)check(wall.roomIds.length===2&&!wall.curve&&wall.thickness===s.depth);
  const depth=partition||s.included?s.depth:wall.lining?.[s.roomId]??0;
  const {a,b:end,curve,length:width,normal}=face;
  const dot=(u:Point,v:Point)=>u.x*v.x+u.y*v.y;
  const axis={x:(wall.b.x-wall.a.x)/wall.length,y:(wall.b.y-wall.a.y)/wall.length};
  const forward=dot(axis,{x:end.x-a.x,y:end.y-a.y})>0;
  const start=forward?a:end;
  const offset=curve?Math.acos(Math.max(-1,Math.min(1,dot({x:start.x-curve.center.x,y:start.y-curve.center.y},
    {x:wall.a.x-curve.center.x,y:wall.a.y-curve.center.y})/(curve.radius*wall.curve!.radius))))*wall.curve!.radius:
    dot(axis,{x:start.x-wall.a.x,y:start.y-wall.a.y});
  const scale=curve?curve.radius/wall.curve!.radius:1;
  check(!curve||curve.radius>0);
  const holes=b.openings.filter(o=>o.wallId===wall.id).flatMap(o=>{
    const x=Math.max(0,(o.offset-offset)*scale),right=Math.min(width,(o.offset+o.width-offset)*scale);
    return right>x?[{x,y:o.sill,w:right-x,h:o.height}]:[];
  });
  const point=(u:number,v:number,d:number)=>{
    if(curve){
      const angle=curve.start+curve.sweep*(forward?u/width:1-u/width),radius=curve.radius+depth-d;
      return {x:curve.center.x+radius*Math.cos(angle),y:curve.center.y+radius*Math.sin(angle),z:v};
    }
    return {x:start.x+u*axis.x+(d-depth)*normal.x,y:start.y+u*axis.y+(d-depth)*normal.y,z:v};
  };
  return {width,height:b.wallHeight,holes,point,curve:!!curve};
}
export function validateAssemblies(b:Building,walls:Wall[],masks:Point[][]=[]){
  if(b.assemblies===undefined)return;
  check(Array.isArray(b.assemblies)&&b.assemblies.length<=128);
  let budget=0;
  const ids=new Set<string>(),hosts=new Set<string>();
  for(const s of b.assemblies){
    validateSpec(s);
    check(!ids.has(s.id));ids.add(s.id);
    for(const state of ['planned','remove']){
      if(s.phase!=='existing'&&s.phase!==state)continue;
      const key=JSON.stringify([s.kind==='partition'?null:s.roomId,s.wallId??null,state]);
      check(!hosts.has(key));hosts.add(key);
    }
    const p=s.phase==='remove'?hostPlane(originalFloor(b),s,undefined,masks):hostPlane(b,s,walls,masks);
    check(p.width>=50&&p.height>=50&&p.width<=30000&&p.height<=30000);
    check(s.kind!=='bonded'||s.boardLength>=p.height);
    budget+=layout(s,p).parts.length;check(budget<=40000);
    if(s.phase==='existing')layout(s,hostPlane(originalFloor(b),s,undefined,masks));
    if(s.kind==='partition')check(!b.assemblies.some(o=>o!==s&&o.wallId===s.wallId&&
      (o.phase==='existing'||s.phase==='existing'||o.phase===s.phase)));
  }
}
