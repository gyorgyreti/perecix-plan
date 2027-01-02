import * as T from 'three';
import type {Layout,Part} from './layout.ts';
import {subtract} from './layout.ts';
import type {Rect} from './host.ts';

export type Visibility={frame:boolean;boards:boolean;insulation:boolean;finish:boolean;layer:number};
export const initialVisibility=():Visibility=>({frame:true,boards:true,insulation:false,finish:false,layer:0});
export function visible(l:Layout,v:Visibility){
  const front=(p:Part)=>p.kind==='board'&&(v.layer===0||p.layer===v.layer-1);
  return l.parts.filter(p=>p.kind==='board'?v.boards&&front(p):p.kind==='insulation'?v.insulation:v.frame);
}
export function color(p:Part){
  if(p.kind==='frame')return p.material.startsWith('U')?'#374e59':'#7994a5';
  if(p.kind==='insulation')return '#d9ac51';
  if(p.kind==='hanger')return '#b4582a';
  if(p.kind==='dab')return '#ae917a';
  const parity=p.sheet?.split('/').slice(-2).reduce((n,s)=>n+Number(s),0)??0;
  return parity%2?'#b4d2c2':'#e5e9dd';
}
export function drawAssembly(root:T.Group,l:Layout,v:Visibility){
  const {plane,spec}=l;
  const batches=new Map<string,number[]>();
  function block(r:Rect,d:number,depth:number,fill:string){
    const xyz=batches.get(fill)??[];batches.set(fill,xyz);
    const count=plane.curve?Math.ceil(r.w/80):1;
    for(let i=0;i<count;i++){
      const points=[0,1].flatMap(k=>[0,1].flatMap(j=>[0,1].map(m=>plane.point(r.x+(i+m)*r.w/count,r.y+j*r.h,d+k*depth))));
      for(const index of [0,2,1,1,2,3,4,5,6,5,7,6,0,1,4,4,1,5,2,6,3,3,6,7,0,4,2,2,4,6,1,3,5,5,3,7]){
        const p=points[index];xyz.push(p.x/1000,p.z/1000,p.y/1000);
      }
    }
  }
  if(v.finish){
    for(const r of subtract({x:0,y:0,w:plane.width,h:plane.height},plane.holes))block(r,0,spec.depth,'#e8e4da');
  }else for(const p of visible(l,v)){
    if(p.kind==='frame'){
      const web=p.axis==='v'?{...p,w:Math.min(p.w,1)}:{...p,h:Math.min(p.h,1)};
      block(web,p.d,p.depth,color(p));
      for(const d of [p.d,p.d+p.depth-1])block(p,d,1,color(p));
    }else{
      const sheet=p.sheet&&l.sheets.find(s=>s.id===p.sheet);
      const gap=Math.min(1.5,p.w/4,p.h/4);
      const left=sheet&&sheet.x===p.x?gap:0,bottom=sheet&&sheet.y===p.y?gap:0;
      const right=sheet&&Math.abs(sheet.x+sheet.w-p.x-p.w)<.001?gap:0;
      const top=sheet&&Math.abs(sheet.y+sheet.h-p.y-p.h)<.001?gap:0;
      block({x:p.x+left,y:p.y+bottom,w:p.w-left-right,h:p.h-top-bottom},p.d,p.depth,color(p));
    }
  }
  for(const [fill,vertices] of batches){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:fill,side:T.DoubleSide,roughness:.8}));
    mesh.name='assembly/'+spec.id;root.add(mesh);
  }
}
