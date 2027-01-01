// Canonical plan geometry: integer millimetres, x right, y down, z up.
// Rectangular and simple orthogonal polygon rooms; shared edges are physical walls.
export type Room = { id: string; name: string; x: number; y: number; width: number; depth: number; outline?: Point[] };
export type OpeningOperation =
  | {type:'tilt-turn';hingeSide:'left'|'right';direction:'inward';view:'inside'}
  | {type:'asymmetric-double';passiveSide:'left'|'right';passiveWidth:number;passiveOpenable:boolean;passiveHandle:boolean;direction:'inward';view:'outside'};
export type Opening = { id: string; wallId: string; kind: 'door' | 'window' | 'passage'; offset: number; width: number; sill: number; height: number; operation?:OpeningOperation; framePosition?:'exterior-face'|'center' };
export type Building = { schema: 1; rooms: Room[]; openings: Opening[]; wallThickness: number; wallHeight: number; exteriorWallThickness?: number; levels?: Level[]; accesses?: AtticAccess[] };
// An attic is a level footprint only; the roof, usable height and slab are not yet specified.
export type Level = {id:string; name:string; kind:"attic"; elevation:number; floor:Building};
export type AccessKind='folding-wood-ladder'|'folding-metal-ladder'|'telescopic-ladder'|'fixed-stair';
export type AtticAccess={id:string;fromRoom:string;levelId:string;kind:AccessKind;x:number;y:number;width:number;depth:number;dimensionsEstimated:boolean};
export type Point = { x: number; y: number };
export type Wall = { id: string; a: Point; b: Point; roomIds: string[]; length: number; thickness: number };
export type Command =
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
  | { type: 'addLevel'; id:string; name:string; kind:'attic'; elevation:number; room:Room }
  | { type: 'removeLevel'; id:string }
  | { type: 'addAtticAccess'; access:AtticAccess }
  | { type: 'updateAtticAccess'; id:string; patch:Partial<Pick<AtticAccess,'kind'|'x'|'y'|'width'|'depth'|'dimensionsEstimated'>> }
  | { type: 'removeAtticAccess'; id:string };

