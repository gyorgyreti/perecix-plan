import {roomLabelPoint,wallsOf,openingLeaves,netRoomDimensions,pointAlong,type Building,type Point} from './building.ts';
import {sliderPose} from './catalog.ts';
import {liningObstacles,wallPieces,leafObstacle,objectObstacles,penetrationDepth,type Obstacle} from './scene-geometry.ts';
import type {PlacedObject} from './placed-objects.ts';

export type Finding=Point & {kind:'object'|'wall'|'travel'|'approach'|'width'|'route';ids:string[];mm:number};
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
  const routes:{id:string;a:Point;b:Point}[]=[];
  const obstacles:{id:string;shape:Obstacle}[]=[];
  for(const item of items)for(const p of item.parts){
    if(p.low<1700&&p.high>100)obstacles.push({id:item.item.id,shape:p.shape});
  }
  for(const w of walls){
    const pieces=wallPieces(floor,w);
    const solids=pieces.map(p=>({...p,shape:leafObstacle(p.a,p.b,w.thickness)}));
    for(const piece of solids)if(piece.low<1700&&piece.high>100)obstacles.push({id:w.id,shape:piece.shape});
    const lining=liningObstacles(floor,pieces,1700);
    for(const shape of lining)obstacles.push({id:w.id,shape});
    for(const a of items){
      const piece=solids.find(p=>hit(a,p.shape,p.low,p.high));
      const contact=piece?.shape??lining.find(shape=>hit(a,shape,100,1700));
      if(contact)mark('wall',[a.item.id,w.id],contact);
    }
    for(const door of floor.openings.filter(o=>o.wallId===w.id&&o.kind!=='window')){
      const op=door.operation,trim=op&&'frameWidth' in op&&op.type!=='wood-slider'?op.frameWidth:0;
      const width=(door.width-2*trim)/(op?.type==='sliding'?2:1);
      const start=door.offset+trim+(op?.type==='sliding'&&op.slideSide==='left'?width:0);
      for(const room of floor.rooms.filter(r=>w.roomIds.includes(r.id))){
        routes.push({id:door.id,a:pointAlong(w,start+width/2),b:roomLabelPoint(room)});
      }
      const approach=leafObstacle(pointAlong(w,start),pointAlong(w,start+width),w.thickness+2*clearance);
      if(width<clearance)mark('width',[door.id],approach,width);
      const travel:Obstacle[]=[];
      if(op?.type==='wood-slider'){
        const closed=sliderPose(w,door,0,floor),open=sliderPose(w,door,1,floor);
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
  // Measure straight approaches only. A detour may still be possible.
  for(const {a,b,id} of routes){
    const r=clearance/2;
    let worst=0,blocker='',point=a;
    const steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/50));
    for(const {id:other,shape} of obstacles){
      if(shape.minX>Math.max(a.x,b.x)+r||shape.maxX<Math.min(a.x,b.x)-r||
         shape.minY>Math.max(a.y,b.y)+r||shape.maxY<Math.min(a.y,b.y)-r)continue;
      const full={...shape,clearanceScale:1};
      for(let j=0;j<=steps;j++){
        const p={x:a.x+(b.x-a.x)*j/steps,y:a.y+(b.y-a.y)*j/steps};
        const overlap=penetrationDepth(p,r,full);
        if(overlap>worst){worst=overlap;blocker=other;point=p;}
        if(worst>=r)break;
      }
      if(worst>=r)break;
    }
    if(worst>.001)findings.push({...point,ids:[id,blocker],kind:'route',mm:Math.max(0,Math.round(clearance-2*worst))});
  }
  return {findings,rooms:floor.rooms.map(r=>({id:r.id,clear:netRoomDimensions(r,floor.wallThickness,walls)}))};
}
