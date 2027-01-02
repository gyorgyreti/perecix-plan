import {changeAssembly} from './assembly.mjs';
import {changeConstruction} from './construction.mjs';
import {validateFinish} from '../src/model/materials/model.ts';
import {isDeepStrictEqual} from 'node:util';
import {annexAtticLevel,applyCommand,decode,validate} from '../src/model/building.ts';
import {applyObjectGroup,editObjects,MAX_OBJECT_GROUP} from '../src/model/placed-objects.ts';
import {parseCommand} from '../src/model/commands.ts';
import {checkRoof,projectView,toSite} from '../src/model/site.ts';

export const floorCommands=['addRoom','updateRoom','setRoomOutline','removeRoom','splitRoom','addOpening',
  'updateOpening','removeOpening','wallDimensions','exteriorWallThickness','addBay','removeBay'];
const check=value=>{if(!value)throw Error('invalid-command');};
export function parseSiteCommand(c){
  const fields=(...names)=>check(Object.keys(c).length===names.length+1&&names.every(k=>Object.hasOwn(c,k)));
  switch(c?.type){
    case 'setWallSpec':
      fields('levelId','wallId','spec');
      check(typeof c.levelId==='string'&&typeof c.wallId==='string'&&(c.spec===null||
        (c.spec&&Object.keys(c.spec).length===2&&Number.isInteger(c.spec.thickness)&&['interior','exterior','party'].includes(c.spec.category))));
      break;
    case 'addObjectGroup':
      fields('items');
      check(Array.isArray(c.items)&&c.items.length>0&&c.items.length<=MAX_OBJECT_GROUP);
      for(const item of c.items){check(item?.type==='addObject');parseCommand(item);}
      break;
    case 'upsertAssembly':fields('levelId','assembly');check(typeof c.levelId==='string'&&c.assembly?.id);break;
    case 'removeAssembly':fields('levelId','id');check(typeof c.levelId==='string'&&typeof c.id==='string');break;
    case 'upsertBuildingMaterial':fields('material');check(c.material?.id);break;
    case 'upsertComposite':fields('composite');check(c.composite?.id);break;
    case 'assignComposite':
      fields('target','selection');
      check(c.target?.kind&&c.target?.owner&&c.target?.id&&Object.keys(c.target).length===3);
      check(c.selection===null||c.selection?.typeId&&!Object.hasOwn(c.selection,'target'));break;
    case 'setPlinthFinish':
      fields('finish');if(c.finish!==null)validateFinish(c.finish);break;
    case 'upsertIndoorPool':fields('pool');check(c.pool?.id);break;
    case 'removeIndoorPool':fields('id');check(typeof c.id==='string');break;
    case 'upsertLift':fields('lift');check(c.lift?.id);break;
    case 'removeLift':fields('id');check(typeof c.id==='string');break;
    case 'upsertStaircase':fields('staircase');check(c.staircase?.id);break;
    case 'removeStaircase':fields('id');check(typeof c.id==='string');break;
    case 'upsertBalcony':fields('balcony');check(c.balcony?.id);break;
    case 'removeBalcony':fields('id');check(typeof c.id==='string');break;
    case 'migrateSite':fields();break;
    case 'editLevel':
      fields('levelId','command');
      check(typeof c.levelId==='string'&&floorCommands.includes(c.command?.type));
      parseCommand(c.command);break;
    case 'setLevelElevation':
      fields('levelId','elevation','estimated');
      check(typeof c.levelId==='string'&&Number.isSafeInteger(c.elevation)&&typeof c.estimated==='boolean');break;
    case 'addBuildingLevel':
      fields('buildingId','level');
      check(typeof c.buildingId==='string'&&c.level?.type==='addLevel');
      parseCommand(c.level);break;
    case 'upsertRoof':
      fields('buildingId','roof');check(typeof c.buildingId==='string');checkRoof(c.roof);break;
    case 'removeRoof':
      fields('buildingId','id');check(typeof c.buildingId==='string'&&typeof c.id==='string');break;
    default:return parseCommand(c);
  }
  return c;
}

