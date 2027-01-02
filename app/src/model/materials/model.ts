import type {Building,Wall} from '../building';

export const patterns=['solid','plaster','stone','brick','wood','tile','subway','laminate','parquet'] as const;
export type Finish={
  material:string; color:string; pattern:typeof patterns[number];
  width:number; height:number; angle:number; scale?:number; grout?:number; relief?:number; roughness?:number;
};
export type Patch={finish:Finish; start?:number; end?:number; bottom?:number; top?:number};
export type Layer={material:string|null; role:string|null; thickness:number|null; status:'known'|'estimated'|'unknown'};
export type Treatment=
  | {type:'setWallFace'; wallId:string; side:string; patches:Patch[]}
  | {type:'setWallLayers'; wallId:string; layers:Layer[]}
  | {type:'setCeilingFinish'; roomId:string; finish:Finish|null}
  | {type:'setFloorFinish'; roomId:string; finish:Finish|null};
export type MaterialCommand=Treatment & {levelId:string};

function check(ok:unknown):asserts ok {if(!ok)throw new Error('invalid-material');}
function fields(x:object,required:string[],optional:string[]=[]){
  check(x && typeof x==='object'&&!Array.isArray(x)&&required.every(k=>Object.hasOwn(x,k))&&
    Object.keys(x).every(k=>required.includes(k)||optional.includes(k)));
}
const label=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=100&&!/[\x00-\x1f]/.test(v);
const mm=(v:number)=>Number.isSafeInteger(v)&&v>0;
export function validateFinish(f:Finish){
  fields(f,['material','color','pattern','width','height','angle'],['scale','grout','relief','roughness']);
  const range=(n:number|undefined,min:number,max:number)=>n===undefined||Number.isFinite(n)&&n>=min&&n<=max;
  check(range(f.scale,.1,10)&&range(f.grout,0,50)&&range(f.relief,0,10)&&range(f.roughness,0,1));
  check(label(f.material)&&typeof f.color==='string'&&/^#[a-fA-F0-9]{6}$/.test(f.color)&&patterns.includes(f.pattern));
  check((f.grout??0)<Math.min(f.width,f.height));
  check([f.width,f.height].every(n=>mm(n)&&n>=10&&n<=20000)&&Number.isInteger(f.angle)&&f.angle>=0&&f.angle<360);
}
function key(t:Treatment){
  return JSON.stringify([t.type,'roomId' in t?t.roomId:t.wallId,t.type==='setWallFace'?t.side:null]);
}
function validateShape(t:Treatment){
  check(t&&typeof t==='object');
  if(t.type==='setFloorFinish'||t.type==='setCeilingFinish'){
    fields(t,['type','roomId','finish']);
    check(label(t.roomId));
    if(t.finish!==null)validateFinish(t.finish);
    return;
  }
  check(label(t.wallId));
  if(t.type==='setWallLayers'){
    fields(t,['type','wallId','layers']);
    check(Array.isArray(t.layers)&&t.layers.length<=32);
    for(const l of t.layers){
      fields(l,['material','role','thickness','status']);
      check((l.material===null||label(l.material))&&(l.role===null||label(l.role)));
      check(l.thickness===null?l.status==='unknown':mm(l.thickness)&&['known','estimated'].includes(l.status));
    }
  }else{
    check(t.type==='setWallFace');
    fields(t,['type','wallId','side','patches']);
    check(label(t.side)&&Array.isArray(t.patches)&&t.patches.length<=32);
    for(const p of t.patches){
      fields(p,['finish'],['start','end','bottom','top']);
      validateFinish(p.finish);
      for(const n of [p.start,p.end,p.bottom,p.top])check(n===undefined||Number.isSafeInteger(n)&&n>=0);
      check((p.start??0)<(p.end??Infinity)&&(p.bottom??0)<(p.top??Infinity));
    }
  }
}
function empty(t:Treatment){
  return 'roomId' in t?!t.finish:t.type==='setWallFace'?!t.patches.length:!t.layers.length;
}
export function parseMaterial(c:MaterialCommand){
  const {levelId,...t}=c;
  check(label(levelId));
  validateShape(t);
  return c;
}
export function setMaterial(b:Building,c:MaterialCommand){
  const {levelId,...t}=parseMaterial(c);
  const floor=levelId==='ground'?b:b.levels?.find(l=>l.id===levelId)?.floor??b.outbuildings?.find(o=>o.id===levelId)?.floor??b.outbuildings?.find(o=>o.atticLevel?.id===levelId)?.atticLevel?.floor;
  check(floor);
  const items=(floor.materials??[]).filter(i=>key(i)!==key(t));
  if(!empty(t))items.push(structuredClone(t));
  if(items.length)floor.materials=items;
  else delete floor.materials;
}
export function validateMaterials(b:Building,walls:Map<string,Wall>){
  if(b.materials===undefined)return;
  check(Array.isArray(b.materials)&&b.materials.length<=512);
  const seen=new Set<string>();
  for(const t of b.materials){
    validateShape(t);
    check(!empty(t)&&!seen.has(key(t)));
    seen.add(key(t));
    if(t.type==='setFloorFinish'||t.type==='setCeilingFinish'){
      check(b.rooms.some(r=>r.id===t.roomId));
      continue;
    }
    const w=walls.get(t.wallId);
    check(w);
    if(t.type==='setWallFace'){
      check(t.side==='outside'?w.roomIds.length===1:w.roomIds.some(id=>t.side==='room:'+id));
      for(const p of t.patches)check((p.end??w.length)<=w.length&&(p.start??0)<w.length&&
        (p.top??b.wallHeight)<=b.wallHeight&&(p.bottom??0)<b.wallHeight);
    }else{
      const sum=t.layers.reduce((n,l)=>n+(l.thickness??0),0);
      check(t.layers.some(l=>l.thickness===null)?sum<w.thickness:sum===w.thickness);
    }
  }
}
export function floorFinish(b:Building,id:string){
  for(const t of b.materials??[])if(t.type==='setFloorFinish'&&t.roomId===id)return t.finish;
}
