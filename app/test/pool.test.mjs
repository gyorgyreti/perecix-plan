import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Raycaster,Vector3} from 'three';
import {emptyBuilding,applyCommand,encode,decode} from '../src/model/building.ts';
import {drawTerrain} from '../src/model/terrain-view.ts';
import {poolBarrier,poolTransfer,swimPoint} from '../src/model/pool.ts';
import {street} from './street-fixture.mjs';

const pool={id:'water',x:2000,y:2000,width:4000,length:3000,rim:-180,freeboard:120,depth:1600};
test('pool cuts terrain, confines swimming, checks exit clearance',()=>{
  const b=applyCommand(emptyBuilding(),{type:'setTerrain',terrain:{...street,pools:[pool]}});
  assert.deepEqual(decode(encode(b)).terrain.pools,[pool]);
  const root=new Group(),grade=drawTerrain(root,b,true);
  root.updateMatrixWorld();
  const ray=new Raycaster(new Vector3(2,5,2),new Vector3(0,-1,0));
  const hits=ray.intersectObject(root);
  assert.equal(hits[0].object.name,'pool-water');
  assert.ok(Math.abs(hits[0].point.y+.3)<.001);
  assert.ok(!hits.some(h=>h.object.name==='surface'));
  assert.deepEqual(swimPoint(pool,{x:-500,y:5000}),{x:300,y:3200});
  const dry={x:-400,y:2000},barriers=[poolBarrier(pool)];
  const wet=poolTransfer(pool,dry,false,grade,barriers);
  assert.equal(wet.z,-300);
  assert.equal(poolTransfer(pool,wet,true,grade,barriers).x,dry.x);
  assert.equal(poolTransfer(pool,wet,true,grade,[...barriers,{minX:-800,maxX:0,minY:1000,maxY:3000}]),undefined);
  assert.equal(poolTransfer(pool,pool,true,grade,barriers),undefined);
});
