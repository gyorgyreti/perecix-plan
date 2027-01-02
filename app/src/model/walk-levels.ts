import {roomHeight} from './assembly/host.ts';
import {liftPlans,liftCuts} from './lift.ts';
import type {StairPlan as Flight} from './staircase.ts';
import {inside,levels,onFloor} from './platform.ts';
import {clearance,type Roof} from './site.ts';
import {terrainFaces,terrainHeight,type Terrain} from './terrain.ts';
import {annexLadderGeometry,externalStairPlans,outerBoundsOf,pointAlong,wallsOf,inwardNormal,openingLeaves,type Building,type Point,type Wall,type Opening,type AtticAccess,type Outbuilding} from './building.ts';
export type WalkPoint=Point&{z:number}; // millimetres, floor/foot elevation
export type StairPlan=ReturnType<typeof externalStairPlans>[number];
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export const center=(p:Point[])=>({x:p.reduce((n,q)=>n+q.x,0)/p.length,y:p.reduce((n,q)=>n+q.y,0)/p.length});
function stairTop(stair:StairPlan,terrain?:Terrain){
  const z=terrain&&terrainHeight(terrainFaces(terrain),stair.direction[0]);
  return z!==undefined&&z>stair.elevation?z:0;
}
export function stairPath(stair:StairPlan,terrain?:Terrain):WalkPoint[]{
  const z=stairTop(stair,terrain);
  const [top,bottom]=stair.direction;
  const length=distance(top,bottom)||1;
  return [{x:top.x+(top.x-bottom.x)*350/length,y:top.y+(top.y-bottom.y)*350/length,z},{...top,z},{...bottom,z:stair.elevation},{...center(stair.landing),z:stair.elevation}];
}
export function stairTreads(stair:StairPlan,terrain?:Terrain){
  const top=stairTop(stair,terrain);
  const [a,b,c,d]=stair.flight,n=9;
  const lerp=(p:Point,q:Point,t:number)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
  return Array.from({length:n},(_,i)=>({outline:[lerp(a,b,i/n),lerp(a,b,(i+1)/n),lerp(d,c,(i+1)/n),lerp(d,c,i/n)],z:stair.elevation+(top-stair.elevation)*(i+1)/n}));
}
export function atticPath(access:AtticAccess,elevation:number):WalkPoint[]{
  const p={x:access.x+access.width/2,y:access.y+access.depth/2};
  return [{...p,z:0},{...p,z:elevation},{x:p.x,y:access.hingeSide==='south'?access.y+access.depth+400:access.y-400,z:elevation}];
}
export function walkPointAlong(path:WalkPoint[],progress:number):WalkPoint{
  const lengths=path.slice(1).map((b,i)=>Math.hypot(b.x-path[i].x,b.y-path[i].y,b.z-path[i].z));
  let at=Math.max(0,Math.min(1,progress))*lengths.reduce((a,b)=>a+b,0);
  for(let i=0;i<lengths.length;i++){
    const len=lengths[i];if(at<=len||i===lengths.length-1){const a=path[i],b=path[i+1],t=len?Math.min(1,at/len):1;return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};}at-=len;
  }
  return path[0];
}
export function containsPoint(outline:Point[],p:Point,padding=0){
  return p.x>=Math.min(...outline.map(q=>q.x))+padding&&p.x<=Math.max(...outline.map(q=>q.x))-padding&&p.y>=Math.min(...outline.map(q=>q.y))+padding&&p.y<=Math.max(...outline.map(q=>q.y))-padding;
}
export function walkStartPoints(building:Building){
  return [{id:'entry',name:'entry'},
    ...(building.lifts??[]).map(l=>({id:'lift:'+l.id,name:'lift'})),
    ...(building.indoorPools??[]).map(l=>({id:'pool:'+l.id,name:'indoor'})),
    ...(building.terrain?.pools??[]).map(l=>({id:'pool:'+l.id,name:'pool'})),
    ...building.openings.filter(o=>o.operation?.type==='wood-slider').map(o=>({id:'slider:'+o.id,name:'slider'})),
    ...(building.staircases??[]).map(s=>({id:'flight:'+s.id,name:'flight'})),...externalStairPlans(building,'ground').map(s=>({id:'stair:'+s.id,name:'stair'})),...(building.accesses??[]).map(a=>({id:'access:'+a.id,name:'attic'})),...(building.outbuildings??[]).filter(o=>o.attic).map(o=>({id:'annex-attic:'+o.id,name:'annex-attic'})),...(building.outbuildings??[]).filter(o=>o.floor.openings.some(d=>d.kind==='door')).map(o=>({id:'garage:'+o.id,name:'garage'}))];
}
// Start on a raised landing when one is present, facing the active leaf.
export function entranceStart(building:Building,wall:Wall,door:Opening,grade?:(point:Point)=>number|undefined){
  const n=inwardNormal(building,wall),mid=pointAlong(wall,door.offset+door.width/2);
  const leaf=openingLeaves(building,wall,door,80).find(l=>!l.passive);
  const leafMid=leaf?{x:(leaf.hinge.x+leaf.latch.x)/2,y:(leaf.hinge.y+leaf.latch.y)/2}:mid;
  const normalOffset=(leafMid.x-mid.x)*n.x+(leafMid.y-mid.y)*n.y;
  const c={x:leafMid.x-normalOffset*n.x,y:leafMid.y-normalOffset*n.y};
  const at=(d:number)=>({x:c.x-n.x*(wall.thickness/2+d),y:c.y-n.y*(wall.thickness/2+d)});
  const start=(grade&&[750,950,550,1400].map(at).find(p=>Math.abs(grade(p)??Infinity)<=250))||at(1400);
  return {point:{...start,z:grade?.(start)??0},yaw:Math.atan2(-n.x,-n.y)};
}
export function garageStart(building:Building,id:string){
  const annex=building.outbuildings?.find(o=>o.id===id),door=annex?.floor.openings.find(o=>o.kind==='door');
  const wall=annex&&door&&wallsOf(annex.floor).find(w=>w.id===door.wallId);
  if(!annex||!door||!wall)return undefined;
  const active=openingLeaves(annex.floor,wall,door,80).find(l=>!l.passive);
  const c=active?{x:(active.hinge.x+active.latch.x)/2,y:(active.hinge.y+active.latch.y)/2}:pointAlong(wall,door.offset+door.width/2),n=inwardNormal(annex.floor,wall);
  return {point:{x:c.x-n.x*(wall.thickness/2+1400),y:c.y-n.y*(wall.thickness/2+1400),z:0},yaw:Math.atan2(-n.x,-n.y)};
}
export function floorContains(building:Building,p:Point,padding=0){
  const b=outerBoundsOf(building);
  return p.x>=b.x+padding&&p.x<=b.x+b.width-padding&&p.y>=b.y+padding&&p.y<=b.y+b.height-padding;
}

