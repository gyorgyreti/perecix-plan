import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleBuilding,wallsOf,applyCommand,pointAlong} from '../src/model/building.ts';
import {wallPieces,segmentObstacle,doorObstacle,walkStep,circleHits,walkControls,objectObstacles,clearLanding,walkSpeed,canReachOpening} from '../src/model/scene-geometry.ts';
test('thick physical wall blocks preserve a walkable door opening and a window sill',()=>{
  const b=applyCommand(sampleBuilding(),{type:'exteriorWallThickness',thickness:600});
  const walls=wallsOf(b);
  const wall=walls.find(w=>w.id==='room-1:south'),door=b.openings.find(o=>o.wallId===wall.id);
  const solids=wallPieces(b,wall).filter(p=>p.low<1700&&p.high>100).map(p=>segmentObstacle(p.a,p.b,wall.thickness));
  const c=pointAlong(wall,door.offset+door.width/2);
  const start={x:c.x,y:c.y+800},delta={x:0,y:-1600};
  assert.ok(walkStep(start,delta,220,solids).y<c.y-500);
  assert.ok(walkStep(start,delta,220,[...solids,doorObstacle(wall,door)]).y>=c.y+500);
  const box=segmentObstacle({x:0,y:0},{x:1000,y:0},600);
  assert.equal(circleHits({x:500,y:400},220,box),true);
  const windowWall=walls.find(w=>w.id==='room-1:north');
  assert.ok(wallPieces(b,windowWall).some(p=>p.low===0&&p.high===900));
});

test('walk arrows look independently of WASD, including combined movement and pitch limits',()=>{
  const keys=(...values)=>new Set(values);
  const left=walkControls(keys('arrowleft'),0,0,.5);
  assert.ok(left.yaw>0);assert.equal(left.pitch,0);assert.equal(left.forward,0);assert.equal(left.strafe,0);
  assert.ok(walkControls(keys('arrowright'),0,0,.5).yaw<0);
  assert.ok(walkControls(keys('arrowup'),0,0,.5).pitch>0);
  assert.ok(walkControls(keys('arrowdown'),0,0,.5).pitch<0);
  const combined=walkControls(keys('w','d','arrowright','arrowup'),0,1.4,.5);
  assert.equal(combined.forward,1);assert.equal(combined.strafe,1);
  assert.equal(combined.pitch,1.45);assert.ok(combined.yaw<0);
  assert.equal(walkControls(keys('arrowdown'),0,-1.4,.5).pitch,-1.45);
  assert.deepEqual(walkControls(keys('w','s','a','d','arrowleft','arrowright','arrowup','arrowdown'),0,0,.5),{yaw:0,pitch:0,forward:0,strafe:0});
  assert.deepEqual(walkControls(keys('s','a'),.4,.2,.1),{yaw:.4,pitch:.2,forward:-1,strafe:-1});
});
test('walker eye and chase-camera dimensions scale with selected actual character height',async()=>{
 const {walkerEye,followCameraOffset}=await import('../src/model/walk-levels.ts');
 assert.equal(walkerEye(1700),1.598);assert.equal(walkerEye(1000),.94);
 const a=followCameraOffset(0,0,1700),b=followCameraOffset(0,0,1000);
 assert.ok(a.z>0&&a.x>0&&a.y>0);assert.ok(b.z<a.z&&b.y<a.y);
 assert.ok(followCameraOffset(Math.PI/2,0,1700).x>2);
});

test('structural depth rank makes coincident chimney faces deterministic without moving geometry',async()=>{const {sceneMaterial}=await import('../src/model/scene-material.ts');const wall=sceneMaterial(0xe1dfd7),chimney=sceneMaterial(0x9b8071,1);assert.equal(wall.polygonOffset,false);assert.equal(chimney.polygonOffset,true);assert.ok(chimney.polygonOffsetUnits<0);assert.equal(chimney.polygonOffsetFactor,0);wall.dispose();chimney.dispose();});

test('curved bath and narrow furniture passage use actual geometry, not an enclosing rectangle',async()=>{const {parts}=await import('../src/model/object-catalog/geometry.mjs');const {catalog}=await import('../src/model/object-catalog/catalog.mjs');const def=catalog.find(d=>d.id==='corner-bath');const obstacles=objectObstacles(parts(def),{x:0,y:0,z:0},0,1700);assert.ok(obstacles.some(o=>circleHits({x:300,y:300},220,o)));assert.ok(!obstacles.some(o=>circleHits({x:1350,y:1350},220,o)));const cupboard={minX:1600,maxX:1900,minY:0,maxY:1700,clearanceScale:.75};const path=walkStep({x:1400,y:1600},{x:0,y:-800},220,[...obstacles,cupboard]);assert.ok(path.y<900);const elevated=objectObstacles(parts(def),{x:0,y:0,z:2300},0,1700);assert.equal(elevated.length,0);const rotated=objectObstacles(parts(def),{x:2000,y:2000,z:0},90,1700);assert.ok(rotated.some(o=>circleHits({x:1700,y:2300},220,o)));assert.ok(!rotated.some(o=>circleHits({x:650,y:3350},220,o)));});

test('avatar gait advances by real travel and settles at rest',async()=>{const {walkGait}=await import('../src/model/walk-levels.ts');let g=walkGait(0,0,.06,.04,1700);assert.ok(g.phase>0&&g.blend>0&&Math.abs(g.leg)>0);assert.ok(g.leg*g.arm<0);const phase=g.phase;for(let i=0;i<60;i++)g=walkGait(g.phase,g.blend,0,.04,1700);assert.equal(g.phase,phase);assert.ok(g.blend<.001);assert.ok(walkGait(0,0,.06,.04,1000).phase>walkGait(0,0,.06,.04,1700).phase);});

test('hold Shift to double walking speed; release restores walking and walls still block',()=>{const keys=new Set(['w']);assert.equal(walkSpeed(keys),1500);keys.add('shift');assert.equal(walkSpeed(keys),3000);const wall={minX:100,maxX:110,minY:-1000,maxY:1000};assert.ok(walkStep({x:-500,y:0},{x:walkSpeed(keys),y:0},220,[wall]).x<0);keys.delete('shift');assert.equal(walkSpeed(keys),1500);});

test('door/window interaction reach halves while ceiling hatch remains reachable',()=>{for(const kind of ['door','window']){assert.ok(canReachOpening(1.75,kind));assert.ok(!canReachOpening(1.76,kind));}assert.ok(canReachOpening(2.4,'ladder'));assert.ok(!canReachOpening(3.51,'ladder'));});

test('overlapping arrival can escape or find nearest clear landing without entering a wall',()=>{const obstacle={minX:0,maxX:500,minY:0,maxY:500,clearanceScale:.75};const start={x:640,y:250};assert.ok(circleHits(start,220,obstacle));assert.ok(walkStep(start,{x:40,y:0},220,[obstacle]).x>665);assert.equal(walkStep(start,{x:-40,y:0},220,[obstacle]).x,640);const landing=clearLanding(start,220,[obstacle],()=>true);assert.ok(!circleHits(landing,220,obstacle));assert.ok(Math.hypot(landing.x-start.x,landing.y-start.y)<=50);});
