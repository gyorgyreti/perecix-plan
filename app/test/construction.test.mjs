import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {exterior,balconyExample,flightExample} from './exterior-fixture.mjs';
import {section,references,total} from '../src/model/materials/composites.ts';
import {coreBoundsOf} from '../src/model/building.ts';
import {readModel} from '../server/site-commands.mjs';

const material={id:'brick',name:'Sample',color:'#af7654',hatch:'diagonal',confidence:'estimated'};
const skin=thickness=>({materialId:'brick',role:'core',function:'Structure',status:thickness===null?'unknown':'estimated',thickness});
const catalog=[{type:'upsertBuildingMaterial',material},{type:'upsertComposite',composite:{
  id:'example',name:'Example',uses:Object.keys(references),skins:[skin(270),skin(30)]}}];
const assign=(kind,id,thickness,override,owner='ground')=>({type:'assignComposite',target:{kind,owner,id},
  selection:{reference:references[kind],typeId:'example',thickness,...(override?{override}:{})}});
const wall=assign('wall','hall:west',300);
const finish={material:'Paint',pattern:'solid',color:'#aabbcc',width:200,height:200,angle:0};
function fixture(t,legacy=false){
  const dir=mkdtempSync(join(tmpdir(),'construction-')),file=join(dir,'building.sqlite');
  const b=exterior();createProject(file,b);
  if(legacy){
    const db=new DatabaseSync(file);
    for(const table of ['project','revisions'])db.prepare('UPDATE '+table+' SET building=?').run(JSON.stringify(b));
    db.close();
  }
  const store=new ProjectStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {file,store};
}
test('legacy migration, separate finishes and undo retain prior layers and centre lines',t=>{
  const {store}=fixture(t,true),before=store.read();
  assert.equal(before.modelSchema,1);
  const old={type:'setWallLayers',wallId:'hall:west',levelId:'ground',layers:[{material:null,thickness:null,role:null,status:'unknown'}]};
  const surfaces=['setCeilingFinish','setFloorFinish'].map(type=>({type,levelId:'ground',roomId:'hall',finish}));
  const after=store.apply(0,[old,...surfaces,...catalog,wall]);
  assert.equal(after.modelSchema,2);
  assert.deepEqual(coreBoundsOf(after.building),coreBoundsOf(before.building));
  assert.equal(after.building.materials.length,3);
  assert.equal(section(after.site.construction,'wall','ground','hall:west')[1].from,270);
  assert.deepEqual(readModel(JSON.stringify(after.site)).construction,after.site.construction);
  assert.equal(store.undo(1).modelSchema,1);
  assert.deepEqual(store.read().site,before.site);
});
test('all six hosts validate references, shared types and instance overrides without overlapping a clear room',t=>{
  const {store}=fixture(t),{level,door,command}=balconyExample('supported');
  const {site}=store.apply(0,[{type:'setLevelElevation',levelId:'loft',elevation:6000,estimated:true},level,door,command,flightExample('straight'),...catalog,wall,
    assign('slab','suite',170,[skin(170)],'upper'),assign('ceiling','hall',30,[skin(30)]),
    assign('roof','roof',170,[skin(100),skin(null)],'main'),assign('balcony','deck',200,[skin(200)],'site'),
    assign('stairs','inside',55,[skin(55)],'site')]);
  const c=site.construction;
  assert.equal(c.assignments.length,6);
  assert.deepEqual(section(c,'roof','main','roof'),[]);
  assert.deepEqual(total(c.assignments[3].override),{known:100,complete:false});
  assert.equal(c.types[0].skins[0].thickness,270);
  for(const cmd of [assign('slab','suite',171,[skin(171)],'upper'),assign('ceiling','hall',210,[skin(210)]),
    assign('stairs','inside',54,[skin(54)],'site'),assign('wall','hall:west',300,[skin(300),skin(null)]),
    assign('wall','hall:west',300,[skin(299)]),assign('slab','invalid',300),{type:'removeBalcony',id:'deck'},
    {type:'upsertComposite',composite:{...c.types[0],uses:['slab']}},
    {type:'upsertBuildingMaterial',material:{...material,lambda:-1}}]){
    assert.throws(()=>store.apply(1,[cmd]));assert.equal(store.read().revision,1);
  }
  const removed=store.apply(1,[{...wall,selection:null}]);
  assert.equal(removed.site.construction.assignments.length,5);
  assert.deepEqual(store.undo(2).site,site);
});
test('stdio catalog returns the revisioned project types and rejects invalid physical data',t=>{
  const {file,store}=fixture(t);
  const args={expectedProject:store.read().projectHandle,expectedRevision:0,commands:[...catalog,wall]};
  const call=(name,args={})=>({method:'tools/call',params:{name,arguments:args}});
  const messages=[{method:'initialize'},{method:'notifications/initialized'},call('apply_commands',args),
    call('get_construction_catalog'),call('apply_commands',{...args,expectedRevision:1,commands:[{...catalog[0],material:{...material,mu:0}}]})];
  const result=spawnSync(process.execPath,['--experimental-strip-types','server/mcp.mjs',file],{
    input:messages.map((x,id)=>JSON.stringify({jsonrpc:'2.0',...id!==1?{id}:{},...x})).join('\n')+'\n',encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const rows=result.stdout.trim().split('\n').map(l=>JSON.parse(l).result);
  assert.deepEqual(JSON.parse(rows[2].content[0].text).types,[catalog[1].composite]);
  assert.equal(rows[3].isError,true);assert.equal(store.read().revision,1);
});
