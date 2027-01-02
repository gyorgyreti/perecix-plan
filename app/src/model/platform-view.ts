import {section} from './materials/composites.ts';
import * as T from 'three';
import {edges,positive} from './terrain.ts';
import {Surfaces} from './materials/render.ts';
import {uv} from './materials/pattern.ts';
import type {Finish} from './materials/model.ts';
import {balconyPlans} from './platform.ts';
import type {Building,Point} from './building.ts';
import {leafObstacle,type Obstacle} from './scene-geometry.ts';

// Mesh coordinates in mm, under a single scaled parent.
export function platformRoot(parent:T.Group){
  const root=new T.Group();root.scale.setScalar(.001);parent.add(root);return root;
}
export function slab(root:T.Group,outline:Point[],z:number,thickness:number,finish:Finish,material:T.Material,bands:ReturnType<typeof section>=[]){
  const points=positive(outline),vertices:number[]=[],coords:number[]=[];
  for(let i=2;i<points.length;i++)for(const p of [points[0],points[i],points[i-1]]){
    vertices.push(p.x,z,p.y);coords.push(...uv(finish,p.x,p.y));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));geo.computeVertexNormals();
  root.add(new T.Mesh(geo,material));
  const shape=new T.Shape(points.map(p=>new T.Vector2(p.x,-p.y)));
  const layers=bands.map(b=>({from:b.from,to:b.to,color:b.material.color}));
  const from=layers.at(-1)?.to??0;
  if(thickness>from)layers.push({from,to:thickness,color:finish.color});
  for(const band of layers){
    const body=new T.ExtrudeGeometry(shape,{depth:band.to-band.from-(band.from?0:.1),bevelEnabled:false});
    body.rotateX(-Math.PI/2);body.translate(0,z-band.to,0);
    root.add(new T.Mesh(body,new T.MeshStandardMaterial({color:band.color,roughness:.84})));
  }
}
export function beam(root:T.Group,a:Point,b:Point,z:number,end:number,width:number,depth:number,material:T.Material){
  const delta=new T.Vector3(b.x-a.x,end-z,b.y-a.y);
  const mesh=new T.Mesh(new T.BoxGeometry(delta.length(),depth,width),material);
  mesh.position.set((a.x+b.x)/2,(z+end)/2,(a.y+b.y)/2);
  mesh.rotation.order='YXZ';mesh.rotation.y=-Math.atan2(delta.z,delta.x);mesh.rotation.z=Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
  root.add(mesh);
}
export function railing(root:T.Group,a:Point,b:Point,z:number,end:number,height:number,glass:boolean){
  const metal=new T.MeshStandardMaterial({color:'#3c4548',metalness:.48,roughness:.42});
  beam(root,a,b,z+height,end+height,50,45,metal);
  const length=Math.hypot(b.x-a.x,b.y-a.y);
  if(length<1)return;
  const n=Math.min(80,Math.ceil(length/(glass?1100:160)));
  const at=(t:number)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),base:z+t*(end-z)});
  // Consecutive flight edges meet at the same post; draw it only once.
  const posts:Set<string>=root.userData.railPosts??=new Set<string>();
  for(let i=0;i<=n;i++){
    const {x,y,base}=at(i/n),key=[x,y,base,height].map(v=>Math.round(v*100)).join(',');
    if(posts.has(key))continue;posts.add(key);
    beam(root,{x,y},{x,y},base,base+height,28,28,metal);
  }
  if(glass){
    const material=new T.MeshStandardMaterial({color:'#91bdcb',transparent:true,opacity:.34,roughness:.22,
      side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
    // A sloping rectangular box rotates the vertical panel borders and
    // overshoots both posts. Build vertical-sided parallelograms instead.
    for(let i=0;i<n;i++){
      const gap=Math.min(20/length,.20/n),p=at(i/n+gap),q=at((i+1)/n-gap);
      const inset=Math.min(40,height/4);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute([
        p.x,p.base+inset,p.y,q.x,q.base+inset,q.y,
        q.x,q.base+height-inset,q.y,p.x,p.base+height-inset,p.y
      ],3));
      geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,material);mesh.name='rail-glass-panel';root.add(mesh);
    }
  }
}
export function drawBalconies(parent:T.Group,b:Building,only?:string){
  const barriers=new Map<string,Obstacle[]>(),surfaces=new Surfaces();
  for(const s of balconyPlans(b)){
    if(only&&only!==s.levelId&&!(only==='ground'&&s.zone==='ground'))continue;
    const root=platformRoot(parent),z=only?s.offset:s.z;
    slab(root,s.outline,z,s.thickness,s.finish,surfaces.material(s.finish),section(b.construction,'balcony','site',s.id));
    const obstacles=barriers.get(s.zone)??[];
    for(const i of s.railEdges){
      const [a,d]=edges(s.outline)[i];railing(root,a,d,z,z,s.railHeight,s.rail==='glass');
      obstacles.push(leafObstacle(a,d,50));
    }
    barriers.set(s.zone,obstacles);
    if(!only)for(const c of s.columns){
      beam(root,c,c,c.baseElevation,z-s.thickness,c.width,c.width,new T.MeshStandardMaterial({color:'#b8b4a9'}));
      if(c.baseElevation<1700&&z-s.thickness>0){
        const ground=barriers.get('ground')??[],w=c.width/2;
        ground.push({minX:c.x-w,maxX:c.x+w,minY:c.y-w,maxY:c.y+w});barriers.set('ground',ground);
      }
    }
  }
  return barriers;
}
