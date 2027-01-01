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
// Validate each incoming object against earlier members of the group, then
// normalize the final list once, including project capacity and coordinate bounds.
export function applyObjectGroup(b:Building,items:ObjectCommand[]){
  const ctx=context(b);
  const result=items.reduce((objects,item)=>applyObject(objects,item,ctx),b.objects??[]);
  return normalizeObjects(b,result);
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

// Stack only coincident, vertically adjacent washer/dryer pairs; separate appliances stay separate.
export function laundryPlanObjects(objects:PlacedObject[]){
  const partner=(dryer:PlacedObject)=>objects.find(w=>w.item.type==='washer'&&w.position.levelId===dryer.position.levelId&&w.position.x===dryer.position.x&&w.position.y===dryer.position.y&&w.item.rotation===dryer.item.rotation&&Math.abs(w.position.z+Number(w.item.parameters.height)-dryer.position.z)<=25);
  const pairs=new Map(objects.filter(o=>o.item.type==='dryer').flatMap(d=>{const w=partner(d);return w?[[d.item.id,w.item.id] as const]:[];}));
  const hidden=new Set(pairs.values());
  return objects.filter(o=>!hidden.has(o.item.id)).map(object=>({object,stacked:pairs.has(object.item.id)}));
}
