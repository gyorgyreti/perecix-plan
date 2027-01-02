import {indoorPlans,poolCuts,type IndoorPool} from './indoor-pool.ts';
import {finishedWalls,faceArea,stairCuts,validateAssemblies,type Assembly} from './assembly/host.ts';
import {clearRoomFaces} from './annotations.ts';
import {validateConstruction,type Construction} from './materials/composites.ts';
import {liftPlans,liftCuts,type Lift} from './lift.ts';
import {stairPlans,type Staircase} from './staircase.ts';
import {validateBalconies,type Balcony} from './platform.ts';
import {checkRoof,type Roof} from './site.ts';
import {validateFinish,type Finish,setMaterial,validateMaterials,type Treatment,type MaterialCommand} from './materials/model.ts';
import {validateTerrain,type Terrain} from './terrain.ts';
import {applyObjectCommand,normalizeObjects,type ObjectCommand,type ObjectInstance} from './placed-objects.ts';
import {validDocuments,type OpeningDocument} from './opening-documents.ts';
import {fitsOpening,type CatalogOperation} from './catalog.ts';
import {validateServices, type ServiceSystem} from './services.ts';
// Canonical plan geometry: integer millimetres, x right, y down, z up.
// Rectangular and simple orthogonal polygon rooms; shared edges are physical walls.
export type Room = { id: string; name: string; x: number; y: number; width: number; depth: number; outline?: Point[] };
export type OpeningOperation =
  | CatalogOperation
  | {type:'tilt-turn';hingeSide:'left'|'right';direction:'inward';view:'inside'}
  | {type:'double-casement';direction:'inward';view:'inside';handles:'both'}
  | {type:'asymmetric-double';passiveSide:'left'|'right';passiveWidth:number;passiveOpenable:boolean;passiveHandle:boolean;direction:'inward';view:'outside'};
export type Opening = {opensInto?:string; id: string; wallId: string; kind: 'door' | 'window' | 'passage'; offset: number; width: number; sill: number; height: number; documents?:OpeningDocument[]; operation?:OpeningOperation; framePosition?:'exterior-face'|'center' };
type WallSpec={wallId:string;thickness:number;category:'interior'|'exterior'|'party'};
export type Building = {indoorPools?:IndoorPool[];lifts?:Lift[];assemblies?:Assembly[];construction?:Construction;staircases?:Staircase[];balconies?:Balcony[];wallSpecs?:WallSpec[]; materials?:Treatment[]; terrain?:Terrain; schema: 1; roofs?:Roof[]; rooms: Room[]; openings: Opening[]; wallThickness: number; wallHeight: number; exteriorWallThickness?: number; levels?: Level[]; accesses?: AtticAccess[]; bays?: CurvedBay[]; services?:ServiceSystem[]; outbuildings?:Outbuilding[]; externalStairs?:ExternalStair[]; objects?:ObjectInstance[];chimneys?:Chimney[] };
// Compatibility projection for the original viewer and command vocabulary.
export type LevelKind='attic'|'basement'|'storey'|'garage';
export type Level = {buildingId?:string;id:string; name:string; kind:LevelKind; elevation:number; floor:Building; elevationEstimated?:boolean};
// Independent above-ground building footprint. Root house bounds are never expanded by it.
export type ExternalStair={id:string;levelId:string;doorId:string;wallId:string;offset:number;width:number;run:number;direction:'toward-start'|'toward-end';estimated:boolean};
export type Chimney={finish?:Finish;id:string;name:string;x:number;y:number;width:number;depth:number;baseLevelId:string;topElevation:number;dimensionsEstimated:boolean;material?:'masonry'|'metal'|'concrete';flueCount?:number;flueDiameter?:number;reference?:string;status?:'existing'|'new'|'removed'|'unknown';isExternal?:boolean;loadBearing?:boolean;thermalTransmittance?:number;fireRating?:string;technicalDocument?:string};
export type AnnexAttic={id:string;name:string;rise:number;doorId:string;doorWidth:number;doorHeight:number;ladderWidth:number;dimensionsEstimated:boolean};
export type Outbuilding={roofs?:Roof[];atticLevel?:Level;id:string;name:string;floor:Building;dimensionsEstimated:boolean;attic?:AnnexAttic};
export type AccessKind='folding-wood-ladder'|'folding-metal-ladder'|'telescopic-ladder'|'fixed-stair';
export type AtticAccess={id:string;fromRoom:string;levelId:string;kind:AccessKind;x:number;y:number;width:number;depth:number;dimensionsEstimated:boolean;hingeSide?:'north'|'south'};
export type Point = { x: number; y: number };
export type CurvedBay={id:string;wallId:string;offset:number;chord:number;rise:number;dimensionsEstimated:boolean};
export type Arc={center:Point;outward:Point;tangent:Point;radius:number;halfAngle:number};
export type Wall = {lining?:Record<string,number>;category?:WallSpec['category']; id: string; a: Point; b: Point; roomIds: string[]; length: number; thickness: number; curve?:Arc };
export type Command = ObjectCommand | MaterialCommand
  | { type: 'addRoom'; room: Room }
  | { type: 'updateRoom'; id: string; patch: Partial<Pick<Room, 'name' | 'x' | 'y' | 'width' | 'depth'>> }
  | { type: 'setRoomOutline'; id: string; outline: Point[] }
  | { type: 'removeRoom'; id: string }
  | { type: 'splitRoom'; id: string; newId: string; axis: 'x' | 'y'; offset: number }
  | { type: 'addOpening'; opening: Opening }
  | { type: 'updateOpening'; id: string; patch: Partial<Omit<Opening,'id'>> }
  | { type: 'removeOpening'; id: string }
  | { type: 'wallDimensions'; thickness: number; height: number }
  | { type: 'exteriorWallThickness'; thickness:number }
  | { type: 'addLevel'; id:string; name:string; kind:LevelKind; elevation:number; room:Room; elevationEstimated?:boolean; wallHeight?:number }
  | { type: 'removeLevel'; id:string }
  | {type:'addOutbuilding';id:string;name:string;room:Room;dimensionsEstimated:boolean;exteriorWallThickness?:number}
  | {type:'removeOutbuilding';id:string}
  | {type:'setOutbuildingAttic';outbuildingId:string;attic:AnnexAttic}
  | {type:'removeOutbuildingAttic';outbuildingId:string}
  | {type:'setTerrain';terrain:Terrain}
  | {type:'removeTerrain'}
  | {type:'upsertChimney';chimney:Chimney}
  | {type:'setChimneyFinish';id:string;finish:Finish|null}
  | {type:'removeChimney';id:string}
  | {type:'addOutbuildingOpening';outbuildingId:string;opening:Opening}
  | {type:'updateOutbuildingOpening';outbuildingId:string;id:string;patch:Partial<Omit<Opening,'id'>>}
  | {type:'removeOutbuildingOpening';outbuildingId:string;id:string}
  | {type:'addLevelOpening';levelId:string;opening:Opening}
  | {type:'addExternalStair';stair:ExternalStair}
  | {type:'removeExternalStair';id:string}
  | {type:'removeLevelOpening';levelId:string;id:string}
  | { type: 'addAtticAccess'; access:AtticAccess }
  | { type: 'updateAtticAccess'; id:string; patch:Partial<Pick<AtticAccess,'kind'|'x'|'y'|'width'|'depth'|'dimensionsEstimated'|'hingeSide'>> }
  | { type: 'removeAtticAccess'; id:string }
  | { type:'addBay'; bay:CurvedBay }
  | { type:'removeBay'; id:string }
  | {type:'upsertServiceSystem';system:ServiceSystem}
  | {type:'removeServiceSystem';id:string};

