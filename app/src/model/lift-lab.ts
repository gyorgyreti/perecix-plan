import {emptyBuilding} from './building.ts';
import {liftPlans,type Lift} from './lift.ts';

export const liftSample:Lift={id:'lift',x:0,y:0,width:1900,depth:2200,wall:150,pit:600,headroom:2800,
  cabinWidth:1300,cabinDepth:1600,cabinHeight:2250,doorWidth:900,doorHeight:2100,side:'south',stops:['ground','upper']};
export function previewLift(lift:Lift,rise:number){
  if(!Number.isSafeInteger(rise)||rise<1||rise>50000)throw Error('invalid-height');
  const floor=emptyBuilding();
  floor.rooms=[{id:'sample',name:'',x:-5000,y:-5000,width:10000,depth:10000}];
  const [plan]=liftPlans({...floor,lifts:[lift],levels:[{id:'upper',name:'Upper',elevation:rise,kind:'storey',floor}]});
  return {plan,json:JSON.stringify({type:'upsertLift',lift},null,2)};
}
