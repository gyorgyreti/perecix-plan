import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {legacyFixture,room} from './site-fixture.mjs';
import {finish} from './material-sample.mjs';
import {street} from './street-fixture.mjs';
import {emptyBuilding,applyCommand} from '../src/model/building.ts';
import {placedObjects} from '../src/model/placed-objects.ts';
function project(t,model){
  const dir=mkdtempSync(join(tmpdir(),'plan-integration-')),path=join(dir,'fixture.sqlite');
  createProject(path,model);
  const store=new ProjectStore(path);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return store;
}
test('level finishes, sloping site, chimney and roof persist together and undo',t=>{
  const store=project(t,legacyFixture()),before=store.read();
  const terrain=structuredClone(street);
  terrain.boundary[0].z=-440;
  const {site}=store.apply(0,[{type:'setTerrain',terrain},
    {type:'setFloorFinish',levelId:'shed-loft',roomId:'shed-loft-room',finish:finish('stone')},
    {type:'setChimneyFinish',id:'stack',finish:finish('brick')},
    {type:'setFloorFinish',levelId:'upper',roomId:'upper-room',finish:finish('parquet')}]);
  assert.deepEqual(site.terrain,terrain);
  assert.equal(site.buildings[1].levels[1].floor.materials[0].finish.pattern,'stone');
  assert.equal(site.chimneys[0].finish.pattern,'brick');
  assert.deepEqual(site.buildings[0].roofs,before.site.buildings[0].roofs);
  assert.deepEqual(store.undo(1).site,before.site);
});
for(const [name,n,count] of [['panel',8,65],['villa',17,155]]){
  test(name+' synthetic furnishing persists across revisions',t=>{
    const model=Array.from({length:n},(_,i)=>room('room'+i,i*4000,4000))
      .reduce((b,room)=>applyCommand(b,{type:'addRoom',room}),emptyBuilding());
    const store=project(t,model);
    const commands=Array.from({length:count},(_,i)=>({type:'addObject',id:'chair'+i,object:{
      type:'desk',rotation:0,position:{levelId:'ground',x:4000*(i%n)+200,y:300+300*Math.floor(i/n),z:0}}}));
    for(let i=0;i<count;i+=50)store.apply(i/50,commands.slice(i,i+50));
    assert.equal(placedObjects(store.read().building,'ground').length,count);
    assert.equal(store.history().length,1+Math.ceil(count/50));
  });
}
test('hip ridge and headroom use the same roof planes while detached gable remains independent',async t=>{
  const {roofHeight,roofVertices,clearance}=await import('../src/model/site.ts');
  const store=project(t,legacyFixture()),before=store.read().site.buildings;
  const roof={...before[0].roofs[0],kind:'hip',ridgeLength:2000,ridgeAxis:'x',width:6000,depth:4000,x:0,y:0,overhang:0,rise:2000};
  const command={type:'upsertRoof',buildingId:'main',roof};
  const saved=store.apply(0,[command]).site.buildings;
  assert.deepEqual(saved[1],before[1]);
  assert.deepEqual(saved[0].levels,before[0].levels);
  assert.deepEqual(roofVertices(roof).slice(3,6),[2,7.8,2]);
  assert.equal(roofHeight(roof,{x:1000,y:2000}),6800);
  assert.equal(roofHeight(roof,{x:3000,y:500}),6300);
  assert.ok(clearance([roof],{x:3000,y:2000},5800,160)>1700);
  assert.ok(clearance([roof],{x:3000,y:1500},5800,160)<1700);
  assert.ok(clearance([roof],{x:3000,y:1500},5800,95)>1000);
  assert.throws(()=>store.apply(1,[{...command,roof:{...roof,ridgeLength:6000}}]));
});
test('terrace and entry treads share render and walk heights on sloping terrain',async t=>{
  const {Group}=await import('three');
  const {drawTerrain}=await import('../src/model/terrain-view.ts');
  const terrain=structuredClone(street);
  terrain.boundary[2].z=-370;
  for(const [i,elevation] of [0,-100,-160].entries()){
    const y=4000+i*500;
    terrain.surfaces.push({id:'slab'+i,kind:i?'step':'terrace',finish:'concrete',estimated:true,elevation,
      outline:[{x:1000,y},{x:3500,y},{x:3500,y:y+500},{x:1000,y:y+500}]});
  }
  const store=project(t,legacyFixture());
  const grade=drawTerrain(new Group(),store.apply(0,[{type:'setTerrain',terrain}]).building,true);
  assert.deepEqual([4250,4750,5250].map(y=>grade({x:2000,y})),[0,-100,-160]);
});
test('shared door targets either room and individual party walls change clear area',async t=>{
  const {sampleBuilding,wallsOf,openingLeaves,netRoomDimensions,roomNetArea}=await import('../src/model/building.ts');
  const {templates}=await import('../src/model/opening-templates.ts');
  const store=project(t,sampleBuilding());
  const spec={type:'setWallSpec',levelId:'ground',wallId:'room-1:west',spec:{category:'party',thickness:500}};
  const door=(opensInto,hingeSide)=>({type:'updateOpening',id:'door-2',patch:{opensInto,operation:{...templates[1].operation,hingeSide}}});
  function leaf(b){
    const o=b.openings[1],wall=wallsOf(b).find(w=>w.id===o.wallId);
    return openingLeaves(b,wall,o)[0];
  }
  const b=store.apply(0,[door('room-1','left'),spec]).building;
  assert.ok(leaf(b).tip.x<4200);
  assert.equal(netRoomDimensions(b.rooms[0],200,wallsOf(b)).width,3850);
  assert.equal(roomNetArea(b,b.rooms[0]),14.63);
  const c=store.apply(1,[door('room-2','left')]).building;
  assert.ok(leaf(c).tip.x>4200);
  assert.notDeepEqual(leaf(b).hinge,leaf(c).hinge);
  assert.deepEqual(leaf(store.apply(2,[door('room-2','right')]).building).hinge,leaf(b).hinge);
  assert.throws(()=>store.apply(3,[door('other','right')]));
  assert.throws(()=>store.apply(3,[{...spec,wallId:'room-1:east'}]));
});
test('155 placements take one revision with bounded validation and rollback',t=>{
  const store=project(t,legacyFixture());
  const items=Array.from({length:155},(_,i)=>({type:'addObject',id:'item'+i,object:{type:'desk',rotation:0,position:{levelId:'ground',x:i*50,y:100,z:0}}}));
  const group={type:'addObjectGroup',items};
  assert.throws(()=>store.apply(0,[{...group,items:[...items,items[0]]}]));
  assert.throws(()=>store.apply(0,[{...group,items:[...items,...items]}]));
  assert.equal(store.apply(0,[group]).building.objects.length,156);
  assert.equal(store.undo(1).building.objects.length,1);
});
test('narrow labels retain words and move away from furniture',async()=>{
  const {roomAnnotation,defaultAnnotations,avoidFurniture}=await import('../src/model/annotations.ts');
  const box={x:0,y:0,width:650,depth:2000};
  const lines=roomAnnotation(box,'Ruhatár','2 m²',null,260,defaultAnnotations);
  assert.equal(lines[0].text,'Ruhatár');
  const placed=avoidFurniture(box,lines,[{left:0,right:650,top:650,bottom:1360}]);
  assert.ok(placed.lines.every(l=>l.y<650||l.y>1360));
});