const MAX = 100_000;
const integer = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const idValid = (s: unknown): s is string => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
const requireValid = (condition: unknown): void => { if (!condition) throw new Error('invalid-model'); };
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const key = (a: Point, b: Point) => `${a.x},${a.y}:${b.x},${b.y}`;
function baseWallsOf(building: Building): Wall[] {
  type Edge = {id:string;roomId:string;a:Point;b:Point;horizontal:boolean;fixed:number;start:number;end:number};
  const source:Edge[]=[];
  for(const r of building.rooms){
    const outline=roomOutline(r);
    const points=outline.map((a,i)=>{
      const b=outline[(i+1)%outline.length];
      const side=r.outline?`edge-${i}`:['north','east','south','west'][i];
      const forward=a.x===b.x?a.y<b.y:a.x<b.x;
      return [side,forward?a:b,forward?b:a] as const;
    });
    for(const [side,a,b] of points){
      const horizontal=a.y===b.y;
      source.push({id:`${r.id}:${side}`,roomId:r.id,a,b,horizontal,fixed:horizontal?a.y:a.x,start:horizontal?a.x:a.y,end:horizontal?b.x:b.y});
    }
  }
  const walls=new Map<string,Wall>();
  // Split all collinear overlaps at endpoints. The first owner and start
  // retain the historical ID; additional segments receive a stable offset.
  for(const e of source){
    const sameLine=source.filter(other=>other.horizontal===e.horizontal&&other.fixed===e.fixed);
    const cuts=[...new Set([e.start,e.end,...sameLine.flatMap(other=>[other.start,other.end]).filter(v=>v>e.start&&v<e.end)])].sort((a,b)=>a-b);
    for(let i=0;i<cuts.length-1;i++){
      const lo=cuts[i],hi=cuts[i+1];
      const a=e.horizontal?{x:lo,y:e.fixed}:{x:e.fixed,y:lo};
      const b=e.horizontal?{x:hi,y:e.fixed}:{x:e.fixed,y:hi};
      const k=key(a,b),old=walls.get(k);
      if(old){if(!old.roomIds.includes(e.roomId))old.roomIds.push(e.roomId);}
      else walls.set(k,{id:lo===e.start?e.id:`${e.id}:${lo-e.start}`,a,b,roomIds:[e.roomId],length:hi-lo,thickness:building.wallThickness});
    }
  }
  return [...walls.values()].map(w=>{const owner=building.outbuildings?.find(o=>o.floor.rooms.some(r=>r.id===w.roomIds[0]))?.floor??building;const spec=owner.wallSpecs?.find(s=>s.wallId===w.id);
    if(spec)return {...w,thickness:spec.thickness,category:spec.category};
    return {...w,thickness:w.roomIds.length===1?(owner.exteriorWallThickness??owner.wallThickness):owner.wallThickness};});
}
function bayGeometry(building:Building,wall:Wall,bay:CurvedBay):Wall{
  const a=pointAlong(wall,bay.offset),b=pointAlong(wall,bay.offset+bay.chord);
  const inward=inwardNormal(building,wall),outward={x:-inward.x,y:-inward.y};
  const tangent={x:(b.x-a.x)/bay.chord,y:(b.y-a.y)/bay.chord};
  const radius=(bay.chord*bay.chord/4+bay.rise*bay.rise)/(2*bay.rise);
  const halfAngle=Math.asin(Math.min(1,bay.chord/(2*radius)));
  const center={x:(a.x+b.x)/2+outward.x*(bay.rise-radius),y:(a.y+b.y)/2+outward.y*(bay.rise-radius)};
  return {id:`${bay.id}:arc`,a,b,roomIds:[...wall.roomIds],thickness:wall.thickness,length:2*radius*halfAngle,
    curve:{center,outward,tangent,radius,halfAngle}};
}
export function wallsOf(building:Building):Wall[]{
  const base=baseWallsOf(building);
  return finishedWalls(building,base.flatMap(w=>{
    const bay=building.bays?.find(b=>b.wallId===w.id);if(!bay)return [w];
    const arc=bayGeometry(building,w,bay),after=bay.offset+bay.chord;
    return [
      {...w,b:arc.a,length:bay.offset},
      arc,
      {...w,id:`${w.id}:after-${bay.id}`,a:arc.b,length:w.length-after}
    ].filter(w=>w.length>0);
  }));
}
export function wallPolyline(w:Wall,start=0,end=w.length):Point[]{
  const count=w.curve?Math.max(1,Math.ceil((end-start)/100)):1;
  return Array.from({length:count+1},(_,i)=>pointAlong(w,start+(end-start)*i/count));
}
export function wallPath(w:Wall,start=0,end=w.length):string{
  return wallPolyline(w,start,end).map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join(' ');
}
// Paint the three portions of a bay host as one uninterrupted stroke, so
// independent square caps cannot protrude at the circular-to-straight junction.
export function wallStrokePaths(building:Building,walls=wallsOf(building)){
  const grouped=new Set<string>(),result:{id:string;thickness:number;path:string}[]=[];
  for(const bay of building.bays??[]){
    const chain=[bay.wallId,`${bay.id}:arc`,`${bay.wallId}:after-${bay.id}`].map(id=>walls.find(w=>w.id===id)).filter((w):w is Wall=>!!w);
    if(chain.length!==3)continue;
    for(const w of chain)grouped.add(w.id);
    const points=chain.flatMap((w,i)=>wallPolyline(w).slice(i?1:0));
    result.push({id:bay.id,thickness:chain[0].thickness,path:points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join(' ')});
  }
  for(const w of walls)if(!grouped.has(w.id))result.push({id:w.id,thickness:w.thickness,path:wallPath(w)});
  return result;
}
export function displayRoomOutline(building:Building,r:Room):Point[]{
  const pts=roomOutline(r),base=baseWallsOf(building);
  const bays=(building.bays??[]).flatMap(bay=>{
    const w=base.find(w=>w.id===bay.wallId&&w.roomIds.includes(r.id));
    return w?[bayGeometry(building,w,bay)]:[];
  });
  return pts.flatMap((a,i)=>{
    const b=pts[(i+1)%pts.length],axis=a.x===b.x?'y':'x',cross=axis==='x'?'y':'x';
    const arcs=bays.filter(w=>w.a[cross]===a[cross]&&w.b[cross]===a[cross]&&w.a[axis]>=Math.min(a[axis],b[axis])&&w.b[axis]<=Math.max(a[axis],b[axis])).sort((w,v)=>w.a[axis]-v.a[axis]);
    const forward=a[axis]<b[axis];
    return [a,...(forward?arcs:[...arcs].reverse()).flatMap(w=>forward?wallPolyline(w):wallPolyline(w).reverse())];
  });
}
const overlap = (a:number,b:number,c:number,d:number) => Math.min(b,d)-Math.max(a,c);
// Vertices are absolute integer mm, ordered around one simple orthogonal boundary.
export function roomOutline(r:Room):Point[]{
  return r.outline??[{x:r.x,y:r.y},{x:r.x+r.width,y:r.y},{x:r.x+r.width,y:r.y+r.depth},{x:r.x,y:r.y+r.depth}];
}
function outlineBounds(points:Point[]){
  const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));
  return {x,y,width:Math.max(...points.map(p=>p.x))-x,depth:Math.max(...points.map(p=>p.y))-y};
}
function outlineValid(points:Point[]):void{
  requireValid(Array.isArray(points)&&points.length>=4&&points.length<=32);
  for(const p of points) requireValid(p&&integer(p.x,-MAX,MAX)&&integer(p.y,-MAX,MAX));
  const edges=points.map((a,i)=>({a,b:points[(i+1)%points.length]}));
  for(let i=0;i<edges.length;i++){
    const {a,b}=edges[i],prev=edges[(i+edges.length-1)%edges.length];
    requireValid((a.x===b.x)!==(a.y===b.y));
    requireValid((a.x===b.x)!==(prev.a.x===prev.b.x));
    for(let j=i+1;j<edges.length;j++){
      if(j===i+1||(i===0&&j===edges.length-1))continue;
      const c=edges[j].a,d=edges[j].b;
      // Bounding boxes of orthogonal segments intersect iff the segments intersect.
      requireValid(Math.max(Math.min(a.x,b.x),Math.min(c.x,d.x))>Math.min(Math.max(a.x,b.x),Math.max(c.x,d.x))||
        Math.max(Math.min(a.y,b.y),Math.min(c.y,d.y))>Math.min(Math.max(a.y,b.y),Math.max(c.y,d.y)));
    }
  }
}
type Cell={x:number;y:number;width:number;depth:number};
// Exact disjoint rectangle decomposition, used for overlap and area (not walls).
export function roomCells(r:Room):Cell[]{
  if(!r.outline)return [{x:r.x,y:r.y,width:r.width,depth:r.depth}];
  const points=r.outline,ys=[...new Set(points.map(p=>p.y))].sort((a,b)=>a-b),cells:Cell[]=[];
  for(let i=0;i<ys.length-1;i++){
    const y=ys[i],depth=ys[i+1]-y,mid=y+depth/2;
    const xs=points.flatMap((a,j)=>{const b=points[(j+1)%points.length];return a.x===b.x&&Math.min(a.y,b.y)<mid&&Math.max(a.y,b.y)>mid?[a.x]:[];}).sort((a,b)=>a-b);
    for(let j=0;j<xs.length;j+=2)cells.push({x:xs[j],y,width:xs[j+1]-xs[j],depth});
  }
  return cells;
}
// Floor rectangles may not cut through any wall strip. This checks only planar
// geometry; ladder deployment clearance and structural suitability are unknown.
export function rectangleInside(a:Cell,r:Room,walls:Wall[]):boolean{
  const area=roomCells(r).reduce((n,c)=>n+Math.max(0,overlap(a.x,a.x+a.width,c.x,c.x+c.width))*Math.max(0,overlap(a.y,a.y+a.depth,c.y,c.y+c.depth)),0);
  return area===a.width*a.depth&&!walls.filter(w=>w.roomIds.includes(r.id)).some(w=>{
    const t=w.thickness/2;
    return overlap(a.x,a.x+a.width,Math.min(w.a.x,w.b.x)-t,Math.max(w.a.x,w.b.x)+t)>0&&
      overlap(a.y,a.y+a.depth,Math.min(w.a.y,w.b.y)-t,Math.max(w.a.y,w.b.y)+t)>0;
  });
}
function cleanOperation(op:OpeningOperation):OpeningOperation{
  if('frameDepth' in op)return {...op};
  return op.type==='tilt-turn'?{type:op.type,hingeSide:op.hingeSide,direction:op.direction,view:op.view}:op.type==='double-casement'?{type:op.type,direction:op.direction,view:op.view,handles:op.handles}:
    {type:op.type,passiveSide:op.passiveSide,passiveWidth:op.passiveWidth,passiveOpenable:op.passiveOpenable,passiveHandle:op.passiveHandle,direction:op.direction,view:op.view};
}
export function inwardNormal(building:Building,w:Wall):Point{
  if(w.curve)return {x:-w.curve.outward.x,y:-w.curve.outward.y};
  const r=building.rooms.find(r=>r.id===w.roomIds[0]);
  const m=pointAlong(w,w.length/2),n=w.a.x===w.b.x?{x:1,y:0}:{x:0,y:1};
  if(!r)return n;
  const cells=roomCells(r);
  const inside=cells.some(c=>m.x+n.x>=c.x&&m.x+n.x<=c.x+c.width&&m.y+n.y>=c.y&&m.y+n.y<=c.y+c.depth);
  return inside?n:{x:-n.x,y:-n.y};
}
export function openingFrame(building:Building,w:Wall,o:Opening,frameDepth=0):{a:Point;b:Point}{
  if(o.operation&&'frameDepth' in o.operation)frameDepth=o.operation.frameDepth;
  const n=inwardNormal(building,w),offset=o.framePosition==='exterior-face'?-w.thickness/2+frameDepth/2:0;
  const shift=(p:Point)=>{const normal=w.curve?{x:(w.curve.center.x-p.x)/w.curve.radius,y:(w.curve.center.y-p.y)/w.curve.radius}:n;return {x:p.x+normal.x*offset,y:p.y+normal.y*offset};};
  return {a:shift(pointAlong(w,o.offset)),b:shift(pointAlong(w,o.offset+o.width))};
}
export function openingLeaves(building:Building,w:Wall,o:Opening,frameDepth=0):{hinge:Point;latch:Point;tip:Point;sweep:number;passive:boolean}[]{
  const op=o.operation;if(!op||op.type==='wood-slider'||op.type==='garage'||op.type==='sliding'||op.type==='fixed'||op.type==='tilt')return [];
  const n=inwardNormal(building,w),{a,b}=openingFrame(building,w,o,frameDepth);
  if(o.opensInto&&o.opensInto!==w.roomIds[0]){n.x*=-1;n.y*=-1;}
  if(op.type==='side-hung'){
    const dx=(b.x-a.x)*op.frameWidth/o.width,dy=(b.y-a.y)*op.frameWidth/o.width;
    a.x+=dx;a.y+=dy;b.x-=dx;b.y-=dy;
  }
  const insideLeftAtA=(b.x-a.x)*(-n.y)+(b.y-a.y)*n.x<0;
  if(op.direction==='outward'){n.x*=-1;n.y*=-1;}
  const leaf=(hinge:Point,latch:Point,passive:boolean)=>{
    const dx=latch.x-hinge.x,dy=latch.y-hinge.y,length=Math.hypot(dx,dy);
    return {hinge,latch,tip:{x:hinge.x+n.x*length,y:hinge.y+n.y*length},sweep:dx*n.y-dy*n.x>0?1:0,passive};
  };
  if(op.type==='tilt-turn'||op.type==='side-hung'){
    const hingeAtA=op.hingeSide==='left'?insideLeftAtA:!insideLeftAtA;
    return [hingeAtA?leaf(a,b,false):leaf(b,a,false)];
  }
  if(op.type==='double-casement'){const joint={x:(a.x+b.x)/2,y:(a.y+b.y)/2};return [leaf(a,joint,false),leaf(b,joint,true)];}
  const outsideLeftAtA=!insideLeftAtA;
  const passiveAtA=op.passiveSide==='left'?outsideLeftAtA:!outsideLeftAtA;
  const ratio=op.passiveWidth/o.width,split=passiveAtA?ratio:1-ratio;
  const joint={x:a.x+(b.x-a.x)*split,y:a.y+(b.y-a.y)*split};
  return [leaf(passiveAtA?a:b,joint,true),leaf(passiveAtA?b:a,joint,false)];
}
// A conservative empty rectangle for room labels, inset from wall centre lines.
export function roomLabelBox(r:Room,walls:Wall[]){
  const cell=roomCells(r).sort((a,b)=>b.width*b.depth-a.width*a.depth)[0];
  const hosted=walls.filter(w=>w.roomIds.includes(r.id));
  const inset=(axis:'x'|'y',v:number,start:number,end:number)=>{const other=axis==='x'?'y':'x';return 100+Math.max(0,...hosted.filter(w=>!w.curve&&w.a[axis]===v&&w.b[axis]===v&&Math.min(w.a[other],w.b[other])<end&&Math.max(w.a[other],w.b[other])>start).map(w=>w.thickness/2));};
  const left=inset('x',cell.x,cell.y,cell.y+cell.depth),right=inset('x',cell.x+cell.width,cell.y,cell.y+cell.depth),top=inset('y',cell.y,cell.x,cell.x+cell.width),bottom=inset('y',cell.y+cell.depth,cell.x,cell.x+cell.width);
  return {x:cell.x+left,y:cell.y+top,width:Math.max(0,cell.width-left-right),depth:Math.max(0,cell.depth-top-bottom)};
}
export function roomLabelPoint(r:Room):Point{
  const c=roomCells(r).sort((a,b)=>b.width*b.depth-a.width*a.depth)[0];
  return {x:c.x+c.width/2,y:c.y+c.depth/2};
}
export function validate(building: Building,minimumHeight=1800): void {
  requireValid(building && building.schema === 1 && Array.isArray(building.rooms) && Array.isArray(building.openings));
  requireValid(building.rooms.length <= 100 && building.openings.length <= 500);
  requireValid(integer(building.wallThickness,50,1000) && integer(building.wallHeight,minimumHeight,6000));
  requireValid(building.exteriorWallThickness===undefined||integer(building.exteriorWallThickness,50,1000));
  for(const owner of [building,...(building.outbuildings??[])]){
    if(owner.roofs!==undefined){
      requireValid(Array.isArray(owner.roofs)&&owner.roofs.length<=50&&new Set(owner.roofs.map(r=>r.id)).size===owner.roofs.length);
      owner.roofs.forEach(checkRoof);
    }
  }
  if(building.levels!==undefined){
    requireValid(Array.isArray(building.levels)&&building.levels.length<=8);
    const levelIds=new Set<string>(),elevations=new Set<string>();
    for(const level of building.levels){
      const owner=level.buildingId===undefined?building:building.outbuildings?.find(o=>o.id===level.buildingId)?.floor;
      const key=(level.buildingId??'main')+':'+level.elevation;
      requireValid(owner&&level&&idValid(level.id)&&level.id!=='ground'&&!levelIds.has(level.id)&&
        typeof level.name==='string'&&level.name.length<=120&&['attic','basement','storey','garage'].includes(level.kind)&&
        (level.kind==='basement'?integer(level.elevation,-50000,-1000):integer(level.elevation,owner!.wallHeight,50000))&&!elevations.has(key)&&
        (level.elevationEstimated===undefined||typeof level.elevationEstimated==='boolean'));
      levelIds.add(level.id);elevations.add(key);
      requireValid(level.floor&&level.floor.construction===undefined&&level.floor.indoorPools===undefined&&level.floor.lifts===undefined&&level.floor.staircases===undefined&&level.floor.balconies===undefined&&level.floor.levels===undefined&&level.floor.accesses===undefined&&level.floor.terrain===undefined&&level.floor.roofs===undefined&&level.floor.services===undefined&&level.floor.outbuildings===undefined&&level.floor.externalStairs===undefined&&level.floor.objects===undefined&&level.floor.chimneys===undefined);
      validate(level.floor,level.kind==='basement'?1000:1800);
      requireValid(level.floor.rooms.length>0);
    }
  }
  validateBalconies(building);
  if(building.terrain!==undefined)validateTerrain(building.terrain);
  const flights=stairPlans(building),shafts=liftPlans(building);
  validateConstruction(building);
  if(building.chimneys!==undefined){
    requireValid(Array.isArray(building.chimneys)&&building.chimneys.length<=30);
    const used=new Set<string>();
    for(const c of building.chimneys){
      const base=c.baseLevelId==='ground'?0:allLevels(building).find(l=>l.id===c.baseLevelId)?.elevation;
      if(c.finish!==undefined)validateFinish(c.finish);
      requireValid(c&&Object.keys(c).every(k=>['finish','id','name','x','y','width','depth','baseLevelId','topElevation','dimensionsEstimated','material','flueCount','flueDiameter','reference','status','isExternal','loadBearing','thermalTransmittance','fireRating','technicalDocument'].includes(k))&&idValid(c.id)&&!used.has(c.id)&&typeof c.name==='string'&&c.name.length<=120&&integer(c.x,-MAX,MAX)&&integer(c.y,-MAX,MAX)&&integer(c.width,100,3000)&&integer(c.depth,100,3000)&&base!==undefined&&integer(c.topElevation,base+100,50000)&&typeof c.dimensionsEstimated==='boolean'&&(c.material===undefined||['masonry','metal','concrete'].includes(c.material))&&(c.flueCount===undefined||integer(c.flueCount,1,8))&&(c.flueDiameter===undefined||integer(c.flueDiameter,50,Math.min(c.width,c.depth)))&&
        (c.reference===undefined||typeof c.reference==='string'&&c.reference.length<=180)&&
        (c.status===undefined||['existing','new','removed','unknown'].includes(c.status))&&
        (c.isExternal===undefined||typeof c.isExternal==='boolean')&&(c.loadBearing===undefined||typeof c.loadBearing==='boolean')&&
        (c.thermalTransmittance===undefined||typeof c.thermalTransmittance==='number'&&Number.isFinite(c.thermalTransmittance)&&c.thermalTransmittance>=0)&&
        (c.fireRating===undefined||typeof c.fireRating==='string'&&c.fireRating.length<=120)&&
        (c.technicalDocument===undefined||typeof c.technicalDocument==='string'&&c.technicalDocument.length<=1024&&/^https:\/\/[^\s]+$/.test(c.technicalDocument)&&!new URL(c.technicalDocument).username&&!new URL(c.technicalDocument).password));used.add(c.id);
    }
  }
  if(building.objects!==undefined)normalizeObjects(building,building.objects);
  if(building.services!==undefined)validateServices(building.services,[{id:'ground',elevation:0},...allLevels(building)]);
  const ids = new Set<string>();
  for (const r of building.rooms) {
    requireValid(r && idValid(r.id) && !ids.has(r.id) && typeof r.name === 'string' && r.name.length <= 120);
    ids.add(r.id);
    if(r.outline!==undefined){
      outlineValid(r.outline);
      const b=outlineBounds(r.outline);
      requireValid(b.x===r.x&&b.y===r.y&&b.width===r.width&&b.depth===r.depth);
    }
    requireValid(integer(r.x,-MAX,MAX) && integer(r.y,-MAX,MAX) && integer(r.width,1000,MAX) && integer(r.depth,1000,MAX) && r.x+r.width<=MAX && r.y+r.depth<=MAX);
  }
  const cells=building.rooms.map(roomCells);
  for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){
    for(const a of cells[i])for(const b of cells[j]){
      requireValid(!(overlap(a.x,a.x+a.width,b.x,b.x+b.width)>0&&overlap(a.y,a.y+a.depth,b.y,b.y+b.depth)>0));
    }
  }
  if(building.bays!==undefined){
    requireValid(Array.isArray(building.bays)&&building.bays.length<=12);
    const occupied=new Set<string>(),base=baseWallsOf(building);
    for(const bay of building.bays){
      requireValid(bay&&idValid(bay.id)&&!ids.has(bay.id)&&typeof bay.dimensionsEstimated==='boolean'&&!occupied.has(bay.wallId));
      ids.add(bay.id);occupied.add(bay.wallId);
      const w=base.find(w=>w.id===bay.wallId),r=building.rooms.find(r=>r.id===w?.roomIds[0]);
      requireValid(w&&w.roomIds.length===1&&r&&roomOutline(r!).length===4&&
        integer(bay.offset,Math.ceil(w!.thickness/2),MAX)&&integer(bay.chord,1000,MAX)&&integer(bay.rise,100,bay.chord/2)&&
        bay.offset+bay.chord<=w!.length-w!.thickness/2);
      const arc=bayGeometry(building,w!,bay),p=pointAlong(arc,arc.length/2);
      const x=Math.min(arc.a.x,arc.b.x,p.x),y=Math.min(arc.a.y,arc.b.y,p.y);
      const right=Math.max(arc.a.x,arc.b.x,p.x),bottom=Math.max(arc.a.y,arc.b.y,p.y);
      requireValid(x>=-MAX&&y>=-MAX&&right<=MAX&&bottom<=MAX);
      for(const other of building.rooms.filter(q=>q.id!==r!.id))
        for(const c of roomCells(other))requireValid(!(overlap(x,right,c.x,c.x+c.width)>0&&overlap(y,bottom,c.y,c.y+c.depth)>0));
      // One supported circular bay per host wall; curved protrusions cannot overlap.
      for(const prev of building.bays.filter(b=>b!==bay&&occupied.has(b.wallId))){
        const host=base.find(w=>w.id===prev.wallId)!;
        const old=bayGeometry(building,host,prev),q=pointAlong(old,old.length/2);
        requireValid(!(overlap(x,right,Math.min(old.a.x,old.b.x,q.x),Math.max(old.a.x,old.b.x,q.x))>0&&overlap(y,bottom,Math.min(old.a.y,old.b.y,q.y),Math.max(old.a.y,old.b.y,q.y))>0));
      }
    }
  }
  if(building.outbuildings!==undefined){
    requireValid(Array.isArray(building.outbuildings)&&building.outbuildings.length<=12);
    const occupied=[outerBoundsOf(building)];
    for(const o of building.outbuildings){
      requireValid(o&&idValid(o.id)&&!ids.has(o.id)&&typeof o.name==='string'&&o.name.length<=120&&typeof o.dimensionsEstimated==='boolean');ids.add(o.id);
      requireValid(o.floor&&o.floor.construction===undefined&&o.floor.indoorPools===undefined&&o.floor.lifts===undefined&&o.floor.staircases===undefined&&o.floor.balconies===undefined&&o.floor.levels===undefined&&o.floor.outbuildings===undefined&&o.floor.services===undefined&&o.floor.accesses===undefined&&o.floor.terrain===undefined&&o.floor.roofs===undefined&&o.floor.externalStairs===undefined&&o.floor.objects===undefined&&o.floor.chimneys===undefined);
      validate(o.floor);requireValid(o.floor.rooms.length>0);

      if(o.atticLevel){
        const l=o.atticLevel;
        requireValid(o.attic&&l.id===o.attic.id&&l.kind==='attic'&&typeof l.name==='string'&&l.name.length<=120&&
          (l.elevationEstimated===undefined||typeof l.elevationEstimated==='boolean')&&integer(l.elevation,1,50000)&&l.floor.rooms.length>0&&
          !l.floor.construction&&!l.floor.staircases&&!l.floor.balconies&&!l.floor.levels&&!l.floor.outbuildings&&!l.floor.roofs&&l.floor.openings.some(d=>d.id===o.attic!.doorId&&d.kind==='door'));
        validate(l.floor);
        const anchor=ladderAnchor(o),bounds=coreBoundsOf(l.floor);
        const edge=Math.abs(anchor.x-bounds.x-bounds.width/2)+o.attic!.doorWidth/2;
        requireValid(o.attic!.doorHeight<o.attic!.rise*(1-2*edge/bounds.width));
      }
      if(o.attic){
        const a=o.attic;requireValid(Object.keys(a).every(k=>['id','name','rise','doorId','doorWidth','doorHeight','ladderWidth','dimensionsEstimated'].includes(k))&&idValid(a.id)&&a.id.length<=60&&!ids.has(a.id)&&!building.levels?.some(l=>l.id===a.id)&&typeof a.name==='string'&&a.name.length<=120&&integer(a.rise,1000,6000)&&idValid(a.doorId)&&!ids.has(a.doorId)&&integer(a.doorWidth,400,2000)&&integer(a.doorHeight,500,a.rise-100)&&integer(a.ladderWidth,350,1200)&&typeof a.dimensionsEstimated==='boolean');
        const b=outerBoundsOf(o.atticLevel?.floor??o.floor);requireValid(a.doorHeight<a.rise*(1-a.doorWidth/b.width)&&a.doorWidth<b.width-400);ids.add(a.id);ids.add(a.doorId);
      }
      for(const opening of o.floor.openings){requireValid(!ids.has(opening.id));ids.add(opening.id);}

      for(const room of o.floor.rooms){requireValid(!ids.has(room.id));ids.add(room.id);}
      const b=outerBoundsOf(o.floor);for(const q of occupied)requireValid(!(overlap(b.x,b.x+b.width,q.x,q.x+q.width)>0&&overlap(b.y,b.y+b.height,q.y,q.y+q.height)>0));occupied.push(b);
    }
  }
  if(building.externalStairs!==undefined){
    requireValid(Array.isArray(building.externalStairs)&&building.externalStairs.length<=20);
    for(const a of building.externalStairs){
      requireValid(a&&idValid(a.id)&&!ids.has(a.id)&&integer(a.offset,0,MAX)&&integer(a.width,500,5000)&&integer(a.run,500,10000)&&['toward-start','toward-end'].includes(a.direction)&&typeof a.estimated==='boolean');ids.add(a.id);
      const level=building.levels?.find(l=>l.id===a.levelId),door=level?.floor.openings.find(o=>o.id===a.doorId&&o.kind==='door'&&o.wallId===a.wallId),w=level&&wallsOf(level.floor).find(w=>w.id===a.wallId);
      requireValid(level?.kind==='basement'&&door&&w&&!w.curve&&w.roomIds.length===1&&door.offset===a.offset);
    }
  }
  if(building.wallSpecs!==undefined){
    const base=baseWallsOf(building);
    requireValid(Array.isArray(building.wallSpecs)&&new Set(building.wallSpecs.map(s=>s.wallId)).size===building.wallSpecs.length);
    for(const spec of building.wallSpecs){
      const host=base.find(w=>w.id===spec.wallId);
      requireValid(host&&Object.keys(spec).length===3&&integer(spec.thickness,50,1000)&&
        (host.roomIds.length===2?spec.category==='interior':['party','exterior'].includes(spec.category)));
    }
  }
  const wallList=wallsOf(building);
  const pools=indoorPlans(building);
  validateAssemblies(building,wallList,[...poolCuts(pools,'ground',true),...stairCuts(flights,'ground'),...liftCuts(shafts,'ground',true)]);
  if(pools.length||flights.length||building.accesses?.length)for(const l of allLevels(building)){
    if(!l.floor.assemblies?.some(s=>s.kind==='ceiling'))continue;
    const host=l.elevation===0?{...l.floor,accesses:building.accesses}:l.floor;
    validateAssemblies(host,wallsOf(host),[...poolCuts(pools,l.id,true),...stairCuts(flights,l.id),...liftCuts(shafts,l.id,true)]);
  }
  validateMaterials(building,new Map(wallList.map(w=>[w.id,w])));
  const walls = new Map(wallList.map(w=>[w.id,w]));
  if(building.accesses!==undefined){
    requireValid(Array.isArray(building.accesses)&&building.accesses.length<=30);
    for(const a of building.accesses){
      requireValid(a&&idValid(a.id)&&!ids.has(a.id)&&['folding-wood-ladder','folding-metal-ladder','telescopic-ladder','fixed-stair'].includes(a.kind)&&
        integer(a.x,-MAX,MAX)&&integer(a.y,-MAX,MAX)&&integer(a.width,200,MAX)&&integer(a.depth,200,MAX)&&typeof a.dimensionsEstimated==='boolean'&&(a.hingeSide===undefined||a.hingeSide==='north'||a.hingeSide==='south'));
      ids.add(a.id);
      const level=allLevels(building).find(l=>l.id===a.levelId);
      const source=building.outbuildings?.find(o=>o.id===level?.buildingId||o.attic?.id===a.levelId)?.floor??building;
      const r=source.rooms.find(r=>r.id===a.fromRoom);
      requireValid(r&&level?.kind==='attic'&&rectangleInside(a,r!,wallsOf(source))&&level!.floor.rooms.some(room=>rectangleInside(a,room,wallsOf(level!.floor))));
    }
    for(let i=0;i<building.accesses.length;i++)for(let j=i+1;j<building.accesses.length;j++){
      const a=building.accesses[i],b=building.accesses[j];
      requireValid(!(overlap(a.x,a.x+a.width,b.x,b.x+b.width)>0&&overlap(a.y,a.y+a.depth,b.y,b.y+b.depth)>0));
    }
  }
  for (const o of building.openings) {
    requireValid(o && idValid(o.id) && !ids.has(o.id) && (o.kind==='door'||o.kind==='window'||o.kind==='passage'));
    ids.add(o.id);
    const w=walls.get(o.wallId);
    requireValid(w && integer(o.offset,0,MAX) && integer(o.width,200,MAX) && o.offset+o.width<=w.length);
    if(o.documents!==undefined)requireValid(validDocuments(o.documents));
    if(o.kind==='passage')requireValid(o.operation===undefined&&o.framePosition===undefined&&o.sill===0);
    if(o.framePosition!==undefined)requireValid(o.framePosition==='center'||(o.framePosition==='exterior-face'&&w?.roomIds.length===1));
    if(o.opensInto!==undefined)requireValid(o.kind==='door'&&w?.roomIds.length===2&&w.roomIds.includes(o.opensInto)&&
      o.operation?.type==='side-hung'&&o.operation.direction==='inward');
    if(o.operation!==undefined){
      const op=o.operation;
      requireValid(op&&typeof op==='object'&&(w?.roomIds.length===1||o.opensInto!==undefined||op.type==='wood-slider'));
      if('frameDepth' in op){
        requireValid(fitsOpening(op,o,w!));
        if(op.type==='wood-slider'){
          const start=o.offset+(op.slideSide==='right'?o.width:-o.width);
          requireValid(!building.openings.some(other=>other!==o&&other.wallId===o.wallId&&overlap(start,start+o.width,other.offset,other.offset+other.width)>0));
        }
      }else{
      requireValid(op.direction==='inward'&&!('frameDepth' in op));
      if(op.type==='tilt-turn')requireValid(o.kind==='window'&&op.view==='inside'&&(op.hingeSide==='left'||op.hingeSide==='right'));
      else if(op.type==='double-casement')requireValid(o.kind==='window'&&op.view==='inside'&&op.handles==='both');
      else if(op.type==='asymmetric-double')requireValid(o.kind==='door'&&op.view==='outside'&&(op.passiveSide==='left'||op.passiveSide==='right')&&integer(op.passiveWidth,200,o.width-200)&&typeof op.passiveOpenable==='boolean'&&typeof op.passiveHandle==='boolean');
      else requireValid(false);
      }
    }
    requireValid(integer(o.sill,0,building.wallHeight) && integer(o.height,200,building.wallHeight) && o.sill+o.height<=building.wallHeight && (o.kind==='window'||o.sill===0));
  }
  for(let i=0;i<building.openings.length;i++) for(let j=i+1;j<building.openings.length;j++){
    const a=building.openings[i],b=building.openings[j];
    requireValid(a.wallId!==b.wallId || overlap(a.offset,a.offset+a.width,b.offset,b.offset+b.width)<=0);
  }
}
export function applyCommand(building: Building, command: Command,minimumHeight=1800): Building {
  const next=clone(building);
  switch(command.type){
    case 'addRoom': next.rooms.push(clone(command.room)); break;
    case 'updateRoom': {
      const index=next.rooms.findIndex(r=>r.id===command.id);
      requireValid(index>=0);
      const previous=next.rooms[index];
      if(next.bays?.some(b=>baseWallsOf(next).find(w=>w.id===b.wallId)?.roomIds.includes(previous.id))&&Object.keys(command.patch).some(k=>k!=='name'))throw new Error('edit-bay-host-explicitly');
      const patch=command.patch;
      if(previous.outline && Object.keys(patch).some(k=>k!=='name'))throw new Error('use-setRoomOutline');
      next.rooms[index]={ ...previous, id:previous.id, name:patch.name??previous.name, x:patch.x??previous.x,y:patch.y??previous.y,width:patch.width??previous.width,depth:patch.depth??previous.depth };
      break;
    }
    case 'setRoomOutline': {
      const room=next.rooms.find(r=>r.id===command.id);
      requireValid(room);
      outlineValid(command.outline);
      Object.assign(room!,outlineBounds(command.outline),{outline:clone(command.outline)});
      break;
    }
    case 'splitRoom': {
      const room=next.rooms.find(r=>r.id===command.id);
      requireValid(room && idValid(command.newId) && !next.rooms.some(r=>r.id===command.newId) && !next.openings.some(o=>o.id===command.newId));
      requireValid(command.axis==='x'||command.axis==='y');
      requireValid(!room!.outline&&!next.bays?.some(b=>baseWallsOf(next).find(w=>w.id===b.wallId)?.roomIds.includes(room!.id))); // Polygon partition requires an explicit future operation.
      const extent=command.axis==='x'?room!.width:room!.depth;
      requireValid(integer(command.offset,1000,extent-1000));
      const newRoom={...room!,id:command.newId,name:''};
      if(command.axis==='x'){
        room!.width=command.offset;newRoom.x+=command.offset;newRoom.width=extent-command.offset;
      }else{
        room!.depth=command.offset;newRoom.y+=command.offset;newRoom.depth=extent-command.offset;
      }
      next.rooms.push(newRoom);
      // Remap each physical opening by its original absolute endpoints.
      // An opening crossing a proposed partition cannot be silently moved.
      const originalWalls=new Map(wallsOf(building).map(w=>[w.id,w]));
      const newWalls=wallsOf(next);
      for(const opening of next.openings){
        const old=originalWalls.get(opening.wallId);
        requireValid(old);
        const horizontal=old!.a.y===old!.b.y;
        const lo=(horizontal?old!.a.x:old!.a.y)+opening.offset,hi=lo+opening.width;
        const candidates=newWalls.filter(w=>
          (w.a.y===w.b.y)===horizontal &&
          (horizontal?w.a.y===old!.a.y:w.a.x===old!.a.x) &&
          (horizontal?w.a.x:w.a.y)<=lo && (horizontal?w.b.x:w.b.y)>=hi &&
          old!.roomIds.every(id=>id===command.id?(w.roomIds.includes(id)||w.roomIds.includes(command.newId)):w.roomIds.includes(id))
        );
        if(candidates.length!==1)throw new Error('split-crosses-opening');
        const wall=candidates[0];opening.wallId=wall.id;
        opening.offset=lo-(horizontal?wall.a.x:wall.a.y);
      }
      validate(next,minimumHeight);
      return next;
    }
    case 'removeRoom': requireValid(next.rooms.some(r=>r.id===command.id)); next.rooms=next.rooms.filter(r=>r.id!==command.id); break;
    case 'addOpening': next.openings.push(clone(command.opening)); break;
    case 'updateOpening': {
      const index=next.openings.findIndex(o=>o.id===command.id);
      requireValid(index>=0);
      next.openings[index]={...next.openings[index],...command.patch,id:command.id};
      break;
    }
    case 'removeOpening': requireValid(next.openings.some(o=>o.id===command.id)); next.openings=next.openings.filter(o=>o.id!==command.id); break;
    case 'addLevel': {
      requireValid(!next.levels?.some(l=>l.id===command.id));
      const floor:Building={schema:1,rooms:[clone(command.room)],openings:[],wallThickness:next.wallThickness,wallHeight:command.wallHeight??next.wallHeight,
        ...(next.exteriorWallThickness===undefined?{}:{exteriorWallThickness:next.exteriorWallThickness})};
      next.levels=[...(next.levels??[]),{id:command.id,name:command.name,kind:command.kind,elevation:command.elevation,floor,...(command.elevationEstimated===undefined?{}:{elevationEstimated:command.elevationEstimated})}].sort((a,b)=>a.elevation-b.elevation);
      break;
    }
    case 'addOutbuilding': {
      requireValid(!next.outbuildings?.some(o=>o.id===command.id));
      const floor:Building={schema:1,rooms:[clone(command.room)],openings:[],wallThickness:next.wallThickness,wallHeight:next.wallHeight,...(command.exteriorWallThickness!==undefined?{exteriorWallThickness:command.exteriorWallThickness}:next.exteriorWallThickness===undefined?{}:{exteriorWallThickness:next.exteriorWallThickness})};
      next.outbuildings=[...(next.outbuildings??[]),{id:command.id,name:command.name,floor,dimensionsEstimated:command.dimensionsEstimated}];break;
    }
    case 'setOutbuildingAttic':{const o=next.outbuildings?.find(o=>o.id===command.outbuildingId);requireValid(o);delete o!.atticLevel;o!.attic=clone(command.attic);break;}
    case 'removeOutbuildingAttic':{const o=next.outbuildings?.find(o=>o.id===command.outbuildingId);requireValid(o?.attic);delete o!.atticLevel;delete o!.attic;break;}
    case 'upsertChimney':{
      const finish=next.chimneys?.find(c=>c.id===command.chimney.id)?.finish;
      next.chimneys=[...(next.chimneys??[]).filter(c=>c.id!==command.chimney.id),{...clone(command.chimney),...(finish?{finish}:{})}];
      break;
    }
    case 'setChimneyFinish':{
      const chimney=next.chimneys?.find(c=>c.id===command.id);
      requireValid(chimney);
      if(command.finish===null)delete chimney!.finish;
      else chimney!.finish=clone(command.finish);
      break;
    }
    case 'setTerrain':next.terrain=clone(command.terrain);break;
    case 'removeTerrain':requireValid(next.terrain);delete next.terrain;break;
    case 'removeChimney':requireValid(next.chimneys?.some(c=>c.id===command.id));next.chimneys=next.chimneys!.filter(c=>c.id!==command.id);if(!next.chimneys.length)delete next.chimneys;break;
    case 'addOutbuildingOpening':
    case 'updateOutbuildingOpening':
    case 'removeOutbuildingOpening':{
      const outbuilding=next.outbuildings?.find(o=>o.id===command.outbuildingId);requireValid(outbuilding);
      const inner=command.type==='addOutbuildingOpening'?{type:'addOpening' as const,opening:command.opening}:command.type==='updateOutbuildingOpening'?{type:'updateOpening' as const,id:command.id,patch:command.patch}:{type:'removeOpening' as const,id:command.id};
      outbuilding!.floor=applyCommand(outbuilding!.floor,inner);break;
    }
    case 'addLevelOpening':{const level=next.levels?.find(l=>l.id===command.levelId);requireValid(level&&level.kind!=='attic');level!.floor.openings.push(clone(command.opening));break;}
    case 'addExternalStair':next.externalStairs=[...(next.externalStairs??[]),clone(command.stair)];break;
    case 'removeExternalStair':requireValid(next.externalStairs?.some(s=>s.id===command.id));next.externalStairs=next.externalStairs!.filter(s=>s.id!==command.id);if(!next.externalStairs.length)delete next.externalStairs;break;
    case 'removeLevelOpening':{const level=next.levels?.find(l=>l.id===command.levelId);requireValid(level?.floor.openings.some(o=>o.id===command.id));level!.floor.openings=level!.floor.openings.filter(o=>o.id!==command.id);break;}
    case 'removeOutbuilding':requireValid(next.outbuildings?.some(o=>o.id===command.id));next.outbuildings=next.outbuildings!.filter(o=>o.id!==command.id);if(!next.outbuildings.length)delete next.outbuildings;break;
    case 'upsertServiceSystem':next.services=[...(next.services??[]).filter(s=>s.id!==command.system.id),clone(command.system)];break;
    case 'addObject':case 'replaceObject':case 'removeObject':next.objects=applyObjectCommand(next,command);if(!next.objects.length)delete next.objects;break;
    case 'removeServiceSystem':requireValid(next.services?.some(s=>s.id===command.id));next.services=next.services!.filter(s=>s.id!==command.id);if(!next.services.length)delete next.services;break;
    case 'addBay':next.bays=[...(next.bays??[]),clone(command.bay)];break;
    case 'removeBay':requireValid(next.bays?.some(b=>b.id===command.id));next.bays=next.bays!.filter(b=>b.id!==command.id);if(!next.bays.length)delete next.bays;break;
    case 'addAtticAccess':next.accesses=[...(next.accesses??[]),clone(command.access)];break;
    case 'updateAtticAccess': {
      const index=next.accesses?.findIndex(a=>a.id===command.id)??-1;requireValid(index>=0);
      next.accesses![index]={...next.accesses![index],...clone(command.patch),id:command.id};break;
    }
    case 'removeAtticAccess': {
      requireValid(next.accesses?.some(a=>a.id===command.id));
      next.accesses=next.accesses!.filter(a=>a.id!==command.id);if(!next.accesses.length)delete next.accesses;break;
    }
    case 'removeLevel': {
      requireValid(next.levels?.some(l=>l.id===command.id));
      next.levels=next.levels!.filter(l=>l.id!==command.id);
      if(!next.levels.length)delete next.levels;
      break;
    }
    case 'setCeilingFinish': case 'setFloorFinish': case 'setWallFace': case 'setWallLayers': setMaterial(next,command);break;
    case 'exteriorWallThickness':next.exteriorWallThickness=command.thickness;break;
    case 'wallDimensions': next.wallThickness=command.thickness; next.wallHeight=command.height;  break;
    default: throw new Error('invalid-command');
  }
  validate(next,minimumHeight);
  // Never silently move a shared wall's opening to a different wall as the topology changes.
  const before=wallsOf(building),after=wallsOf(next);
  const treated=(next.materials??[]).filter(t=>'wallId' in t);
  for (const o of [...next.openings,...treated,...(next.wallSpecs??[])]) {
    const old=before.find(w=>w.id===o.wallId), updated=after.find(w=>w.id===o.wallId);
    if (old) {
      requireValid(updated && old.roomIds.length===updated.roomIds.length && old.roomIds.every(id=>updated.roomIds.includes(id)));
      if(command.type==='setRoomOutline')requireValid(updated && old.a.x===updated.a.x&&old.a.y===updated.a.y&&old.b.x===updated.b.x&&old.b.y===updated.b.y);
    }
  }
  return next;
}
export function encode(building: Building): string { validate(building); return JSON.stringify(building,null,2); }
export function decode(text: string,minimumHeight=1800): Building {
  requireValid(text.length <= 8_388_608);
  const input=JSON.parse(text) as Building;
  validate(input,minimumHeight);
  // Reconstruct only fields in the documented schema, never carry untrusted extra properties.
  return { schema:1, ...(input.roofs?{roofs:clone(input.roofs)}:{}),wallThickness:input.wallThickness, wallHeight:input.wallHeight, ...(input.exteriorWallThickness===undefined?{}:{exteriorWallThickness:input.exteriorWallThickness}),
    ...(input.wallSpecs?{wallSpecs:clone(input.wallSpecs)}:{}),
    ...(input.materials===undefined?{}:{materials:clone(input.materials)}),
    ...(input.levels===undefined?{}:{levels:input.levels.map(({id,name,kind,elevation,floor,elevationEstimated,buildingId})=>({id,name,kind,elevation,...(buildingId?{buildingId}:{}),floor:decode(JSON.stringify(floor),kind==='basement'?1000:1800),...(elevationEstimated===undefined?{}:{elevationEstimated})}))}),
    ...(input.externalStairs===undefined?{}:{externalStairs:input.externalStairs.map(({id,levelId,doorId,wallId,offset,width,run,direction,estimated})=>({id,levelId,doorId,wallId,offset,width,run,direction,estimated}))}),
    ...(input.outbuildings===undefined?{}:{outbuildings:input.outbuildings.map(({id,name,floor,dimensionsEstimated,attic,atticLevel,roofs})=>({id,name,...(roofs?{roofs:clone(roofs)}:{}),
      ...(atticLevel?{atticLevel:{id:atticLevel.id,name:atticLevel.name,kind:atticLevel.kind,elevation:atticLevel.elevation,
        ...(atticLevel.elevationEstimated===undefined?{}:{elevationEstimated:atticLevel.elevationEstimated}),floor:decode(JSON.stringify(atticLevel.floor))}}:{}),floor:decode(JSON.stringify(floor)),dimensionsEstimated,...(attic?{attic:clone(attic)}:{})}))}),
    ...(input.services===undefined?{}:{services:clone(input.services)}),
    ...(input.assemblies===undefined?{}:{assemblies:clone(input.assemblies)}),
    ...(input.construction===undefined?{}:{construction:clone(input.construction)}),
    ...(input.indoorPools===undefined?{}:{indoorPools:clone(input.indoorPools)}),
    ...(input.lifts===undefined?{}:{lifts:clone(input.lifts)}),
    ...(input.staircases===undefined?{}:{staircases:clone(input.staircases)}),
    ...(input.balconies===undefined?{}:{balconies:clone(input.balconies)}),
    ...(input.terrain===undefined?{}:{terrain:clone(input.terrain)}),
    ...(input.chimneys===undefined?{}:{chimneys:clone(input.chimneys)}),
    ...(input.objects===undefined?{}:{objects:normalizeObjects(input,input.objects)}),
    ...(input.bays===undefined?{}:{bays:input.bays.map(({id,wallId,offset,chord,rise,dimensionsEstimated})=>({id,wallId,offset,chord,rise,dimensionsEstimated}))}),
    ...(input.accesses===undefined?{}:{accesses:input.accesses.map(({id,fromRoom,levelId,kind,x,y,width,depth,dimensionsEstimated,hingeSide})=>({id,fromRoom,levelId,kind,x,y,width,depth,dimensionsEstimated,...(hingeSide===undefined?{}:{hingeSide})}))}),
    rooms:input.rooms.map(({id,name,x,y,width,depth,outline})=>({id,name,x,y,width,depth,...(outline?{outline:outline.map(({x,y})=>({x,y}))}:{})})),
    openings:input.openings.map(({id,wallId,kind,offset,width,sill,height,operation,framePosition,documents,opensInto})=>({id,wallId,kind,offset,width,sill,height,...(opensInto?{opensInto}:{}),...(documents?{documents:clone(documents)}:{}),...(operation?{operation:cleanOperation(operation)}:{}),...(framePosition?{framePosition}:{})})) };
}
export function sampleBuilding(): Building {
  return {schema:1,wallThickness:200,wallHeight:2700,
    rooms:[{id:'room-1',name:'',x:0,y:0,width:4200,depth:4000},{id:'room-2',name:'',x:4200,y:0,width:3300,depth:4000}],
    openings:[
      {id:'door-1',wallId:'room-1:south',kind:'door',offset:1300,width:900,sill:0,height:2100},
      {id:'door-2',wallId:'room-1:east',kind:'door',offset:1500,width:900,sill:0,height:2100},
      {id:'window-1',wallId:'room-1:north',kind:'window',offset:1500,width:1500,sill:900,height:1200},
      {id:'window-2',wallId:'room-2:north',kind:'window',offset:1000,width:1200,sill:900,height:1200},
    ]};
}
export function emptyBuilding(): Building { return {schema:1,rooms:[],openings:[],wallThickness:200,wallHeight:2700}; }
export function pointAlong(wall: Wall, distance: number): Point {
  if(wall.curve){
    if(distance<=0)return wall.a;if(distance>=wall.length)return wall.b;
    const c=wall.curve,angle=-c.halfAngle+distance/c.radius;
    return {x:c.center.x+c.radius*(c.outward.x*Math.cos(angle)+c.tangent.x*Math.sin(angle)),y:c.center.y+c.radius*(c.outward.y*Math.cos(angle)+c.tangent.y*Math.sin(angle))};
  }
  return {x:wall.a.x+(wall.b.x-wall.a.x)*distance/wall.length,y:wall.a.y+(wall.b.y-wall.a.y)*distance/wall.length};
}
export function roomArea(room: Room): number { return roomCells(room).reduce((area,c)=>area+c.width*c.depth,0)/1_000_000; }
// Half of every surrounding wall lies inside its centre-line room polygon.
// Subtract the union of the square-capped wall strips from the disjoint
// rectangular floor cells; corner overlaps are removed only once.
export function netRoomArea(room:Room,wallThickness:number,walls?:Wall[]):number{
  let cells=roomCells(room);
  const pts=roomOutline(room);
  const edges=walls?walls.filter(w=>w.roomIds.includes(room.id)):pts.map((a,i)=>({a,b:pts[(i+1)%pts.length],thickness:wallThickness}));
  for(const {a,b,thickness} of edges){
    const half=thickness/2;
    const left=Math.min(a.x,b.x)-half,right=Math.max(a.x,b.x)+half;
    const top=Math.min(a.y,b.y)-half,bottom=Math.max(a.y,b.y)+half;
    cells=cells.flatMap(c=>{
      const x0=Math.max(c.x,left),x1=Math.min(c.x+c.width,right);
      const y0=Math.max(c.y,top),y1=Math.min(c.y+c.depth,bottom);
      if(x0>=x1||y0>=y1)return [c];
      return [
        {x:c.x,y:c.y,width:c.width,depth:y0-c.y},
        {x:c.x,y:y1,width:c.width,depth:c.y+c.depth-y1},
        {x:c.x,y:y0,width:x0-c.x,depth:y1-y0},
        {x:x1,y:y0,width:c.x+c.width-x1,depth:y1-y0}
      ].filter(p=>p.width>0&&p.depth>0);
    });
  }
  return cells.reduce((n,c)=>n+c.width*c.depth,0)/1_000_000;
}
export function netRoomDimensions(room:Room,wallThickness:number,walls?:Wall[]):{width:number;depth:number}|null{
  if(roomOutline(room).length!==4||walls?.some(w=>w.curve&&w.roomIds.includes(room.id)))return null;
  if(!walls)return {width:Math.max(0,room.width-wallThickness),depth:Math.max(0,room.depth-wallThickness)};
  const edges=walls.filter(w=>w.roomIds.includes(room.id));
  const half=(axis:'x'|'y',v:number)=>{
    const matching=edges.filter(w=>w.a[axis]===v&&w.b[axis]===v);
    const values=[...new Set(matching.map(w=>w.thickness/2+(w.lining?.[room.id]??0)))];
    return values.length===1?values[0]:NaN;
  };
  const width=room.width-half('x',room.x)-half('x',room.x+room.width);
  const depth=room.depth-half('y',room.y)-half('y',room.y+room.depth);
  return Number.isFinite(width)&&Number.isFinite(depth)?{width:Math.max(0,width),depth:Math.max(0,depth)}:null;
}
export function roomNetArea(building:Building,r:Room,walls=wallsOf(building)):number{
  if(walls.some(w=>w.lining?.[r.id]))return faceArea(clearRoomFaces(building,r.id,walls,false));
  const arcs=walls.filter(w=>w.curve&&w.roomIds.includes(r.id));
  if(!arcs.length)return netRoomArea(r,building.wallThickness,walls);
  let area=netRoomArea(r,building.wallThickness,baseWallsOf(building));
  for(const w of arcs){
    const c=w.curve!,radius=c.radius-w.thickness/2;
    const d=c.radius*Math.cos(c.halfAngle)-w.thickness/2;
    if(radius>0&&Math.abs(d)<radius)area+=(radius*radius*Math.acos(d/radius)-d*Math.sqrt(radius*radius-d*d))/1_000_000;
  }
  return area;
}
function envelope(building:Building,walls:Wall[]){
  const exterior=walls.filter(w=>w.roomIds.length===1);
  if(!exterior.length)return boundsOf(building);
  const points=exterior.flatMap(w=>[w.a,w.b,pointAlong(w,w.length/2)].map(p=>({p,t:w.thickness/2})));
  const x=Math.min(...points.map(({p,t})=>p.x-t)),y=Math.min(...points.map(({p,t})=>p.y-t));
  return {x,y,width:Math.max(...points.map(({p,t})=>p.x+t))-x,height:Math.max(...points.map(({p,t})=>p.y+t))-y};
}
export function outerBoundsOf(building:Building){return envelope(building,wallsOf(building));}
export function coreBoundsOf(building:Building){return envelope(building,baseWallsOf(building));}
export function boundsOf(building: Building) {
  if(!building.rooms.length) return {x:0,y:0,width:5000,height:4000};
  const x=Math.min(...building.rooms.map(r=>r.x)),y=Math.min(...building.rooms.map(r=>r.y));
  return {x,y,width:Math.max(...building.rooms.map(r=>r.x+r.width))-x,height:Math.max(...building.rooms.map(r=>r.y+r.depth))-y};
}

