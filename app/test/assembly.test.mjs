import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {exterior} from './exterior-fixture.mjs';
import {assembly,hostPlane,roomHeight} from '../src/model/assembly/host.ts';
import {sampleBuilding,applyCommand,roomNetArea,netRoomDimensions,coreBoundsOf,wallsOf} from '../src/model/building.ts';
import {wallPieces,liningObstacles,circleHits} from '../src/model/scene-geometry.ts';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {ceilingZones,ceilingLimit} from '../src/model/walk-levels.ts';
function fixture(t,b=sampleBuilding()){
  const dir=mkdtempSync(join(tmpdir(),'assembly-')),path=join(dir,'demo.sqlite');
  createProject(path,b);const store=new ProjectStore(path);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return store;
}
const command=(kind,patch={},levelId='ground')=>({type:'upsertAssembly',levelId,assembly:{...assembly(kind),roomId:'room-1',...patch}});
test('one finished wall face changes only its own clear dimensions, area and collision, preserving the doorway',t=>{
  const store=fixture(t),before=store.read(),c=command('bonded',{wallId:'room-1:east'});
  const {building:b,walls}=store.apply(0,[c]);
  assert.deepEqual(netRoomDimensions(b.rooms[0],200,walls),{width:3975,depth:3800});
  assert.equal(roomNetArea(b,b.rooms[0]),15.105);
  assert.equal(roomNetArea(b,b.rooms[1]),roomNetArea(before.building,before.building.rooms[1]));
  const w=walls.find(w=>w.id==='room-1:east'),obs=liningObstacles(b,wallPieces(b,w),1700);
  assert.equal(w.thickness,200);
  assert.ok(obs.some(o=>circleHits({x:4070,y:500},10,o)));
  assert.ok(!obs.some(o=>circleHits({x:4070,y:1800},100,o)));
  assert.equal(hostPlane(b,c.assembly).point(0,0,25).x,4075);
  assert.throws(()=>store.apply(0,[c]));
  assert.throws(()=>store.apply(1,[command('bonded',{wallId:w.id,boardLength:2600})]));
  assert.deepEqual(store.undo(1).site,before.site);
});
test('curved lining keeps a 10 metre core and follows the actual circular face',t=>{
  const b=applyCommand(exterior(),{type:'addBay',bay:{id:'arc',wallId:'hall:west',offset:2800,chord:3200,rise:920,dimensionsEstimated:true}});
  const store=fixture(t,b),cmd=command('bonded',{roomId:'hall',wallId:'arc:arc'});
  const after=store.apply(0,[cmd]).building,p=hostPlane(after,cmd.assembly);
  assert.equal(coreBoundsOf(after).width,10000);
  assert.ok(roomNetArea(after,after.rooms[0])<roomNetArea(b,b.rooms[0]));
  assert.ok(Math.abs(p.point(p.width/2,0,25).x+745)<.01);
  const removed=store.apply(1,[{...cmd,assembly:{...cmd.assembly,phase:'remove'}}]).building;
  assert.equal(roomNetArea(removed,removed.rooms[0]),roomNetArea(b,b.rooms[0]));
});
test('suspended assembly and matching composite share one 150 mm drop',t=>{
  const store=fixture(t),cmd=command('ceiling');
  const skin={materialId:'air',role:'other',function:'Build-up',status:'estimated',thickness:150};
  const link={type:'assignComposite',target:{kind:'ceiling',owner:'ground',id:'room-1'},selection:{reference:'suspended',typeId:'ceiling',thickness:150}};
  const {building:b}=store.apply(0,[{type:'upsertBuildingMaterial',material:{id:'air',name:'Sample',hatch:'solid',color:'#ffffff'}},
    {type:'upsertComposite',composite:{id:'ceiling',name:'Ceiling',uses:['ceiling'],skins:[skin]}},link,cmd]);
  assert.equal(roomHeight(b,b.construction,'ground','room-1'),2550);
  assert.equal(ceilingLimit(ceilingZones(b,[]),'ground',{x:1200,y:1000}),2550);
  assert.throws(()=>store.apply(1,[command('ceiling',{depth:170})]));
  assert.equal(store.apply(1,[{type:'removeAssembly',id:cmd.assembly.id,levelId:'ground'}]).building.assemblies,undefined);
});

