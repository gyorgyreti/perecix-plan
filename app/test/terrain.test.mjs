import {test} from 'node:test';
import assert from 'node:assert/strict';
import {terrainFaces,terrainHeight,validateTerrain} from '../src/model/terrain.ts';
import {applyCommand,decode,encode,sampleBuilding} from '../src/model/building.ts';
import {parseCommand} from '../src/model/commands.ts';
import {Group,Raycaster,Vector3} from 'three';
import {drawTerrain} from '../src/model/terrain-view.ts';
import {externalStairPlans} from '../src/model/building.ts';
import {stairPath,stairTreads} from '../src/model/walk-levels.ts';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProject,ProjectStore} from '../server/project-store.mjs';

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


test('3D path follows grade, rooms and stairwell are cut, foundation top stays fixed',()=>{
  let building={...sampleBuilding(),terrain};
  for(const command of [
    {type:'addLevel',id:'lower',name:'Lower',kind:'basement',elevation:-2000,wallHeight:1800,room:{id:'storage',name:'Storage',x:4500,y:0,width:3000,depth:3000}},
    {type:'addLevelOpening',levelId:'lower',opening:{id:'entry',wallId:'storage:east',kind:'door',offset:600,width:900,sill:0,height:1700}},
    {type:'addExternalStair',stair:{id:'steps',levelId:'lower',doorId:'entry',wallId:'storage:east',offset:600,width:1000,run:2400,direction:'toward-end',estimated:true}}
  ])building=applyCommand(building,command);
  const scene=new Group(),grade=drawTerrain(scene,building,true);
  scene.updateMatrixWorld();
  const hits=(x,y)=>new Raycaster(new Vector3(x,10,y),new Vector3(0,-1,0)).intersectObject(scene);
  assert.equal(grade({x:1000,y:1000}),0);
  assert.equal(hits(1,1).length,0);
  assert.equal(hits(8,1).length,0);
  assert.equal(hits(8,2.5).length,0);
  const path=hits(-2.1,3.8);
  assert.ok(path.length>=2);
  for(const hit of path)assert.ok(Math.abs(hit.point.y*1000-grade({x:-2100,y:3800}))<.01);
  const skirt=scene.children[0].children[2].geometry.attributes.position;
  const heights=Array.from({length:skirt.count},(_,i)=>skirt.getY(i));
  assert.equal(Math.max(...heights),0);
  assert.ok(new Set(heights).size>2);
  const stair=externalStairPlans(building,'ground')[0];
  const route=stairPath(stair,terrain);
  assert.equal(route[1].z,terrainHeight(terrainFaces(terrain),route[1]));
  assert.equal(stairTreads(stair,terrain).at(-1).z,route[1].z);
  assert.equal(route.at(-1).z,-2000);
});


test('stdio terrain writes respect project, revision, rollback and undo',t=>{
  const dir=mkdtempSync(join(tmpdir(),'terrain-')),path=join(dir,'test.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,sampleBuilding());
  const db=new ProjectStore(path,{readOnly:true}),expectedProject=db.read().projectHandle;db.close();
  const set={type:'setTerrain',terrain},remove={type:'removeTerrain'};
  const call=(id,expectedRevision,commands,project=expectedProject)=>({id,jsonrpc:'2.0',method:'tools/call',
    params:{name:commands?'apply_commands':'undo',arguments:{expectedProject:project,expectedRevision,commands}}});
  const messages=[
    {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}},
    {jsonrpc:'2.0',method:'notifications/initialized'},
    call(2,0,[set],'wrong'),call(3,0,[set]),call(4,0,[remove]),
    call(5,1,[remove,remove]),call(6,1,[remove]),call(7,2)
  ];
  const result=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],
    {input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  const responses=result.stdout.trim().split('\n').map(line=>JSON.parse(line));
  const read=id=>JSON.parse(responses.find(r=>r.id===id).result.content[0].text);
  assert.equal(read(2).code,'project-mismatch');assert.equal(read(3).revision,1);
  assert.equal(read(4).code,'revision-conflict');assert.equal(read(5).code,'invalid-model');
  assert.equal(read(6).building.terrain,undefined);assert.equal(read(7).revision,3);
  assert.deepEqual(read(7).building.terrain,terrain);
});
