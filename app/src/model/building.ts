// Canonical plan geometry: integer millimetres, x right, y down, z up.
// Rectangular rooms; shared complete and partial collinear edges are split into physical walls.
export type Room = { id: string; name: string; x: number; y: number; width: number; depth: number };
export type Opening = { id: string; wallId: string; kind: 'door' | 'window'; offset: number; width: number; sill: number; height: number };
export type Building = { schema: 1; rooms: Room[]; openings: Opening[]; wallThickness: number; wallHeight: number };
export type Point = { x: number; y: number };
export type Wall = { id: string; a: Point; b: Point; roomIds: string[]; length: number };
export type Command =
  | { type: 'addRoom'; room: Room }
  | { type: 'updateRoom'; id: string; patch: Partial<Pick<Room, 'name' | 'x' | 'y' | 'width' | 'depth'>> }
  | { type: 'removeRoom'; id: string }
  | { type: 'splitRoom'; id: string; newId: string; axis: 'x' | 'y'; offset: number }
  | { type: 'addOpening'; opening: Opening }
  | { type: 'updateOpening'; id: string; patch: Partial<Omit<Opening,'id'>> }
  | { type: 'removeOpening'; id: string }
  | { type: 'wallDimensions'; thickness: number; height: number };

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
    const x2=r.x+r.width,y2=r.y+r.depth;
    const points=[
      ['north',{x:r.x,y:r.y},{x:x2,y:r.y}],
      ['east',{x:x2,y:r.y},{x:x2,y:y2}],
      ['south',{x:r.x,y:y2},{x:x2,y:y2}],
      ['west',{x:r.x,y:r.y},{x:r.x,y:y2}],
    ] as const;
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
      else walls.set(k,{id:lo===e.start?e.id:`${e.id}:${lo-e.start}`,a,b,roomIds:[e.roomId],length:hi-lo});
    }
  }
  return [...walls.values()];
}
const overlap = (a:number,b:number,c:number,d:number) => Math.min(b,d)-Math.max(a,c);
export function validate(building: Building): void {
  requireValid(building && building.schema === 1 && Array.isArray(building.rooms) && Array.isArray(building.openings));
  requireValid(building.rooms.length <= 100 && building.openings.length <= 500);
  requireValid(integer(building.wallThickness,50,1000) && integer(building.wallHeight,1800,6000));
  const ids = new Set<string>();
  for (const r of building.rooms) {
    requireValid(r && idValid(r.id) && !ids.has(r.id) && typeof r.name === 'string' && r.name.length <= 120);
    ids.add(r.id);
    requireValid(integer(r.x,-MAX,MAX) && integer(r.y,-MAX,MAX) && integer(r.width,1000,MAX) && integer(r.depth,1000,MAX) && r.x+r.width<=MAX && r.y+r.depth<=MAX);
  }
  for (let i=0;i<building.rooms.length;i++) for(let j=i+1;j<building.rooms.length;j++){
    const a=building.rooms[i],b=building.rooms[j];
    const x=overlap(a.x,a.x+a.width,b.x,b.x+b.width), y=overlap(a.y,a.y+a.depth,b.y,b.y+b.depth);
    requireValid(!(x>0 && y>0));
  }
  const walls = new Map(wallsOf(building).map(w=>[w.id,w]));
  for (const o of building.openings) {
    requireValid(o && idValid(o.id) && !ids.has(o.id) && (o.kind==='door'||o.kind==='window'));
    ids.add(o.id);
    const w=walls.get(o.wallId);
    requireValid(w && integer(o.offset,0,MAX) && integer(o.width,200,MAX) && o.offset+o.width<=w.length);
    requireValid(integer(o.sill,0,building.wallHeight) && integer(o.height,200,building.wallHeight) && o.sill+o.height<=building.wallHeight && (o.kind!=='door'||o.sill===0));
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
      next.rooms[index]={ id:previous.id, name:patch.name??previous.name, x:patch.x??previous.x,y:patch.y??previous.y,width:patch.width??previous.width,depth:patch.depth??previous.depth };
      break;
    }
    case 'splitRoom': {
      const room=next.rooms.find(r=>r.id===command.id);
      requireValid(room && idValid(command.newId) && !next.rooms.some(r=>r.id===command.newId) && !next.openings.some(o=>o.id===command.newId));
      requireValid(command.axis==='x'||command.axis==='y');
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
    case 'wallDimensions': next.wallThickness=command.thickness; next.wallHeight=command.height; break;
    default: throw new Error('invalid-command');
  }
  validate(next);
  // Never silently move a shared wall's opening to a different wall as the topology changes.
  const before=wallsOf(building),after=wallsOf(next);
  for (const o of next.openings) {
    const old=before.find(w=>w.id===o.wallId), updated=after.find(w=>w.id===o.wallId);
    if (old) requireValid(updated && old.roomIds.length===updated.roomIds.length && old.roomIds.every(id=>updated.roomIds.includes(id)));
  }
  return next;
}
export function encode(building: Building): string { validate(building); return JSON.stringify(building,null,2); }
export function decode(text: string): Building {
  requireValid(text.length <= 1_000_000);
  const input=JSON.parse(text) as Building;
  validate(input);
  // Reconstruct only fields in the documented schema, never carry untrusted extra properties.
  return { schema:1, wallThickness:input.wallThickness, wallHeight:input.wallHeight,
    rooms:input.rooms.map(({id,name,x,y,width,depth})=>({id,name,x,y,width,depth})),
    openings:input.openings.map(({id,wallId,kind,offset,width,sill,height})=>({id,wallId,kind,offset,width,sill,height})) };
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
export function roomArea(room: Room): number { return room.width*room.depth/1_000_000; }
export function boundsOf(building: Building) {
  if(!building.rooms.length) return {x:0,y:0,width:5000,height:4000};
  const x=Math.min(...building.rooms.map(r=>r.x)),y=Math.min(...building.rooms.map(r=>r.y));
  return {x,y,width:Math.max(...building.rooms.map(r=>r.x+r.width))-x,height:Math.max(...building.rooms.map(r=>r.y+r.depth))-y};
}
