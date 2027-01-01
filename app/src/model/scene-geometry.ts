import type {ShapePart} from './object-catalog/geometry.mjs';
import {pointAlong,wallPolyline,type Building,type Opening,type Point,type Wall} from './building.ts';
export type WallPiece={wall:Wall;a:Point;b:Point;low:number;high:number};
export type Obstacle={minX:number;maxX:number;minY:number;maxY:number;polygon?:Point[];clearanceScale?:number};
export function wallPieces(building:Building,wall:Wall):WallPiece[]{
  const openings=building.openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.offset-b.offset);
  const pieces:WallPiece[]=[];
  const add=(start:number,end:number,low:number,high:number)=>{
    if(end>start&&high>low){const points=wallPolyline(wall,start,end);for(let i=0;i<points.length-1;i++)pieces.push({wall,a:points[i],b:points[i+1],low,high});}
  };
  let at=0;
  for(const o of openings){
    add(at,o.offset,0,building.wallHeight);
    add(o.offset,o.offset+o.width,0,o.sill);
    add(o.offset,o.offset+o.width,o.sill+o.height,building.wallHeight);
    at=o.offset+o.width;
  }
  add(at,wall.length,0,building.wallHeight);
  return pieces;
}
export function segmentObstacle(a:Point,b:Point,thickness:number):Obstacle{
  const t=thickness/2,diagonal=a.x!==b.x&&a.y!==b.y;
  return {minX:Math.min(a.x,b.x)-(a.x===b.x||diagonal?t:0),maxX:Math.max(a.x,b.x)+(a.x===b.x||diagonal?t:0),
    minY:Math.min(a.y,b.y)-(a.y===b.y||diagonal?t:0),maxY:Math.max(a.y,b.y)+(a.y===b.y||diagonal?t:0)};
}
export function doorObstacle(wall:Wall,opening:Opening):Obstacle{
  return segmentObstacle(pointAlong(wall,opening.offset),pointAlong(wall,opening.offset+opening.width),wall.thickness);
}
// Use individual floor-level solid contours, rather than a single bounding box
// for a curved or L-shaped object. Angled and oval parts retain their geometry.
export function objectObstacles(parts:ShapePart[],position:Point&{z:number},rotation:number,walkerHeight:number):Obstacle[]{
  const t=rotation*Math.PI/180,c=Math.cos(t),s=Math.sin(t),axisAligned=Math.abs(Math.sin(t*2))<.000001;
  const world=(x:number,y:number)=>({x:position.x+x*c-y*s,y:position.y+x*s+y*c});
  return parts.filter(p=>position.z+p.z<walkerHeight&&position.z+p.z+p.h>100&&p.opacity>.05).map(p=>{
    const polygon=p.oval?Array.from({length:48},(_,i)=>{const a=i*Math.PI/24;return world(p.x+p.w/2+p.w*Math.cos(a)/2,p.y+p.d/2+p.d*Math.sin(a)/2);}):[world(p.x,p.y),world(p.x+p.w,p.y),world(p.x+p.w,p.y+p.d),world(p.x,p.y+p.d)];
    const bounds={minX:Math.min(...polygon.map(q=>q.x)),maxX:Math.max(...polygon.map(q=>q.x)),minY:Math.min(...polygon.map(q=>q.y)),maxY:Math.max(...polygon.map(q=>q.y))};
    return {...bounds,...(!axisAligned||p.oval?{polygon}:{}),clearanceScale:.75};
  });
}
export function circleHits(p:Point,r:number,o:Obstacle):boolean{
  const radius=r*(o.clearanceScale??1),x=Math.max(o.minX,Math.min(p.x,o.maxX)),y=Math.max(o.minY,Math.min(p.y,o.maxY));
  if(Math.hypot(p.x-x,p.y-y)>=radius)return false;
  const poly=o.polygon;if(!poly)return true;
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[j],b=poly[i],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
    if(len){const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len));if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<radius)return true;}
  }return inside;
}
export function walkStep(p:Point,delta:Point,r:number,obstacles:Obstacle[]):Point{
  const free=(q:Point)=>!obstacles.some(o=>circleHits(q,r,o));
  // Small substeps prevent crossing even an unusually thin partition in one frame.
  const steps=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y)/40));
  let out={...p};
  for(let i=0;i<steps;i++){
    const x={x:out.x+delta.x/steps,y:out.y};if(free(x))out=x;
    const y={x:out.x,y:out.y+delta.y/steps};if(free(y))out=y;
  }
  return out;
}

// Movement and looking are independent; holding a key integrates in seconds.
export function walkControls(keys:ReadonlySet<string>,yaw:number,pitch:number,dt:number){
  const axis=(positive:string,negative:string)=>Number(keys.has(positive))-Number(keys.has(negative));
  return {yaw:yaw+axis('arrowleft','arrowright')*1.6*dt,
    pitch:Math.max(-1.45,Math.min(1.45,pitch+axis('arrowup','arrowdown')*1.6*dt)),
    forward:axis('w','s'),strafe:axis('d','a')};
}

// Millimetres per second. Fixed-step collision handling is shared by both speeds.
export const walkSpeed=(keys:ReadonlySet<string>)=>keys.has('shift')?3000:1500;

// Door/window reach is shorter than ceiling hatches (which also need to work for a 1 m avatar).
export const canReachOpening=(distanceMeters:number,kind:'door'|'window'|'ladder')=>distanceMeters<=(kind==='ladder'?3.5:1.75);
