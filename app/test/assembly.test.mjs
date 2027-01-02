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
