import {roomCells,wallsOf,type Building,type Room} from '../building.ts';
import {fields,levels,mm,validId} from '../platform.ts';

export const references={wall:'centre',slab:'top',ceiling:'bottom',roof:'underside',balcony:'top',stairs:'top'} as const;
export type Use=keyof typeof references;
export type Material={
  id:string;name:string;color:string;hatch:'solid'|'diagonal'|'cross'|'dots';
  lambda?:number;density?:number;specificHeat?:number;mu?:number;source?:string;confidence?:'known'|'estimated'|'unknown';
};
export type Skin={materialId:string;thickness:number|null;role:'core'|'finish'|'other';function:string;status:'known'|'estimated'|'unknown'};
export type Composite={id:string;name:string;uses:Use[];skins:Skin[]};
export type Target={kind:Use;id:string;owner:string};
type Assignment={target:Target;typeId:string;reference:typeof references[Use]|'suspended';thickness:number;override?:Skin[]};
export type Construction={version:1;materials:Material[];types:Composite[];assignments:Assignment[]};
export const emptyConstruction=():Construction=>({version:1,materials:[],types:[],assignments:[]});
export const targetKey=(t:Target)=>JSON.stringify([t.kind,t.owner,t.id]);
export function total(skins:Skin[]){
  const known=skins.reduce((sum,s)=>sum+(s.thickness??0),0);
  return {known,complete:skins.every(s=>s.thickness!==null)};
}
function check(ok:unknown):asserts ok{if(!ok)throw Error('invalid-construction');}
const label=(s:string)=>typeof s==='string'&&s.trim()&&s.length<=160&&!/[\x00-\x1f]/.test(s);
const statuses=['known','estimated','unknown'];
export function validateCatalog(c:Construction){
  fields(c,'version materials types assignments');
  check(c.version===1);
  for(const list of [c.materials,c.types]){
    check(Array.isArray(list)&&list.length<=256&&new Set(list.map(item=>item.id)).size===list.length);
    check(list.every(item=>validId(item.id)&&label(item.name)));
  }
  for(const m of c.materials){
    fields(m,'id name color hatch','lambda density specificHeat mu source confidence');
    check(typeof m.color==='string'&&/^#[a-fA-F0-9]{6}$/.test(m.color)&&['diagonal','solid','cross','dots'].includes(m.hatch));
    for(const n of [m.lambda,m.density,m.specificHeat,m.mu])check(n===undefined||Number.isFinite(n)&&n>0);
    check((m.source===undefined||label(m.source))&&(m.confidence===undefined||statuses.includes(m.confidence)));
  }
  const ids=new Set(c.materials.map(m=>m.id));
  const skins=(list:Skin[])=>{
    check(Array.isArray(list)&&list.length>=1&&list.length<=48);
    for(const s of list){
      fields(s,'materialId thickness status role function');
      check(ids.has(s.materialId)&&['core','finish','other'].includes(s.role)&&label(s.function));
      check(statuses.includes(s.status)&&(s.status==='unknown'?s.thickness===null:mm(s.thickness!,1,10000)));
    }
    check(total(list).known<=10000);
  };
  for(const t of c.types){
    fields(t,'id name uses skins');
    check(Array.isArray(t.uses)&&t.uses.length>0&&new Set(t.uses).size===t.uses.length&&t.uses.every(k=>typeof k==='string'&&Object.hasOwn(references,k)));
    skins(t.skins);
  }
  check(Array.isArray(c.assignments)&&c.assignments.length<=1024);
  const seen=new Set<string>();
  for(const a of c.assignments){
    fields(a,'target typeId reference thickness','override');
    fields(a.target,'kind id owner');
    const t=c.types.find(t=>t.id===a.typeId),key=targetKey(a.target);
    check(!seen.has(key)&&t&&t.uses.includes(a.target.kind)&&(a.reference===references[a.target.kind]||a.target.kind==='ceiling'&&a.reference==='suspended'));
    seen.add(key);
    check(label(a.target.id)&&label(a.target.owner)&&mm(a.thickness,1,10000));
    if(a.override!==undefined)skins(a.override);
    const sum=total(a.override??t.skins);
    check(sum.complete?sum.known===a.thickness:sum.known<a.thickness);
  }
}
export function validateConstruction(b:Building){
  const c=b.construction;if(c===undefined)return;
  validateCatalog(c);
  const floors=levels(b),wallCache=new Map<string,ReturnType<typeof wallsOf>>();
  const intervals:{room:Room;low:number;high:number;building:string}[]=[];
  for(const {target:{kind,owner,id},reference,thickness} of c.assignments){
    if(kind==='roof'){
      const roofs=owner==='main'?b.roofs:b.outbuildings?.find(v=>v.id===owner)?.roofs;
      check(roofs?.some(v=>v.id===id));continue;
    }
    if(kind==='balcony'||kind==='stairs'){
      const host=(kind==='stairs'?b.staircases:b.balconies)?.find(v=>v.id===id);
      check(owner==='site'&&host?.thickness===thickness);continue;
    }
    const l=floors.find(v=>v.id===owner);check(l);
    if(kind==='wall'){
      if(!wallCache.has(owner))wallCache.set(owner,wallsOf(l.floor));
      check(wallCache.get(owner)!.find(w=>w.id===id)?.thickness===thickness);
      continue;
    }
    const room=l.floor.rooms.find(r=>r.id===id);check(room);
    // Ceiling lining grows above the clear plane. Floor build-up grows down.
    // The same space between storeys cannot be occupied twice.
    if(kind==='ceiling')check(l.kind!=='attic'&&(reference!=='suspended'||thickness<l.floor.wallHeight));
    const low=l.elevation+(kind==='slab'?-thickness:clearHeight(c,owner,id,l.floor.wallHeight)),high=low+thickness;
    const building=b.outbuildings?.find(o=>o.id===owner||o.attic?.id===owner)?.id??b.levels?.find(v=>v.id===owner)?.buildingId??'main';
    // Orthogonal non-rectangular rooms may share a bounding box without
    // sharing any floor area (e.g. a washroom around a separate WC).
    const cells=roomCells(room);
    const overlaps=(r:Room)=>roomCells(r).some(a=>cells.some(d=>
      a.x<d.x+d.width&&d.x<a.x+a.width&&a.y<d.y+d.depth&&d.y<a.y+a.depth));
    check(!intervals.some(i=>i.building===building&&low<i.high&&high>i.low&&overlaps(i.room)));
    intervals.push({low,high,room,building});
    for(const other of floors){
      if(other.id===owner||other.elevation>=high||other.elevation+other.floor.wallHeight<=low)continue;
      const scope=b.outbuildings?.find(o=>o.id===other.id||o.attic?.id===other.id)?.id??b.levels?.find(v=>v.id===other.id)?.buildingId??'main';
      if(scope===building)check(!other.floor.rooms.some(overlaps));
    }
  }
}
export function section(c:Construction|undefined,kind:Use,owner:string,id:string){
  const a=c?.assignments.find(v=>v.target.kind===kind&&v.target.owner===owner&&v.target.id===id);
  if(!a||!c)return [];
  const skins=a.override??c.types.find(t=>t.id===a.typeId)!.skins;
  if(!total(skins).complete)return []; // Never draw an invented thickness.
  let start=0;
  return skins.map(s=>{
    const from=start;start+=s.thickness!;
    return {from,to:start,skin:s,material:c.materials.find(m=>m.id===s.materialId)!};
  });
}

// A suspended lining includes the void, measured down from structural soffit.
export function clearHeight(c:Construction|undefined,levelId:string,roomId:string,structural:number){
  const lining=c?.assignments.find(a=>a.target.kind==='ceiling'&&a.target.owner===levelId&&a.target.id===roomId);
  return structural-(lining?.reference==='suspended'?lining.thickness:0);
}
