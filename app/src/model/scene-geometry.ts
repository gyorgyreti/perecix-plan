import {pointAlong,wallPolyline,type Building,type Opening,type Point,type Wall} from './building.ts';
export type WallPiece={wall:Wall;start:number;end:number;a:Point;b:Point;low:number;high:number};
export type Obstacle={minX:number;maxX:number;minY:number;maxY:number};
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
export function doorObstacle(wall:Wall,opening:Opening):Obstacle{
  return segmentObstacle(pointAlong(wall,opening.offset),pointAlong(wall,opening.offset+opening.width),wall.thickness);
}
export function circleHits(p:Point,r:number,o:Obstacle):boolean{
  const x=Math.max(o.minX,Math.min(p.x,o.maxX)),y=Math.max(o.minY,Math.min(p.y,o.maxY));
  return Math.hypot(p.x-x,p.y-y)<r;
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
