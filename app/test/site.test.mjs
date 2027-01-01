import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,decode,encode,coreBoundsOf,outerBoundsOf,siteGround,wallsOf,sampleBuilding,externalStairPlans} from '../src/model/building.ts';
import {parseCommand} from '../src/model/commands.ts';
const base=sampleBuilding();
const basement={type:'addLevel',id:'cellar',name:'Cellar',kind:'basement',elevation:-1900,elevationEstimated:true,wallHeight:1700,room:{id:'cellar-room',name:'Cellar',x:4200,y:0,width:3000,depth:3000}};
const door={type:'addLevelOpening',levelId:'cellar',opening:{id:'door-cellar',wallId:'cellar-room:east',kind:'door',offset:600,width:900,sill:0,height:1600}};
const stair={type:'addExternalStair',stair:{id:'stairs-cellar',levelId:'cellar',doorId:'door-cellar',wallId:'cellar-room:east',offset:600,width:1000,run:2400,direction:'toward-end',estimated:true}};
const annex={type:'addOutbuilding',id:'annex',name:'Detached',room:{id:'annex-room',name:'Detached',x:12000,y:0,width:4700,depth:4700},exteriorWallThickness:300,dimensionsEstimated:true};
test('partial basement, exterior access, detached building preserve root geometry and independent exterior thickness',()=>{let b=base;for(const c of [basement,door,stair,annex])b=applyCommand(b,parseCommand(c));assert.deepEqual(decode(encode(b)),b);assert.deepEqual(coreBoundsOf(b),coreBoundsOf(base));assert.equal(b.levels[0].floor.wallHeight,1700);assert.equal(b.levels[0].floor.openings.length,1);const scene=siteGround(b);assert.equal(scene.rooms.length,base.rooms.length+1);assert.equal(outerBoundsOf(b.outbuildings[0].floor).width,5000);assert.equal(wallsOf(scene).find(w=>w.roomIds.includes('annex-room')).thickness,300);assert.equal(externalStairPlans(b,'ground').length,1);const steps=externalStairPlans(b,'cellar')[0];assert.equal(steps.steps.length,8);assert.ok(steps.landing.every(p=>p.x>=7300));assert.equal(externalStairPlans(b,'attic').length,0);assert.throws(()=>applyCommand(b,{type:'removeLevel',id:'cellar'}));});
test('reject overlap, non-basement low ceiling, invalid staircase references',()=>{assert.throws(()=>applyCommand(base,{...annex,room:{...annex.room,x:0}}));assert.throws(()=>applyCommand(base,{...basement,kind:'attic',elevation:2700}));assert.throws(()=>applyCommand(base,stair));assert.throws(()=>applyCommand(base,{...basement,elevation:1500}));});

test('detached garage openings are editable only within the chosen annex',()=>{
  let b=applyCommand(base,annex);
  const opening={id:'garage-door',wallId:'annex-room:south',kind:'door',offset:850,width:3000,sill:0,height:2200};
  b=applyCommand(b,parseCommand({type:'addOutbuildingOpening',outbuildingId:'annex',opening}));
  assert.deepEqual(b.openings,base.openings);assert.deepEqual(siteGround(b).openings.at(-1),opening);
  b=applyCommand(b,parseCommand({type:'updateOutbuildingOpening',outbuildingId:'annex',id:opening.id,patch:{width:2800}}));
  assert.equal(b.outbuildings[0].floor.openings[0].width,2800);
  assert.throws(()=>applyCommand(b,{type:'updateOutbuildingOpening',outbuildingId:'annex',id:opening.id,patch:{width:9000}}));
  b=applyCommand(b,parseCommand({type:'removeOutbuildingOpening',outbuildingId:'annex',id:opening.id}));assert.equal(b.outbuildings[0].floor.openings.length,0);
});
test('stair and attic paths interpolate the actual elevations, including reverse direction',async()=>{
 const {stairPath,stairTreads,atticPath,walkPointAlong,garageStart}=await import('../src/model/walk-levels.ts');
 let b=base;for(const c of [basement,door,stair,annex])b=applyCommand(b,parseCommand(c));
 const s=externalStairPlans(b,'ground')[0],route=stairPath(s);
 assert.equal(route[0].z,0);assert.equal(route.at(-1).z,-1900);
 assert.ok(walkPointAlong(route,.5).z<0&&walkPointAlong(route,.5).z>-1900);
 assert.equal(walkPointAlong([...route].reverse(),1).z,0);
 const t=stairTreads(s);assert.equal(t.length,9);assert.equal(t.at(-1).z,0);
 assert.ok(t.every((step,i)=>i===0||step.z>t[i-1].z));
 const a=atticPath({id:'a',fromRoom:'room-1',levelId:'attic',kind:'folding-wood-ladder',x:200,y:300,width:600,depth:1200,dimensionsEstimated:true},2700);
 assert.equal(walkPointAlong(a,0).z,0);assert.equal(walkPointAlong(a,1).z,2700);assert.equal(walkPointAlong([...a].reverse(),1).z,0);
 b=applyCommand(b,{type:'addOutbuildingOpening',outbuildingId:'annex',opening:{id:'gd',wallId:'annex-room:south',kind:'door',offset:850,width:3000,sill:0,height:2200}});
 const g=garageStart(b,'annex');assert.ok(g.point.y>b.outbuildings[0].floor.rooms[0].y+4700);assert.equal(g.point.z,0);
});
test('detached attic and continuous chimney remain one model across all levels',async()=>{
 const {allLevels,chimneyView,annexLadderPlans,annexLadderGeometry}=await import('../src/model/building.ts');
 const {annexAtticPath}=await import('../src/model/walk-levels.ts');
 let b=base;for(const c of [basement,door,stair,annex])b=applyCommand(b,parseCommand(c));
 b=applyCommand(b,parseCommand({type:'setOutbuildingAttic',outbuildingId:'annex',attic:{id:'annex-attic',name:'Garage attic',rise:1500,doorId:'annex-access',doorWidth:700,doorHeight:1000,ladderWidth:500,dimensionsEstimated:true}}));
 b=applyCommand(b,parseCommand({type:'upsertChimney',chimney:{id:'stack',name:'Chimney',x:6000,y:2800,width:300,depth:300,baseLevelId:'cellar',topElevation:5000,dimensionsEstimated:true}}));
 assert.deepEqual(decode(encode(b)),b);
 assert.equal(allLevels(b).find(l=>l.id==='annex-attic').elevation,2700);assert.equal(annexLadderPlans(b,'ground').length,1);
 const ladder=annexLadderGeometry(b.outbuildings[0]),path=annexAtticPath(b.outbuildings[0]);assert.deepEqual(path.slice(0,2),[ladder.foot,ladder.top]);assert.ok(ladder.foot.y<ladder.top.y-500);assert.equal(ladder.foot.z,0);assert.equal(ladder.top.z,2700);assert.equal(path.at(-1).z,2700);assert.equal(annexLadderPlans(b,'ground')[0].depth,ladder.top.y-ladder.foot.y);
 assert.equal(chimneyView(b,'cellar').length,1);assert.equal(chimneyView(b,'ground').length,1);assert.equal(chimneyView(b,'annex-attic').length,0);
 assert.equal(chimneyView(b)[0].bottom,-1900);assert.equal(chimneyView(b)[0].top,5000);
 assert.throws(()=>applyCommand(b,{type:'removeLevel',id:'cellar'}));
});
