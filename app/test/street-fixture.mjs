// Fictional site in mm. The public strip is independent of the property.
const rect=(x,y,w,d)=>[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}];
const boundary=(y,d)=>rect(-4500,y,25500,d).map(p=>({...p,z:-180,estimated:true}));
const strip=(id,kind,finish,outline)=>({id,kind,finish,outline,estimated:true});
const fence=(id,x,width,kind='fence')=>({id,x,width,kind,y:11910,height:1450,depth:180,angle:0,estimated:true});
export const street={
  finish:'grass',boundary:boundary(-4500,16500),points:[],
  surfaces:[strip('drive','driveway','pavers',rect(12750,4700,3200,7300))],
  objects:[fence('left',4125,17250),fence('access',14350,3200,'gate'),fence('right',18475,5050)],
  publicSpace:{
    finish:'asphalt',boundary:boundary(12000,7400),points:[],
    surfaces:[strip('pavement','walkway','concrete',rect(-4500,12000,25500,900)),
      strip('street','road','asphalt',rect(-4500,12900,25500,6500))],
    objects:[{id:'parked',kind:'car',x:5800,y:14100,width:1840,depth:4550,height:1460,color:'#28778c',angle:90,estimated:true}]
  }
};
export const commands=[
  {type:'addOutbuilding',id:'garage',name:'Garage',room:{id:'bay',name:'Garage',x:12000,y:0,width:4700,depth:4700},exteriorWallThickness:300,dimensionsEstimated:true},
  {type:'addOutbuildingOpening',outbuildingId:'garage',opening:{id:'garage-door',wallId:'bay:south',kind:'door',offset:850,width:3000,sill:0,height:2200}},
  {type:'setTerrain',terrain:street}
];
