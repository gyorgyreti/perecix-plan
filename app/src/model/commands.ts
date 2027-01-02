import {validateFinish,type Finish,parseMaterial,type MaterialCommand} from './materials/model.ts';
import {validateTerrain,type Terrain} from './terrain.ts';
import {validDocuments} from './opening-documents.ts';
import {validCatalogShape} from './catalog.ts';
import {validateServiceShape} from './services.ts';
import type {Command} from './building';

const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-command');
  return value as Record<string, unknown>;
};
function exact(value: unknown, required: string[], optional: string[] = []) {
  const x = object(value);
  if (required.some(key => !Object.hasOwn(x,key)) ||
      Object.keys(x).some(key => !required.includes(key) && !optional.includes(key))) throw new Error('invalid-command');
  return x;
}
const integer = (v: unknown) => {if (!Number.isSafeInteger(v)) throw new Error('invalid-command');};
const string = (v: unknown) => {if (typeof v !== 'string') throw new Error('invalid-command');};
const roomFields=['id','name','x','y','width','depth'];
const patchFields=roomFields.slice(1);
const openingFields=['id','wallId','kind','offset','width','sill','height'];
const openingOptional=['opensInto','documents','operation','framePosition'];
const accessFields=['id','fromRoom','levelId','kind','x','y','width','depth','dimensionsEstimated'];
const accessPatchFields=[...accessFields.slice(3),'hingeSide'];
const accessKind=(v:unknown)=>{if(!['folding-wood-ladder','folding-metal-ladder','telescopic-ladder','fixed-stair'].includes(v as string))throw new Error('invalid-command');};
const boolean=(v:unknown)=>{if(typeof v!=='boolean')throw new Error('invalid-command');};
function openingDetail(key:string,value:unknown){
  if(key==='opensInto'){string(value);return;}
  if(key==='documents'){if(!validDocuments(value))throw new Error('invalid-command');return;}
  if(key==='framePosition'){if(value!=='center'&&value!=='exterior-face')throw new Error('invalid-command');return;}
  const op=object(value);
  if(validCatalogShape(op))return;
  if(op.type==='tilt-turn'){
    exact(op,['type','hingeSide','direction','view']);
    if(!['left','right'].includes(op.hingeSide as string)||op.direction!=='inward'||op.view!=='inside')throw new Error('invalid-command');
  }else if(op.type==='double-casement'){
    exact(op,['type','direction','view','handles']);
    if(op.direction!=='inward'||op.view!=='inside'||op.handles!=='both')throw new Error('invalid-command');
  }else if(op.type==='asymmetric-double'){
    exact(op,['type','passiveSide','passiveWidth','passiveOpenable','passiveHandle','direction','view']);
    if(!['left','right'].includes(op.passiveSide as string)||op.direction!=='inward'||op.view!=='outside')throw new Error('invalid-command');
    integer(op.passiveWidth);boolean(op.passiveOpenable);boolean(op.passiveHandle);
  }else throw new Error('invalid-command');
}
function accessValue(k:string,v:unknown){
  if(k==='hingeSide'){if(v!=='north'&&v!=='south')throw new Error('invalid-command');}else if(k==='kind')accessKind(v);else if(k==='dimensionsEstimated')boolean(v);else if(['id','fromRoom','levelId'].includes(k))string(v);else integer(v);
}

