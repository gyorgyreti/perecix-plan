// Schematic building services, in integer mm; z is relative to each point's level.
// Recording a route does not establish hydraulic/electrical design or compliance.
export const serviceKinds=['heating','cooling','ventilation','power','lighting','data'] as const;
export type ServiceKind=typeof serviceKinds[number];
export type Discipline='architecture'|'mechanical'|'electrical';
export const routeKinds=['supply','return','floor-loop','refrigerant','condensate','duct','cable','conduit'] as const;
export const deviceKinds=['radiator','fan-coil','heat-pump','gas-boiler','wood-boiler','manifold','pump','buffer-tank','valve','air-conditioner','vent','outlet','switch','light','distribution-board','junction-box','data-outlet'] as const;
export type ServicePoint={levelId:string;x:number;y:number;z:number};
export type ServiceRoute={id:string;kind:typeof routeKinds[number];placement:'floor'|'wall'|'ceiling'|'exposed'|'underground';points:ServicePoint[];estimated:boolean;diameter?:number};
export type ServiceDevice={id:string;kind:typeof deviceKinds[number];name:string;position:ServicePoint;estimated:boolean};
export type ServiceSystem={id:string;name:string;kind:ServiceKind;routes:ServiceRoute[];devices:ServiceDevice[]};
export type LevelReference={id:string;elevation:number};
export const disciplineOf=(k:ServiceKind):Discipline=>['power','lighting','data'].includes(k)?'electrical':'mechanical';
const check=(condition:unknown)=>{if(!condition)throw new Error('invalid-service');};
const exact=(v:unknown,keys:string[],optional:string[]=[])=>{check(v&&typeof v==='object'&&!Array.isArray(v));const o=v as Record<string,unknown>;check(keys.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>keys.includes(k)||optional.includes(k)));return o;};
const id=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
const name=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=120;
const int=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const point=(p:unknown)=>{const a=exact(p,['levelId','x','y','z']);check(id(a.levelId)&&int(a.x,-100000,100000)&&int(a.y,-100000,100000)&&int(a.z,-50000,50000));};
export function validateServiceShape(value:unknown):asserts value is ServiceSystem {
  const s=exact(value,['id','name','kind','routes','devices']);check(id(s.id)&&name(s.name)&&serviceKinds.includes(s.kind as ServiceKind)&&Array.isArray(s.routes)&&s.routes.length<=200&&Array.isArray(s.devices)&&s.devices.length<=200);
  const system=value as ServiceSystem;const ids=new Set<string>();const electrical=disciplineOf(system.kind)==='electrical';
  for(const route of system.routes){exact(route,['id','kind','placement','points','estimated'],['diameter']);check(id(route.id)&&!ids.has(route.id)&&routeKinds.includes(route.kind)&&['floor','wall','ceiling','exposed','underground'].includes(route.placement)&&typeof route.estimated==='boolean'&&Array.isArray(route.points)&&route.points.length>=2&&route.points.length<=200&&(route.diameter===undefined||int(route.diameter,1,2000)));ids.add(route.id);
    check(electrical?['cable','conduit'].includes(route.kind):!['cable','conduit'].includes(route.kind));
    for(const p of route.points)point(p);
  }
  for(const d of system.devices){exact(d,['id','kind','name','position','estimated']);check(id(d.id)&&!ids.has(d.id)&&name(d.name)&&deviceKinds.includes(d.kind)&&typeof d.estimated==='boolean');ids.add(d.id);point(d.position);
    check(electrical?['outlet','switch','light','distribution-board','junction-box','data-outlet'].includes(d.kind):!['outlet','switch','light','distribution-board','junction-box','data-outlet'].includes(d.kind));
  }
}
export function validateServices(services:ServiceSystem[],levels:LevelReference[]){
  check(Array.isArray(services)&&services.length<=60);const ids=new Set<string>();const heights=new Map(levels.map(l=>[l.id,l.elevation]));
  for(const s of services){validateServiceShape(s);check(!ids.has(s.id));ids.add(s.id);for(const d of s.devices)check(heights.has(d.position.levelId));for(const r of s.routes){for(const p of r.points)check(heights.has(p.levelId));for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];check(a.x!==b.x||a.y!==b.y||(a.z+heights.get(a.levelId)!)!==(b.z+heights.get(b.levelId)!));}}}
}
export type ViewPoint={x:number;y:number;z:number};
export type ViewRoute={systemId:string;systemName:string;systemKind:ServiceKind;route:ServiceRoute;a:ViewPoint;b:ViewPoint;crossLevel:boolean};
export type ViewDevice={systemId:string;systemName:string;systemKind:ServiceKind;device:ServiceDevice;position:ViewPoint};
export type ServiceView={routes:ViewRoute[];devices:ViewDevice[]};
export function serviceView(systems:ServiceSystem[],levels:LevelReference[],levelId:string,discipline:Discipline,filter:ServiceKind|'all'='all'):ServiceView{
  const heights=new Map(levels.map(l=>[l.id,l.elevation]));const origin=heights.get(levelId)??0;
  const adjusted=(p:ServicePoint)=>({x:p.x,y:p.y,z:p.z+(heights.get(p.levelId)??0)-origin});
  const result:ServiceView={routes:[],devices:[]};if(discipline==='architecture')return result;
  for(const s of systems.filter(s=>disciplineOf(s.kind)===discipline&&(filter==='all'||s.kind===filter))){
    for(const route of s.routes)for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i];if(a.levelId!==levelId&&b.levelId!==levelId)continue;result.routes.push({systemId:s.id,systemName:s.name,systemKind:s.kind,route,a:adjusted(a),b:adjusted(b),crossLevel:a.levelId!==b.levelId});}
    for(const device of s.devices)if(device.position.levelId===levelId)result.devices.push({systemId:s.id,systemName:s.name,systemKind:s.kind,device,position:adjusted(device.position)});
  }return result;
}
export const routeColor=(k:ServiceKind,r:ServiceRoute['kind']):string=>r==='supply'?'#d04438':r==='return'?'#2773b6':r==='floor-loop'?'#dd791b':r==='refrigerant'?'#008ca0':r==='condensate'?'#477d99':r==='duct'?'#447a68':k==='lighting'?'#ae7900':k==='data'?'#26875c':'#7752c2';
export const kindLabel=(k:string,hu:boolean)=>hu?({heating:'Fűtés',cooling:'Hűtés',ventilation:'Szellőzés',power:'Erősáram',lighting:'Világítás',data:'Adat',supply:'Előremenő',return:'Visszatérő','floor-loop':'Padlófűtés',refrigerant:'Hűtőközeg',condensate:'Kondenzvíz',duct:'Légcsatorna',cable:'Kábel',conduit:'Védőcső',floor:'Padlóban',wall:'Falban',ceiling:'Mennyezetben',exposed:'Látható',underground:'Föld alatt',radiator:'Radiátor','fan-coil':'Fan-coil','heat-pump':'Hőszivattyú','gas-boiler':'Gázkazán','wood-boiler':'Fatüzelésű kazán',manifold:'Osztó-gyűjtő',pump:'Szivattyú','buffer-tank':'Puffer',valve:'Szelep','air-conditioner':'Klíma',vent:'Légbefúvó',outlet:'Dugalj',switch:'Kapcsoló',light:'Lámpa','distribution-board':'Elosztó','junction-box':'Kötődoboz','data-outlet':'Adatcsatlakozó'} as Record<string,string>)[k]??k:k.replaceAll('-',' ');
