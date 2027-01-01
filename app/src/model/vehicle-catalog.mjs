import {vehicleSpecs} from './vehicle-spec.ts';
import {vehicleGeometry} from './vehicle-plan.ts';
import {vehicleModel} from './vehicles.ts';
import {number} from './object-catalog/catalog.mjs';

export const vehicles={
  categories:{vehicles:'Járművek|Vehicles'},
  items:Object.entries(vehicleSpecs).map(([id,s])=>({
    id,label:s.label,category:'vehicles',services:[],documents:[],
    source:{author:'Perecix',license:'MIT',version:1,path:'vehicles.ts'},
    fields:{
      width:number('Szélesség|Width',...s.width,'mm'),
      depth:number('Hossz|Length',...s.depth,'mm'),
      height:number('Magasság|Height',...s.height,'mm'),
      color:{type:'color',label:'Fényezés|Paint',value:s.color},
      angle:number('Forgatás|Rotation',-360,360,0,'°')
    }
  })),
  preview(item,params){
    const o={kind:item.id,...params};
    const plan=vehicleGeometry(o).plan.map(({d,fill})=>{
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',d);path.setAttribute('fill',fill);
      path.setAttribute('transform','rotate('+o.angle+')');return path;
    });
    return {group:vehicleModel(o),plan};
  }
};
