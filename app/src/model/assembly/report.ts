import {levels} from '../platform.ts';
import {wallsOf,type Building} from '../building.ts';
import {hostPlane} from './host.ts';
import {layout} from './layout.ts';
import {takeoff,totals,type Report} from './takeoff.ts';

export function floorLayouts(floor:Building){
  if(!floor.assemblies?.length)return [];
  const walls=wallsOf(floor);
  return floor.assemblies.map(s=>layout(s,hostPlane(floor,s,walls)));
}
export function assemblyReport(b:Building){
  const assemblies:Report[]=levels(b).flatMap(({id:levelId,floor})=>floorLayouts(floor).map(l=>{
    const {id,roomId,phase}=l.spec;
    return {id,levelId,roomId,phase,spec:l.spec,warnings:l.warnings,lines:takeoff(l)};
  }));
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
