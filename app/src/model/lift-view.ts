import * as T from 'three';
import {liftCar,type LiftPlan} from './lift.ts';

export function drawLift(parent:T.Group,plan:LiftPlan,only?:string){
  const {s,sign,stops,bottom,top}=plan,car=liftCar(plan);
  const local=plan.floors.find(l=>l.id===only);
  const root=new T.Group();parent.add(root);
  root.position.set(s.x/1000,-(local?.elevation??0)/1000,s.y/1000);
  root.scale.set(.001,.001,sign*.001);
  const concrete=new T.MeshStandardMaterial({color:0xbdb9b0});
  const steel=new T.MeshStandardMaterial({color:0x82919a,metalness:.4,roughness:.36});
  const light=new T.MeshStandardMaterial({color:0xfaf8ed,emissive:0x85857c});
  const box=(g:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat=concrete)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);g.add(mesh);return mesh;
  };
  const w=s.width/2,d=s.depth/2,t=s.wall,front=d-t,back=front-s.cabinDepth;
  const low=local?.elevation??bottom-s.pit,high=local?low+local.floor.wallHeight:top+s.headroom;
  const mid=(high+low)/2,h=high-low;
  for(const k of [-1,1])box(root,k*(w-t/2),mid,0,t,h,s.depth);
  box(root,0,mid,-d+t/2,s.width-2*t,h,t);
  if(!only)box(root,0,low-40,0,s.width,80,s.depth);
  const cabin=new T.Group();root.add(cabin);
  const center=(front+back)/2;
  box(cabin,0,-25,center,s.cabinWidth,50,s.cabinDepth,steel);
  if(!only)box(cabin,0,s.cabinHeight+20,center,s.cabinWidth,40,s.cabinDepth,light);
  box(cabin,0,s.cabinHeight/2,back-15,s.cabinWidth,s.cabinHeight,30,steel);
  for(const k of [-1,1]){
    box(cabin,k*(s.cabinWidth/2+15),s.cabinHeight/2,center,30,s.cabinHeight,s.cabinDepth,steel);
    box(cabin,k*(s.cabinWidth/2-35),940,center,32,36,s.cabinDepth*.8,light);
    box(root,k*(w+s.doorWidth/2)/2,mid,d-t/2,w-s.doorWidth/2,h,t);
  }
  let base=low;
  const doors=stops.filter(l=>!only||only===l.id).map(l=>{
    if(l.elevation>base)box(root,0,(base+l.elevation)/2,d-t/2,s.doorWidth,l.elevation-base,t);
    base=l.elevation+s.doorHeight;
    box(root,0,l.elevation-20,d-t/2,s.doorWidth,40,t,steel);
    box(root,s.doorWidth/2+80,l.elevation+1050,d+10,65,125,20,light);
    const panels=[-1,1].map(k=>box(root,k*s.doorWidth/4,l.elevation+s.doorHeight/2,d-t/2,s.doorWidth/2,s.doorHeight,38,steel));
    return {panels,z:l.elevation};
  });
  if(high>base)box(root,0,(base+high)/2,d-t/2,s.doorWidth,high-base,t);
  if(local){car.state.z=car.state.target=local.elevation;cabin.visible=s.stops.includes(local.id);}
  function update(dt:number){
    car.advance(dt);cabin.position.y=car.state.z;
    for(const {panels,z} of doors)panels.forEach((panel,i)=>{
      const open=car.state.z===z?car.state.open:0;
      panel.scale.x=Math.max(.001,1-open);
      panel.position.x=(i?1:-1)*s.doorWidth*(1+open)/4;
    });
  }
  update(0);
  return {...car,update};
}
