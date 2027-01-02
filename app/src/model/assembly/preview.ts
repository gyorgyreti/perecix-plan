import {emptyBuilding,validate,type Building} from '../building.ts';
import {assembly,hostPlane,type System} from './host.ts';
import {layout} from './layout.ts';

export function sample(kind:System){
  return {...assembly(kind),roomId:'room',...(kind==='partition'?{wallId:'room:north'}:{})};
}
export function assemblyPreview(spec:ReturnType<typeof sample>,width:number,height:number,opening:boolean){
  const ceiling=spec.kind==='ceiling',partition=spec.kind==='partition';
  const t=partition?spec.depth:200;
  const room={id:'room',name:'Room',x:0,y:0,width:width+t,depth:ceiling?height+t:3500};
  const b:Building={...emptyBuilding(),wallHeight:ceiling?2700:height,wallThickness:t,rooms:[room],assemblies:[spec]};
  if(partition)b.rooms.push({...room,id:'other',y:-room.depth});
  if(opening&&!ceiling)b.openings.push({id:'opening',kind:'window',wallId:'room:north',offset:Math.round((room.width-1100)/2),sill:850,height:1200,width:1100});
  validate(b);
  return layout(spec,hostPlane(b,spec));
}