// Presentation-only composite of independent ground footprints. Never persist as the root model.
export function siteGround(building:Building):Building{
  if(!building.outbuildings?.length)return building;
  const assemblies=[...(building.assemblies??[]),...building.outbuildings.flatMap(o=>o.floor.assemblies??[])];
  return {...building,...(assemblies.length?{assemblies}:{}),bays:[...(building.bays??[]),...building.outbuildings.flatMap(o=>o.floor.bays??[])],rooms:[...building.rooms,...building.outbuildings.flatMap(o=>o.floor.rooms)],openings:[...building.openings,...building.outbuildings.flatMap(o=>o.floor.openings)]};
}

// Plan-view outline for a dog-leg external basement access: bottom landing at
// the doorway and a flight parallel to the façade. Schematic, not a stair design.
export function externalStairPlans(building:Building,levelId:string){
  return (building.externalStairs??[]).filter(s=>levelId==='ground'||s.levelId===levelId).flatMap(s=>{
    const level=building.levels?.find(l=>l.id===s.levelId),wall=level&&wallsOf(level.floor).find(w=>w.id===s.wallId),door=level?.floor.openings.find(o=>o.id===s.doorId);if(!level||!wall||!door)return [];
    const a=pointAlong(wall,s.offset),b=pointAlong(wall,s.offset+door.width),normal=inwardNormal(level.floor,wall),t={x:(b.x-a.x)/door.width,y:(b.y-a.y)/door.width},dir=s.direction==='toward-end'?1:-1;
    const center={x:(a.x+b.x)/2-normal.x*wall.thickness/2,y:(a.y+b.y)/2-normal.y*wall.thickness/2};
    const p=(along:number,out:number)=>({x:center.x+t.x*along-normal.x*out,y:center.y+t.y*along-normal.y*out});
    const low=-s.width/2,high=s.width/2,start=dir*high,end=start+dir*s.run;
    return [{id:s.id,estimated:s.estimated,landing:[p(low,0),p(high,0),p(high,s.width),p(low,s.width)],flight:[p(start,0),p(end,0),p(end,s.width),p(start,s.width)],steps:Array.from({length:8},(_,i)=>[p(start+(end-start)*(i+1)/9,0),p(start+(end-start)*(i+1)/9,s.width)]),direction:[p(end,s.width/2),p(start,s.width/2)],elevation:level.elevation}];
  });
}


