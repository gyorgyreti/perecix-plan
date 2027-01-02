import {indoorPlans,poolCuts} from '../indoor-pool.ts';
import {levels} from '../platform.ts';
import {wallsOf,type Building} from '../building.ts';
import {liftCuts,liftPlans} from '../lift.ts';
import {stairPlans} from '../staircase.ts';
import {hostPlane,originalFloor,stairCuts} from './host.ts';
import {layout} from './layout.ts';
import {takeoff,totals,type Report} from './takeoff.ts';

export function floorLayouts(floor:Building,original=false,project=floor,levelId='ground'):ReturnType<typeof layout>[]{
  if(floor.outbuildings?.length&&floor.rooms.some(r=>floor.outbuildings!.some(o=>o.floor.rooms.some(q=>q.id===r.id)))){
    // Combined ground drawing, each detached host retains its own height and wall defaults.
    const detached=floor.outbuildings;
    const rooms=new Set(detached.flatMap(o=>o.floor.rooms.map(r=>r.id)));
    const main={...floor,outbuildings:undefined,rooms:floor.rooms.filter(r=>!rooms.has(r.id)),
      assemblies:floor.assemblies?.filter(a=>!rooms.has(a.roomId))};
    return [...floorLayouts(main,original,project,'ground'),...detached.flatMap(o=>floorLayouts({...o.floor,accesses:floor.accesses},original,project,o.id))];
  }
  if(!floor.assemblies?.length)return [];
  const masks=floor.assemblies.some(s=>s.kind==='ceiling')?[...poolCuts(indoorPlans(project),levelId,true),...stairCuts(stairPlans(project),levelId),...liftCuts(liftPlans(project),levelId,true)]:[];
  const walls=wallsOf(floor);
  const before=originalFloor(floor),oldWalls=wallsOf(before);
  return floor.assemblies.filter(s=>!original||s.phase!=='planned').map(s=>layout(s,original||s.phase==='remove'
    ?hostPlane(before,s,oldWalls,masks):hostPlane(floor,s,walls,masks)));
}
export function assemblyReport(b:Building){
  const assemblies:Report[]=levels(b).flatMap(({id:levelId,floor,elevation})=>{
    const host=elevation===0&&b.accesses?{...floor,accesses:b.accesses}:floor;
    return floorLayouts(host,false,b,levelId).map(l=>{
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
