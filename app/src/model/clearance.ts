import {wallsOf,openingLeaves,netRoomDimensions,pointAlong,type Building,type Point} from './building.ts';
import {sliderPose} from './catalog.ts';
import {wallPieces,leafObstacle,objectObstacles,penetrationDepth,type Obstacle} from './scene-geometry.ts';
import type {PlacedObject} from './placed-objects.ts';

export type Finding=Point & {kind:'object'|'wall'|'travel'|'approach'|'width';ids:string[];mm:number};
const corners=(b:Obstacle)=>b.polygon??[
  {x:b.minX,y:b.minY},{x:b.maxX,y:b.minY},{x:b.maxX,y:b.maxY},{x:b.minX,y:b.maxY}
];
function intersects(a:Obstacle,b:Obstacle){
  if(a.minX>=b.maxX||b.minX>=a.maxX||a.minY>=b.maxY||b.minY>=a.maxY)return false;
  const left=corners(a),right=corners(b);
  // Strict overlap. Shared faces and adjacent stacked parts are allowed.
  const inside=(p:Point,o:Obstacle)=>penetrationDepth(p,1,o)>(o.clearanceScale??1)+.001;
  if(left.some(p=>inside(p,b))||right.some(p=>inside(p,a)))return true;
  const cross=(p:Point,q:Point,r:Point)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  return left.some((p,i)=>{
    const q=left[(i+1)%left.length];
    if(inside({x:(p.x+q.x)/2,y:(p.y+q.y)/2},b))return true;
    return right.some((r,j)=>{
      const s=right[(j+1)%right.length];
      return cross(p,q,r)*cross(p,q,s)<0&&cross(r,s,p)*cross(r,s,q)<0;
    });
  })||inside({x:(a.minX+a.maxX)/2,y:(a.minY+a.maxY)/2},a)&&
    inside({x:(a.minX+a.maxX)/2,y:(a.minY+a.maxY)/2},b);
}

export function inspectFloor(floor:Building,objects:PlacedObject[],clearance=800){
  const walls=wallsOf(floor),findings:Finding[]=[];
  const items=objects.map(({item,parts,position})=>({item,parts:parts.flatMap(p=>{
    const low=position.z+p.z,high=low+p.h;
    return objectObstacles([p],{...position,z:1000-p.z},item.rotation,Infinity).map(shape=>({low,high,shape}));
  })}));
  const hit=(item:typeof items[number],shape:Obstacle,low:number,high:number)=>
    item.parts.some(p=>p.low<high&&p.high>low&&intersects(shape,p.shape));
  const mark=(kind:Finding['kind'],ids:string[],o:Obstacle,mm=0)=>
    findings.push({kind,ids,mm,x:(o.minX+o.maxX)/2,y:(o.minY+o.maxY)/2});
  for(const [i,a] of items.entries())for(const b of items.slice(i+1)){
    if(['chair/table','basin/bath-vanity','sink/worktop'].includes([a.item.type,b.item.type].sort().join('/')))continue;
    const part=a.parts.find(p=>hit(b,p.shape,p.low,p.high));
    if(part)mark('object',[a.item.id,b.item.id],part.shape);
  }
  for(const w of walls){
    const solids=wallPieces(floor,w).map(p=>({...p,shape:leafObstacle(p.a,p.b,w.thickness)}));
    for(const a of items){
      const piece=solids.find(p=>hit(a,p.shape,p.low,p.high));
      if(piece)mark('wall',[a.item.id,w.id],piece.shape);
    }
    for(const door of floor.openings.filter(o=>o.wallId===w.id&&o.kind!=='window')){
      const op=door.operation,trim=op&&'frameWidth' in op&&op.type!=='wood-slider'?op.frameWidth:0;
      const width=(door.width-2*trim)/(op?.type==='sliding'?2:1);
      const start=door.offset+trim+(op?.type==='sliding'&&op.slideSide==='left'?width:0);
      const approach=leafObstacle(pointAlong(w,start),pointAlong(w,start+width),w.thickness+2*clearance);
      if(width<clearance)mark('width',[door.id],approach,width);
      const travel:Obstacle[]=[];
      if(op?.type==='wood-slider'){
        const closed=sliderPose(w,door,0),open=sliderPose(w,door,1);
        travel.push(open.direction>0?leafObstacle(closed.a,open.b,op.frameDepth):leafObstacle(open.a,closed.b,op.frameDepth));
      }
      for(const {hinge,latch,tip} of openingLeaves(floor,w,door)){
        for(let i=0;i<=36;i++){
          const t=i*Math.PI/72,c=Math.cos(t),s=Math.sin(t);
          travel.push(leafObstacle(hinge,{x:hinge.x+c*(latch.x-hinge.x)+s*(tip.x-hinge.x),y:hinge.y+c*(latch.y-hinge.y)+s*(tip.y-hinge.y)},40));
        }
      }
      for(const a of items){
        const panel=travel.find(p=>hit(a,p,0,door.height));
        if(panel)mark('travel',[a.item.id,door.id],panel);
        else if(hit(a,approach,0,door.height))mark('approach',[a.item.id,door.id],approach);
      }
    }
  }
  return {findings,rooms:floor.rooms.map(r=>({id:r.id,clear:netRoomDimensions(r,floor.wallThickness,walls)}))};
}
