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
test('SVG and 3D share wall boundaries and slab cuts keep their clear reference planes',async t=>{
  const {Group,Shape,ShapeGeometry,Box3}=await import('three');
  const {buildUp,wallCap}=await import('../src/model/materials/section-view.ts');
  const {skinBoundary}=await import('../src/model/materials/geometry.ts');
  const {wallPieces}=await import('../src/model/scene-geometry.ts');
  const {store}=fixture(t),{building,walls}=store.apply(0,[...catalog,wall]);
  const bands=section(building.construction,'wall','ground','hall:west');
  const w=walls.find(w=>w.id==='hall:west');
  const ring=skinBoundary(building,w,0,w.length,0,270);
  assert.deepEqual(ring.map(p=>p.x),[150,150,-120,-120]);
  const root=new Group();wallCap(root,building,w,wallPieces(building,w),bands);
  assert.equal(root.children.length,2);
  const box=new Box3().setFromObject(root);
  assert.ok(Math.abs(box.min.x+.15)<1e-6&&Math.abs(box.max.x-.15)<1e-6);
  const shape=new Shape();shape.moveTo(0,0);shape.lineTo(1,0);shape.lineTo(1,1);shape.lineTo(0,1);shape.closePath();
  const geometry=new ShapeGeometry(shape);
  for(const reference of ['top','bottom']){
    const group=new Group();buildUp(group,geometry,bands,reference,3);
    const bounds=new Box3().setFromObject(group),low=reference==='top'?2.7:3;
    assert.ok(Math.abs(bounds.min.y-low)<1e-6&&Math.abs(bounds.max.y-low-.3)<1e-6);
  }
});
test('a visual roof finish is independent of the underside and its composite',async t=>{
  const {roofVertices}=await import('../src/model/site.ts');
  const {store}=fixture(t),roof=store.read().site.buildings[0].roofs[0];
  const cmd={type:'upsertRoof',buildingId:'main',roof:{...roof,finish}};
  const {site}=store.apply(0,[...catalog,assign('roof',roof.id,300,undefined,'main'),cmd]);
  assert.deepEqual(roofVertices(site.buildings[0].roofs[0]),roofVertices(roof));
  assert.deepEqual(site.buildings[0].roofs[0].finish,finish);
  assert.throws(()=>store.apply(1,[{...cmd,roof:{...roof,finish:{...finish,color:'red'}}}]));
});
test('a suspended ceiling lowers only its own clear plane and preserves the attic, slab, wall and area',async t=>{
  const {clearHeight}=await import('../src/model/materials/composites.ts');
  const {sampleBuilding,roomNetArea}=await import('../src/model/building.ts');
  const {ceilingLimit,ceilingZones}=await import('../src/model/walk-levels.ts');
  const {roomAnnotation,defaultAnnotations}=await import('../src/model/annotations.ts');
  const {buildUp}=await import('../src/model/materials/section-view.ts');
  const {Shape,ShapeGeometry,Group,Box3}=await import('three');
  const dir=mkdtempSync(join(tmpdir(),'suspended-')),file=join(dir,'demo.sqlite');
  createProject(file,sampleBuilding());const store=new ProjectStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const attic={type:'addLevel',id:'loft',kind:'attic',name:'Loft',elevation:2700,
    room:{id:'loft-room',name:'Loft',x:0,y:0,width:7500,depth:4000}};
  const before=store.apply(0,[attic,...catalog,assign('slab','room-1',180,[skin(180)])]);
  const cmd=assign('ceiling','room-1',150,[{...skin(135),role:'other',function:'Void'},{...skin(15),role:'finish'}]);
  assert.throws(()=>store.apply(1,[cmd])); // no space above under the existing loft
  cmd.selection.reference='suspended';
  const after=store.apply(1,[cmd]),b=after.building,c=b.construction;
  assert.deepEqual(after.site.buildings,before.site.buildings);
  assert.deepEqual(c.assignments[0],before.site.construction.assignments[0]);
  assert.equal(roomNetArea(b,b.rooms[0]),roomNetArea(before.building,before.building.rooms[0]));
  const h=clearHeight(c,'ground','room-1',b.wallHeight);
  assert.equal(h,2550);assert.equal(b.wallHeight,2700);assert.equal(clearHeight(c,'ground','room-2',2700),2700);
  const lines=roomAnnotation(b.rooms[0],'Room','15 m²',null,220,defaultAnnotations,'Clear height '+h+' mm');
  assert.ok(lines.some(l=>l.text==='Clear height 2550 mm'));
  const root=new Group(),shape=new Shape();shape.moveTo(0,0);shape.lineTo(1,0);shape.lineTo(1,1);shape.lineTo(0,1);shape.closePath();
  buildUp(root,new ShapeGeometry(shape),section(c,'ceiling','ground','room-1'),'bottom',h/1000);
  const box=new Box3().setFromObject(root);
  assert.ok(Math.abs(box.min.y-2.55)<1e-6&&Math.abs(box.max.y-2.7)<1e-6);
  const p={x:1000,y:1000},zones=ceilingZones(b,[]);
  assert.equal(ceilingLimit(zones,'ground',p,160),2550);
  assert.equal(ceilingLimit(zones,'ground',{x:4800,y:1000},160),Infinity);
  assert.equal(ceilingLimit(zones,'ground',p,160,2700),Infinity);
  const drop=thickness=>({...cmd,selection:{...cmd.selection,thickness,override:[skin(thickness)]}});
  assert.throws(()=>store.apply(2,[drop(2700)]));
  const low=ceilingZones(store.apply(2,[drop(1100)]).building,[]);
  assert.ok(ceilingLimit(low,'ground',p,160)<1700&&ceilingLimit(low,'ground',p,95)>=1000);
  assert.deepEqual(store.undo(3).site,after.site);
});

// Independent adjacent rooms may have overlapping bounding boxes.
test('suspended ceilings fit adjacent L-shaped rooms without a false overlap',async t=>{
  const {emptyBuilding,applyCommand}=await import('../src/model/building.ts');
  const {clearHeight}=await import('../src/model/materials/composites.ts');
  let b=emptyBuilding();
  b=applyCommand(b,{type:'addRoom',room:{id:'outer',name:'Outer',x:0,y:0,width:4000,depth:4000}});
  b=applyCommand(b,{type:'setRoomOutline',id:'outer',outline:[{x:0,y:0},{x:4000,y:0},{x:4000,y:2000},{x:2000,y:2000},{x:2000,y:4000},{x:0,y:4000}]});
  b=applyCommand(b,{type:'addRoom',room:{id:'nook',name:'Nook',x:2000,y:2000,width:2000,depth:2000}});
  const dir=mkdtempSync(join(tmpdir(),'suspended-adjacent-')),file=join(dir,'demo.sqlite');
  createProject(file,b);const store=new ProjectStore(file);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const cmds=['outer','nook'].map(id=>({type:'assignComposite',target:{kind:'ceiling',owner:'ground',id},selection:{typeId:'example',reference:'suspended',thickness:150,override:[skin(150)]}}));
  const state=store.apply(0,[...catalog,...cmds]);
  assert.equal(state.site.construction.assignments.length,2);
  for(const id of ['outer','nook'])assert.equal(clearHeight(state.building.construction,'ground',id,state.building.wallHeight),state.building.wallHeight-150);
  assert.equal(store.undo(1).site.construction,undefined);
});
