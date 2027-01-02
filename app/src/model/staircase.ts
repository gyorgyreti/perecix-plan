import {check,fields,inside,levels,mm,validId} from './platform.ts';
import {terrainFaces,terrainHeight} from './terrain.ts';
import {validateFinish,type Finish} from './materials/model.ts';
import type {Building,Point} from './building.ts';
import type {WalkPoint} from './walk-levels.ts';

type End={levelId:string}|{elevation:number};
type Segment={kind:'run';count:number;going:number}|{kind:'arc';count:number;radius:number;angle:number}|
  {kind:'landing';length:number;turn:0|90|-90|180|-180};
export type Staircase={
  id:string;from:End|{terrain:true};to:End;origin:Point;heading:number;width:number;
  segments:Segment[];structure:'solid'|'floating'|'side'|'central';closed:boolean;thickness:number;
  mode?:'ramp';
  platform?:{side:'left'|'right';width:number;length:number;capacityKg:number;park:'bottom'|'top';folded:boolean};
  openingGuard?:{rail:'glass'|'metal';height:number;omit:number[]};
  finish:Finish;rail:'none'|'glass'|'metal';railHeight:number;estimated:boolean;
};
type Tread={outline:Point[];z:number;landing:boolean;rails:[Point,Point][];start:Point;end:Point};
export type StairPlan=ReturnType<typeof stairGeometry>;
const radians=(deg:number)=>deg*Math.PI/180;
function offset(p:Point,a:number,forward:number,right=0){
  return {x:p.x+Math.cos(a)*forward-Math.sin(a)*right,y:p.y+Math.sin(a)*forward+Math.cos(a)*right};
}
export function stairGeometry(b:Building,s:Staircase){
  fields(s,'id from to origin heading width segments structure closed thickness finish rail railHeight estimated','openingGuard mode platform');
  if(s.platform!==undefined){
    const p=s.platform;fields(p,'side width length capacityKg park folded');
    check(!s.mode&&['left','right'].includes(p.side)&&mm(p.width,500,s.width-100)&&mm(p.length,600,2000)&&
      mm(p.capacityKg,50,1000)&&['bottom','top'].includes(p.park)&&typeof p.folded==='boolean');
  }
  check(s.mode===undefined||s.mode==='ramp');
  if(s.openingGuard!==undefined){
    const g=s.openingGuard;
    fields(g,'rail height omit');
    check(['glass','metal'].includes(g.rail)&&mm(g.height,100,3000)&&Array.isArray(g.omit)&&g.omit.every(i=>mm(i,0,1200)));
  }
  fields(s.origin,'x y');
  check(validId(s.id)&&mm(s.origin.x)&&mm(s.origin.y)&&mm(s.heading,-360,360)&&mm(s.width,450,6000));
  check(typeof s.estimated==='boolean'&&typeof s.closed==='boolean'&&mm(s.thickness,20,500)&&
    ['solid','floating','side','central'].includes(s.structure)&&['none','glass','metal'].includes(s.rail)&&mm(s.railHeight,100,3000));
  validateFinish(s.finish);
  const floors=levels(b);
  function resolve(end:Staircase['from']){
    if('terrain' in end){
      fields(end,'terrain');check(end===s.from&&end.terrain===true&&b.terrain);
      const z=terrainHeight(terrainFaces(b.terrain),s.origin);check(z!==undefined);
      return {id:'ground',zone:'ground',z};
    }
    if('elevation' in end){
      fields(end,'elevation');check(mm(end.elevation,-50000,50000));
      return {id:'ground',zone:'ground',z:end.elevation};
    }
    fields(end,'levelId');
    const l=floors.find(v=>v.id===end.levelId);check(l);
    return {id:l.id,zone:l.elevation===0?'ground':l.id,z:l.elevation};
  }
  const from=resolve(s.from),to=resolve(s.to);
  check(to.z>from.z&&Array.isArray(s.segments)&&s.segments.length>0&&s.segments.length<=24);
  let count=0;
  for(const seg of s.segments){
    if(seg.kind==='landing'){
      fields(seg,'kind length turn');check(mm(seg.length,250,10000)&&[0,90,-90,180,-180].includes(seg.turn));
      if(seg.turn)check(seg.length>=s.width);
    }else{
      check(mm(seg.count,1,100));count+=seg.count;
      if(seg.kind==='run'){fields(seg,'kind count going');check(mm(seg.going,100,2000));}
      else{
        fields(seg,'kind count radius angle');
        check(seg.kind==='arc'&&mm(seg.radius,s.width/2+50,30000)&&mm(seg.angle,-1080,1080)&&
          Math.abs(seg.angle)>0&&Math.abs(seg.angle)/seg.count<=45);
      }
    }
  }
  const rise=(to.z-from.z)/count;
  check(count>0&&count<=120&&(s.mode==='ramp'||rise>=20&&rise<=350));
  const run=s.segments.reduce((sum,v)=>sum+(v.kind==='landing'?0:v.kind==='run'?v.going*v.count:v.radius*Math.abs(radians(v.angle))),0);
  const slope=(to.z-from.z)/run;
  let travelled=0;
  let angle=radians(s.heading),p=s.origin,n=0;
  const half=s.width/2,treads:Tread[]=[],path:WalkPoint[]=[{...p,z:from.z}];
  const before=offset(p,angle,-350);
  for(const seg of s.segments){
    if(seg.kind==='landing'){
      const turn=seg.turn,side=Math.sign(turn),back=Math.abs(turn)===180;
      const left=-half-(back&&side<0?s.width:0),right=half+(back&&side>0?s.width:0);
      const a=offset(p,angle,0,left),d=offset(p,angle,0,right);
      const b=offset(a,angle,seg.length),c=offset(d,angle,seg.length);
      const mid=offset(p,angle,seg.length/2),z=from.z+(s.mode?travelled*slope:n*rise);
      const end=back?offset(p,angle,0,side*s.width):turn?offset(p,angle,seg.length-half,side*half):offset(p,angle,seg.length);
      const rails:[Point,Point][]=[];
      if(back||turn>=0)rails.push([a,b]);
      if(back||turn<=0)rails.push([d,c]);
      if(turn)rails.push([b,c]);
      treads.push({outline:[a,b,c,d],start:p,end,z,landing:true,rails});
      path.push({...mid,z});
      if(back)path.push({...offset(mid,angle,0,side*s.width),z});
      path.push({...end,z});p=end;angle+=radians(turn);
      continue;
    }
    for(let i=0;i<seg.count;i++){
      const delta=seg.kind==='arc'?radians(seg.angle)/seg.count:0;
      const radius=seg.kind==='arc'?Math.sign(delta)*seg.radius:0;
      const end=seg.kind==='run'?offset(p,angle,seg.going):offset(offset(p,angle,0,radius),angle+delta,0,-radius);
      const a=offset(p,angle,0,-half),d=offset(p,angle,0,half);
      const b=offset(end,angle+delta,0,-half),c=offset(end,angle+delta,0,half);
      travelled+=seg.kind==='run'?seg.going:Math.abs(delta*radius);
      const z=from.z+(s.mode?travelled*slope:(++n)*rise);
      treads.push({outline:[a,b,c,d],z,landing:false,start:p,end,rails:[[a,b],[d,c]]});
      if(s.mode)path.push({...end,z});
      else path.push({x:(p.x+end.x)/2,y:(p.y+end.y)/2,z});
      angle+=delta;p=end;
    }
  }
  check(treads.every(t=>t.outline.every(v=>Math.max(Math.abs(v.x),Math.abs(v.y))<=100000)));
  const after=offset(p,angle,350);
  if(!s.mode)path.push({...p,z:to.z});
  // The underside of a solid exterior flight extends to grade on its low side.
  const terrain=from.zone===to.zone&&b.terrain?terrainFaces(b.terrain):undefined;
  const foundation=terrain?Math.min(from.z,...treads.flatMap(t=>t.outline.map(q=>terrainHeight(terrain,q)??from.z))):from.z;
  if(s.platform)check(from.zone!==to.zone);
  const guards:[Point,Point][]=[];
  if(s.openingGuard){
    check(from.zone!==to.zone);
    const first=treads[0].outline;
    const edges:[Point,Point][]=[[first[0],first[3]],...treads.flatMap(t=>t.rails)];
    check(s.openingGuard.omit.every(i=>i<edges.length));
    edges.forEach(([a,b],i)=>{
      if(s.openingGuard!.omit.includes(i))return;
      const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      if(treads.filter(t=>inside(t.outline,mid)).length===1)guards.push([a,b]);
    });
  }
  return {spec:s,from,to,before,after,treads,path,rise,count,foundation,guards,slope};
}
export function stairPlans(b:Building){
  if(b.staircases===undefined)return [];
  check(Array.isArray(b.staircases)&&b.staircases.length<=16&&new Set(b.staircases.map(s=>s.id)).size===b.staircases.length);
  const plans=b.staircases.map(s=>stairGeometry(b,s));
  check(plans.reduce((sum,s)=>sum+s.treads.length,0)<=400);
  return plans;
}
export function stairClear(plan:StairPlan,height:number){
  // Overlapping windings must leave space under the next tread.
  return plan.path.every(p=>!plan.treads.some(t=>t.z>p.z+plan.rise+1&&(plan.spec.structure==='solid'||t.z-plan.spec.thickness-p.z<height)&&inside(t.outline,p)));
}
export function stairsBlock(plans:StairPlan[],zone:string,point:Point,z:number,height:number){
  for(const s of plans){
    if(s.from.zone===s.to.zone||zone!==s.from.zone&&zone!==s.to.zone)continue;
    for(const t of s.treads)if(inside(t.outline,point)){
      if(zone===s.to.zone||s.spec.structure==='solid'||t.z-s.spec.thickness-z<height)return true;
    }
  }
  return false;
}
export function stairGrade(plans:StairPlan[],p:Point){
  for(const s of plans)if(s.from.zone===s.to.zone){
    const i=s.treads.findIndex(t=>inside(t.outline,p));
    if(i<0)continue;
    const t=s.treads[i];
    if(!s.spec.mode||t.landing)return t.z;
    const base=i?s.treads[i-1].z:s.from.z;
    return base+(t.z-base)*rampFraction(t,p);
  }
}

export function rampFraction(t:Tread,p:Point){
  const [a,b,c,d]=t.outline;
  const cross=(u:Point,v:Point)=>(v.x-u.x)*(p.y-u.y)-(v.y-u.y)*(p.x-u.x);
  const area=(u:Point,v:Point,w:Point)=>(v.x-u.x)*(w.y-u.y)-(v.y-u.y)*(w.x-u.x);
  const fraction=cross(a,c)<=0?1-cross(b,c)/area(b,c,a):cross(d,a)/area(d,a,c);
  return Math.max(0,Math.min(1,fraction));
}