// The rectangular bounds alone include voids at setbacks and beside a bay.
// A projecting room is not attic floor beyond the last matching roof plane.
export function atticAllows(floor:Building,roofs:Roof[],point:Point,z:number,height:1000|1700){
  if(!floorContains(floor,point,height===1700?220:140)||!onFloor(floor,point))return false;
  if(roofs.length&&!Number.isFinite(clearance(roofs,point,z)))return false;
  return clearance(roofs,point,z,height===1700?160:95)>=height;
}

// True visual character height; first-person eyes are slightly below the crown.
export const walkerEye=(height:1000|1700)=>height*.94/1000;
export function followCameraOffset(yaw:number,pitch:number,height:1000|1700){
  const scale=height/1700,back=3.0*scale,side=.45*scale;
  return {x:Math.sin(yaw)*back+Math.cos(yaw)*side,y:(.4-Math.sin(pitch)*.52)*scale,z:Math.cos(yaw)*back-Math.sin(yaw)*side};
}

export function annexAtticPath(annex:Outbuilding):WalkPoint[]{
  const g=annexLadderGeometry(annex);
  return [g.foot,g.top,{...g.top,y:g.top.y-235}];
}

// Distance-driven gait: no visual stepping when movement is blocked.
export function walkGait(phase:number,blend:number,distanceMeters:number,dt:number,height:1000|1700){
  const scale=height/1700,stride=1.15*scale,moving=distanceMeters>.0001;
  const target=moving?Math.min(1,distanceMeters/Math.max(.001,dt*1.5)):0;
  const nextBlend=blend+(target-blend)*(1-Math.exp(-dt*13));
  const nextPhase=moving?(phase+distanceMeters/stride*Math.PI*2)%(Math.PI*2):phase;
  const swing=Math.sin(nextPhase)*nextBlend;
  return {phase:nextPhase,blend:nextBlend,leg:.44*swing,arm:-.36*swing};
}

export function ceilingZones(b:Building,flights:Flight[]){
  const shafts=liftPlans(b);

  return levels(b).flatMap(l=>l.floor.rooms.flatMap(room=>{
    const h=roomHeight(l.floor,b.construction,l.id,room.id);
    if(h===l.floor.wallHeight)return [];
    const cuts=flights.filter(f=>f.from.id===l.id&&f.from.zone!==f.to.zone).flatMap(f=>f.treads.map(t=>t.outline));
    cuts.push(...liftCuts(shafts,l.id,true));
    const hatches=(b.accesses??[]).filter(a=>a.fromRoom===room.id);
    return [{zone:l.elevation===0?'ground':l.id,floor:{...l.floor,rooms:[room]},z:l.elevation+h,top:l.elevation+l.floor.wallHeight,cuts,hatches}];
  }));
}
export function ceilingLimit(zones:ReturnType<typeof ceilingZones>,zone:string,p:Point,radius=0,foot=-Infinity){
  let limit=Infinity;
  for(const area of zones){
    if(area.zone!==zone||foot>=area.top)continue;
    const samples=radius?[p,{x:p.x-radius,y:p.y},{x:p.x+radius,y:p.y},{x:p.x,y:p.y-radius},{x:p.x,y:p.y+radius}]:[p];
    if(samples.some(q=>onFloor(area.floor,q)&&!area.cuts.some(poly=>inside(poly,q))&&
      !area.hatches.some(a=>q.x>=a.x&&q.x<=a.x+a.width&&q.y>=a.y&&q.y<=a.y+a.depth)))limit=Math.min(limit,area.z);
  }
  return limit;
}
