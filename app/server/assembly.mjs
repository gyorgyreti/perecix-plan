import {systems,validateSpec} from '../src/model/assembly/host.ts';
export function assemblyCommands(obj,kind){
  const str={type:'string'},integer={type:'integer'},bool={type:'boolean'};
  const props={version:{const:1},kind:{enum:systems},id:str,roomId:str,wallId:str,
    included:{oneOf:[obj({source:kind('wallLayers'),count:integer}),obj({source:kind('composite'),typeId:str,count:integer})]},
    phase:{enum:['existing','planned','remove']},estimated:bool,depth:integer,layers:integer,
    boardWidth:{enum:[1200,1250]},boardLength:integer,boardThickness:{type:'number'},materialId:str,insulation:integer,stockLength:integer,allowance:integer,dabs:bool};
  return [obj({type:kind('upsertAssembly'),levelId:str,assembly:obj(props,Object.keys(props).filter(k=>k!=='wallId'&&k!=='included'))}),
    obj({type:kind('removeAssembly'),levelId:str,id:str})];
}
export function changeAssembly(level,c){
  if(!level)throw Error('missing-level');
  const list=level.floor.assemblies??[];
  if(c.type==='upsertAssembly')validateSpec(c.assembly);
  const i=list.findIndex(a=>a.id===(c.id??c.assembly?.id));
  if(c.type==='removeAssembly'){
    if(i<0)throw Error('missing-assembly');
    list.splice(i,1);
  }else if(i<0)list.push(c.assembly);else list[i]=c.assembly;
  if(list.length)level.floor.assemblies=list;else delete level.floor.assemblies;
}
