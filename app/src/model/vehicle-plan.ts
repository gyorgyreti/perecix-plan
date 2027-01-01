import type {Vehicle} from './vehicle-spec.ts';
export function vehicleGeometry(o:Vehicle){
  const {width:w,depth:l,height:h}=o,van=o.kind==='van';
  const radius=Math.min(w*.18,l*.078,h*.225);
  const axles=van?[-.315,.32]:[-.305,.294];
  const belt=van?.502:.614;
  const roofStart=van?-.474:-.234,roofEnd=van?.206:.084;
  const glassStart=van?-.493:-.395,glassEnd=van?.385:.306;
  const top=van?.426:.357;
  const plan:{d:string;fill:string}[]=[];
  function polygon(fill:string,...ps:number[][]){
    plan.push({fill,d:ps.map(([x,y],i)=>(i?'L':'M')+x*w+' '+y*l).join(' ')+'Z'});
  }
  const glass='#294253';
  plan.push({fill:o.color,d:`M${-.41*w} ${-.5*l}h${.82*w}q${.085*w} 0 ${.085*w} ${.055*l}v${.86*l}q0 ${.085*l} ${-.11*w} ${.085*l}h${-.77*w}q${-.11*w} 0 ${-.11*w} ${-.085*l}v${-.86*l}q0 ${-.055*l} ${.085*w} ${-.055*l}Z`});
  polygon(glass,[-.445,glassEnd],[.445,glassEnd],[top,roofEnd],[-top,roofEnd]);
  if(!van)polygon(glass,[-.42,glassStart],[.42,glassStart],[top,roofStart],[-top,roofStart]);
  if(van)for(const x of [-.28,-.14,0,.14,.28])polygon('#bac4cb',[x-.008,-.40],[x+.008,-.40],[x+.008,.12],[x-.008,.12]);
  for(const s of [-1,1]){
    polygon(glass,[s*.46,van?.045:glassStart+.03],[s*.46,glassEnd-.02],[s*top,roofEnd],[s*top,van?.045:roofStart]);
    polygon('#f9efce',[s*.19,.493],[s*.4,.486],[s*.455,.438],[s*.21,.466]);
    polygon('#b3222d',[s*.22,-.499],[s*.43,-.492],[s*.46,-.46],[s*.22,-.48]);
  }
  return {plan,axles,radius,belt,roofStart,roofEnd,glassStart,glassEnd,top,van,w,l,h};
}
