import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {readModel,writeModel} from '../server/site-commands.mjs';
import {encode,coreBoundsOf,chimneyView} from '../src/model/building.ts';
import {roofRise,roofVertices,toSite,checkRoof} from '../src/model/site.ts';
import {legacyFixture,level,room} from './site-fixture.mjs';

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'plan-site-')),path=join(dir,'fixture.sqlite');
  const legacy=encode(legacyFixture());
  createProject(path);
  const db=new DatabaseSync(path);
  for(const table of ['project','revisions'])db.prepare('UPDATE '+table+' SET building=?').run(legacy);
  const store=new ProjectStore(path);
  t.after(()=>{store.close();db.close();rmSync(dir,{recursive:true,force:true});});
  return {store,path,legacy,raw:()=>db.prepare('SELECT building FROM project').get().building};
}
const edit=(levelId,command)=>({type:'editLevel',levelId,command});
const roof={id:'roof',kind:'gable',ridgeAxis:'x',x:100,y:300,width:4000,depth:3000,eaveElevation:6200,overhang:250,pitchDegrees:45,estimated:false};

test('read-only v1 preview, transactional v2 migration, reopen and byte-exact undo',t=>{
  const {store,raw,path,legacy}=fixture(t);
  const before=store.read();
  assert.equal(raw(),legacy);
  const migrated=store.apply(0,[{type:'migrateSite'}]);
  assert.equal(migrated.modelSchema,2);
  assert.deepEqual(JSON.parse(raw()),JSON.parse(JSON.stringify(before.site)));
  const [main,shed]=JSON.parse(raw()).buildings;
  assert.deepEqual(main.levels.map(l=>l.id),['ground','cellar','upper','loft']);
  assert.deepEqual(shed.levels.map(l=>l.id),['shed','shed-loft']);
  assert.equal(shed.levels[1].floor.openings[0].id,'hatch');
  const b=coreBoundsOf(before.building.levels.at(-1).floor);
  const vertices=roofVertices(main.roofs[0]);
  assert.equal(vertices[0],(b.x-200)/1000);
  assert.equal(vertices[4],5.8+Math.max(1.2,(b.width+400)*.00024));
  assert.equal(roofRise(shed.roofs[0]),1500);
  assert.equal(writeModel(readModel(raw())),raw());
  const reopened=new ProjectStore(path);
  try{assert.deepEqual(reopened.read(),migrated);reopened.undo(1);}finally{reopened.close();}
  assert.equal(raw(),legacy);
  assert.equal(store.read().modelSchema,1);
});
test('MCP edits the same level schema across buildings, preserves independent roofs and links',t=>{
  const {store,path}=fixture(t);
  const before=store.read();
  const commands=[
    ...['ground','cellar','upper','loft','shed','shed-loft'].map(levelId=>edit(levelId,{type:'exteriorWallThickness',thickness:240})),
    edit('cellar',{type:'addRoom',room:room('storage',-3500)}),
    edit('upper',{type:'addOpening',opening:{id:'upper-window',wallId:'upper-room:north',kind:'window',width:900,height:900,offset:500,sill:800}}),
    {type:'addBuildingLevel',buildingId:'shed',level:level('shed-cellar','basement',-1900,12000)},
    {type:'setLevelElevation',levelId:'loft',elevation:6000,estimated:false},
    {type:'addObject',id:'bench',object:{type:'desk',rotation:0,position:{levelId:'shed',x:13000,y:1200,z:0}}}
  ];
  const rpc=(id,method,params={})=>({jsonrpc:'2.0',id,method,params});
  const messages=[rpc(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}),
    {jsonrpc:'2.0',method:'notifications/initialized'},rpc(2,'tools/list'),rpc(3,'tools/call',{name:'apply_commands',arguments:{expectedProject:before.projectHandle,expectedRevision:0,commands}})];
  const result=spawnSync(process.execPath,['--experimental-strip-types','server/mcp.mjs',path],{
    input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  const [,list,response]=result.stdout.trim().split('\n').map(line=>JSON.parse(line).result);
  const schemas=list.tools.find(t=>t.name==='apply_commands').inputSchema.properties.commands.items.oneOf;
  assert.ok(schemas.find(s=>s.properties.type.const==='editLevel').properties.command.oneOf.every(Boolean));
  assert.ok(!response.isError,response.content[0].text);
  const {site,building}=store.read();
  assert.equal(site.buildings[0].levels[1].floor.rooms.length,2);
  assert.equal(site.buildings[1].levels[2].id,'shed-cellar');
  assert.deepEqual(site.buildings.map(b=>b.roofs),before.site.buildings.map(b=>b.roofs));
  assert.equal(chimneyView(building,'upper').length,1);
  assert.equal(site.objects.length,2);
  assert.deepEqual(site.services,before.site.services);
  assert.deepEqual(site.externalStairs,before.site.externalStairs);
  const updated=store.apply(1,[{type:'upsertRoof',buildingId:'main',roof}]);
  assert.deepEqual(updated.site.buildings[0].roofs,[roof]);
  assert.deepEqual(updated.site.buildings[0].levels,site.buildings[0].levels);
  assert.ok(Math.abs(roofRise(roof)-1750)<1e-8);
  assert.deepEqual(roofVertices(roof).slice(3,6),[-.15,7.95,1.8]);
  assert.deepEqual(store.apply(2,[{type:'removeRoof',buildingId:'main',id:'roof'}]).site.buildings[0].roofs,[]);
});
test('bad links, identifiers, unknown versions and roof inputs fail closed',t=>{
  const {store,raw,legacy}=fixture(t);
  for(const command of [
    {type:'addBuildingLevel',buildingId:'shed',level:level('upper','storey',3700)},
    {type:'removeLevel',id:'upper'},edit('ground',{type:'removeLevel',id:'upper'}),
    {type:'removeLevel',id:'cellar'},edit('missing',{type:'removeRoom',id:'workshop'}),
    {type:'upsertRoof',buildingId:'main',roof:{...roof,rise:1000}}]){
    assert.throws(()=>store.apply(0,[{type:'migrateSite'},command]));
    assert.equal(raw(),legacy);
  }
  for(const patch of [{pitchDegrees:90},{overhang:-1},{kind:'unknown'},{estimated:null},{extra:true}])assert.throws(()=>checkRoof({...roof,...patch}));
  const site=toSite(legacyFixture());
  assert.throws(()=>readModel(JSON.stringify({...site,schema:3})));
  assert.throws(()=>readModel(JSON.stringify({...site,extra:true})));
});
test('a detached attic owns its footprint, openings, elevation and ladder after migration',async t=>{
  const {store}=fixture(t);
  const {annexAtticPath}=await import('../src/model/walk-levels.ts');
  const before=store.read().site.buildings[1];
  const saved=store.apply(0,[
    edit('shed',{type:'wallDimensions',thickness:200,height:3000}),
    edit('shed-loft',{type:'updateRoom',id:'shed-loft-room',patch:{x:12500,width:4000}}),
    edit('shed-loft',{type:'updateOpening',id:'hatch',patch:{offset:1650}}),
    {type:'setLevelElevation',levelId:'shed-loft',elevation:3150,estimated:false},
    {type:'addAtticAccess',access:{id:'ladder',fromRoom:'workshop',levelId:'shed-loft',kind:'fixed-stair',x:13500,y:1200,width:600,depth:900,dimensionsEstimated:true}}
  ]);
  assert.deepEqual(saved.site.buildings[1].roofs,before.roofs);
  assert.equal(saved.site.buildings[1].levels[1].floor.rooms[0].width,4000);
  assert.deepEqual(annexAtticPath(saved.building.outbuildings[0]).at(-1),{x:14500,y:-350,z:3150});
  assert.throws(()=>store.apply(1,[{type:'setOutbuildingAttic',outbuildingId:'shed',attic:saved.building.outbuildings[0].attic}]),/use-editLevel/);
  assert.throws(()=>store.apply(1,[edit('shed-loft',{type:'removeOpening',id:'hatch'})]));
  assert.equal(store.read().revision,1);
});
test('migration preserves odd wall thickness and refuses silent field loss',t=>{
  const {store,path,raw}=fixture(t);
  const legacy=legacyFixture();
  legacy.levels.at(-1).floor.exteriorWallThickness=301;
  const site=JSON.parse(writeModel(legacy));
  assert.equal(site.buildings[0].roofs[0].x,-150.5);
  const extra=JSON.stringify({...legacy,futureProperty:123});
  const db=new DatabaseSync(path);
  try{db.prepare('UPDATE project SET building=?').run(extra);}finally{db.close();}
  assert.throws(()=>store.apply(0,[{type:'migrateSite'}]),/lossy-legacy-migration/);
  assert.equal(raw(),extra);
});
