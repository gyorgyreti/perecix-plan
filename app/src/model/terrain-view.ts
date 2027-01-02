import {baseThickness} from './indoor-pool.ts';
import {poolOutline,waterLevel,type Pool} from './pool.ts';
import {gardenModel} from './garden.ts';
import {Surfaces} from './materials/render.ts';
import {facePoint,skinBoundary} from './materials/geometry.ts';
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

function furniture(parent:T.Group,o:Terrain['objects'][number],z:number,faces:ReturnType<typeof terrainFaces>,detailed:boolean){
  if(o.kind==='car'||o.kind==='van'){
    const model=vehicleModel(o);model.position.set(o.x,z,o.y);parent.add(model);return;
  }
  if(o.kind==='bench'){
    const g=new T.Group();parent.add(g);
    g.position.set(o.x,z,o.y);g.rotation.y=-o.angle*Math.PI/180;
    const part=(x:number,y:number,d:number,w:number,h:number,l:number)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(w*o.width,h*o.height,l*o.depth),new T.MeshStandardMaterial({color:'#875b3b'}));
      mesh.position.set(x*o.width,y*o.height,d*o.depth);g.add(mesh);
    };
    for(const x of [-.38,.38])part(x,.23,0,.08,.46,.74);
    part(0,.5,0,1,.08,1);part(0,.77,-.44,1,.46,.12);return;
  }
  const a=o.angle*Math.PI/180;
  const g=gardenModel(o,x=>(terrainHeight(faces,{x:o.x+x*Math.cos(a),y:o.y+x*Math.sin(a)})??z)-z,detailed);
  if(o.kind==='gate'){
    const panel=g.children.at(-1)!;
    panel.userData.gate=o;
    const target=new T.Mesh(new T.BoxGeometry(o.width,o.height,5),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false}));
    target.position.y=o.height/2;target.userData.openingTarget=true;g.add(target);
    target.userData.unit=panel.userData.unit='gate:'+o.id;
  }
  g.position.set(o.x,z,o.y);parent.add(g);
}

