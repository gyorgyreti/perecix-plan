import type {Point} from './building';

export const finishes=['grass','soil','gravel','pavers','concrete'] as const;
export const outdoorKinds=['tree','hedge','fence','bench','gate'] as const;
export type Finish=typeof finishes[number];
export type Spot=Point & {z:number;estimated:boolean};
export type Terrain={
  boundary:Spot[]; points:Spot[]; finish:Finish;
  surfaces:{id:string;kind:'area'|'walkway'|'driveway';finish:Finish;outline:Point[];estimated:boolean}[];
  objects:(Point & {id:string;kind:typeof outdoorKinds[number];width:number;depth:number;height:number;angle:number;estimated:boolean})[];
};
export type Face=[Spot,Spot,Spot];
export type FinishAdapter=(key:Finish)=>string;
export const terrainColor:FinishAdapter=k=>({
  grass:'#91ad72',soil:'#ac805e',gravel:'#c3b9a2',pavers:'#bb927b',concrete:'#acb3b6'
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
export function terrainFaces(t:Terrain){
  const b=positive(t.boundary);
  let faces:Face[]=b.slice(2).map((p,i)=>[b[0],b[i+1],p]);
  for(const p of t.points){
    faces=faces.flatMap((f):Face[]=>contains(f,p)
      ?edges(f).filter(([a,b])=>cross(a,b,p)>0).map(([a,b])=>[a,b,p])
      :[f]);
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
  const ids=new Set<string>();
  for(const item of [...t.objects,...t.surfaces]){
    check(typeof item.id==='string'&&/^[\w-]{1,64}$/.test(item.id)&&!ids.has(item.id)&&typeof item.estimated==='boolean');
    ids.add(item.id);
  }
  for(const s of t.surfaces){
    exact(s,'id kind finish outline estimated');
    check(['area','walkway','driveway'].includes(s.kind)&&finishes.includes(s.finish));
    ring(s.outline);
    for(const p of s.outline){exact(p,'x y');xy(p);check(contains(b,p));}
  }
  for(const o of t.objects){
    exact(o,'id kind x y width depth height angle estimated');xy(o);
    check(outdoorKinds.includes(o.kind)&&mm(o.angle,360)&&[o.width,o.depth,o.height].every(v=>mm(v,30000)&&v>0));
    const r=o.angle*Math.PI/180;
    for(const x of [-o.width/2,o.width/2])for(const y of [-o.depth/2,o.depth/2]){
      check(contains(b,{x:o.x+x*Math.cos(r)-y*Math.sin(r),y:o.y+x*Math.sin(r)+y*Math.cos(r)}));
    }
  }
}
