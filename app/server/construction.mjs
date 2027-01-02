import {emptyConstruction,references,targetKey} from '../src/model/materials/composites.ts';

export function changeConstruction(site,c){
  const catalog=site.construction??=emptyConstruction();
  if(c.type==='assignComposite'){
    const key=targetKey(c.target),i=catalog.assignments.findIndex(a=>targetKey(a.target)===key);
    if(c.selection===null){
      if(i<0)throw Error('missing-assignment');
      catalog.assignments.splice(i,1);
    }else{
      const a={...c.selection,target:c.target};
      if(i<0)catalog.assignments.push(a);else catalog.assignments[i]=a;
    }
  }else{
    const material=c.type==='upsertBuildingMaterial';
    const list=material?catalog.materials:catalog.types,item=material?c.material:c.composite;
    const i=list.findIndex(v=>v.id===item.id);
    if(i<0)list.push(item);else list[i]=item;
  }
}
export function constructionCommands(obj,kind,list){
  const str={type:'string',minLength:1,maxLength:160},id={...str,pattern:'^[a-zA-Z0-9_-]{1,80}$'};
  const mm={type:'integer',minimum:1,maximum:10000},positive={type:'number',exclusiveMinimum:0};
  const use={enum:Object.keys(references)},confidence={enum:['known','estimated','unknown']};
  const material=obj({id,name:str,color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'},hatch:{enum:['solid','diagonal','cross','dots']},
    lambda:positive,density:positive,specificHeat:positive,mu:positive,source:str,confidence},['id','name','color','hatch']);
  const skins=list(obj({materialId:id,thickness:{anyOf:[mm,{type:'null'}]},status:confidence,
    role:{enum:['core','finish','other']},function:str}),48,1);
  const composite=obj({id,name:str,uses:{...list(use,6,1),uniqueItems:true},skins});
  const target=obj({kind:use,owner:str,id:str});
  const selection=obj({typeId:id,reference:{enum:[...new Set(Object.values(references)),'suspended']},thickness:mm,override:skins},['typeId','reference','thickness']);
  return [obj({type:kind('upsertBuildingMaterial'),material}),obj({type:kind('upsertComposite'),composite}),
    obj({type:kind('assignComposite'),target,selection:{anyOf:[selection,{type:'null'}]}})];
}