const MAX = 100_000;
const integer = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const idValid = (s: unknown): s is string => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
const requireValid = (condition: unknown): void => { if (!condition) throw new Error('invalid-model'); };
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const key = (a: Point, b: Point) => `${a.x},${a.y}:${b.x},${b.y}`;
export function wallsOf(building: Building): Wall[] {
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
  return [...walls.values()].map(w=>({...w,thickness:w.roomIds.length===1?(building.exteriorWallThickness??building.wallThickness):building.wallThickness}));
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
function roomCells(r:Room):Cell[]{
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
function rectangleInside(a:Cell,r:Room,walls:Wall[]):boolean{
  const area=roomCells(r).reduce((n,c)=>n+Math.max(0,overlap(a.x,a.x+a.width,c.x,c.x+c.width))*Math.max(0,overlap(a.y,a.y+a.depth,c.y,c.y+c.depth)),0);
  return area===a.width*a.depth&&!walls.filter(w=>w.roomIds.includes(r.id)).some(w=>{
    const t=w.thickness/2;
    return overlap(a.x,a.x+a.width,Math.min(w.a.x,w.b.x)-t,Math.max(w.a.x,w.b.x)+t)>0&&
      overlap(a.y,a.y+a.depth,Math.min(w.a.y,w.b.y)-t,Math.max(w.a.y,w.b.y)+t)>0;
  });
}
function cleanOperation(op:OpeningOperation):OpeningOperation{
  return op.type==='tilt-turn'?{type:op.type,hingeSide:op.hingeSide,direction:op.direction,view:op.view}:
    {type:op.type,passiveSide:op.passiveSide,passiveWidth:op.passiveWidth,passiveOpenable:op.passiveOpenable,passiveHandle:op.passiveHandle,direction:op.direction,view:op.view};
}
export function inwardNormal(building:Building,w:Wall):Point{
  const r=building.rooms.find(r=>r.id===w.roomIds[0]);
  const m=pointAlong(w,w.length/2),n=w.a.x===w.b.x?{x:1,y:0}:{x:0,y:1};
  if(!r)return n;
  const cells=roomCells(r);
  const inside=cells.some(c=>m.x+n.x>=c.x&&m.x+n.x<=c.x+c.width&&m.y+n.y>=c.y&&m.y+n.y<=c.y+c.depth);
  return inside?n:{x:-n.x,y:-n.y};
}
export function openingFrame(building:Building,w:Wall,o:Opening,frameDepth=0):{a:Point;b:Point}{
  const n=inwardNormal(building,w),offset=o.framePosition==='exterior-face'?-w.thickness/2+frameDepth/2:0;
  const shift=(p:Point)=>({x:p.x+n.x*offset,y:p.y+n.y*offset});
  return {a:shift(pointAlong(w,o.offset)),b:shift(pointAlong(w,o.offset+o.width))};
}
export function openingLeaves(building:Building,w:Wall,o:Opening,frameDepth=0):{hinge:Point;latch:Point;tip:Point;sweep:number;passive:boolean}[]{
  const op=o.operation;if(!op)return [];
  const n=inwardNormal(building,w),{a,b}=openingFrame(building,w,o,frameDepth);
  const insideLeftAtA=(b.x-a.x)*(-n.y)+(b.y-a.y)*n.x<0;
  const leaf=(hinge:Point,latch:Point,passive:boolean)=>{
    const dx=latch.x-hinge.x,dy=latch.y-hinge.y,length=Math.hypot(dx,dy);
    return {hinge,latch,tip:{x:hinge.x+n.x*length,y:hinge.y+n.y*length},sweep:dx*n.y-dy*n.x>0?1:0,passive};
  };
  if(op.type==='tilt-turn'){
    const hingeAtA=op.hingeSide==='left'?insideLeftAtA:!insideLeftAtA;
    return [hingeAtA?leaf(a,b,false):leaf(b,a,false)];
  }
  const outsideLeftAtA=!insideLeftAtA;
  const passiveAtA=op.passiveSide==='left'?outsideLeftAtA:!outsideLeftAtA;
  const ratio=op.passiveWidth/o.width,split=passiveAtA?ratio:1-ratio;
  const joint={x:a.x+(b.x-a.x)*split,y:a.y+(b.y-a.y)*split};
  return [leaf(passiveAtA?a:b,joint,true),leaf(passiveAtA?b:a,joint,false)];
}
export function roomLabelPoint(r:Room):Point{
  const c=roomCells(r).sort((a,b)=>b.width*b.depth-a.width*a.depth)[0];
  return {x:c.x+c.width/2,y:c.y+c.depth/2};
}
export function validate(building: Building): void {
  requireValid(building && building.schema === 1 && Array.isArray(building.rooms) && Array.isArray(building.openings));
  requireValid(building.rooms.length <= 100 && building.openings.length <= 500);
  requireValid(integer(building.wallThickness,50,1000) && integer(building.wallHeight,1800,6000));
  requireValid(building.exteriorWallThickness===undefined||integer(building.exteriorWallThickness,50,1000));
  if(building.levels!==undefined){
    requireValid(Array.isArray(building.levels)&&building.levels.length<=8);
    const levelIds=new Set<string>(),elevations=new Set<number>();
    for(const level of building.levels){
      requireValid(level&&idValid(level.id)&&level.id!=='ground'&&!levelIds.has(level.id)&&
        typeof level.name==='string'&&level.name.length<=120&&level.kind==='attic'&&
        integer(level.elevation,building.wallHeight,50000)&&!elevations.has(level.elevation));
      levelIds.add(level.id);elevations.add(level.elevation);
      requireValid(level.floor&&level.floor.levels===undefined&&level.floor.accesses===undefined);
      validate(level.floor);
      requireValid(level.floor.rooms.length===1&&level.floor.openings.length===0);
    }
  }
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
  const wallList=wallsOf(building);
  const walls = new Map(wallList.map(w=>[w.id,w]));
  if(building.accesses!==undefined){
    requireValid(Array.isArray(building.accesses)&&building.accesses.length<=30);
    for(const a of building.accesses){
      requireValid(a&&idValid(a.id)&&!ids.has(a.id)&&['folding-wood-ladder','folding-metal-ladder','telescopic-ladder','fixed-stair'].includes(a.kind)&&
        integer(a.x,-MAX,MAX)&&integer(a.y,-MAX,MAX)&&integer(a.width,200,MAX)&&integer(a.depth,200,MAX)&&typeof a.dimensionsEstimated==='boolean');
      ids.add(a.id);
      const r=building.rooms.find(r=>r.id===a.fromRoom),level=building.levels?.find(l=>l.id===a.levelId);
      requireValid(r&&level&&rectangleInside(a,r!,wallList)&&rectangleInside(a,level!.floor.rooms[0],wallsOf(level!.floor)));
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
    if(o.kind==='passage')requireValid(o.operation===undefined&&o.framePosition===undefined&&o.sill===0);
    if(o.framePosition!==undefined)requireValid(o.framePosition==='center'||(o.framePosition==='exterior-face'&&w?.roomIds.length===1));
    if(o.operation!==undefined){
      const op=o.operation;
      requireValid(op&&w?.roomIds.length===1&&op.direction==='inward');
      if(op.type==='tilt-turn')requireValid(o.kind==='window'&&op.view==='inside'&&(op.hingeSide==='left'||op.hingeSide==='right'));
      else if(op.type==='asymmetric-double')requireValid(o.kind==='door'&&op.view==='outside'&&(op.passiveSide==='left'||op.passiveSide==='right')&&integer(op.passiveWidth,200,o.width-200)&&typeof op.passiveOpenable==='boolean'&&typeof op.passiveHandle==='boolean');
      else requireValid(false);
    }
    requireValid(integer(o.sill,0,building.wallHeight) && integer(o.height,200,building.wallHeight) && o.sill+o.height<=building.wallHeight && (o.kind==='window'||o.sill===0));
  }
  for(let i=0;i<building.openings.length;i++) for(let j=i+1;j<building.openings.length;j++){
    const a=building.openings[i],b=building.openings[j];
    requireValid(a.wallId!==b.wallId || overlap(a.offset,a.offset+a.width,b.offset,b.offset+b.width)<=0);
  }
}
export function applyCommand(building: Building, command: Command): Building {
  const next=clone(building);
  switch(command.type){
    case 'addRoom': next.rooms.push(clone(command.room)); break;
    case 'updateRoom': {
      const index=next.rooms.findIndex(r=>r.id===command.id);
      requireValid(index>=0);
      const previous=next.rooms[index];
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
      requireValid(!room!.outline); // Polygon partition requires an explicit future operation.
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
      validate(next);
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
      const floor:Building={schema:1,rooms:[clone(command.room)],openings:[],wallThickness:next.wallThickness,wallHeight:next.wallHeight,
        ...(next.exteriorWallThickness===undefined?{}:{exteriorWallThickness:next.exteriorWallThickness})};
      next.levels=[...(next.levels??[]),{id:command.id,name:command.name,kind:command.kind,elevation:command.elevation,floor}].sort((a,b)=>a.elevation-b.elevation);
      break;
    }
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
    case 'exteriorWallThickness':next.exteriorWallThickness=command.thickness;break;
    case 'wallDimensions': next.wallThickness=command.thickness; next.wallHeight=command.height; break;
    default: throw new Error('invalid-command');
  }
  validate(next);
  // Never silently move a shared wall's opening to a different wall as the topology changes.
  const before=wallsOf(building),after=wallsOf(next);
  for (const o of next.openings) {
    const old=before.find(w=>w.id===o.wallId), updated=after.find(w=>w.id===o.wallId);
    if (old) {
      requireValid(updated && old.roomIds.length===updated.roomIds.length && old.roomIds.every(id=>updated.roomIds.includes(id)));
      if(command.type==='setRoomOutline')requireValid(updated && old.a.x===updated.a.x&&old.a.y===updated.a.y&&old.b.x===updated.b.x&&old.b.y===updated.b.y);
    }
  }
  return next;
}
export function encode(building: Building): string { validate(building); return JSON.stringify(building,null,2); }
export function decode(text: string): Building {
  requireValid(text.length <= 1_000_000);
  const input=JSON.parse(text) as Building;
  validate(input);
  // Reconstruct only fields in the documented schema, never carry untrusted extra properties.
  return { schema:1, wallThickness:input.wallThickness, wallHeight:input.wallHeight, ...(input.exteriorWallThickness===undefined?{}:{exteriorWallThickness:input.exteriorWallThickness}),
    ...(input.levels===undefined?{}:{levels:input.levels.map(({id,name,kind,elevation,floor})=>({id,name,kind,elevation,floor:decode(JSON.stringify(floor))}))}),
    ...(input.accesses===undefined?{}:{accesses:input.accesses.map(({id,fromRoom,levelId,kind,x,y,width,depth,dimensionsEstimated})=>({id,fromRoom,levelId,kind,x,y,width,depth,dimensionsEstimated}))}),
    rooms:input.rooms.map(({id,name,x,y,width,depth,outline})=>({id,name,x,y,width,depth,...(outline?{outline:outline.map(({x,y})=>({x,y}))}:{})})),
    openings:input.openings.map(({id,wallId,kind,offset,width,sill,height,operation,framePosition})=>({id,wallId,kind,offset,width,sill,height,...(operation?{operation:cleanOperation(operation)}:{}),...(framePosition?{framePosition}:{})})) };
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
  if(roomOutline(room).length!==4)return null;
  if(!walls)return {width:Math.max(0,room.width-wallThickness),depth:Math.max(0,room.depth-wallThickness)};
  const edges=walls.filter(w=>w.roomIds.includes(room.id));
  const half=(axis:'x'|'y',v:number)=>{
    const matching=edges.filter(w=>w.a[axis]===v&&w.b[axis]===v);
    const values=[...new Set(matching.map(w=>w.thickness/2))];
    return values.length===1?values[0]:NaN;
  };
  const width=room.width-half('x',room.x)-half('x',room.x+room.width);
  const depth=room.depth-half('y',room.y)-half('y',room.y+room.depth);
  return Number.isFinite(width)&&Number.isFinite(depth)?{width:Math.max(0,width),depth:Math.max(0,depth)}:null;
}
export function outerBoundsOf(building:Building){
  const walls=wallsOf(building).filter(w=>w.roomIds.length===1);
  if(!walls.length)return boundsOf(building);
  const x=Math.min(...walls.map(w=>Math.min(w.a.x,w.b.x)-w.thickness/2));
  const y=Math.min(...walls.map(w=>Math.min(w.a.y,w.b.y)-w.thickness/2));
  return {x,y,width:Math.max(...walls.map(w=>Math.max(w.a.x,w.b.x)+w.thickness/2))-x,
    height:Math.max(...walls.map(w=>Math.max(w.a.y,w.b.y)+w.thickness/2))-y};
}
export function boundsOf(building: Building) {
  if(!building.rooms.length) return {x:0,y:0,width:5000,height:4000};
  const x=Math.min(...building.rooms.map(r=>r.x)),y=Math.min(...building.rooms.map(r=>r.y));
  return {x,y,width:Math.max(...building.rooms.map(r=>r.x+r.width))-x,height:Math.max(...building.rooms.map(r=>r.y+r.depth))-y};
}