// Floor-level exterior door openings have a continuous threshold from the
// room-axis floor to the exterior wall face, not the height of the soil below.
export function doorThresholds(building:Building){
  return [building,...(building.outbuildings??[]).map(o=>o.floor)].flatMap(floor=>
    wallsOf(floor).filter(w=>w.roomIds.length===1).flatMap(w=>
      floor.openings.filter(o=>o.wallId===w.id&&(o.kind==='door'||o.kind==='passage')&&o.sill===0).flatMap(o=>{
        const ring=skinBoundary(floor,w,o.offset,o.offset+o.width,w.thickness/2,w.thickness);
        return T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(p.x,p.y)),[]).map(ids=>positive(ids.map(i=>ring[i])));
      })));
}
export function drawTerrain(parent:T.Group,building:Building,showObjects:boolean,color:FinishAdapter=terrainColor){
  const terrain=building.terrain;if(!terrain)return;
  const thresholds=doorThresholds(building);
  const parcel=drawRegion(parent,building,terrain,showObjects,color,thresholds,true);
  const street=terrain.publicSpace&&drawRegion(parent,building,terrain.publicSpace,showObjects,color,thresholds,false);
  return (p:Point)=>parcel(p)??street?.(p);
}
function drawRegion(parent:T.Group,building:Building,t:Terrain,showObjects:boolean,color:FinishAdapter,thresholds:Point[][],drawThresholds:boolean){
  const root=new T.Group();root.scale.setScalar(.001);parent.add(root);
  const faces=terrainFaces(t);
  const floors=[building,...(building.outbuildings??[]).map(o=>o.floor)];
  const holes=floors.flatMap(f=>f.rooms.flatMap(r=>{
    const ps=displayRoomOutline(f,r);
    return T.ShapeUtils.triangulateShape(ps.map(p=>new T.Vector2(p.x,p.y)),[]).map(ids=>positive(ids.map(i=>ps[i])));
  }));
  const stairs=externalStairPlans(building,'ground').flatMap(s=>[positive(s.flight),positive(s.landing)]);
  function exposedRanges(a:Point,b:Point){
    let ranges:[number,number][]=[[0,1]];
    for(const mask of stairs){
      let lo=0,hi=1;
      for(const [u,v] of edges(mask)){
        const x=cross(u,v,a),y=cross(u,v,b);
        if(x<-.001&&y<-.001){hi=-1;break;}
        if(x<-.001)lo=Math.max(lo,x/(x-y));
        if(y<-.001)hi=Math.min(hi,x/(x-y));
      }
      if(hi>lo)ranges=ranges.flatMap(([l,r])=>{
        if(hi<=l||lo>=r)return [[l,r] as [number,number]];
        return [...(l<lo?[[l,lo] as [number,number]]:[]),...(hi<r?[[hi,r] as [number,number]]:[])];
      });
    }
    const along=(p:Point,t:number)=>({...p,u:('u' in a?Number(a.u):0)+Math.hypot(b.x-a.x,b.y-a.y)*t});
    return ranges.map(([l,r])=>({a:along(mix(a,b,l),l),b:along(mix(a,b,r),r),z:undefined}));
  }
  const pools=t.pools??[];
  const masks=pools.map(poolOutline);
  holes.push(...stairs,...thresholds,...masks);
  for(const s of pools)drawBasin(root,s);
  const layers=[t,...t.surfaces].map(s=>({color:color(s.finish),vertices:[] as number[]}));
  const skirt:number[]=[],courses:number[]=[],lining:number[]=[],soil:number[]=[],base:number[]=[];
  const finish=t.plinth??{pattern:'stone',material:'Fieldstone',width:980,height:760,angle:0,color:'#ac967f',grout:12,relief:4};
  const datum=Math.min(-500,...pools.map(s=>s.rim-s.depth),...allLevels(building).map(l=>l.elevation),...faces.flat().map(p=>p.z))-500;
  function vertical(out:number[],a:Point,b:Point,h:number,k:number,z:number){
    out.push(a.x,h,a.y,b.x,k,b.y,a.x,z,a.y,b.x,k,b.y,b.x,z,b.y,a.x,z,a.y);
  }
  for(const [a,b] of edges(t.boundary))vertical(soil,a,b,a.z,b.z,datum);
  const cuts=externalStairPlans(building,'ground').flatMap(s=>{
    const [a,b,c,d]=s.flight;
    // Leave the doorway and the internal landing-to-flight seam open.
    const outside=[[a,b],[c,d],...edges(s.landing).slice(1).filter(([u,v])=>
      !(cross(a,d,u)===0&&cross(a,d,v)===0))];
    return outside.map(([a,b])=>({a,b,z:s.elevation}));
  });
  const walls=floors.flatMap(f=>{
    const perimeter=wallsOf(f).filter(w=>w.roomIds.length===1);
    return perimeter.flatMap(w=>{
      const ps=wallPolyline(w);
      const outer=ps.map((_,i)=>facePoint(f,w,'outside',w.length*i/(ps.length-1)));
      if(!w.curve){
        const dx=(w.b.x-w.a.x)/w.length,dy=(w.b.y-w.a.y)/w.length;
        for(const [i,sign] of [[0,-1],[outer.length-1,1]]){
          const p=ps[i];
          const neighbour=perimeter.find(q=>q!==w&&[q.a,q.b].some(v=>v.x===p.x&&v.y===p.y));
          if(neighbour?.curve){
            // Bridge the radial arc offset to the perpendicular wall offset.
            const start=neighbour.a.x===p.x&&neighbour.a.y===p.y;
            const join=facePoint(f,neighbour,'outside',start?0:neighbour.length);
            if(i===0)outer.unshift(join);else outer.push(join);
          }else if(!neighbour||(neighbour.a.x===neighbour.b.x)!==(w.a.x===w.b.x)){
            const half=(neighbour?.thickness??w.thickness)/2;
            const end=i===0?outer[0]:outer.at(-1)!;
            end.x+=sign*dx*half;end.y+=sign*dy*half;
          }
        }
      }
      return outer.slice(1).flatMap((b,i)=>exposedRanges(outer[i],b));
    });
  });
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
    let pieces=[poly];
    for(const mask of masks)pieces=pieces.flatMap(piece=>partition(piece,mask).outside);
    for(const part of pieces)for(let j=2;j<part.length;j++)for(const p of [part[0],part[j],part[j-1]])vertices.push(p.x,top,p.y);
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
  if(drawThresholds)mesh(thresholds.flatMap(([a,b,c])=>[a,c,b].flatMap(p=>[p.x,0,p.y])),'#aaa9a1',0,T.FrontSide,'door-threshold');
  if(showObjects)for(const o of t.objects)furniture(root,o,terrainHeight(faces,o)!,faces,t.objects.length<=32);
  const slabs=t.surfaces.filter(s=>s.elevation!==undefined).map(s=>({z:s.elevation!,polygon:positive(s.outline)}));
  return (p:Point)=>{
    if(holes.some(h=>edges(h).every(([a,b])=>cross(a,b,p)>=0)))return 0;
    const ground=terrainHeight(faces,p);
    if(ground===undefined)return;
    return slabs.reduce((z,s)=>s.z>z&&edges(s.polygon).every(([a,b])=>cross(a,b,p)>=0)?s.z:z,ground);
  };
}

// Parent uses millimetres. Indoor basins are local to the host floor.
export function drawBasin(root:T.Group,s:Pool,ladder=false){
  const tile=new T.MeshStandardMaterial({color:0xb8d7dc}),cap=new T.MeshStandardMaterial({color:0xe6dcc3});
  const box=(x:number,y:number,z:number,w:number,d:number,h:number,mat:T.Material,name:string)=>{
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    part.position.set(s.x+x,z,s.y+y);part.name=name;root.add(part);
  };
  box(0,0,s.rim-s.depth-baseThickness/2,s.width,s.length,baseThickness,tile,'pool-base');
  for(const k of [-1,1]){
    const mid=s.rim-s.depth/2;
    box(k*(s.width/2-50),0,mid,100,s.length,s.depth,tile,'pool-wall');
    box(0,k*(s.length/2-50),mid,s.width-200,100,s.depth,tile,'pool-wall');
    box(k*(s.width/2-50),0,s.rim+15,210,s.length+110,30,cap,'pool-rim');
    box(0,k*(s.length/2-50),s.rim+15,s.width-310,210,30,cap,'pool-rim');
  }
  const water=new T.MeshStandardMaterial({color:0x25aaca,transparent:true,opacity:.64,roughness:.14,depthWrite:false});
  box(0,0,waterLevel(s)-1,s.width-200,s.length-200,2,water,'pool-water');
  if(ladder){
    const steel=new T.MeshStandardMaterial({color:0x788f93,metalness:.45});
    for(const x of [-230,230])box(x,s.length/2-180,s.rim+300-s.depth/2,36,36,s.depth+600,steel,'pool-rail');
    for(let z=150;z<s.depth;z+=280)box(0,s.length/2-180,s.rim-z,460,55,30,steel,'pool-rung');
  }
}
