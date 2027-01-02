import {inwardNormal,type Building,type Opening,type Wall} from './building.ts';

export const materials=['wood','aluminium','pvc'] as const;
type Frame = {material?:typeof materials[number];frameWidth:number; frameDepth:number; color:string};
export type CatalogOperation = Frame & (
  | {type:'fixed'; columns:number; rows:number}
  | {type:'garage';slats:number}
  | {type:'wood-slider';slideSide:'left'|'right';mountSide:'positive'|'negative';material:'wood'}
  | {type:'sliding';slideSide:'left'|'right'}
  | {type:'side-hung';glazed?:boolean; direction:'inward'|'outward'; view:'inside'; hingeSide:'left'|'right'; sashWidth:number; handleHeight:number}
  | {type:'tilt'; direction:'inward'; view:'inside'; sashWidth:number}
);

export const limits = {
  slats:[4,48], frameWidth:[15,200], frameDepth:[30,300], columns:[1,8], rows:[1,8],
  sashWidth:[15,150], handleHeight:[50,5950]
} as const;
export const colorPattern='^#[0-9a-fA-F]{6}$';

export function validCatalogShape(op:Record<string,unknown>){
  const keys=['frameWidth','frameDepth','color','type'];
  if('material' in op){
    if(!materials.some(m=>m===op.material))return false;
    keys.push('material');
  }
  if(op.type==='garage')keys.push('slats');
  else if(op.type==='sliding'||op.type==='wood-slider'){
    if(op.type==='wood-slider'){
      if(op.material!=='wood'||(op.mountSide!=='positive'&&op.mountSide!=='negative'))return false;
      keys.push('mountSide');
    }
    if(op.slideSide!=='left'&&op.slideSide!=='right')return false;
    keys.push('slideSide');
  }
  else if(op.type==='fixed')keys.push('columns','rows');
  else {
    if(op.view!=='inside'||op.direction!=='inward'&&op.direction!=='outward')return false;
    keys.push('view','direction','sashWidth');
    if(op.type==='side-hung'){
      if(op.hingeSide!=='left'&&op.hingeSide!=='right')return false;
      if('glazed' in op){
        if(typeof op.glazed!=='boolean')return false;
        keys.push('glazed');
      }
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
  if(op.type==='wood-slider')return o.kind==='door'&&w.roomIds.length===2&&
    (op.slideSide==='right'?w.length-o.offset-o.width:o.offset)>=o.width;
  if(op.type==='garage'||op.type==='sliding')return o.kind==='door'&&o.width-2*op.frameWidth>=600&&o.height-op.frameWidth>=500;
  if(op.type==='side-hung'&&op.glazed!==undefined&&o.kind!=='door')return false;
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

export function sliderPose(w:Wall,o:Opening,progress:number,floor?:Building){
  const op=o.operation;
  if(op?.type!=='wood-slider')throw Error('invalid-slider');
  const direction=op.slideSide==='right'?1:-1,side=op.mountSide==='positive'?1:-1;
  const x=direction*progress*o.width;
  const c=(w.b.x-w.a.x)/w.length,s=(w.b.y-w.a.y)/w.length;
  const normal=floor&&w.lining?inwardNormal(floor,w):undefined;
  const room=w.roomIds[normal&&side*(normal.y*c-normal.x*s)<0?1:0];
  const y=side*((w.thickness+op.frameDepth)/2+10+(w.lining?.[room]??0));
  const end=(u:number)=>({x:w.a.x+(o.offset+u)*c-y*s,y:w.a.y+(o.offset+u)*s+y*c});
  return {x,y,direction,side,a:end(x),b:end(x+o.width)};
}