// External clients must not silently submit unknown fields or coerce values.
export function parseCommand(value: unknown): Command {
  const x=object(value);
  switch(x.type) {
    case 'addRoom': {
      exact(x,['type','room']);
      const r=exact(x.room,roomFields);
      string(r.id);string(r.name);
      for(const field of roomFields.slice(2)) integer(r[field]);
      break;
    }
    case 'updateRoom': {
      exact(x,['type','id','patch']);string(x.id);
      const p=exact(x.patch,[],patchFields);
      if(!Object.keys(p).length) throw new Error('invalid-command');
      for(const [key,val] of Object.entries(p)) (key==='name'?string:integer)(val);
      break;
    }
    case 'addOpening': {
      exact(x,['type','opening']);
      const o=exact(x.opening,openingFields,openingOptional);
      string(o.id);string(o.wallId);
      if(o.kind!=='door' && o.kind!=='window' && o.kind!=='passage') throw new Error('invalid-command');
      for(const field of openingFields.slice(3)) integer(o[field]);
      for(const field of openingOptional)if(Object.hasOwn(o,field))openingDetail(field,o[field]);
      break;
    }
    case 'updateOpening': {
      exact(x,['type','id','patch']);string(x.id);
      const p=exact(x.patch,[],[...openingFields.slice(1),...openingOptional]);
      if(!Object.keys(p).length) throw new Error('invalid-command');
      for(const [key,val] of Object.entries(p)){
        if(openingOptional.includes(key))openingDetail(key,val);
        else if(key==='wallId')string(val);
        else if(key==='kind'){if(val!=='door'&&val!=='window'&&val!=='passage')throw new Error('invalid-command');}
        else integer(val);
      }
      break;
    }
    case 'setRoomOutline': {
      exact(x,['type','id','outline']);string(x.id);
      if(!Array.isArray(x.outline)||x.outline.length<4||x.outline.length>32)throw new Error('invalid-command');
      for(const v of x.outline){const p=exact(v,['x','y']);integer(p.x);integer(p.y);}
      break;
    }
    case 'splitRoom': {
      exact(x,['type','id','newId','axis','offset']);string(x.id);string(x.newId);
      if(x.axis!=='x'&&x.axis!=='y')throw new Error('invalid-command');
      integer(x.offset);break;
    }
    case 'removeRoom':
    case 'removeOpening': exact(x,['type','id']);string(x.id);break;
    case 'addLevel': {
      exact(x,['type','id','name','kind','elevation','room'],['elevationEstimated','wallHeight']);string(x.id);string(x.name);integer(x.elevation);
      if(!['attic','basement','storey','garage'].includes(x.kind as string))throw new Error('invalid-command');if(Object.hasOwn(x,'elevationEstimated'))boolean(x.elevationEstimated);if(Object.hasOwn(x,'wallHeight'))integer(x.wallHeight);
      const r=exact(x.room,roomFields);string(r.id);string(r.name);
      for(const field of roomFields.slice(2))integer(r[field]);
      break;
    }
    case 'addOutbuilding':{exact(x,['type','id','name','room','dimensionsEstimated'],['exteriorWallThickness']);if(Object.hasOwn(x,'exteriorWallThickness'))integer(x.exteriorWallThickness);string(x.id);string(x.name);boolean(x.dimensionsEstimated);const r=exact(x.room,roomFields);string(r.id);string(r.name);for(const field of roomFields.slice(2))integer(r[field]);break;}
    case 'setOutbuildingAttic':{exact(x,['type','outbuildingId','attic']);string(x.outbuildingId);const a=exact(x.attic,['id','name','rise','doorId','doorWidth','doorHeight','ladderWidth','dimensionsEstimated']);for(const k of ['id','name','doorId'])string(a[k]);for(const k of ['rise','doorWidth','doorHeight','ladderWidth'])integer(a[k]);boolean(a.dimensionsEstimated);break;}
    case 'removeOutbuildingAttic':exact(x,['type','outbuildingId']);string(x.outbuildingId);break;
    case 'setTerrain':exact(x,['type','terrain']);validateTerrain(x.terrain as Terrain);break;
    case 'removeTerrain':exact(x,['type']);break;
    case 'upsertChimney':{exact(x,['type','chimney']);const c=exact(x.chimney,['id','name','x','y','width','depth','baseLevelId','topElevation','dimensionsEstimated'],['material','flueCount','flueDiameter','reference','status','isExternal','loadBearing','thermalTransmittance','fireRating','technicalDocument']);for(const k of ['id','name','baseLevelId'])string(c[k]);for(const k of ['x','y','width','depth','topElevation'])integer(c[k]);boolean(c.dimensionsEstimated);for(const k of ['material','reference','status','fireRating','technicalDocument'])if(k in c)string(c[k]);for(const k of ['isExternal','loadBearing'])if(k in c)boolean(c[k]);if('thermalTransmittance' in c&&typeof c.thermalTransmittance!=='number')throw Error('invalid-command');for(const k of ['flueCount','flueDiameter'])if(k in c)integer(c[k]);break;}
    case 'setChimneyFinish':
      exact(x,['type','id','finish']);string(x.id);
      if(x.finish!==null)validateFinish(x.finish as Finish);
      break;
    case 'removeChimney':exact(x,['type','id']);string(x.id);break;
    case 'addOutbuildingOpening':exact(x,['type','outbuildingId','opening']);string(x.outbuildingId);parseCommand({type:'addOpening',opening:x.opening});break;
    case 'updateOutbuildingOpening':exact(x,['type','outbuildingId','id','patch']);string(x.outbuildingId);parseCommand({type:'updateOpening',id:x.id,patch:x.patch});break;
    case 'removeOutbuildingOpening':exact(x,['type','outbuildingId','id']);string(x.outbuildingId);string(x.id);break;
    case 'addLevelOpening':{exact(x,['type','levelId','opening']);string(x.levelId);parseCommand({type:'addOpening',opening:x.opening});break;}
    case 'removeLevelOpening':exact(x,['type','levelId','id']);string(x.levelId);string(x.id);break;
    case 'removeExternalStair':exact(x,['type','id']);string(x.id);break;
    case 'addExternalStair':{exact(x,['type','stair']);const s=exact(x.stair,['id','levelId','doorId','wallId','offset','width','run','direction','estimated']);for(const k of ['id','levelId','doorId','wallId','direction'])string(s[k]);for(const k of ['offset','width','run'])integer(s[k]);boolean(s.estimated);break;}
    case 'addObject':case 'replaceObject':exact(x,['type','id','object']);string(x.id);object(x.object);break;
    case 'removeObject':exact(x,['type','id']);string(x.id);break;
    case 'removeOutbuilding':exact(x,['type','id']);string(x.id);break;
    case 'upsertServiceSystem':exact(x,['type','system']);validateServiceShape(x.system);break;
    case 'removeServiceSystem':exact(x,['type','id']);string(x.id);break;
    case 'addBay': {
      exact(x,['type','bay']);const b=exact(x.bay,['id','wallId','offset','chord','rise','dimensionsEstimated']);
      string(b.id);string(b.wallId);integer(b.offset);integer(b.chord);integer(b.rise);boolean(b.dimensionsEstimated);break;
    }
    case 'removeBay':
    case 'removeLevel':
    case 'removeAtticAccess': exact(x,['type','id']);string(x.id);break;
    case 'addAtticAccess': {
      exact(x,['type','access']);const a=exact(x.access,accessFields,['hingeSide']);
      for(const [k,v] of Object.entries(a))accessValue(k,v);break;
    }
    case 'updateAtticAccess': {
      exact(x,['type','id','patch']);string(x.id);const a=exact(x.patch,[],accessPatchFields);
      if(!Object.keys(a).length)throw new Error('invalid-command');
      for(const [k,v] of Object.entries(a))accessValue(k,v);break;
    }
    case 'exteriorWallThickness': exact(x,['type','thickness']);integer(x.thickness);break;
    case 'setCeilingFinish': case 'setFloorFinish': case 'setWallFace': case 'setWallLayers': return parseMaterial(value as MaterialCommand);
    case 'wallDimensions': exact(x,['type','thickness','height']);integer(x.thickness);integer(x.height);break;
    default: throw new Error('invalid-command');
  }
  return value as Command;
}
