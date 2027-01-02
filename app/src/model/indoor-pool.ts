import {rectangleInside,wallsOf,type Building,type Point} from './building.ts';
import {fields,mm,validId} from './platform.ts';
import {poolBarrier,poolOutline,type Pool} from './pool.ts';
import {objectObstacles,type Obstacle} from './scene-geometry.ts';
import {placedObjects} from './placed-objects.ts';
import {stairPlans} from './staircase.ts';
import {liftPlans} from './lift.ts';

// The room's slab is the host. The rim follows it through elevation changes.
export type IndoorPool=Omit<Pool,'rim'>&{levelId:string;roomId:string};
export const baseThickness=80;
function requirePool(ok:unknown):asserts ok{if(!ok)throw Error('invalid-indoor-pool');}
function overlaps(a:Obstacle,b:Obstacle){
  return a.minX<b.maxX&&a.maxX>b.minX&&a.minY<b.maxY&&a.maxY>b.minY;
}
function bounds(points:Point[]){
  const x=points.map(p=>p.x),y=points.map(p=>p.y);
  return {minX:Math.min(...x),maxX:Math.max(...x),minY:Math.min(...y),maxY:Math.max(...y)};
}
function cell(b:Obstacle){
  return {x:b.minX,y:b.minY,width:b.maxX-b.minX,depth:b.maxY-b.minY};
}
export function indoorPlans(b:Building){
  if(b.indoorPools===undefined)return [];
  const items=b.indoorPools;
  requirePool(Array.isArray(items)&&items.length<=16);
  const levels=[{id:'ground',floor:b,elevation:0},...(b.levels??[]).filter(l=>!l.buildingId&&l.kind!=='attic')]
    .sort((a,b)=>a.elevation-b.elevation);
  const ids=new Set((b.terrain?.pools??[]).map(s=>s.id));
  const flights=stairPlans(b),lifts=liftPlans(b);
  return items.map((s,i)=>{
    fields(s,'id levelId roomId x y width length depth freeboard');
    requirePool(validId(s.id)&&!ids.has(s.id)&&mm(s.x)&&mm(s.y)&&mm(s.width,1500,50000)&&
      mm(s.length,1500,50000)&&mm(s.depth,800,6000)&&mm(s.freeboard,20,Math.min(400,s.depth-700)));
    ids.add(s.id);
    const index=levels.findIndex(l=>l.id===s.levelId),host=levels[index],lower=levels[index-1];
    const room=host?.floor.rooms.find(r=>r.id===s.roomId);
    requirePool(room);
    const pool={...s,rim:host.elevation},bottom=host.elevation-s.depth-baseThickness;
    const footprint=poolBarrier(pool);
    const apron={minX:footprint.minX-100,maxX:footprint.maxX+100,minY:footprint.minY-100,maxY:footprint.maxY+100};
    const ladder={minX:s.x-350,maxX:s.x+350,minY:footprint.maxY,maxY:footprint.maxY+750};
    const walls=wallsOf(host.floor);
    requirePool([apron,ladder].every(a=>rectangleInside(cell(a),room,walls)));
    const cutsBelow=lower&&bottom<lower.elevation+lower.floor.wallHeight;
    // Do not guess which walls to notch when a basin crosses a lower partition.
    if(lower){
      requirePool(bottom>lower.elevation);
      if(cutsBelow)requirePool(lower.floor.rooms.some(r=>rectangleInside(cell(footprint),r,wallsOf(lower.floor))));
    }
    const conflicts=(a:Obstacle)=>overlaps(apron,a)||overlaps(ladder,a);
    for(const q of items.slice(0,i)){
      const other=poolBarrier({...q,rim:0});
      if(q.levelId===s.levelId){
        requirePool(!conflicts({...other,minX:other.minX-100,maxX:other.maxX+100,minY:other.minY-100,maxY:other.maxY+100})&&
          !conflicts({minX:q.x-350,maxX:q.x+350,minY:other.maxY,maxY:other.maxY+750}));
      }else if(q.levelId===lower?.id||levels.findIndex(l=>l.id===q.levelId)===index+1){
        requirePool(!overlaps(footprint,other));
      }
    }
    if(host.id==='ground'||lower?.id==='ground'&&cutsBelow){
      requirePool(!(b.terrain?.pools??[]).some(p=>conflicts(poolBarrier(p))));
      requirePool(!(b.accesses??[]).some(a=>conflicts({minX:a.x,maxX:a.x+a.width,minY:a.y,maxY:a.y+a.depth})));
    }
    for(const l of [host,...(cutsBelow?[lower]:[])]){
      const hit=(a:Obstacle)=>l===host?conflicts(a):overlaps(footprint,a);
      requirePool(!lifts.some(p=>p.floors.some(f=>f.id===l.id)&&hit(bounds(p.outline))));
      requirePool(!flights.some(p=>[p.from.id,p.to.id].includes(l.id)&&p.treads.some(t=>hit(bounds(t.outline)))));
      requirePool(!(b.chimneys??[]).some(c=>c.topElevation>bottom&&hit({minX:c.x-c.width/2,maxX:c.x+c.width/2,minY:c.y-c.depth/2,maxY:c.y+c.depth/2})));
      for(const o of placedObjects(b,l.id)){
        const high=o.position.z+Math.max(...o.parts.map(p=>p.z+p.h));
        if(l!==host&&high<=bottom-l.elevation)continue;
        requirePool(!objectObstacles(o.parts,{...o.position,z:o.position.z+1000},o.item.rotation,Infinity).some(hit));
      }
    }
    return {pool,outline:poolOutline(pool),bottom,below:cutsBelow?lower.id:undefined,
      clearance:lower?bottom-lower.elevation:Infinity};
  });
}
export type IndoorPlan=ReturnType<typeof indoorPlans>[number];
export function poolCuts(plans:IndoorPlan[],level:string,ceiling:boolean){
  return plans.filter(p=>(ceiling?p.below:p.pool.levelId)===level).map(p=>p.outline);
}
