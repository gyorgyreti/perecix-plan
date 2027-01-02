import {levels} from '../platform.ts';
import {wallsOf,type Building} from '../building.ts';
import {hostPlane,originalFloor} from './host.ts';
import {layout} from './layout.ts';
import {takeoff,totals,type Report} from './takeoff.ts';

export function floorLayouts(floor:Building,original=false):ReturnType<typeof layout>[]{
  if(floor.outbuildings?.length&&floor.rooms.some(r=>floor.outbuildings!.some(o=>o.floor.rooms.some(q=>q.id===r.id)))){
    // Combined ground drawing, each detached host retains its own height and wall defaults.
    const detached=floor.outbuildings;
    const rooms=new Set(detached.flatMap(o=>o.floor.rooms.map(r=>r.id)));
    const main={...floor,outbuildings:undefined,rooms:floor.rooms.filter(r=>!rooms.has(r.id)),
      assemblies:floor.assemblies?.filter(a=>!rooms.has(a.roomId))};
    return [...floorLayouts(main,original),...detached.flatMap(o=>floorLayouts({...o.floor,accesses:floor.accesses},original))];
  }
  if(!floor.assemblies?.length)return [];
  const walls=wallsOf(floor);
  const before=originalFloor(floor),oldWalls=wallsOf(before);
  return floor.assemblies.filter(s=>!original||s.phase!=='planned').map(s=>layout(s,original||s.phase==='remove'
    ?hostPlane(before,s,oldWalls):hostPlane(floor,s,walls)));
}
export function assemblyReport(b:Building){
  const assemblies:Report[]=levels(b).flatMap(({id:levelId,floor,elevation})=>{
    const host=elevation===0&&b.accesses?{...floor,accesses:b.accesses}:floor;
    return floorLayouts(host).map(l=>{
      const {id,roomId,phase}=l.spec;
      return {id,levelId,roomId,phase,spec:l.spec,warnings:l.warnings,lines:takeoff(l)};
    });
  });
  const planned=assemblies.filter(a=>a.phase==='planned');
  const rooms=new Map<string,Report[]>();
  for(const a of planned){
    const key=JSON.stringify([a.levelId,a.roomId]);
    if(!rooms.has(key))rooms.set(key,[]);
    rooms.get(key)!.push(a);
  }
  return {assemblies,project:totals(planned),rooms:[...rooms.values()].map(list=>({
    levelId:list[0].levelId,roomId:list[0].roomId,lines:totals(list)
  }))};
}