import {layout} from '../src/model/assembly/layout.ts';
import {area} from '../src/model/assembly/geometry.ts';
import {takeoff,totals} from '../src/model/assembly/takeoff.ts';
const plane={width:4000,height:2700,holes:[{x:1200,y:0,w:900,h:2100}],curve:false};
test('partition joints stagger 400 mm, clear jambs, land on vertical supports and shift through layers',()=>{
  const s={...assembly('partition'),layers:2,boardLength:2000,depth:125};
  const l=layout(s,plane),studs=l.parts.filter(p=>p.material==='CW');
  assert.ok(l.parts.some(p=>p.material==='UW'&&p.y===2100));
  for(const {grid:p,side,layer} of l.sheets){
    if(p.x>0){
      assert.ok(Math.abs(p.x-1200)>=100&&Math.abs(p.x-2100)>=100);
      assert.ok(studs.some(a=>Math.abs(a.x+a.w/2-p.x)<.001));
    }
    for(const q of l.sheets)if(q.side===side&&q.layer===layer&&q.grid.x+q.grid.w===p.x&&p.y&&q.grid.y)
      assert.ok(Math.abs(q.grid.y-p.y)>=400);
  }
  const start=(side,layer)=>l.sheets.find(p=>p.side===side&&p.layer===layer).w;
  assert.equal(Math.abs(start(0,0)-start(1,0)),600);
  assert.equal(Math.abs(start(0,0)-start(0,1)),600);
  const net=4*(4*2.7-.9*2.1);
  assert.ok(Math.abs(l.sheets.flatMap(s=>s.cuts).reduce((n,r)=>n+area(r),0)/1e6-net)<.001);
  assert.equal(new Set(l.parts.map(p=>p.id)).size,l.parts.length);
  assert.deepEqual(layout(s,plane).parts,l.parts);
  const lines=takeoff(l);assert.ok(lines[0].stock*2.4>=net&&lines[0].loss>0);
  assert.ok(lines.find(v=>v.item==='CW').net>0);
});
test('bonded boards are full height, adhesive uses net face area and does not scale with void depth',()=>{
  const s=assembly('bonded'),l=layout(s,plane);
  assert.ok(l.sheets.every(r=>r.h===2700));
  assert.ok(l.parts.some(p=>p.kind==='dab'));
  const glue=l=>takeoff(l).find(v=>v.item==='adhesive').net;
  assert.equal(glue(l),35.64);assert.equal(glue(layout({...s,depth:40},plane)),35.64);
  assert.throws(()=>layout({...s,boardLength:2600},plane));
});
test('cross grid carries ceiling joints and hanger stations are bounded',()=>{
  const spec=assembly('ceiling'),l=layout(spec,{...plane,height:5600,holes:[]});
  const cross=l.parts.filter(p=>p.material==='CD'&&p.axis==='u').map(p=>p.y+30);
  for(const p of l.sheets)if(p.y)assert.ok(cross.includes(p.y));
  assert.ok(cross.every((v,i)=>v-(cross[i-1]??0)<=400.001));
  assert.ok(l.connectors>0&&l.parts.some(p=>p.kind==='hanger'));
  const lines=takeoff(l),r={spec,lines};
  assert.equal(totals([r,r])[0].purchase,2*lines[0].purchase);
});
import {spawnSync} from 'node:child_process';
test('real MCP validates without saving, isolates projects, reports planned quantities only and undoes one revision',t=>{
  const dir=mkdtempSync(join(tmpdir(),'assembly-rpc-')),file=join(dir,'a.sqlite');
  createProject(file,sampleBuilding());
  const store=new ProjectStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const args={expectedProject:store.read().projectHandle,expectedRevision:0};
  const proposed=command('direct',{wallId:'room-1:north'});
  const call=(name,args)=>({method:'tools/call',params:{name,arguments:args}});
  const requests=[{method:'initialize'},{method:'notifications/initialized'},
    call('validate_assembly',{...args,command:proposed}),call('get_assembly_takeoff',args),
    call('apply_commands',{...args,commands:[proposed,command('ceiling',{phase:'existing'})]}),
    call('get_assembly_takeoff',args),call('get_assembly_takeoff',{...args,expectedRevision:1}),
    call('get_assembly_takeoff',{...args,expectedRevision:1,expectedProject:fixture(t).read().projectHandle}),
    ...['parts','sheets','stock','bad'].map(section=>call('get_assembly_layout',{...args,expectedRevision:1,section,levelId:'ground',id:proposed.assembly.id,offset:0})),
    call('undo',{...args,expectedRevision:1})];
  const proc=spawnSync(process.execPath,['--experimental-strip-types','server/mcp.mjs',file],{
    input:requests.map((r,id)=>JSON.stringify({jsonrpc:'2.0',...id!==1?{id}:{},...r})).join('\n')+'\n',encoding:'utf8'});
  assert.equal(proc.status,0,proc.stderr);
  const responses=proc.stdout.trim().split('\n').map(l=>JSON.parse(l));
  const result=id=>JSON.parse(responses.find(r=>r.id===id).result.content[0].text);
  assert.equal(result(2).preview,true);assert.equal(result(3).project.length,0);
  assert.equal(result(4).revision,1);assert.equal(result(5).message,'revision-conflict');
  assert.equal(result(6).assemblies.length,2);
  assert.deepEqual(result(2).project,result(6).project);assert.equal(result(6).rooms.length,1);
  assert.equal(result(7).code,'project-mismatch');assert.equal(result(12).revision,2);
  assert.ok(result(8).items.some(p=>p.material==='CD'));
  assert.equal(result(9).total,result(6).assemblies[0].lines[0].pieces);
  assert.equal(result(10).total,result(6).assemblies[0].lines[0].stock);
  assert.equal(result(11).message,'invalid-arguments');
  assert.equal(store.read().building.assemblies,undefined);
});
import {sample,assemblyPreview} from '../src/model/assembly/preview.ts';
import {systems} from '../src/model/assembly/host.ts';
import {initialVisibility,drawAssembly} from '../src/model/assembly/draw.ts';
import {Group,Box3} from 'three';
for(const kind of systems)test('standalone assembly preset and 3D layers · '+kind,()=>{
  const plan=assemblyPreview(sample(kind),4200,2700,true);
  for(const flags of [initialVisibility(),{...initialVisibility(),boards:false},{...initialVisibility(),finish:true}]){
    const g=new Group();drawAssembly(g,plan,flags);
    const box=new Box3().setFromObject(g);
    assert.ok(!box.isEmpty()&&Number.isFinite(box.min.x));
    if(kind==='ceiling'&&flags.finish)assert.ok(Math.abs(box.min.y-2.55)<.001);
  }
  assert.equal(takeoff(plan)[0].net,kind==='ceiling'?11.34:kind==='partition'?20.04:10.02);
});
import {assemblyCommands} from './assembly-fixture.mjs';
import {assemblyReport} from '../src/model/assembly/report.ts';
test('project report includes both rooms, excludes demolition and restores the original via one undo',t=>{
  const store=fixture(t),before=store.read(),after=store.apply(0,assemblyCommands());
  const report=assemblyReport(after.building);
  assert.equal(report.rooms.length,2);
  assert.equal(report.assemblies.length,6);
  assert.deepEqual(report.project,totals(report.assemblies.filter(a=>a.phase==='planned')));
  assert.equal(roomHeight(after.building,undefined,'ground','room-2'),2550);
  assert.deepEqual(store.undo(1).site,before.site);
});
import {floorLayouts} from '../src/model/assembly/report.ts';
import {emptyBuilding} from '../src/model/building.ts';
test('orthogonal ceiling clips framing, insulation and sheet areas around the missing corner',t=>{
  const simple=applyCommand(emptyBuilding(),{type:'addRoom',room:{id:'room-1',name:'Hall',x:0,y:0,width:4000,depth:6000}});
  const b=applyCommand(simple,{type:'setRoomOutline',id:'room-1',outline:[{x:1000,y:0},{x:4000,y:0},{x:4000,y:6000},{x:0,y:6000},{x:0,y:3000},{x:1000,y:3000}]});
  const result=fixture(t,b).apply(0,[command('ceiling')]).building;
  const [l]=floorLayouts(result);
  assert.equal(l.plane.holes.length,1);
  assert.equal(takeoff(l)[0].net,roomNetArea(b,b.rooms[0]));
  assert.ok(l.parts.every(p=>p.x>=1000||p.y>=3000));
});
test('attic opening is excluded from all ceiling parts and project totals',t=>{
  const b=applyCommand(sampleBuilding(),{type:'addLevel',id:'upper',name:'Attic',kind:'attic',elevation:2700,room:{id:'loft',name:'Loft',x:0,y:0,width:7500,depth:4000}});
  const access={id:'hatch',fromRoom:'room-1',levelId:'upper',kind:'folding-wood-ladder',x:500,y:500,width:700,depth:1100,dimensionsEstimated:true};
  const source=applyCommand(b,{type:'addAtticAccess',access});
  const result=fixture(t,source).apply(0,[command('ceiling')]).building;
  const [l]=floorLayouts(result);
  assert.equal(assemblyReport(result).project[0].net,14.43);
  assert.ok(l.parts.every(p=>p.x>=1100||p.x+p.w<=400||p.y>=1500||p.y+p.h<=400));
  assert.ok(l.parts.some(p=>p.id.includes('/return/')));
});
test('demolition uses the old finished face, unaffected by planned returns or replacements',t=>{
  const store=fixture(t),b=store.apply(0,assemblyCommands()).building;
  const old=floorLayouts(b,true).find(l=>l.spec.id==='previous');
  assert.equal(old.plane.point(0,0,25).x,125);
  assert.equal(old.plane.width,3800);
  assert.equal(floorLayouts(b).find(l=>l.spec.kind==='direct').plane.width,3775);
  assert.throws(()=>store.apply(1,[command('direct',{phase:'existing',wallId:'room-1:west'})]));
});
test('explicit legacy adapter preserves masonry and does not add a room-side finish twice',t=>{
  const store=fixture(t),wallId='room-1:east';
  const skins={type:'setWallLayers',levelId:'ground',wallId,layers:[
    {material:'Masonry',role:'core',thickness:175,status:'known'},
    {material:'Lining',role:'finish',thickness:25,status:'estimated'}
  ]};
  const source=store.apply(0,[skins]),included={source:'wallLayers',count:1};
  const link=command('bonded',{roomId:'room-2',wallId,included});
  const result=store.apply(1,[link]),b=result.building;
  assert.deepEqual(b.materials,source.building.materials);
  assert.equal(roomNetArea(b,b.rooms[1]),roomNetArea(source.building,b.rooms[1]));
  assert.equal(floorLayouts(b)[0].plane.point(0,0,25).x,4300);
  assert.throws(()=>store.apply(2,[command('bonded',{wallId,included})]));
  assert.throws(()=>store.apply(2,[{...skins,layers:[]}]));
  assert.throws(()=>store.apply(2,[{...skins,layers:[skins.layers[0],{...skins.layers[1],status:'unknown',thickness:null}]}]));
  assert.deepEqual(store.undo(2).site,source.site);
});
test('explicit suspended composite adoption pins its type and preserves structural height',t=>{
  const store=fixture(t),target={kind:'ceiling',owner:'ground',id:'room-1'};
  const skin={materialId:'air',role:'other',function:'Build-up',status:'estimated',thickness:150};
  const link={type:'assignComposite',target,selection:{reference:'suspended',typeId:'ceiling',thickness:150}};
  const old=store.apply(0,[{type:'upsertBuildingMaterial',material:{id:'air',name:'Sample',hatch:'solid',color:'#ffffff'}},
    {type:'upsertComposite',composite:{id:'ceiling',name:'Ceiling',uses:['ceiling'],skins:[skin]}},link]);
  const detail=typeId=>command('ceiling',{included:{source:'composite',typeId,count:1}});
  assert.throws(()=>store.apply(1,[detail('other')]));
  const b=store.apply(1,[detail('ceiling')]).building;
  assert.equal(b.wallHeight,2700);assert.equal(roomHeight(b,b.construction,'ground','room-1'),2550);
  assert.throws(()=>store.apply(2,[{...link,selection:null}]));
  assert.deepEqual(store.undo(2).site,old.site);
});
import {sheetPlan} from '../src/model/assembly/takeoff.ts';
test('each blank has a non-overlapping location on matching stock, overlength rails are identified',()=>{
  const l=layout({...assembly('partition'),stockLength:3000},plane);
  const boards=sheetPlan(l),seen=new Set();
  assert.ok(l.warnings.includes('overlength'));
  assert.equal(boards.length,takeoff(l)[0].stock);
  assert.ok(boards.length<l.sheets.length);
  for(const stock of boards)for(const p of stock){
    assert.ok(!seen.has(p.id));seen.add(p.id);
    assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=1200&&p.y+p.h<=3000);
    for(const q of stock)if(q!==p)assert.ok(q.x>=p.x+p.w||p.x>=q.x+q.w||q.y>=p.y+p.h||p.y>=q.y+q.h);
    for(const c of p.cuts)assert.ok(c.x>=p.x&&c.y>=p.y&&c.x+c.w<=p.x+p.w&&c.y+c.h<=p.y+p.h);
  }
  assert.equal(seen.size,l.sheets.length);
});
import {siteGround} from '../src/model/building.ts';
test('combined ground retains detached geometry and does not count the same assembly id across levels twice',t=>{
  const b=applyCommand(sampleBuilding(),{type:'addOutbuilding',id:'shed',name:'Shed',room:{id:'workshop',name:'Workshop',x:11000,y:0,width:4000,depth:4000},dimensionsEstimated:true,exteriorWallThickness:300});
  b.outbuildings[0].floor.wallHeight=2400;
  const store=fixture(t,b);
  const model=store.apply(0,[command('ceiling'),command('ceiling',{roomId:'workshop'},'shed')]).building;
  const ls=floorLayouts(siteGround(model)),report=assemblyReport(model);
  assert.equal(ls.length,2);
  assert.equal(ls[1].plane.point(0,0,150).z,2250);
  assert.equal(ls[1].plane.width,3700);
  assert.equal(report.rooms.length,2);
  assert.equal(report.project[0].net,28.89);
});
import {preset,previewStair} from '../src/model/stair-lab.ts';
test('the ceiling cut follows the actual stair plan and never assumes a rectangular spiral',t=>{
  const b=applyCommand(sampleBuilding(),{type:'addLevel',id:'upper',name:'Upper',kind:'storey',elevation:2900,room:{id:'above',name:'Upper',x:0,y:0,width:7500,depth:4000}});
  const store=fixture(t,b);
  const stair=kind=>({type:'upsertStaircase',staircase:{...previewStair({...preset(kind),count:12,going:250,width:900}).plan.spec,id:'stairs',from:{levelId:'ground'},to:{levelId:'upper'},origin:{x:500,y:1600},heading:0}});
  const result=store.apply(0,[stair('straight'),command('ceiling')]).building;
  assert.equal(assemblyReport(result).project[0].net,12.5);
  assert.deepEqual(floorLayouts(result)[0].plane.holes,[{x:400,y:1050,w:3000,h:900}]);
  assert.throws(()=>store.apply(1,[stair('spiral')]));
  assert.equal(store.read().revision,1);
});

