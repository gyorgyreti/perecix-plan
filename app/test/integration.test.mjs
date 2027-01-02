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
test('the eave rim matches an attic, stays clear of hatches, and partial planes limit headroom',async()=>{
  const {soffit,toSite,clearance}=await import('../src/model/site.ts');
  const main=toSite(legacyFixture()).buildings[0],attic=main.levels.at(-1),roof=main.roofs[0];
  const rim=soffit(roof,attic);
  const covered=(x,y)=>rim.some(([l,t,r,b])=>l<=x&&x<=r&&t<=y&&y<=b);
  assert.ok(covered(-50,2000)&&covered(2000,-175));
  assert.ok(!covered(1000,1300));
  assert.deepEqual(soffit({...roof,x:roof.x+500},attic),[]);
  assert.deepEqual(soffit(roof,main.levels[0]),[]);
  const strip={...roof,x:0,width:150,overhang:0};
  assert.equal(clearance([strip],{x:75,y:800},attic.elevation,160),0);
});
test('estimated five metre approach aligns a sloping drive, gate and roller shutter',async t=>{
  const {commands}=await import('./street-fixture.mjs');
  const {sampleBuilding}=await import('../src/model/building.ts');
  const {templates}=await import('../src/model/opening-templates.ts');
  const {Group}=await import('three');
  const {drawTerrain}=await import('../src/model/terrain-view.ts');
  const [garage,opening,site]=structuredClone(commands),terrain=site.terrain;
  garage.room.y=2300;
  opening.opening.operation=templates.find(t=>t.operation?.type==='garage').operation;
  for(const p of terrain.surfaces[0].outline)if(p.y===4700)p.y=7000;
  for(const p of terrain.boundary)if(p.y<0)p.z=-30;
  const store=project(t,sampleBuilding()),saved=store.apply(0,[garage,opening,site]);
  const drive=terrain.surfaces[0].outline,gate=terrain.objects.find(o=>o.kind==='gate');
  const grade=drawTerrain(new Group(),saved.building,true);
  const x=garage.room.x+opening.opening.offset+opening.opening.width/2;
  assert.equal(gate.x,x);
  assert.equal((drive[0].x+drive[1].x)/2,x);
  assert.equal(drive[0].y,garage.room.y+garage.room.depth);
  assert.equal(drive[2].y-drive[0].y,5000);
  assert.ok(grade({x,y:7200})>grade({x,y:11800}));
  assert.equal(saved.site.buildings[1].levels[0].floor.openings[0].operation.type,'garage');
});
test('a gable wall follows the roof all the way to its eaves without moving the ladder',async t=>{
  const {ladderGable,roofHeight}=await import('../src/model/site.ts');
  const {ladderAnchor}=await import('../src/model/building.ts');
  const store=project(t,legacyFixture()),before=store.read(),roof={...before.site.buildings[1].roofs[0],overhang:450,rise:1680};
  const annex=store.apply(0,[{type:'upsertRoof',buildingId:'shed',roof}]).building.outbuildings[0];
  const gable=ladderGable(annex);
  assert.deepEqual(ladderAnchor(annex),ladderAnchor(before.building.outbuildings[0]));
  for(const [x,z] of [[gable.left,0],[gable.right,0],[(gable.left+gable.right)/2,gable.rise]]){
    assert.equal(roofHeight(roof,{x,y:roof.y})-roof.eaveElevation,z);
  }
});
test('a moving door leaf blocks the rotated panel but leaves the rest of the swing area free',async()=>{
  const {leafObstacle,circleHits}=await import('../src/model/scene-geometry.ts');
  const panel=leafObstacle({x:0,y:0},{x:600,y:600},60);
  assert.ok(circleHits({x:430,y:390},140,panel));
  assert.ok(!circleHits({x:40,y:570},220,panel));
  assert.ok(circleHits({x:660,y:600},140,panel));
});
test('object batches refresh level context and reject invalid intermediate edits',t=>{
  const store=project(t,legacyFixture());
  const add={type:'addObject',id:'desk',object:{type:'desk',rotation:0,position:{levelId:'ground',x:0,y:0,z:0}}};
  const move={...add,type:'replaceObject',object:{...add.object,position:{...add.object.position,levelId:'top'}}};
  const remove={type:'removeObject',id:'desk'};
  const level={type:'addLevel',id:'top',name:'Top',kind:'storey',elevation:9000,room:room('top-room')};
  assert.throws(()=>store.apply(0,[add,move,remove]),/Command 2/);
  assert.throws(()=>store.apply(0,[add,level,move,{...move,object:{...move.object,rotation:360}},remove]),/Command 4/);
  assert.equal(store.read().revision,0);
  const saved=store.apply(0,[add,level,move]);
  assert.equal(saved.building.objects.at(-1).position.levelId,'top');
  assert.equal(store.apply(1,[remove,{type:'removeObject',id:'table'}]).site.objects,undefined);
  assert.equal(store.undo(2).building.objects.length,2);
});
