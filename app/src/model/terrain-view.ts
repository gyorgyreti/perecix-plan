import {Surfaces} from './materials/render.ts';
import {facePoint} from './materials/geometry.ts';
import {uv} from './materials/pattern.ts';
import {allLevels} from './building.ts';
import {vehicleModel} from './vehicles.ts';
import * as T from 'three';
import {displayRoomOutline,externalStairPlans,wallPolyline,wallsOf,type Building,type Point} from './building.ts';
import {cross,edges,elevation,positive,terrainColor,terrainFaces,terrainHeight,type FinishAdapter,type Terrain} from './terrain.ts';

const mix=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function half(poly:Point[],a:Point,b:Point){
  const out:Point[]=[];
  for(const [p,q] of edges(poly)){
    const u=cross(a,b,p),v=cross(a,b,q);
    if(u>=0)out.push(p);
    if(u*v<0)out.push(mix(p,q,u/(u-v)));
  }
  return out;
}

// Peel off disjoint convex fragments so adjacent rooms and stair cuts can touch.
export function partition(poly:Point[],mask:Point[]){
  const outside:Point[][]=[];
  const sides=edges(mask);
  if(sides.some(([a,b])=>poly.every(p=>cross(a,b,p)<=0)))return {outside:[poly],inside:[]};
  let inside=poly;
  for(const [a,b] of sides){
    if(inside.every(p=>cross(a,b,p)>=0))continue;
    const part=half(inside,b,a);
    if(part.length>=3)outside.push(part);
    inside=half(inside,a,b);
    if(inside.length<3)break;
  }
  return {outside,inside};
}

function furniture(parent:T.Group,o:Terrain['objects'][number],z:number){
  if(o.kind==='car'||o.kind==='van'){
    const model=vehicleModel(o);model.position.set(o.x,z,o.y);parent.add(model);return;
  }
  const g=new T.Group();parent.add(g);
  g.position.set(o.x,z,o.y);g.rotation.y=-o.angle*Math.PI/180;
  g.scale.set(o.width,o.height,o.depth);
  function part(color:number,x:number,y:number,d:number,w:number,h:number,l:number,round=false){
    const mesh=new T.Mesh(round?new T.SphereGeometry(.5,16,12):new T.BoxGeometry(),new T.MeshStandardMaterial({color}));
    mesh.position.set(x,y,d);mesh.scale.set(w,h,l);g.add(mesh);
  }
  const wood=0x875b3b;
  switch(o.kind){
    case 'tree':
      part(wood,0,.24,0,.12,.48,.12);
      part(0x4f8147,0,.64,0,1,.72,1,true);break;
    case 'hedge':part(0x567947,0,.5,0,1,1,1);break;
    case 'bench':
      for(const x of [-.38,.38])part(wood,x,.23,0,.08,.46,.74);
      part(wood,0,.5,0,1,.08,1);part(wood,0,.77,-.44,1,.46,.12);break;
    default:{
      const gate=o.kind==='gate',bays=gate?1:Math.ceil(o.width/2200);
      const post=Math.min(.12,120/o.width),rail=gate?0x374947:wood;
      for(let i=0;i<=bays;i++)part(rail,(i/bays-.5)*(1-post),.5,0,post,1,1);
      for(const y of [.23,.78])part(rail,0,y,0,1,.066,.5);
      if(gate){
        const bars=Math.ceil(o.width/175);
        for(let i=1;i<bars;i++)part(rail,i/bars-.5,.49,0,.28/bars,.88,.4);
      }
    }
  }
}

