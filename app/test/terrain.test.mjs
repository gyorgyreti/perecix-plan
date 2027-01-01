import {test} from 'node:test';
import assert from 'node:assert/strict';
import {terrainFaces,terrainHeight,validateTerrain} from '../src/model/terrain.ts';
import {applyCommand,decode,encode,sampleBuilding} from '../src/model/building.ts';
import {parseCommand} from '../src/model/commands.ts';

const spot=(x,y,z)=>({x,y,z,estimated:true});
const terrain={boundary:[spot(-5000,-5000,-400),spot(15000,-5000,-400),spot(15000,15000,-800),spot(-5000,15000,-800)],
  points:[spot(5000,5000,-500)],finish:'grass',
  surfaces:[{id:'path',kind:'walkway',estimated:true,finish:'pavers',outline:[{x:-3000,y:0},{x:-1000,y:0},{x:-1000,y:8000},{x:-3000,y:8000}]}],
  objects:[{id:'oak',kind:'tree',estimated:false,x:11000,y:8000,width:1500,depth:1600,height:3500,angle:0}]};
test('shared edge insertion, interpolation and no extrapolation',()=>{
  const faces=terrainFaces(terrain);
  assert.equal(faces.length,4);
  assert.equal(terrainHeight(faces,{x:5000,y:5000}),-500);
  assert.equal(terrainHeight(faces,{x:5000,y:0}),-450);
  assert.equal(terrainHeight(faces,{x:15001,y:0}),undefined);
});
test('site round trip preserves independent house',()=>{
  const b=sampleBuilding(),next=applyCommand(b,parseCommand({type:'setTerrain',terrain}));
  assert.deepEqual(decode(encode(next)).terrain,terrain);
  assert.deepEqual(applyCommand(next,parseCommand({type:'removeTerrain'})),b);
});
test('reject malformed survey, crossing ring, outside items and unknown keys',()=>{
  for(const edit of [t=>t.points.push(...t.points),t=>t.points[0].z=NaN,t=>t.boundary.reverse().splice(1,2,...t.boundary.slice(1,3).reverse()),
    t=>t.objects[0].x=15000,t=>t.surfaces[0].outline[0].x=-6000,t=>t.units='m',t=>delete t.points[0].estimated]){
    const bad=structuredClone(terrain);edit(bad);assert.throws(()=>validateTerrain(bad));
  }
});
