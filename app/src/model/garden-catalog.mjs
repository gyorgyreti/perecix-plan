import {number,choice} from './object-catalog/catalog.mjs';
const definitions=[
  ['tree','Lombos fa|Broadleaf',4400,3900,6300,'#638440'],
  ['conifer','Tűlevelű|Conifer',2900,2900,5400,'#365f50'],
  ['shrub','Bokor|Shrub',1700,1300,1200,'#779142'],
  ['hedge','Sövény|Hedge',4000,850,1700,'#52753e'],
  ['fence','Kerítés|Fence',4400,180,1600,'#394749'],
  ['gate','Kapu|Gate',3200,180,1600,'#394749']
];
export const gardenItems=definitions.map(([id,label,width,depth,height,color])=>({
  id,label,category:'garden',services:[],documents:[],
  source:{author:'Perecix',license:'MIT',version:1,path:'garden.ts'},
  fields:{
    width:number('Szélesség|Width',100,30000,width,'mm'),
    depth:number('Mélység|Depth',30,30000,depth,'mm'),
    height:number('Magasság|Height',100,30000,height,'mm'),
    color:{type:'color',label:'Szín|Colour',value:color},
    angle:number('Forgatás|Rotation',-360,360,0,'°'),
    ...(['gate','fence'].includes(id)?{style:choice('Kialakítás|Style','vertical:Függőleges fémpálca:Metal bars','horizontal:Vízszintes lamella:Horizontal slats','wire:Drótháló:Wire mesh','masonry:Falazott pillér:Masonry piers','wood:Fa:Wood')}:{})
  }
}));
