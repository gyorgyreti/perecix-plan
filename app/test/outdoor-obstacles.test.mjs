import {test} from 'node:test';
import assert from 'node:assert/strict';
import {outdoorObstacles} from '../src/model/outdoor-obstacles.ts';
import {circleHits} from '../src/model/scene-geometry.ts';

test('rotated garden obstacles preserve trunks, posts and moving gate clearance',()=>{
  const hit=(kind,x,y,t=0)=>outdoorObstacles({kind,x:0,y:0,width:3000,depth:kind==='tree'?3000:180,angle:90},t).some(o=>circleHits({x,y},100,o));
  for(const kind of ['tree','conifer','hedge','fence','gate','car','van','bench','shrub'])assert.ok(hit(kind,0,0));
  assert.ok(!hit('tree',600,0));
  assert.ok(!hit('fence',500,0));
  assert.ok(hit('gate',0,1450,1));
  assert.ok(!hit('gate',0,0,1));
  assert.ok(hit('gate',0,750,.5));
  assert.ok(!hit('gate',0,-750,.5));
});
