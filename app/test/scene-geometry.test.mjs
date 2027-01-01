import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleBuilding,wallsOf,applyCommand,pointAlong} from '../src/model/building.ts';
import {wallPieces,segmentObstacle,doorObstacle,walkStep,circleHits} from '../src/model/scene-geometry.ts';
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
