import {patterns} from '../src/model/materials/model.ts';
export function materialOperations(obj,kind){
  const text={type:'string',minLength:1,maxLength:100},integer={type:'integer'},nullable=x=>({anyOf:[x,{type:'null'}]});
  const size={...integer,minimum:10,maximum:20000},offset={...integer,minimum:0};
  const range=(minimum,maximum)=>({type:"number",minimum,maximum});
  const finish=obj({material:text,color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'},pattern:{enum:patterns},
    width:size,height:size,angle:{...integer,minimum:0,maximum:359},scale:range(.1,10),grout:range(0,50),relief:range(0,10),roughness:range(0,1)},
    ['material','color','pattern','width','height','angle']);
  const layer=obj({material:nullable(text),role:nullable(text),thickness:nullable({...integer,minimum:1}),status:{enum:['known','estimated','unknown']}});
  const patch=obj({finish,start:offset,end:offset,bottom:offset,top:offset},['finish']);
  const list=items=>({type:'array',maxItems:32,items});
  return [
    obj({type:kind('setPlinthFinish'),finish:nullable(finish)}),
    obj({type:kind('setWallFace'),levelId:text,wallId:text,side:text,patches:list(patch)}),
    obj({type:kind('setWallLayers'),levelId:text,wallId:text,layers:list(layer)}),
    obj({type:kind('setChimneyFinish'),id:text,finish:nullable(finish)}),
    obj({type:kind('setCeilingFinish'),levelId:text,roomId:text,finish:nullable(finish)}),
    obj({type:kind('setFloorFinish'),levelId:text,roomId:text,finish:nullable(finish)})
  ];
}
