import {sampleBuilding,applyCommand} from '../src/model/building.ts';
export function finish(pattern,color='#ddd5c7',width=1000,height=1000,angle=0){
  return {material:pattern,color,pattern,width,height,angle};
}
const face=(wallId,side,patches)=>({type:'setWallFace',levelId:'ground',wallId,side,patches});
const floor=(roomId,finish)=>({type:'setFloorFinish',levelId:'ground',roomId,finish});
const stone=finish('stone','#ccaf91');
export const stack={type:'upsertChimney',chimney:{id:'stack',name:'Stack',x:3100,y:1200,width:500,depth:400,
  baseLevelId:'ground',topElevation:4350,dimensionsEstimated:true,material:'concrete'}};
export const facing={type:'setChimneyFinish',id:'stack',
  finish:{...finish('brick','#bd674c',250,75),grout:8,scale:1,relief:4,roughness:.85}};
export const commands=[
  {type:'addBay',bay:{id:'bay',wallId:'room-1:west',offset:600,chord:2800,rise:980,dimensionsEstimated:true}},
  face('bay:arc','outside',[{finish:stone}]),
  face('room-1:north','outside',[{finish:stone,top:1000},{finish:finish('plaster','#fff5dc'),bottom:1000}]),
  face('room-1:east','room:room-1',[{finish:finish('plaster')},
    {start:2500,end:3900,bottom:900,top:1400,finish:finish('subway','#79b6ac',200,100)}]),
  face('room-1:east','room:room-2',[{finish:finish('tile','#c3d6e5',300,300)}]),
  face('room-1:south','outside',[{finish:finish('brick','#dc906f',240,70)}]),
  floor('room-1',finish('laminate','#d69e68',1200,180,30)),
  floor('room-2',finish('tile','#9cb8ca',400,400)),
  stack,facing,
  {type:'setWallLayers',levelId:'ground',wallId:'room-1:north',layers:[
    {material:'A',role:'sample',thickness:150,status:'estimated'},
    {material:null,role:null,thickness:null,status:'unknown'}]}
];
export const sample=()=>commands.reduce(applyCommand,sampleBuilding());