import {DatabaseSync} from 'node:sqlite';
import {Registry} from '../server/project-registry.mjs';
import {legacyFixture} from './site-fixture.mjs';
import {encode} from '../src/model/building.ts';
test('five isolated registered legacy projects migrate on write, reopen, and restore byte-exact originals',t=>{
  const dir=mkdtempSync(join(tmpdir(),'assembly-history-')),index=join(dir,'registry.sqlite');
  const registry=new Registry(index);
  t.after(()=>{registry.close();rmSync(dir,{recursive:true,force:true});});
  const fixtures=systems.map((kind,i)=>{
    const path=join(dir,kind+'.sqlite'),b=legacyFixture();
    b.rooms[0].name='Synthetic '+i;
    const legacy=encode(b);
    createProject(path);const db=new DatabaseSync(path);
    for(const table of ['project','revisions'])db.prepare('UPDATE '+table+' SET building=?').run(legacy);
    db.close();
    const id=registry.register(path,kind).active;
    const commands=kind==='partition'?assemblyCommands():[command(kind,kind==='ceiling'?{}:{wallId:'room-1:north'})];
    const handle=registry.active(store=>{
      const before=store.read();assert.equal(before.modelSchema,1);
      const after=store.apply(0,commands);
      assert.equal(after.modelSchema,2);assert.ok(assemblyReport(after.building).project.length);
      return before.projectHandle;
    });
    return {path,id,handle,legacy};
  });
  assert.equal(new Set(fixtures.map(v=>v.handle)).size,5);
  for(const {path,handle,legacy} of fixtures){
    const store=new ProjectStore(path);
    assert.equal(store.read().projectHandle,handle);assert.equal(store.read().revision,1);
    assert.equal(store.undo(1).modelSchema,1);assert.equal(store.history().length,3);store.close();
    const db=new DatabaseSync(path,{readOnly:true});
    assert.equal(db.prepare('SELECT building FROM project').get().building,legacy);db.close();
  }
});
test('a hatch that separates a blank yields two independent cuts and no partial-width profiles',()=>{
  const plan=layout(assembly('ceiling'),{...plane,holes:[{x:1050,y:1000,w:1400,h:400}]});
  const mid=plan.sheets.filter(s=>s.x===1200);
  assert.deepEqual(mid.map(s=>s.h),[1000,1300]);
  assert.ok(plan.parts.filter(p=>p.material==='CD').every(p=>(p.axis==='u'?p.h:p.w)===60));
  assert.equal(takeoff(plan)[0].net,10.24);
});
test('saved tails are never used for tiny or vertically stacked offcuts',()=>{
  const l=layout({...assembly('direct'),boardLength:2000},{...plane,height:4800,holes:[]});
  const sheets=[900,900,900,900,900,300].map((h,i)=>({id:String(i),side:0,layer:0,x:0,y:i*900,w:400,h,cuts:[]}));
  const used=sheetPlan({...l,sheets}).flat().filter(a=>a.reused).map(a=>Number(a.id));
  assert.ok(used.length>0&&!used.includes(5));
  assert.ok(!used.some(i=>used.includes(i+1)));
  assert.ok(layout({...assembly('bonded'),depth:90},plane).warnings.includes('adhesive-depth'));
});
