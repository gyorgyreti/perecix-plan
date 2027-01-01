import type {Opening, Wall} from './building.ts';

export const materials=['wood','aluminium','pvc'] as const;
type Frame = {material?:typeof materials[number];frameWidth:number; frameDepth:number; color:string};
export type CatalogOperation = Frame & (
  | {type:'fixed'; columns:number; rows:number}
  | {type:'side-hung'; direction:'inward'|'outward'; view:'inside'; hingeSide:'left'|'right'; sashWidth:number; handleHeight:number}
  | {type:'tilt'; direction:'inward'; view:'inside'; sashWidth:number}
);

export const limits = {
  frameWidth:[15,200], frameDepth:[30,300], columns:[1,8], rows:[1,8],
  sashWidth:[15,150], handleHeight:[50,5950]
} as const;
export const colorPattern='^#[0-9a-fA-F]{6}$';

export function validCatalogShape(op:Record<string,unknown>){
  const keys=['frameWidth','frameDepth','color','type'];
  if('material' in op){
    if(!materials.some(m=>m===op.material))return false;
    keys.push('material');
  }
  if(op.type==='fixed')keys.push('columns','rows');
  else {
    if(op.view!=='inside'||op.direction!=='inward'&&op.direction!=='outward')return false;
    keys.push('view','direction','sashWidth');
    if(op.type==='side-hung'){
      if(op.hingeSide!=='left'&&op.hingeSide!=='right')return false;
      keys.push('hingeSide','handleHeight');
    }else if(op.type!=='tilt'||op.direction!=='inward')return false;
  }
  return typeof op.color==='string'&&new RegExp(colorPattern).test(op.color)&&
    Object.keys(op).length===keys.length&&keys.every(k=>{
      if(!Object.hasOwn(op,k))return false;
      if(!Object.hasOwn(limits,k))return true;
      const [min,max]=limits[k as keyof typeof limits],v=op[k];
      return typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
    });
}

export function fitsOpening(op:CatalogOperation,o:Opening,w:Wall){
  if(!validCatalogShape(op)||w.curve||op.frameDepth>w.thickness)return false;
  if(o.kind!=='window'&&!(o.kind==='door'&&op.type==='side-hung'))return false;
  const width=o.width-2*op.frameWidth,height=o.height-(o.kind==='door'?1:2)*op.frameWidth;
  if(op.type==='fixed')return width>=op.columns*100+(op.columns-1)*op.frameWidth&&
    height>=op.rows*100+(op.rows-1)*op.frameWidth;
  return Math.min(width,height)>=2*op.sashWidth+100&&
    (op.type!=='side-hung'||op.handleHeight<=height-50);
}

// Local horizontal coordinates from the first jamb, in millimetres.
export function divisions(span:number,count:number,bar:number){
  const pitch=(span-bar)/count;
  return Array.from({length:count-1},(_,i)=>bar/2+(i+1)*pitch);
}
