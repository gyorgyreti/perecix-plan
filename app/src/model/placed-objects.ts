import {allLevels,type Building} from './building.ts';
import {catalog} from './object-catalog/catalog.mjs';
import {parts,type ShapePart} from './object-catalog/geometry.mjs';
import {applyObject,type ObjectInstance,type ObjectCommand} from './object-catalog/instances.mjs';
export type {ObjectCommand,ObjectInstance};
const context=(b:Building)=>({levels:[{id:'ground',elevation:0},...allLevels(b)],services:b.services??[]});
export function normalizeObjects(b:Building,items:unknown):ObjectInstance[]{
  if(!Array.isArray(items)||items.length>250)throw Error('invalid-objects');
  let result:ObjectInstance[]=[];
  for(const item of items){
    if(!item||typeof item!=='object'||Array.isArray(item))throw Error('invalid-object');
    const {id,...object}=item;
    result=applyObject(result,{type:'addObject',id,object},context(b));
  }
  for(const item of result)if(item.position&&[item.position.x,item.position.y,item.position.z].some(n=>Math.abs(n)>100_000))throw Error('object-position');
  return result;
}
export function applyObjectCommand(b:Building,command:ObjectCommand){
  return normalizeObjects(b,applyObject(b.objects??[],command,context(b)));
}
export type PlacedObject={item:ObjectInstance;label:string;position:{x:number;y:number;z:number;levelId:string};parts:ShapePart[]};
export function placedObjects(b:Building,levelId:string):PlacedObject[]{
  return (b.objects??[]).flatMap(item=>{
    const d=catalog.find(c=>c.id===item.type);if(!d)return [];
    const pos=item.position??(item.link?b.services?.find(s=>s.id===item.link!.systemId)?.devices.find(v=>v.id===item.link!.deviceId)?.position:undefined);
    if(!pos||pos.levelId!==levelId)return [];
    return [{item,label:d.label,position:pos,parts:parts(d,item.parameters)}];
  });
}
