import {poolOutline,type Pool} from './pool.ts';
import {validateFinish,type Finish as Surface} from './materials/model.ts';
import {validVehicle,type Vehicle} from './vehicle-spec.ts';
import type {Point} from './building';

export const finishes=['grass','soil','gravel','pavers','concrete','asphalt'] as const;
export const outdoorKinds=['tree','conifer','shrub','hedge','fence','bench','gate'] as const;
export type Finish=typeof finishes[number];
export type Spot=Point & {z:number;estimated:boolean};
export const fenceStyles=['wood','vertical','horizontal','wire','masonry'] as const;
export type Garden={color?:string;style?:typeof fenceStyles[number];
  kind:typeof outdoorKinds[number];width:number;depth:number;height:number;angle:number
};
type Outdoor=Point & {id:string;estimated:boolean} & ((Vehicle & {kind:'car'}) | (Vehicle & {kind:'van'}) | Garden);
export type Terrain=Region & {pools?:Pool[];publicSpace?:Region;plinth?:Surface};
export type Region={
  boundary:Spot[]; points:Spot[]; finish:Finish;
  surfaces:{id:string;elevation?:number;kind:'step'|'terrace'|'area'|'walkway'|'driveway'|'road';finish:Finish;outline:Point[];estimated:boolean}[];
  objects:Outdoor[];
};
export type Face=[Spot,Spot,Spot];
export type FinishAdapter=(key:Finish)=>string;
export const terrainColor:FinishAdapter=k=>({
  asphalt:'#575e64',grass:'#91ad72',soil:'#ac805e',gravel:'#c3b9a2',pavers:'#bb927b',concrete:'#acb3b6'
})[k];

export const cross=(a:Point,b:Point,p:Point)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
export function edges<P extends Point>(ring:P[]):[P,P][]{
  return ring.map((p,i)=>[p,ring[(i+1)%ring.length]]);
}
export function positive<P extends Point>(ring:P[]){
  return cross(ring[0],ring[1],ring[2])>0?ring:[...ring].reverse();
}
function check(ok:unknown){if(!ok)throw Error('invalid-terrain');}
function exact(v:object,fields:string){
  const keys=fields.split(' ');
  check(v&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)));
}
const mm=(v:number,max=500000)=>Number.isSafeInteger(v)&&Math.abs(v)<=max;
function xy(p:Point){check(mm(p.x)&&mm(p.y));}
function survey(p:Spot){
  exact(p,'x y z estimated');xy(p);check(mm(p.z,50000)&&typeof p.estimated==='boolean');
}
function ring(ps:Point[]){
  check(Array.isArray(ps)&&ps.length>=3&&ps.length<=48);
  const polygon=positive(ps);
  for(const [a,b] of edges(polygon)){
    check(polygon.every(p=>p===a||p===b||cross(a,b,p)>0));
  }
}
function contains(ps:Point[],p:Point,strict=false){
  return edges(ps).every(([a,b])=>cross(a,b,p)>=(strict?1:-1e-6));
}

