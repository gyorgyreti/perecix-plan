import {facePoint} from './materials/geometry.ts';
import type {ShapePart} from './object-catalog/geometry.mjs';
import {pointAlong,wallPolyline,type Building,type Opening,type Point,type Wall} from './building.ts';
export type WallPiece={wall:Wall;start:number;end:number;a:Point;b:Point;low:number;high:number};
export type Obstacle={minX:number;maxX:number;minY:number;maxY:number;polygon?:Point[];clearanceScale?:number};
export function wallPieces(building:Building,wall:Wall):WallPiece[]{
  const openings=building.openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.offset-b.offset);
  const pieces:WallPiece[]=[];
  const add=(start:number,end:number,low:number,high:number)=>{
    if(end>start&&high>low){const points=wallPolyline(wall,start,end);for(let i=0;i<points.length-1;i++)pieces.push({wall,start:start+(end-start)*i/(points.length-1),end:start+(end-start)*(i+1)/(points.length-1),a:points[i],b:points[i+1],low,high});}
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
// A partially open door occupies its rotated panel, not the whole swing sector.
export function leafObstacle(a:Point,b:Point,thickness:number):Obstacle{
  const length=Math.hypot(b.x-a.x,b.y-a.y);
  if(!length)return segmentObstacle(a,b,thickness);
  const x=(a.y-b.y)*thickness/(2*length),y=(b.x-a.x)*thickness/(2*length);
  const polygon=[{x:a.x+x,y:a.y+y},{x:b.x+x,y:b.y+y},{x:b.x-x,y:b.y-y},{x:a.x-x,y:a.y-y}];
  return {minX:Math.min(a.x,b.x)-Math.abs(x),maxX:Math.max(a.x,b.x)+Math.abs(x),
    minY:Math.min(a.y,b.y)-Math.abs(y),maxY:Math.max(a.y,b.y)+Math.abs(y),polygon};
}
export function doorObstacle(wall:Wall,opening:Opening):Obstacle{
  return segmentObstacle(pointAlong(wall,opening.offset),pointAlong(wall,opening.offset+opening.width),wall.thickness);
}
// Use individual floor-level solid contours, rather than a single bounding box
// for a curved or L-shaped object. Angled and oval parts retain their geometry.
export function objectObstacles(parts:ShapePart[],position:Point&{z:number},rotation:number,walkerHeight:number):Obstacle[]{
  const t=rotation*Math.PI/180,c=Math.cos(t),s=Math.sin(t),axisAligned=Math.abs(Math.sin(t*2))<.000001;
  const world=(x:number,y:number)=>({x:position.x+x*c-y*s,y:position.y+x*s+y*c});
  const outline=parts[0]?.outline;
  if(outline){
    const first=parts[0];
    if(position.z>=walkerHeight||position.z+first.h<=100)return [];
    const polygon=outline.map(([x,y])=>world(x,y));
    return [{polygon,minX:Math.min(...polygon.map(q=>q.x)),maxX:Math.max(...polygon.map(q=>q.x)),minY:Math.min(...polygon.map(q=>q.y)),maxY:Math.max(...polygon.map(q=>q.y)),clearanceScale:.75}];
  }
  return parts.filter(p=>position.z+p.z<walkerHeight&&position.z+p.z+p.h>100&&p.opacity>.05).map(p=>{
    const polygon=p.oval?Array.from({length:48},(_,i)=>{const a=i*Math.PI/24;return world(p.x+p.w/2+p.w*Math.cos(a)/2,p.y+p.d/2+p.d*Math.sin(a)/2);}):[world(p.x,p.y),world(p.x+p.w,p.y),world(p.x+p.w,p.y+p.d),world(p.x,p.y+p.d)];
    const bounds={minX:Math.min(...polygon.map(q=>q.x)),maxX:Math.max(...polygon.map(q=>q.x)),minY:Math.min(...polygon.map(q=>q.y)),maxY:Math.max(...polygon.map(q=>q.y))};
    return {...bounds,...(!axisAligned||p.oval?{polygon}:{}),clearanceScale:.75};
  });
}
export function penetrationDepth(p:Point,r:number,o:Obstacle):number{
  const radius=r*(o.clearanceScale??1),x=Math.max(o.minX,Math.min(p.x,o.maxX)),y=Math.max(o.minY,Math.min(p.y,o.maxY));
  const broad=Math.hypot(p.x-x,p.y-y);if(broad>=radius)return 0;
  const poly=o.polygon;
  if(!poly){const inside=p.x>=o.minX&&p.x<=o.maxX&&p.y>=o.minY&&p.y<=o.maxY;return inside?radius+Math.min(p.x-o.minX,o.maxX-p.x,p.y-o.minY,o.maxY-p.y):Math.max(0,radius-broad);}
  let inside=false,best=Infinity;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[j],b=poly[i],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
    if(len){const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len));best=Math.min(best,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));}
  }
  return inside?radius+best:Math.max(0,radius-best);
}
export function circleHits(p:Point,r:number,o:Obstacle):boolean{return penetrationDepth(p,r,o)>0;}
export function walkStep(p:Point,delta:Point,r:number,obstacles:Obstacle[]):Point{
  // When a camera is placed slightly inside a collider, allow motion only to
  // reduce existing penetration, never deeper into a solid or a new obstacle.
  const canStep=(old:Point,q:Point)=>{let existing=false,improving=false;
    for(const o of obstacles){const after=penetrationDepth(q,r,o);if(after===0)continue;const before=penetrationDepth(old,r,o);if(before===0||after>before+.001)return false;existing=true;if(after<before-.001)improving=true;}
    return !existing||improving;
  };
  const steps=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y)/40));
  let out={...p};
  for(let i=0;i<steps;i++){
    const x={x:out.x+delta.x/steps,y:out.y};if(canStep(out,x))out=x;
    const y={x:out.x,y:out.y+delta.y/steps};if(canStep(out,y))out=y;
  }
  return out;
}
// Find the nearest reachable clear landing, without crossing a barrier.
export function clearLanding(point:Point,r:number,obstacles:Obstacle[],allowed:(p:Point)=>boolean,maxDistance=500):Point{
  const free=(p:Point)=>allowed(p)&&!obstacles.some(o=>circleHits(p,r,o));
  if(free(point))return point;
  for(let d=25;d<=maxDistance;d+=25)for(let i=0;i<24;i++){
    const t=i*Math.PI/12,q={x:point.x+Math.cos(t)*d,y:point.y+Math.sin(t)*d};if(!free(q))continue;
    const moved=walkStep(point,{x:q.x-point.x,y:q.y-point.y},r,obstacles);
    if(Math.hypot(moved.x-q.x,moved.y-q.y)<1)return q;
  }
  return point;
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

export function liningObstacles(floor:Building,pieces:WallPiece[],height:number){
  return pieces.flatMap(p=>{
    if(!p.wall.lining||p.low>=height||p.high<=100)return [];
    return Object.entries(p.wall.lining).map(([id,depth])=>{
      const on=(d:number)=>facePoint(floor,p.wall,'room:'+id,d,-depth/2);
      return leafObstacle(on(p.start),on(p.end),depth);
    });
  });
}
