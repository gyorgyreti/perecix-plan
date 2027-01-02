import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {Group,Shape,ShapeGeometry,Mesh,Raycaster,Vector3,MeshBasicMaterial,DoubleSide} from 'three';
import {emptyBuilding,encode,decode} from '../src/model/building.ts';
import {indoorPlans,poolCuts} from '../src/model/indoor-pool.ts';
import {poolTransfer,poolBarrier,swimPoint} from '../src/model/pool.ts';
import {drawBasin} from '../src/model/terrain-view.ts';
import {cutStairs} from '../src/model/stair-view.ts';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {projectImage} from '../server/project-image.mjs';

const floor=()=>({...emptyBuilding(),rooms:[{id:'hall',name:'Hall',x:0,y:0,width:9000,depth:8000}]});
const building={...floor(),levels:[{id:'spa',kind:'storey',name:'Spa',elevation:3000,floor:floor()}]};
const pool={id:'swim',levelId:'spa',roomId:'hall',x:4500,y:3600,width:4800,length:3600,depth:1500,freeboard:120};
const model={...building,indoorPools:[pool]};
test('slab, ceiling and basin share a footprint, water and ladder use level elevation',()=>{
  const plans=indoorPlans(decode(encode(model))),[p]=plans;
  assert.equal(p.bottom,1420);
  assert.equal(p.below,'ground');
  assert.equal(poolCuts(plans,'spa',true).length,0);
  const root=new Group();
  for(const [id,ceiling,height] of [['ground',true,2.7],['spa',false,3]]){
    const shape=new Shape();shape.moveTo(0,0);shape.lineTo(9,0);shape.lineTo(9,-8);shape.lineTo(0,-8);shape.closePath();
    const geo=cutStairs(new ShapeGeometry(shape),[],id,ceiling,poolCuts(plans,id,ceiling));
    const mesh=new Mesh(geo,new MeshBasicMaterial({side:DoubleSide}));
    mesh.rotateX(-Math.PI/2);mesh.position.y=height;mesh.name=id;root.add(mesh);
  }
  const basin=new Group();basin.scale.setScalar(.001);root.add(basin);
  drawBasin(basin,p.pool,true);root.updateMatrixWorld();
  const ray=x=>new Raycaster(new Vector3(x,5,3.6),new Vector3(0,-1,0)).intersectObject(root);
  assert.deepEqual(ray(1).map(h=>h.object.name),['spa','ground']);
  const hits=ray(4.5);
  assert.equal(hits[0].object.name,'pool-water');
  assert.ok(Math.abs(hits[0].point.y-2.88)<.001);
  assert.ok(hits.some(h=>h.object.name==='pool-base'));
  assert.ok(!hits.some(h=>['spa','ground'].includes(h.object.name)));
  const transfer=(q,wet)=>poolTransfer(p.pool,q,wet,()=>3000,[poolBarrier(p.pool)],true);
  const dry={x:4500,y:5820,z:3000},wet=transfer(dry,false);
  assert.equal(wet.z,2880);
  assert.equal(transfer({x:1800,y:3600},false),undefined);
  assert.equal(transfer(swimPoint(p.pool,{x:4500,y:0}),true),undefined);
  assert.deepEqual(transfer(wet,true),dry);
  for(const view of ['2d','3d'])assert.notDeepEqual(projectImage(model,{levelId:'spa',view,azimuth:45,elevation:40}),
    projectImage(building,{levelId:'spa',view,azimuth:45,elevation:40}));
});
test('indoor pool rejects lost hosts, occupied space, blocked ladders and invalid dimensions',()=>{
  for(const patch of [{roomId:'gone'},{levelId:'gone'},{x:2300},{y:5800},{depth:2920},{freeboard:500},{rim:100}]){
    assert.throws(()=>encode({...model,indoorPools:[{...pool,...patch}]}));
  }
  assert.throws(()=>encode({...model,indoorPools:[pool,{...pool,id:'other'}]}));
  assert.throws(()=>encode({...model,levels:[]}));
  assert.throws(()=>encode({...model,rooms:[{...floor().rooms[0],width:4000}]}));
  assert.equal(indoorPlans({...floor(),indoorPools:[{...pool,levelId:'ground'}]})[0].pool.rim,0);
});
test('stdio indoor pool writes, conflict, failed obstruction, removal and undo',t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-basin-')),path=join(dir,'fixture.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,building);
  const store=new ProjectStore(path),expectedProject=store.projectHandle;store.close();
  const call=(expectedRevision,commands)=>({method:'tools/call',params:{name:commands?'apply_commands':'undo',
    arguments:{expectedProject,expectedRevision,commands}}});
  const add={type:'upsertIndoorPool',pool},remove={type:'removeIndoorPool',id:pool.id};
  const desk=levelId=>({type:'addObject',id:'desk',object:{type:'desk',position:{levelId,x:4200,y:5500,z:0},rotation:0}});
  const requests=[{method:'initialize',params:{}},{method:'notifications/initialized'},call(0,[add]),call(0,[remove]),
    call(1,[desk('spa')]),call(1,[remove,{...add,pool:{...pool,depth:3000}}]),call(1,[remove]),call(2),call(3)];
  const proc=spawnSync(process.execPath,['--experimental-strip-types','server/mcp.mjs',path],{
    input:requests.map((r,id)=>JSON.stringify({jsonrpc:'2.0',id:id===1?undefined:id,...r})).join('\n')+'\n',encoding:'utf8',timeout:15000});
  assert.equal(proc.status,0,proc.stderr);
  const responses=proc.stdout.trim().split('\n').map(l=>JSON.parse(l));
  const result=id=>JSON.parse(responses.find(r=>r.id===id).result.content[0].text);
  assert.deepEqual(result(2).site.indoorPools,[pool]);
  assert.equal(result(3).code,'revision-conflict');
  assert.equal(result(4).message,'invalid-indoor-pool');
  assert.equal(result(5).code,'invalid-model');
  assert.equal(result(6).revision,2);
  assert.equal(result(6).site.indoorPools,undefined);
  assert.deepEqual(result(7).building.indoorPools,[pool]);
  assert.equal(result(8).building.indoorPools,undefined);
});