// Insert on both sides of a shared edge. Zero-area children are discarded.
export function terrainFaces(t:Region){
  const b=positive(t.boundary);
  let faces:Face[]=b.slice(2).map((p,i)=>[b[0],b[i+1],p]);
  for(const p of t.points){
    faces=faces.flatMap((f):Face[]=>contains(f,p)
      ?edges(f).filter(([a,b])=>cross(a,b,p)>0).map(([a,b])=>[a,b,p])
      :[f]);
  }
  // Improve the insertion triangulation with local Delaunay flips. Without
  // this, a distant boundary vertex can connect to many survey points and
  // form needle-shaped ridges along otherwise gently graded driveways.
  const key=(a:Spot,b:Spot)=>[a.x+','+a.y,b.x+','+b.y].sort().join('|');
  const opposite=(f:Face,a:Spot,b:Spot)=>f.find(p=>p!==a&&p!==b)!;
  const oriented=(a:Spot,b:Spot,c:Spot):Face=>cross(a,b,c)>0?[a,b,c]:[b,a,c];
  for(let pass=0;pass<faces.length*faces.length;pass++){
    const seen=new Map<string,{i:number;a:Spot;b:Spot}>();let flipped=false;
    for(let i=0;i<faces.length&&!flipped;i++)for(const [a,b] of edges(faces[i])){
      const k=key(a,b),other=seen.get(k);
      if(!other){seen.set(k,{i,a,b});continue;}
      const c=opposite(faces[other.i],a,b),d=opposite(faces[i],a,b);
      if(cross(c,d,a)*cross(c,d,b)>=0)continue; // only convex quadrilaterals
      // In-circle determinant, oriented relative to the first face.
      const [u,v,w]=faces[other.i].map(p=>({x:p.x-d.x,y:p.y-d.y}));
      const det=(u.x*u.x+u.y*u.y)*(v.x*w.y-v.y*w.x)
        -(v.x*v.x+v.y*v.y)*(u.x*w.y-u.y*w.x)
        +(w.x*w.x+w.y*w.y)*(u.x*v.y-u.y*v.x);
      const scale=Math.max(1,...[u,v,w].flatMap(p=>[Math.abs(p.x),Math.abs(p.y)]));
      if(det<=1e-12*scale**4)continue; // retain deterministic cocircular ties
      faces[other.i]=oriented(c,d,a);faces[i]=oriented(c,d,b);
      flipped=true;break;
    }
    if(!flipped)break;
  }
  return faces;
}
export function elevation([a,b,c]:Face,p:Point){
  return (a.z*cross(b,c,p)+b.z*cross(c,a,p)+c.z*cross(a,b,p))/cross(a,b,c);
}
export function terrainHeight(faces:Face[],p:Point){
  const f=faces.find(f=>contains(f,p));
  return f?elevation(f,p):undefined;
}
export function validateTerrain(t:Terrain){
  const {publicSpace,plinth,pools=[],...parcel}=t;
  if(plinth!==undefined)validateFinish(plinth);
  const ids=new Set<string>();
  validateRegion(parcel,ids);
  check(Array.isArray(pools)&&pools.length<=16);
  const faces=pools.length?terrainFaces(parcel):[];
  for(const [i,s] of pools.entries()){
    exact(s,'id x y width length depth rim freeboard');xy(s);
    check(typeof s.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s.id)&&!ids.has(s.id));ids.add(s.id);
    check([s.width,s.length].every(n=>mm(n,50000)&&n>=1500)&&mm(s.depth,6000)&&s.depth>=800&&mm(s.rim,50000)&&
      mm(s.freeboard,400)&&s.freeboard>=20&&s.freeboard<=s.depth-700);
    check(poolOutline(s).every(p=>Math.abs((terrainHeight(faces,p)??Infinity)-s.rim)<=250));
    check(pools.slice(0,i).every(q=>Math.abs(s.x-q.x)*2>=s.width+q.width||Math.abs(s.y-q.y)*2>=s.length+q.length));
  }
  if(publicSpace!==undefined){
    validateRegion(publicSpace,ids);
    const a=positive(parcel.boundary),b=positive(publicSpace.boundary);
    // Convex separating axis: touching edges are permitted, shared area is not.
    const separate=(p:Point[],q:Point[])=>edges(p).some(([x,y])=>q.every(v=>cross(x,y,v)<=0));
    check(separate(a,b)||separate(b,a));
  }
}
function validateRegion(t:Region,ids:Set<string>){
  exact(t,'boundary points finish surfaces objects');
  check(finishes.includes(t.finish));
  ring(t.boundary);t.boundary.forEach(survey);
  const b=positive(t.boundary);
  check(Array.isArray(t.points)&&t.points.length<=128);
  const locations=new Set<string>();
  for(const p of t.points){
    survey(p);const key=p.x+','+p.y;
    check(contains(b,p,true)&&!locations.has(key));locations.add(key);
  }
  check(Array.isArray(t.surfaces)&&t.surfaces.length<=64&&Array.isArray(t.objects)&&t.objects.length<=200);
  for(const item of [...t.objects,...t.surfaces]){
    check(typeof item.id==='string'&&/^[\w-]{1,64}$/.test(item.id)&&!ids.has(item.id)&&typeof item.estimated==='boolean');
    ids.add(item.id);
  }
  for(const s of t.surfaces){
    const slab=s.kind==='step'||s.kind==='terrace';
    exact(s,'id kind finish outline estimated'+(slab?' elevation':''));
    if(slab)check(mm(s.elevation!,50000));
    check(['terrace','step','area','walkway','driveway','road'].includes(s.kind)&&finishes.includes(s.finish));
    ring(s.outline);
    for(const p of s.outline){exact(p,'x y');xy(p);check(contains(b,p));}
  }
  for(const o of t.objects){
    const vehicle=o.kind==='car'||o.kind==='van';
    exact(o,'id kind x y width depth height angle estimated'+(vehicle||'color' in o?' color':'')+('style' in o?' style':''));
    if('style' in o)check((o.kind==='gate'||o.kind==='fence')&&fenceStyles.includes(o.style!));
    if('color' in o)check(o.kind!=='bench'&&typeof o.color==='string'&&/^#[a-f0-9]{6}$/i.test(o.color));
    xy(o);
    check(vehicle?validVehicle(o):outdoorKinds.some(k=>k===o.kind));
    check(mm(o.angle,360)&&[o.width,o.depth,o.height].every(v=>mm(v,30000)&&v>0));
    const r=o.angle*Math.PI/180;
    for(const x of [-o.width/2,o.width/2])for(const y of [-o.depth/2,o.depth/2]){
      check(contains(b,{x:o.x+x*Math.cos(r)-y*Math.sin(r),y:o.y+x*Math.sin(r)+y*Math.cos(r)}));
    }
  }
}