// Only unmigrated legacy attics have to derive a floor from the detached footprint.
export function annexAtticLevel(outbuilding:Outbuilding):Level|undefined{
  if(outbuilding.atticLevel)return outbuilding.atticLevel;
  const a=outbuilding.attic;if(!a)return;
  const r=outbuilding.floor.rooms[0],id=a.id+'-room';
  const floor:Building={schema:1,wallThickness:outbuilding.floor.wallThickness,wallHeight:Math.max(1800,a.rise),exteriorWallThickness:outbuilding.floor.exteriorWallThickness,rooms:[{id,name:a.name,x:r.x,y:r.y,width:r.width,depth:r.depth}],openings:[{id:a.doorId,wallId:id+':north',kind:'door',offset:Math.round((r.width-a.doorWidth)/2),width:a.doorWidth,sill:0,height:a.doorHeight,framePosition:'exterior-face'}]};
  return {id:a.id,name:a.name,kind:'attic',elevation:outbuilding.floor.wallHeight,floor,elevationEstimated:a.dimensionsEstimated};
}
export function allLevels(building:Building):Level[]{
  return [...(building.levels??[]),...(building.outbuildings??[]).flatMap(o=>{const level=annexAtticLevel(o);
    const ground:Level={id:o.id,name:o.name,kind:'garage',elevation:0,floor:o.floor};
    return [...(level?[level]:[]),ground];})];
}
export type ChimneyView=Chimney&{bottom:number;top:number;finishOffset?:number};
export function chimneyView(building:Building,levelId?:string):ChimneyView[]{
  const levels=allLevels(building),level=levels.find(l=>l.id===levelId);
  return (building.chimneys??[]).flatMap(c=>{
    const base=c.baseLevelId==='ground'?0:levels.find(l=>l.id===c.baseLevelId)?.elevation;if(base===undefined)return [];
    if(levelId===undefined)return [{...c,bottom:base,top:c.topElevation}];
    const elevation=level?.elevation??0,b=outerBoundsOf(level?.floor??siteGround(building));
    if(c.x+c.width/2<b.x||c.x-c.width/2>b.x+b.width||c.y+c.depth/2<b.y||c.y-c.depth/2>b.y+b.height)return [];
    const bottom=Math.max(base,elevation),top=Math.min(c.topElevation,elevation+(level?.kind==='attic'?10000:level?.floor.wallHeight??building.wallHeight));
    return top>bottom?[{...c,bottom:bottom-elevation,top:top-elevation,...(c.finish?{finishOffset:bottom}:{})}]:[];
  });
}

