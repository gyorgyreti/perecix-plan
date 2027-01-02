import {check,fields,mm,onFloor,validId} from './platform.ts';
import type {Building,Point} from './building.ts';
import {leafObstacle} from './scene-geometry.ts';

export type Lift=Point & {id:string;width:number;depth:number;wall:number;pit:number;headroom:number;
  cabinWidth:number;cabinDepth:number;cabinHeight:number;doorWidth:number;doorHeight:number;
  side:'north'|'south';stops:string[]};
export function liftPlans(b:Building){
  const items=b.lifts??[];
  check(Array.isArray(items)&&items.length<=12&&new Set(items.map(l=>l.id)).size===items.length);
  const levels=[{id:'ground',name:'',floor:b,elevation:0},...(b.levels??[]).filter(l=>!l.buildingId&&l.kind!=='attic')].sort((a,b)=>a.elevation-b.elevation);
  return items.map((s,i)=>{
    fields(s,'id x y width depth wall pit headroom cabinWidth cabinDepth cabinHeight doorWidth doorHeight side stops');
    check(validId(s.id)&&mm(s.x)&&mm(s.y)&&mm(s.width,1100,8000)&&mm(s.depth,1100,8000)&&mm(s.wall,50,500)&&
      mm(s.cabinWidth,800,s.width-2*s.wall-100)&&mm(s.cabinDepth,800,s.depth-2*s.wall-100)&&mm(s.cabinHeight,1900,4000)&&
      mm(s.doorWidth,600,s.cabinWidth-100)&&mm(s.doorHeight,1800,s.cabinHeight)&&mm(s.pit,100,4000)&&mm(s.headroom,s.cabinHeight+100,6000)&&
      ['north','south'].includes(s.side)&&Array.isArray(s.stops)&&s.stops.length>=2);
    const stops=levels.filter(l=>s.stops.includes(l.id));
    check(stops.length===s.stops.length);
    const bottom=stops[0].elevation,top=stops.at(-1)!.elevation;
    const floors=levels.filter(l=>l.elevation>=bottom&&l.elevation<=top);
    const sign=s.side==='south'?1:-1;
    const world=(x:number,y:number)=>({x:s.x+x,y:s.y+sign*y});
    const outline=[world(-s.width/2,-s.depth/2),world(s.width/2,-s.depth/2),world(s.width/2,s.depth/2),world(-s.width/2,s.depth/2)];
    check(floors.every(l=>outline.every(p=>onFloor(l.floor,p))));
    check(stops.every((l,j)=>l.floor.wallHeight>=s.doorHeight&&(!j||l.elevation-stops[j-1].elevation>=s.cabinHeight+100)));
    check(items.slice(0,i).every(l=>Math.abs(s.x-l.x)*2>=s.width+l.width||Math.abs(s.y-l.y)*2>=s.depth+l.depth));
    return {s,stops,floors,outline,bottom,top,sign,world};
  });
}
export type LiftPlan=ReturnType<typeof liftPlans>[number];
export function liftCuts(plans:LiftPlan[],id:string,ceiling:boolean){
  return plans.filter(p=>p.floors.some(l=>l.id===id&&(!ceiling||l.elevation<p.top))).map(p=>p.outline);
}
export function liftCar(plan:LiftPlan){
  const {s,world,sign,stops}=plan;
  const front=s.depth/2-s.wall,back=front-s.cabinDepth,half=s.cabinWidth/2;
  const state={z:plan.bottom,target:plan.bottom,open:0,requested:false,riding:false};
  const local=(p:Point)=>({x:p.x-s.x,y:(p.y-s.y)*sign});
  function nearby(p:Point,id:string):'inside'|'call'|undefined{
    const q=local(p),stop=stops.find(l=>l.id===id);
    if(!stop)return;
    if(Math.abs(q.x)<half&&q.y>back&&q.y<front-180&&state.z===stop.elevation)return 'inside';
    if(Math.abs(q.x)<s.doorWidth/2+300&&q.y>=front&&q.y<=s.depth/2+1100)return 'call';
  }
  function request(id:string,riding:boolean){
    const stop=stops.find(l=>l.id===id);
    if(!stop||state.riding||state.requested&&state.z!==state.target)return false;
    state.target=stop.elevation;state.riding=riding;state.requested=true;return true;
  }
  function advance(dt:number){
    if(!state.requested)return;
    const d=state.target-state.z;
    if(d){
      if(state.open>0)state.open=Math.max(0,state.open-dt*1.6);
      else state.z+=Math.sign(d)*Math.min(Math.abs(d),dt*1300);
    }else{
      state.open=Math.min(1,state.open+dt*1.6);
      if(state.open===1){state.riding=false;state.requested=false;}
    }
  }
  function barriers(id:string){
    const level=plan.floors.find(l=>l.id===id);
    if(!level)return [];
    const w=s.width/2,d=s.depth/2;
    const line=(x:number,y:number,u:number,v:number,t:number)=>leafObstacle(world(x,y),world(u,v),t);
    if(state.z!==level.elevation||!s.stops.includes(id))return [line(-w,0,w,0,s.depth)];
    const gap=s.doorWidth*state.open/2;
    return [line(-w,(-d+back)/2,w,(-d+back)/2,d+back),
      ...[-1,1].flatMap(k=>[line(k*(half+w)/2,back,k*(half+w)/2,d,w-half),line(k*gap,front+s.wall/2,k*half,front+s.wall/2,s.wall)])];
  }
  return {plan,state,advance,request,nearby,barriers};
}
