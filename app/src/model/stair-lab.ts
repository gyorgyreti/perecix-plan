import {emptyBuilding} from './building.ts';
import {stairGeometry,stairClear,type Staircase} from './staircase.ts';
import type {Finish} from './materials/model.ts';

export const presets=['straight','L','U','arc','spiral','entry'] as const;
export type Preset=typeof presets[number];
const finishes:Record<string,Finish>={
  oak:{pattern:'wood',material:'Oak',color:'#bc8955',angle:0,width:1050,height:270},
  concrete:{pattern:'solid',material:'Concrete',color:'#b8b7b2',angle:0,width:900,height:300},
  steel:{pattern:'solid',material:'Steel',color:'#667681',angle:0,width:900,height:300,roughness:.36},
  stone:{pattern:'tile',material:'Stone',color:'#b7aa93',angle:0,width:600,height:300,grout:4}
};
export function preset(kind:Preset){
  const outside=kind==='entry',spiral=kind==='spiral';
  return {kind,ramp:false,platform:false,folded:true,platformWidth:800,platformLength:1100,capacityKg:250,width:outside?1800:1050,height:outside?840:3000,count:outside?6:spiral?20:18,going:outside?320:280,
    radius:1150,angle:spiral?405:90,left:false,landing:outside?1100:1200,
    structure:(outside?'solid':spiral?'floating':kind==='straight'?'central':'side') as Staircase['structure'],
    rail:(outside||spiral?'metal':'glass') as Staircase['rail'],finish:outside?'concrete':'oak',closed:outside};
}
export function previewStair(d:ReturnType<typeof preset>){
  const sign=d.left?-1:1;
  const run=(count:number)=>({kind:'run' as const,count,going:d.going});
  const arc=(count:number)=>({kind:'arc' as const,count,angle:sign*d.angle,radius:d.radius});
  const landing=(turn:0|90|-90|180|-180)=>({kind:'landing' as const,length:d.landing,turn});
  const half=Math.floor(d.count/2),third=Math.floor(d.count/3);
  const segments:Staircase['segments']=d.kind==='straight'?[run(d.count)]:
    d.kind==='entry'?[run(d.count),landing(0)]:
    d.kind==='spiral'?[arc(d.count)]:
    d.kind==='arc'?[run(third),arc(d.count-2*third),run(third)]:
    [run(half),landing(d.kind==='L'?(d.left?-90:90):(d.left?-180:180)),run(d.count-half)];
  const outside=d.kind==='entry';
  const staircase:Staircase={id:'lab-'+d.kind,origin:{x:0,y:0},heading:0,width:d.width,
    from:outside?{elevation:-d.height}:{levelId:'ground'},to:outside?{levelId:'ground'}:{elevation:d.height},
    segments,...(d.ramp?{mode:'ramp' as const}:{}),structure:d.structure,closed:d.structure==='solid'||d.closed,thickness:55,railHeight:980,rail:d.rail,
    finish:{...finishes[d.finish]},estimated:true};
  const model=emptyBuilding();
  if(d.platform&&!outside&&!d.ramp){
    model.levels=[{id:'upper',kind:'storey',name:'Upper',elevation:d.height,floor:emptyBuilding()}];
    staircase.to={levelId:'upper'};
    staircase.platform={side:d.left?'left':'right',width:d.platformWidth,length:d.platformLength,capacityKg:d.capacityKg,park:'bottom',folded:d.folded};
  }
  const plan=stairGeometry(model,staircase);
  const points=plan.treads.flatMap(t=>t.outline),xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const minX=Math.min(...xs),minY=Math.min(...ys);
  const viewBox=[minX-140,minY-140,Math.max(...xs)-minX+280,Math.max(...ys)-minY+280].join(' ');
  return {plan,viewBox,clear:stairClear(plan,1700),json:JSON.stringify({type:'upsertStaircase',staircase},null,2)};
}
