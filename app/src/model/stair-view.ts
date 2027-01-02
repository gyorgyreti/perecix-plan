import {section,type Construction} from './materials/composites.ts';
import * as T from 'three';
import {platformRoot,slab,beam,railing} from './platform-view.ts';
import {Surfaces} from './materials/render.ts';
import {positive} from './terrain.ts';
import {partition} from './terrain-view.ts';
import {leafObstacle,type Obstacle} from './scene-geometry.ts';
import type {Point} from './building.ts';
import {rampFraction,type StairPlan} from './staircase.ts';

export function drawStairs(parent:T.Group,plans:StairPlan[],only?:string,catalog?:Construction){
  const root=platformRoot(parent),surfaces=new Surfaces();
  const barriers=new Map<string,Obstacle[]>();
  const metal=new T.MeshStandardMaterial({color:'#3a4247',roughness:.48,metalness:.45});
  for(const plan of plans){
    const {spec:s,from,to,treads,rise}=plan;
    if(only&&only!==from.id&&only!==to.id&&!(only==='ground'&&[from.zone,to.zone].includes(only)))continue;
    const base=only&&only!=='ground'?(only===to.id?to.z:from.z):0;
    const mat=surfaces.material(s.finish),layers=section(catalog,'stairs','site',s.id);
    if(s.platform){
      const lift=s.platform,side=lift.side==='left'?-1:1;
      const cart=new T.Group();cart.name='platform:'+s.id;root.add(cart);
      const tray=new T.Mesh(new T.BoxGeometry(lift.length,50,lift.width),metal);
      tray.position.z=-side*lift.width/2;tray.position.y=-25;cart.add(tray);
      const hinge=side*(s.width/2-50);
      for(const [i,t] of treads.entries()){
        const [a,b,c,d]=t.outline;
        const start=i?treads[i-1].z:from.z;
        beam(root,side<0?a:d,side<0?b:c,start-base+550,t.z-base+550,55,60,metal);
      }
      const top=lift.park==='top',t=top?treads.at(-1)!:treads[0];
      const p=top?t.end:t.start,angle=Math.atan2(t.end.y-t.start.y,t.end.x-t.start.x);
      cart.position.set(p.x-Math.sin(angle)*hinge,(top?to.z:from.z)-base+70,p.y+Math.cos(angle)*hinge);
      cart.rotation.order='YXZ';cart.rotation.y=-angle;cart.rotation.x=lift.folded?side*Math.PI/2:0;
    }
    if(s.openingGuard&&(!only||only===to.id)){
      const items=barriers.get(to.zone)??[];
      for(const [a,b] of plan.guards){
        railing(root,a,b,to.z-base,to.z-base,s.openingGuard.height,s.openingGuard.rail==='glass');
        items.push(leafObstacle(a,b,45));
      }
      barriers.set(to.zone,items);
    }
    for(const [index,t] of treads.entries()){
      const [a,b,c,d]=t.outline,z=t.z-base,start=t.landing?z:s.mode?(index?treads[index-1].z:from.z)-base:z-rise;
      const solid=s.structure==='solid';
      const first=root.children.length;
      slab(root,t.outline,z,solid&&!s.mode?Math.max(s.thickness,t.z-plan.foundation):s.thickness,s.finish,mat,layers);
      if(s.mode&&!t.landing){
        for(const mesh of root.children.slice(first)){
          if(!(mesh instanceof T.Mesh))continue;
          const geo=mesh.geometry,p=geo.attributes.position;
          for(let i=0;i<p.count;i++){
            const fraction=rampFraction(t,{x:p.getX(i),y:p.getZ(i)});
            p.setY(i,p.getY(i)+(start-z)*(1-fraction));
          }
          geo.computeVertexNormals();
        }
      }
      if(!s.mode&&!solid&&s.closed&&!t.landing)beam(root,a,d,z-rise/2,z-rise/2,24,rise,mat);
      if(s.structure==='central')beam(root,t.start,t.end,start-s.thickness,z-s.thickness,140,175,metal);
      if(s.structure==='side'){
        beam(root,a,b,start-s.thickness,z-s.thickness,65,155,metal);
        beam(root,d,c,start-s.thickness,z-s.thickness,65,155,metal);
      }
      if(s.rail!=='none')for(const [u,v] of t.rails){
        railing(root,u,v,start,z,s.railHeight,s.rail==='glass');
        for(const endpoint of from.zone===to.zone?[from]:[from,to]){
          if(start>endpoint.z+1700||z+s.railHeight<endpoint.z)continue;
          const items=barriers.get(endpoint.zone)??[];
          items.push(leafObstacle(u,v,45));barriers.set(endpoint.zone,items);
        }
      }
    }
  }
  return barriers;
}

// Subtract only tread polygons from horizontal floor and ceiling triangles.
// Adjacent treads may share an edge. A rectangular bounding cut loses corners.
export function cutStairs(geo:T.ShapeGeometry,plans:StairPlan[],id:string,ceiling:boolean,extra:Point[][]=[]){
  const masks=plans.filter(s=>s.from.zone!==s.to.zone&&(ceiling?s.from.id:s.to.id)===id)
    .flatMap(s=>s.treads.map(t=>positive(t.outline)));
  masks.push(...extra.map(p=>positive(p)));
  if(!masks.length)return geo;
  const coords=geo.attributes.position,index=geo.index!,vertices:number[]=[];
  for(let i=0;i<index.count;i+=3){
    const triangle=[0,1,2].map(j=>{
      const k=index.getX(i+j);return {x:coords.getX(k)*1000,y:-coords.getY(k)*1000};
    });
    let pieces:Point[][]=[positive(triangle)];
    for(const mask of masks)pieces=pieces.flatMap(piece=>partition(piece,mask).outside);
    for(const piece of pieces)for(let j=2;j<piece.length;j++)for(const p of [piece[0],piece[j],piece[j-1]])vertices.push(p.x/1000,-p.y/1000,0);
  }
  geo.setIndex(null);
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));
  geo.deleteAttribute('normal');geo.computeVertexNormals();
  return geo;
}