export function drawTerrain(parent:T.Group,building:Building,showObjects:boolean,color:FinishAdapter=terrainColor){
  const terrain=building.terrain;if(!terrain)return;
  const parcel=drawRegion(parent,building,terrain,showObjects,color);
  const street=terrain.publicSpace&&drawRegion(parent,building,terrain.publicSpace,showObjects,color);
  return (p:Point)=>parcel(p)??street?.(p);
}
function drawRegion(parent:T.Group,building:Building,t:Terrain,showObjects:boolean,color:FinishAdapter){
  const root=new T.Group();root.scale.setScalar(.001);parent.add(root);
  const faces=terrainFaces(t);
  const floors=[building,...(building.outbuildings??[]).map(o=>o.floor)];
  const holes=floors.flatMap(f=>f.rooms.flatMap(r=>{
    const ps=displayRoomOutline(f,r);
    return T.ShapeUtils.triangulateShape(ps.map(p=>new T.Vector2(p.x,p.y)),[]).map(ids=>positive(ids.map(i=>ps[i])));
  }));
  const stairs=externalStairPlans(building,'ground').flatMap(s=>[positive(s.flight),positive(s.landing)]);
  holes.push(...stairs);
  const layers=[t,...t.surfaces].map(s=>({color:color(s.finish),vertices:[] as number[]}));
  const skirt:number[]=[],courses:number[]=[],lining:number[]=[],soil:number[]=[],base:number[]=[];
  const finish=t.plinth??{pattern:'stone',material:'Fieldstone',width:980,height:760,angle:0,color:'#ac967f',grout:12,relief:4};
  const datum=Math.min(-500,...allLevels(building).map(l=>l.elevation),...faces.flat().map(p=>p.z))-500;
  function vertical(out:number[],a:Point,b:Point,h:number,k:number,z:number){
    out.push(a.x,h,a.y,b.x,k,b.y,a.x,z,a.y,b.x,k,b.y,b.x,z,b.y,a.x,z,a.y);
  }
  for(const [a,b] of edges(t.boundary))vertical(soil,a,b,a.z,b.z,datum);
  const cuts=externalStairPlans(building,'ground').flatMap(s=>{
    const [a,b,c,d]=s.flight;
    // Leave the doorway and the internal landing-to-flight seam open.
    const outside=[[a,b],[b,c],[c,d],...edges(s.landing).slice(1).filter(([u,v])=>
      !(cross(a,d,u)===0&&cross(a,d,v)===0))];
    return outside.map(([a,b])=>({a,b,z:s.elevation}));
  });
  const walls=floors.flatMap(f=>wallsOf(f).filter(w=>w.roomIds.length===1).flatMap(w=>{
    const ps=wallPolyline(w);
    const outer=ps.map((_,i)=>facePoint(f,w,'outside',w.length*i/(ps.length-1)));
    if(!w.curve){
      const dx=(w.b.x-w.a.x)/w.length,dy=(w.b.y-w.a.y)/w.length;
      for(const [i,sign] of [[0,-1],[outer.length-1,1]]){
        const p=ps[i];
        const meetsArc=wallsOf(f).some(q=>q.curve&&[q.a,q.b].some(v=>v.x===p.x&&v.y===p.y));
        if(!meetsArc){outer[i].x+=sign*dx*w.thickness/2;outer[i].y+=sign*dy*w.thickness/2;}
      }
    }
    return outer.slice(1).map((b,i)=>({a:outer[i],b,z:undefined}));
  }));
  for(const face of faces){
    // Downward winding leaves the floor and stairwell open from above.
    for(const p of face)base.push(p.x,datum,p.y);
    let pieces:Point[][]=[face];
    for(const hole of holes)pieces=pieces.flatMap(p=>partition(p,hole).outside);
    function paint(poly:Point[],index:number){
      for(let j=2;j<poly.length;j++)for(const p of [poly[0],poly[j],poly[j-1]]){
        layers[index].vertices.push(p.x,elevation(face,p),p.y);
      }
    }
    for(const piece of pieces){
      paint(piece,0);
      t.surfaces.forEach((s,i)=>paint(partition(piece,positive(s.outline)).inside,i+1));
    }
    // Clip each exterior wall to this plane and split where grade crosses zero.
    for(const {a,b,z} of [...walls,...cuts]){
      let lo=0,hi=1;
      for(const [u,v] of edges(face)){
        const x=cross(u,v,a),y=cross(u,v,b);
        if(x<0&&y<0){hi=0;break;}
        if(x<0)lo=Math.max(lo,x/(x-y));
        if(y<0)hi=Math.min(hi,x/(x-y));
      }
      if(hi<=lo)continue;
      let p=mix(a,b,lo),q=mix(a,b,hi);
      const h=elevation(face,p),k=elevation(face,q);
      if(z!==undefined){vertical(lining,p,q,h,k,z);continue;}
      if(h>=0&&k>=0)continue;
      if(h>0)p=mix(p,q,h/(h-k));
      if(k>0)q=mix(p,q,h/(h-k));
      const along=(v:Point)=>Math.hypot(v.x-a.x,v.y-a.y)+('u' in a?Number(a.u):0);
      for(const [v,height] of [[p,0],[q,0],[p,elevation(face,p)],[q,0],[q,elevation(face,q)],[p,elevation(face,p)]] as const){
        skirt.push(v.x,height,v.y);courses.push(...uv(finish,along(v),height));
      }
    }
  }
  function mesh(vertices:number[],color:string,index:number,side:T.Side,name='surface'){
    if(!vertices.length)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
    if(name==='plinth')geometry.setAttribute('uv',new T.Float32BufferAttribute(courses,2));
    const material=name==='plinth'?new Surfaces().material(finish,1):new T.MeshStandardMaterial({color,side,polygonOffset:index>0,polygonOffsetFactor:-1,polygonOffsetUnits:-index});
    const surface=new T.Mesh(geometry,material);surface.name=name;surface.renderOrder=index;root.add(surface);
  }
  for(const [i,s] of t.surfaces.entries()){
    if(s.elevation===undefined)continue;
    const top=s.elevation,poly=positive(s.outline),vertices=layers[i+1].vertices;
    vertices.length=0;
    for(let j=2;j<poly.length;j++)for(const p of [poly[0],poly[j],poly[j-1]])vertices.push(p.x,top,p.y);
    for(const [a,b] of edges(poly)){
      const low=Math.min(top-100,terrainHeight(faces,a)!,terrainHeight(faces,b)!);
      lining.push(a.x,top,a.y,b.x,top,b.y,b.x,low,b.y,a.x,top,a.y,b.x,low,b.y,a.x,low,a.y);
    }
  }
  layers.forEach((l,i)=>mesh(l.vertices,l.color,i,T.FrontSide));
  mesh(skirt,'#938b81',0,T.DoubleSide,'plinth');
  mesh(lining,'#968c80',0,T.DoubleSide,'retaining');
  mesh(soil,'#846c54',0,T.DoubleSide,'soil');
  mesh(base,'#715b47',0,T.FrontSide,'base');
  if(showObjects)for(const o of t.objects)furniture(root,o,terrainHeight(faces,o)!);
  const slabs=t.surfaces.filter(s=>s.elevation!==undefined).map(s=>({z:s.elevation!,polygon:positive(s.outline)}));
  return (p:Point)=>{
    if(holes.some(h=>edges(h).every(([a,b])=>cross(a,b,p)>=0)))return 0;
    const ground=terrainHeight(faces,p);
    if(ground===undefined)return;
    return slabs.reduce((z,s)=>s.z>z&&edges(s.polygon).every(([a,b])=>cross(a,b,p)>=0)?s.z:z,ground);
  };
}
