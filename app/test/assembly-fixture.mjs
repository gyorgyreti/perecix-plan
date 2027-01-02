import {assembly} from '../src/model/assembly/host.ts';
export function assemblyCommands(){
  const item=(kind,roomId,wallId,extra={})=>({type:'upsertAssembly',levelId:'ground',
    assembly:{...assembly(kind),roomId,...(wallId?{wallId}:{}),...extra}});
  return [
    {type:'setWallSpec',levelId:'ground',wallId:'room-1:east',spec:{category:'interior',thickness:100}},
    item('partition','room-1','room-1:east'),
    item('bonded','room-1','room-1:north'),
    item('direct','room-1','room-1:west'),
    item('independent','room-2','room-2:north'),
    item('ceiling','room-2'),
    item('bonded','room-1','room-1:west',{phase:'remove',id:'previous'})
  ];
}
