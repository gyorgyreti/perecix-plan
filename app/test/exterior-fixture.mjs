// Fictional 10 m square core, sloping to the west. All dimensions in mm.
import {applyCommand,emptyBuilding} from '../src/model/building.ts';
import {templates} from '../src/model/opening-templates.ts';
import {commands} from './street-fixture.mjs';
export const rectangle=(x,y,w,d)=>[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}];
export function exterior(){
  const [garage,opening,{terrain}]=structuredClone(commands);
  const height=x=>Math.round(-1050+(x+4500)*.047);
  for(const region of [terrain,terrain.publicSpace])for(const p of region.boundary)p.z=height(p.x);
  garage.room.y=2000;
  opening.opening.operation=templates[10].operation;
  terrain.surfaces[0].outline=rectangle(12750,6700,3200,5300);
  terrain.boundary[2].y=terrain.boundary[3].y=15000;
  terrain.publicSpace.boundary.forEach(p=>p.y+=3000);
  terrain.publicSpace.surfaces.forEach(s=>s.outline.forEach(p=>p.y+=3000));
  terrain.publicSpace.objects[0].y+=3000;
  terrain.objects.forEach(o=>o.y+=3000);
  terrain.surfaces[0].outline[2].y=terrain.surfaces[0].outline[3].y=15000;
  for(let i=0;i<=5;i++)terrain.surfaces.push({id:'step'+i,kind:i?'step':'terrace',finish:'concrete',estimated:true,
    elevation:-110*i,outline:rectangle(2900,i?11000+300*(i-1):9700,2300,i?300:1300)});
  const room={id:'hall',name:'Hall',x:0,y:0,width:9700,depth:9700};
  return [
    {type:'wallDimensions',thickness:300,height:2900},
    {type:'addRoom',room},
    {type:'addOpening',opening:{id:'front',wallId:'hall:south',kind:'door',width:1100,offset:3500,height:2200,sill:0,operation:templates[11].operation}},
    {type:'addOpening',opening:{id:'slider',wallId:'hall:south',kind:'door',width:2400,offset:6100,height:2200,sill:0,operation:templates[12].operation}},
    {type:'addLevel',id:'lower',name:'Cellar',kind:'basement',elevation:-2600,wallHeight:2300,room:{...room,id:'store',x:4700,width:5000,depth:5500}},
    {type:'addLevelOpening',levelId:'lower',opening:{id:'low-door',wallId:'store:east',kind:'door',width:940,height:2000,sill:0,offset:1200}},
    {type:'addExternalStair',stair:{id:'flight',levelId:'lower',doorId:'low-door',wallId:'store:east',offset:1200,width:1150,run:3000,direction:'toward-end',estimated:true}},
    {type:'addLevel',id:'loft',name:'Attic',kind:'attic',elevation:2900,room:{...room,id:'roof-space'}},
    garage,opening,{type:'setTerrain',terrain}
  ].reduce((b,c)=>applyCommand(b,c),emptyBuilding());
}

export function balconyExample(kind){
  const terrace=kind==='roof-terrace',y=terrace?7400:9700;
  const level={type:'addLevel',id:'upper',kind:'storey',name:'Upper',elevation:3100,
    room:{id:'suite',name:'Suite',x:0,y:0,width:9700,depth:y}};
  const door={type:'addLevelOpening',levelId:'upper',opening:{id:'patio',wallId:'suite:south',kind:'door',width:2000,
    offset:3850,height:2200,sill:0,operation:templates[12].operation}};
  const balcony={id:'deck',kind,levelId:'upper',doorId:'patio',offset:0,outline:rectangle(2550,y,4600,2000),
    thickness:200,estimated:true,finish:{material:'Wood',pattern:'wood',color:'#b98657',width:900,height:300,angle:0},
    layers:[{material:'Wood',thickness:30},{material:'Concrete',thickness:170}],
    columns:kind==='supported'?[2700,7000].map((x,i)=>({id:'column'+i,x,y:y+1850,baseElevation:-700,width:200})):[],
    railEdges:[1,2,3],railHeight:1050,rail:terrace?'metal':'glass',...(terrace?{lowerRoomId:'hall'}:{})};
  return {level,door,command:{type:'upsertBalcony',balcony}};
}

export function flightExample(kind){
  const run={kind:'run',count:9,going:285};
  const stair={id:'inside',origin:{x:1650,y:1850},heading:0,width:1050,from:{levelId:'ground'},to:{levelId:'upper'},
    segments:[{...run,count:18}],structure:'central',closed:false,thickness:55,railHeight:980,rail:'glass',estimated:true,
    finish:{pattern:'wood',material:'Oak',color:'#b88754',angle:0,width:1100,height:260}};
  if(kind==='L'||kind==='U'){
    stair.structure='side';
    stair.segments=[run,{kind:'landing',length:1200,turn:kind==='L'?90:180},run];
  }
  if(kind==='arc'){
    stair.segments=[{...run,count:6},{kind:'arc',count:6,radius:1100,angle:90},{...run,count:6}];
  }
  if(kind==='spiral'){
    stair.origin={x:5000,y:2200};
    stair.segments=[{kind:'arc',count:20,radius:1150,angle:405}];
    stair.structure='floating';stair.rail='metal';
  }
  if(kind==='entry'){
    Object.assign(stair,{id:'entry',structure:'solid',closed:true,from:{elevation:-660},to:{levelId:'ground'},
      origin:{x:4050,y:12500},width:2300,heading:-90,rail:'metal',
      segments:[{kind:'run',count:6,going:300},{kind:'landing',length:1000,turn:0}]});
  }
  return {type:'upsertStaircase',staircase:stair};
}
