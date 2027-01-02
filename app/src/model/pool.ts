import type {Point} from './building.ts';
import {circleHits,type Obstacle} from './scene-geometry.ts';

export type Pool=Point&{id:string;width:number;length:number;depth:number;rim:number;freeboard:number};
export const waterLevel=(s:Pool)=>s.rim-s.freeboard;
export function poolOutline(s:Pool){
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>({x:s.x+i*s.width/2,y:s.y+j*s.length/2}));
}
export function poolBarrier(s:Pool):Obstacle{
  const [a,,b]=poolOutline(s);
  return {minX:a.x,maxX:b.x,minY:a.y,maxY:b.y};
}
export function swimPoint(s:Pool,p:Point){
  const limit=(v:number,mid:number,size:number)=>mid+Math.max(300-size/2,Math.min(size/2-300,v-mid));
  return {x:limit(p.x,s.x,s.width),y:limit(p.y,s.y,s.length)};
}
export function poolTransfer(s:Pool,p:Point,swimming:boolean,grade:(q:Point)=>number|undefined,barriers:Obstacle[],ladder=false){
  if(ladder&&(Math.abs(p.x-s.x)>350||Math.abs(p.y-s.y-s.length/2)>750))return;
  const q=swimPoint(s,ladder?{x:s.x,y:s.y+s.length/2}:p);
  const own=poolBarrier(s);
  const obstacles=barriers.filter(b=>b.minX!==own.minX||b.minY!==own.minY||b.maxX!==own.maxX||b.maxY!==own.maxY);
  function unobstructed(a:Point,b:Point){
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/50);
    for(let i=1;i<=steps;i++){
      const point={x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps};
      if(obstacles.some(o=>circleHits(point,140,o)))return false;
    }
    return true;
  }
  const edges=ladder?[{x:s.x,y:s.y+s.length/2+420}]:[{x:s.x-s.width/2-400,y:q.y},{x:s.x+s.width/2+400,y:q.y},
    {y:s.y-s.length/2-400,x:q.x},{y:s.y+s.length/2+400,x:q.x}];
  const distance=(v:Point)=>Math.hypot(p.x-v.x,p.y-v.y);
  if(!swimming){
    if(!unobstructed(p,q)||distance(q)>1050||Math.abs((grade(p)??Infinity)-s.rim)>250)return;
    return {...q,z:waterLevel(s)};
  }
  for(const dry of edges.sort((a,b)=>distance(a)-distance(b))){
    const z=grade(dry);
    if(distance(dry)>1100||!unobstructed(p,dry)||z===undefined||Math.abs(z-s.rim)>250||barriers.some(b=>circleHits(dry,240,b)))continue;
    return {...dry,z};
  }
}