export function readModel(content){
  if(Buffer.byteLength(content)>8_388_608)throw Error('project-too-large');
  const raw=JSON.parse(content);
  if(raw.schema===1)return decode(content);
  if(raw.schema!==2)throw Error('unsupported-model-schema');
  const view=projectView(raw);
  // Reject lossy imports and unknown properties, including nested fields.
  if(!isDeepStrictEqual(raw,JSON.parse(JSON.stringify(toSite(view)))))throw Error('invalid-site');
  return view;
}
export function editableSite(content){
  const view=readModel(content);
  const raw=JSON.parse(content);
  if(raw.schema===2)return raw;
  if(!isDeepStrictEqual(raw,JSON.parse(JSON.stringify(view))))throw Error('lossy-legacy-migration');
  const site=toSite(view);
  projectView(site);
  return site;
}
export function writeModel(view){
  validate(view);
  return writeSite(toSite(view));
}
export function writeSite(site){
  const content=JSON.stringify(site);
  const normalized=toSite(readModel(content));
  return JSON.stringify(normalized);
}
// A transaction owns the mutable site. Legacy operations run through the
// projection so the existing physical-wall and linkage checks still apply.
export function execute(site,c){
  const owner=site.buildings.find(s=>s.id===c.buildingId);
  const level=site.buildings.flatMap(s=>s.levels).find(l=>l.id===c.levelId);
  switch(c.type){
    case 'setWallSpec':{
      check(level);
      const old=level.floor.wallSpecs??[],specs=old.filter(s=>s.wallId!==c.wallId);
      if(c.spec)specs.push({wallId:c.wallId,...c.spec});else check(old.length!==specs.length);
      if(specs.length)level.floor.wallSpecs=specs;else delete level.floor.wallSpecs;
      break;
    }
    case 'addObjectGroup':{
      const view=projectView(site);
      view.objects=applyObjectGroup(view,c.items);
      return toSite(view);
    }
    case 'upsertAssembly':case 'removeAssembly':changeAssembly(level,c);break;
    case 'upsertBuildingMaterial':case 'upsertComposite':case 'assignComposite':
      changeConstruction(site,c);break;
    case 'setPlinthFinish':
      check(site.terrain);
      if(c.finish===null)delete site.terrain.plinth;else site.terrain.plinth=c.finish;
      break;
    case 'upsertIndoorPool':
    case 'removeIndoorPool':{
      const items=site.indoorPools??[],i=items.findIndex(s=>s.id===(c.pool?.id??c.id));
      if(c.type==='removeIndoorPool'){check(i>=0);items.splice(i,1);}
      else if(i<0)items.push(c.pool);else items[i]=c.pool;
      if(items.length)site.indoorPools=items;else delete site.indoorPools;
      break;
    }
    case 'upsertLift':
    case 'removeLift':{
      const items=site.lifts??[],i=items.findIndex(s=>s.id===(c.lift?.id??c.id));
      if(c.type==='removeLift'){check(i>=0);items.splice(i,1);}
      else if(i<0)items.push(c.lift);else items[i]=c.lift;
      if(items.length)site.lifts=items;else delete site.lifts;
      break;
    }
    case 'upsertStaircase':
    case 'removeStaircase':{
      const items=site.staircases??[],i=items.findIndex(s=>s.id===(c.staircase?.id??c.id));
      if(c.type==='removeStaircase'){check(i>=0);items.splice(i,1);}
      else if(i<0)items.push(c.staircase);else items[i]=c.staircase;
      if(items.length)site.staircases=items;else delete site.staircases;
      break;
    }
    case 'upsertBalcony':
    case 'removeBalcony':{
      const items=site.balconies??[],i=items.findIndex(b=>b.id===(c.balcony?.id??c.id));
      if(c.type==='removeBalcony'){check(i>=0);items.splice(i,1);}
      else if(i<0)items.push(c.balcony);else items[i]=c.balcony;
      if(items.length)site.balconies=items;else delete site.balconies;
      break;
    }
    case 'migrateSite':break;
    case 'editLevel':
      check(level);
      if(level.id==='ground')return toSite(applyCommand(projectView(site),c.command));
      level.floor=applyCommand(level.floor,c.command,level.kind==='basement'?1000:1800);
      break;
    case 'setLevelElevation':
      check(level&&level.kind!=='ground');
      level.elevation=c.elevation;level.elevationEstimated=c.estimated;
      break;
    case 'addBuildingLevel':{
      check(owner);
      const added=applyCommand(owner.levels[0].floor,c.level).levels[0];
      owner.levels.push(added);break;
    }
    case 'upsertRoof':{
      check(owner);
      const i=owner.roofs.findIndex(r=>r.id===c.roof.id);
      if(i<0)owner.roofs.push(c.roof);else owner.roofs[i]=c.roof;
      break;
    }
    case 'removeRoof':
      check(owner?.roofs.some(r=>r.id===c.id));
      owner.roofs=owner.roofs.filter(r=>r.id!==c.id);break;
    default:{
      const view=projectView(site);
      if(c.type==='setOutbuildingAttic'){
        const o=view.outbuildings?.find(o=>o.id===c.outbuildingId);
        if(o?.atticLevel){
          // Never regenerate a customized floor through a legacy shortcut.
          const original=annexAtticLevel({...o,atticLevel:undefined});
          if(!isDeepStrictEqual(JSON.parse(JSON.stringify(original)),o.atticLevel))throw Error('use-editLevel');
        }
      }
      return toSite(applyCommand(view,c));
    }
  }
  projectView(site);
  return site;
}

// Reuse the projection only while levels and service links cannot change.
export function executeBatch(site,commands,onError){
  let editor;
  function flush(){
    if(!editor)return;
    const items=editor.values();
    if(items.length)site.objects=items;
    else delete site.objects;
    editor=undefined;
  }
  for(const [index,command] of commands.entries()){
    try{
      if(['addObject','replaceObject','removeObject','addObjectGroup'].includes(command.type)){
        editor??=editObjects(projectView(site));
        if(command.type==='addObjectGroup'){
          for(const item of command.items)editor.apply(item);
        }else editor.apply(command);
      }else{
        flush();
        site=execute(site,command);
      }
    }catch(error){
      throw onError?onError(error,index,command):error;
    }
  }
  flush();
  return site;
}
