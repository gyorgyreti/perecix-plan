import {applyCommand,sampleBuilding} from '../src/model/building.ts';
export const room=(id,x=0,width=3500)=>({id,name:id,x,y:0,width,depth:3600});
export const level=(id,kind,elevation,x=0)=>({type:'addLevel',id,name:id,kind,elevation,room:room(id+'-room',x)});
export function legacyFixture(){
  const commands=[
    {...level('cellar','basement',-1900),wallHeight:1700},
    {type:'addLevelOpening',levelId:'cellar',opening:{id:'cellar-door',wallId:'cellar-room:east',kind:'door',offset:600,width:900,sill:0,height:1600}},
    {type:'addExternalStair',stair:{id:'stairs',levelId:'cellar',doorId:'cellar-door',wallId:'cellar-room:east',offset:600,width:1000,run:2400,direction:'toward-end',estimated:true}},
    level('upper','storey',2900),level('loft','attic',5800),
    {type:'addOutbuilding',id:'shed',name:'Workshop',dimensionsEstimated:true,room:room('workshop',12000,4700)},
    {type:'setOutbuildingAttic',outbuildingId:'shed',attic:{id:'shed-loft',name:'Workshop loft',rise:1500,doorId:'hatch',doorWidth:700,doorHeight:1000,ladderWidth:500,dimensionsEstimated:true}},
    {type:'upsertChimney',chimney:{id:'stack',name:'Stack',x:1400,y:1400,width:350,depth:350,baseLevelId:'cellar',topElevation:8400,dimensionsEstimated:true}},
    {type:'addObject',id:'table',object:{type:'desk',rotation:90,position:{levelId:'upper',x:1800,y:1200,z:0}}},
    {type:'upsertServiceSystem',system:{id:'heat',name:'Heating',kind:'heating',devices:[],routes:[{id:'feed',kind:'supply',placement:'wall',estimated:true,
      points:['cellar','ground','upper','loft'].map(levelId=>({levelId,x:800,y:800,z:150}))}]}}
  ];
  return commands.reduce((b,c)=>applyCommand(b,c),sampleBuilding());
}
