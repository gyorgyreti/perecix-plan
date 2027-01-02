import {circleHits,clearLanding,type Obstacle} from './scene-geometry.ts';
import type {Point} from './building.ts';

export type Pose=Point&{pool?:string;z:number;level:string;yaw:number;pitch:number};
export type Scene={
  openings:{id:string;kind:'door'|'window'|'ladder';state:'closed'|'open'|'tilted';passive:boolean}[];
  pose?:Pose;camera?:number[];target?:number[];
};
export type Presentation={
  mode:'orbit'|'walk'|'whole';perspective:'first'|'third';height:1000|1700;
  fullscreen:boolean;quality:'fast'|'visual';objects:boolean;terrain:boolean;roof:boolean;
  azimuth:number;altitude:number;strength:number;start:string;scene:Scene;
};
export type Navigation={level:string;view:'2d'|'3d'|'real3d'};
const range=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
const label=(s:string)=>typeof s==='string'&&s.length>0&&s.length<=256;
const vector=(v:number[]|undefined)=>Array.isArray(v)&&v.length===3&&v.every(n=>range(n,-5000,5000));
export function validPose(p:Pose|undefined):p is Pose{
  return !!p&&(p.pool===undefined||label(p.pool))&&label(p.level)&&range(p.x,-250000,250000)&&range(p.y,-250000,250000)&&
    range(p.z,-100000,100000)&&range(p.yaw,-Math.PI,Math.PI)&&range(p.pitch,-1.45,1.45);
}
export function validPresentation(v:Presentation){
  if(!v||!['walk','orbit','whole'].includes(v.mode)||!['first','third'].includes(v.perspective)||
    ![1000,1700].includes(v.height)||!['fast','visual'].includes(v.quality)||!label(v.start)||
    ![v.objects,v.terrain,v.roof,v.fullscreen].every(b=>typeof b==='boolean')||
    !range(v.azimuth,0,360)||!range(v.altitude,5,90)||!range(v.strength,0,5))return false;
  const s=v.scene;
  return !!s&&Array.isArray(s.openings)&&s.openings.length<=4096&&s.openings.every(o=>o&&label(o.id)&&
    ['door','window','ladder'].includes(o.kind)&&['closed','open','tilted'].includes(o.state)&&typeof o.passive==='boolean')&&
    (v.mode==='walk'?validPose(s.pose):vector(s.camera)&&vector(s.target));
}
// A placeholder, a path or a malformed handle must never own a session.
export function sessionKey(handle:string|null,level?:string){
  if(!handle||!/^[a-f0-9]{64}$/.test(handle))return null;
  return 'perecix.plan.v1.'+handle+(level===undefined?'.navigation':'.scene.'+level);
}
export function readSession<T>(key:string|null,valid:(value:T)=>boolean):T|null{
  if(!key)return null;
  try{
    const raw=sessionStorage.getItem(key);
    if(!raw||raw.length>1000000)return null;
    const value=JSON.parse(raw);
    return valid(value)?value:null;
  }catch{return null;}
}
export function navigation(handle:string){
  return readSession<Navigation>(sessionKey(handle),n=>!!n&&label(n.level)&&['2d','3d','real3d'].includes(n.view));
}
export function saveSession(key:string|null,value:Presentation|Navigation){
  if(!key)return;
  try{
    const raw=JSON.stringify(value);
    if(raw.length<=1000000&&sessionStorage.getItem(key)!==raw)sessionStorage.setItem(key,raw);
  }catch{/* Storage may be disabled or full. The viewer remains usable. */}
}
export function carryWalk(handle:string,removed:string){
  // If the level selector loses its host, the actual walking zone may still
  // be valid. The controller checks that independently in the updated site.
  const previous=readSession<Presentation>(sessionKey(handle,removed),validPresentation);
  if(previous?.mode==='walk')saveSession(sessionKey(handle,'ground'),previous);
}
export function recoverPoint(p:Point,radius:number,barriers:Obstacle[],allowed:(q:Point)=>boolean){
  const q=clearLanding(p,radius,barriers,allowed,1000);
  // clearLanding returns the input on exhaustion. Never trust that sentinel.
  return allowed(q)&&!barriers.some(b=>circleHits(q,radius,b))?q:null;
}