// The historic ladder enters through a north gable. Follow edits to its
// actual door, independently of the shape or height of the floor below.
export function ladderAnchor(o:Outbuilding){
  const level=annexAtticLevel(o);
  const door=level?.floor.openings.find(d=>d.id===o.attic?.doorId);
  const wall=level&&wallsOf(level.floor).find(w=>w.id===door?.wallId);
  if(!level||!door||!wall||wall.curve||wall.roomIds.length!==1||wall.a.y!==wall.b.y||
    inwardNormal(level.floor,wall).y!==1)throw Error('invalid-ladder-door');
  return {x:wall.a.x+door.offset+door.width/2,y:wall.a.y-wall.thickness/2,z:level.elevation};
}

// Common estimated ladder endpoints: foot on grade, upper end at the attic sill.
export function annexLadderGeometry(annex:Outbuilding){
  const b=ladderAnchor(annex),x=b.x,h=b.z;
  return {foot:{x,y:b.y-Math.max(650,Math.round(h*.29)),z:0},top:{x,y:b.y-15,z:h},width:annex.attic?.ladderWidth??500};
}
export function annexLadderPlans(building:Building,levelId:string){
  return (building.outbuildings??[]).flatMap(o=>{
    const a=o.attic;if(!a||levelId!=='ground'&&levelId!==a.id)return [];
    const g=annexLadderGeometry(o);
    return [{id:a.id,x:g.foot.x-g.width/2,y:g.foot.y,width:g.width,depth:g.top.y-g.foot.y,estimated:a.dimensionsEstimated}];
  });
}
