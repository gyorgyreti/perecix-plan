import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3,Raycaster} from 'three';
import {exterior} from './exterior-fixture.mjs';
import {coreBoundsOf} from '../src/model/building.ts';
import {drawTerrain} from '../src/model/terrain-view.ts';
import {terrainHeight,terrainFaces} from '../src/model/terrain.ts';
import {toSite} from '../src/model/site.ts';
import {parseSiteCommand,execute,readModel,writeSite} from '../server/site-commands.mjs';

test('closed soil conceals the cellar from beneath, real cut and door stay open',()=>{
  const b=exterior(),scene=new Group(),grade=drawTerrain(scene,b,true);
  scene.updateMatrixWorld();
  const ray=(p,d)=>new Raycaster(new Vector3(...p),new Vector3(...d)).intersectObject(scene);
  assert.equal(ray([8,-10,2],[0,1,0])[0].object.name,'base');
  assert.equal(ray([23,-1,2],[-1,0,0])[0].object.name,'soil');
  assert.ok(ray([10.3,1,1.7],[0,-1,0]).length===0);
  assert.ok(ray([10.3,-1.7,1.7],[-1,0,0]).every(h=>h.distance>1));
  assert.equal(ray([10.3,-1.7,1.7],[1,0,0])[0].object.name,'retaining');
  const heights=[12600,12350,12050,11750,11450,11150,10800,9600].map(y=>grade({x:4000,y}));
  assert.ok(heights.every((z,i)=>!i||z>=heights[i-1]&&z-heights[i-1]<=250));
  assert.equal(grade({x:14350,y:6700}),0);
  assert.ok(Math.abs(grade({x:14350,y:6900}))<250);
});
test('plinth conforms to the exterior face and finish is independent of geometry',()=>{
  const b=exterior(),site=toSite(b),core=coreBoundsOf(b);
  assert.equal(core.width,10000);assert.equal(core.height,10000);
  const finish={pattern:'stone',material:'Fieldstone',width:1200,height:800,color:'#b7ad92',angle:15};
  const cmd={type:'setPlinthFinish',finish};
  assert.throws(()=>parseSiteCommand({...cmd,finish:{...finish,angle:360}}));
  const changed=readModel(writeSite(execute(site,parseSiteCommand(cmd))));
  assert.deepEqual(changed.terrain.plinth,finish);
  assert.deepEqual(coreBoundsOf(changed),core);
  const root=new Group();drawTerrain(root,changed,false);
  const mesh=root.getObjectByName('plinth'),pos=mesh.geometry.attributes.position;
  assert.ok(mesh.material.normalMap&&mesh.material.map);
  assert.equal(mesh.geometry.attributes.uv.count,pos.count);
  const faces=terrainFaces(b.terrain);
  assert.equal(Math.min(...Array.from({length:pos.count},(_,i)=>pos.getX(i))),core.x);
  for(let i=0;i<pos.count;i++)if(pos.getY(i)!==0)
    assert.ok(Math.abs(terrainHeight(faces,{x:pos.getX(i),y:pos.getZ(i)})-pos.getY(i))<.01);
  assert.deepEqual(execute(site,{...cmd,finish:null}).terrain,b.terrain);
});
test('garden catalog shares deterministic symbols and meshes, including slope-following fence and gate families',async()=>{
  const {gardenItems}=await import('../src/model/garden-catalog.mjs');
  const {gardenModel,gardenPlan}=await import('../src/model/garden.ts');
  const {resolve}=await import('../src/model/object-catalog/catalog.mjs');
  const {validateTerrain,fenceStyles}=await import('../src/model/terrain.ts');
  const t=exterior().terrain;
  for(const item of gardenItems)for(const style of item.fields.style?fenceStyles:[undefined]){
    const o={kind:item.id,id:'garden',x:5000,y:5000,estimated:true,...resolve(item.fields,style?{style}:{})};
    validateTerrain({...t,objects:[o]});
    assert.ok(!gardenPlan(o).path.includes('NaN'));
    const mesh=gardenModel(o,x=>x*.08).children.at(-1),pos=mesh.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    if(style){
      const adjusted=Array.from({length:pos.count},(_,i)=>pos.getY(i)-pos.getX(i)*.08);
      assert.ok(Math.abs(Math.min(...adjusted))<.01);
      assert.ok(Math.abs(Math.max(...adjusted)-o.height)<.01);
    }
    for(const patch of [{style:'other'},{color:'red'},{angle:361}]){
      assert.throws(()=>validateTerrain({...t,objects:[{...o,...patch}]}));
    }
  }
});

import {balconyExample} from './exterior-fixture.mjs';
import {balconyPlans,inside} from '../src/model/platform.ts';
import {drawBalconies} from '../src/model/platform-view.ts';
import {circleHits} from '../src/model/scene-geometry.ts';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
function storeFor(t){
  const dir=mkdtempSync(join(tmpdir(),'exterior-')),file=join(dir,'test.sqlite');
  createProject(file,exterior());const store=new ProjectStore(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return store;
}
for(const kind of ['cantilever','supported','roof-terrace'])test(kind+' deck follows level and its rails stop a walker',t=>{
  const store=storeFor(t),before=store.read(),{level,door,command}=balconyExample(kind);
  const {building}=store.apply(0,[level,door,command]);
  const [deck]=balconyPlans(building);
  assert.equal(deck.z,3100);
  const y=deck.outline[0].y;
  assert.ok(inside(deck.outline,{x:4800,y:y+1000}));
  const root=new Group(),barriers=drawBalconies(root,building);
  root.updateMatrixWorld();
  const top=new Raycaster(new Vector3(4.8,6,y/1000+1),new Vector3(0,-1,0)).intersectObject(root)[0];
  assert.ok(Math.abs(top.point.y-3.1)<.001);
  assert.equal(barriers.get('upper').length,3);
  assert.ok(barriers.get('upper').some(o=>circleHits({x:4600,y:y+1900},220,o)));
  assert.equal(barriers.has('ground'),kind==='supported');
  for(const patch of [{doorId:'missing'},{thickness:230},{railEdges:[0]},{outline:[]}])
    assert.throws(()=>store.apply(1,[{...command,balcony:{...command.balcony,...patch}}]));
  assert.throws(()=>store.apply(0,[{type:'removeBalcony',id:'deck'}]));
  assert.deepEqual(store.undo(1).site,before.site);
});
import {flightExample} from './exterior-fixture.mjs';
import {stairPlans,stairGrade,stairClear} from '../src/model/staircase.ts';
import {drawStairs,cutStairs} from '../src/model/stair-view.ts';
import {Shape,ShapeGeometry,Mesh,MeshBasicMaterial,DoubleSide} from 'three';
for(const kind of ['straight','L','U','arc','spiral','entry'])test(kind+' staircase has one walk line, consistent treads and model cuts',t=>{
  const store=storeFor(t),{level}=balconyExample('supported'),command=flightExample(kind);
  const {building}=store.apply(0,[level,command]),[plan]=stairPlans(building);
  assert.equal(plan.path.at(-1).z,plan.to.z);
  assert.ok(stairClear(plan,1700));
  const root=new Group();drawStairs(root,[plan]);root.updateMatrixWorld();
  const first=plan.treads[0],x=(first.start.x+first.end.x)/2000,y=(first.start.y+first.end.y)/2000;
  const ray=new Raycaster(new Vector3(x,10,y),new Vector3(0,-1,0));
  assert.ok(ray.intersectObject(root).some(h=>Math.abs(h.point.y*1000-first.z)<.01));
  if(kind==='entry'){
    assert.equal(stairGrade([plan],{x:4050,y:11150}),-110);
    assert.equal(stairGrade([plan],{x:4050,y:9850}),0);
  }else{
    const shape=new Shape();shape.moveTo(0,0);shape.lineTo(0,-10);shape.lineTo(10,-10);shape.lineTo(10,0);shape.closePath();
    const cut=cutStairs(new ShapeGeometry(shape),[plan],'upper',false);
    const floor=new Mesh(cut,new MeshBasicMaterial({side:DoubleSide}));floor.rotateX(-Math.PI/2);floor.updateMatrixWorld();
    assert.equal(ray.intersectObject(floor).length,0);
    assert.ok(new Raycaster(new Vector3(8,10,9),new Vector3(0,-1,0)).intersectObject(floor).length);
  }
  assert.equal(store.apply(1,[{type:'removeStaircase',id:command.staircase.id}]).site.staircases,undefined);
  assert.deepEqual(store.undo(2).building.staircases,building.staircases);
});
test('bad stair endpoints roll back and winding clearance depends on actual height',t=>{
  const store=storeFor(t),{level}=balconyExample('supported'),cmd=flightExample('spiral');
  for(const patch of [{width:2400},{segments:[]},{to:{levelId:'missing'}},{from:{elevation:3100}},{heading:900}]){
    assert.throws(()=>store.apply(0,[level,{...cmd,staircase:{...cmd.staircase,...patch}}]));
    assert.equal(store.read().revision,0);
  }
  cmd.staircase.segments[0].angle=720;
  const [plan]=stairPlans(store.apply(0,[level,cmd]).building);
  assert.ok(stairClear(plan,1000));assert.ok(!stairClear(plan,1700));
});
test('radial bay plinth joins the wall skin without widening the core',async()=>{
  const {applyCommand}=await import('../src/model/building.ts');
  const building=applyCommand(exterior(),{type:'addBay',bay:{id:'arc',wallId:'hall:west',offset:2800,chord:3200,rise:920,dimensionsEstimated:true}});
  const scene=new Group(),grade=drawTerrain(scene,building,false);
  assert.equal(coreBoundsOf(building).width,10000);
  assert.equal(grade({x:-700,y:4400}),0);
  scene.updateMatrixWorld();
  for(let y=2.6;y<=6.2;y+=.023){
    const hits=new Raycaster(new Vector3(-3,-.25,y),new Vector3(1,0,0)).intersectObject(scene);
    assert.ok(hits.some(h=>h.object.name==='plinth'&&h.distance<3));
  }
});
test('a solid approach extends to the lower edge of the slope',t=>{
  const plan=stairPlans(storeFor(t).apply(0,[flightExample('entry')]).building)[0];
  assert.ok(plan.foundation<plan.from.z);
});
test('attic walking stays within the actual floor and hip cover at both avatar heights',async()=>{
  const {atticAllows}=await import('../src/model/walk-levels.ts');
  const {applyCommand}=await import('../src/model/building.ts');
  const floor=applyCommand(exterior(),{type:'addBay',bay:{id:'arc',wallId:'hall:west',offset:2800,chord:3200,rise:920,dimensionsEstimated:true}});
  const roof={id:'cap',kind:'hip',ridgeLength:2000,ridgeAxis:'x',x:-150,y:-150,width:10000,depth:10000,
    eaveElevation:2900,rise:2500,overhang:0,estimated:true};
  const fits=(x,y,h,roofs=[roof])=>atticAllows(floor,roofs,{x,y},2900,h);
  assert.ok(fits(4850,4850,1700));
  assert.ok(fits(4850,2400,1000));assert.ok(!fits(4850,2400,1700));
  assert.ok(!fits(-500,1100,1000,[]));
  assert.ok(fits(-500,4400,1000,[]));assert.ok(!fits(-500,4400,1000));
});
test('a stair opening does not block unrelated floors above or below',async t=>{
  const {stairsBlock}=await import('../src/model/staircase.ts');
  const {level}=balconyExample('supported');
  const plans=stairPlans(storeFor(t).apply(0,[level,flightExample('straight')]).building);
  const p=plans[0].path[1];
  assert.ok(stairsBlock(plans,'upper',p,3100,1700));
  assert.ok(stairsBlock(plans,'ground',p,0,1700));
  assert.ok(!stairsBlock(plans,'loft',p,6000,1700));
  assert.ok(!stairsBlock(plans,'lower',p,-2600,1700));
});

test('raised entrance landing connects through the full exterior door threshold',async()=>{
  const {wallsOf}=await import('../src/model/building.ts');
  const {entranceStart}=await import('../src/model/walk-levels.ts');
  const b=exterior();
  const landing=b.terrain.surfaces.find(s=>s.id==='step0');
  // Landing starts at the outer wall face, not the room-axis polygon.
  landing.outline[0].y=9850;landing.outline[1].y=9850;
  const root=new Group(),grade=drawTerrain(root,b,false);
  const door=b.openings.find(o=>o.id==='front'),wall=wallsOf(b).find(w=>w.id===door.wallId);
  const start=entranceStart(b,wall,door,grade);
  assert.equal(start.point.z,0);
  assert.ok(start.point.y>9850&&start.point.y<11000);
  for(let y=start.point.y;y>=9500;y-=40)assert.equal(grade({x:start.point.x,y}),0);
  assert.ok(grade({x:2500,y:9800})<0,'closed wall is not an invisible exterior platform');
  root.updateMatrixWorld();
  const threshold=new Raycaster(new Vector3(4,3,9.78),new Vector3(0,-1,0)).intersectObject(root);
  assert.ok(threshold.some(h=>h.object.name==='door-threshold'&&Math.abs(h.point.y)<1e-6));
});

test('terrain triangulation preserves survey vertices and removes needles across a graded lane',()=>{
  const spot=(x,y,z)=>({x,y,z,estimated:true});
  const t={boundary:[spot(0,0,-1000),spot(20000,0,-1000),spot(20000,12000,-1000),spot(0,12000,-1000)],
    points:[spot(2000,1000,-1000),spot(18000,1000,-1000),spot(3000,5000,-800),spot(8000,5000,-400),spot(14000,5000,0),
      spot(3000,7000,-800),spot(8000,7000,-400),spot(14000,7000,0),spot(18000,10000,-1000)],finish:'grass',surfaces:[],objects:[]};
  const faces=terrainFaces(t);
  for(const p of [...t.boundary,...t.points])assert.ok(Math.abs(terrainHeight(faces,p)-p.z)<1e-6);
  for(let x=3500;x<=13500;x+=250){
    const heights=[5100,5500,6000,6500,6900].map(y=>terrainHeight(faces,{x,y}));
    assert.ok(Math.max(...heights)-Math.min(...heights)<2,'lane should remain flat across its width');
  }
});

test('sloping glass rail panels have upright edges and stay between the posts',async()=>{
  const {railing}=await import('../src/model/platform-view.ts');
  const root=new Group();
  railing(root,{x:0,y:0},{x:600,y:800},100,300,1000,true);
  railing(root,{x:600,y:800},{x:1200,y:1600},300,500,1000,true);
  const panels=root.children.filter(o=>o.name==='rail-glass-panel');
  assert.equal(panels.length,2);
  assert.equal(root.children.length,7,'one shared post, two rails and two panes');
  for(const [i,panel] of panels.entries()){
    const pos=panel.geometry.attributes.position;
    assert.equal(pos.count,4);
    assert.equal(pos.getX(0),pos.getX(3));assert.equal(pos.getZ(0),pos.getZ(3));
    assert.equal(pos.getX(1),pos.getX(2));assert.equal(pos.getZ(1),pos.getZ(2));
    assert.ok(pos.getX(0)>i*600&&pos.getX(1)<(i+1)*600);
    assert.ok(panel.material.transparent&&!panel.material.depthWrite);
  }
});

test('excavated stair landing exposes the basement door instead of covering it with plinth',async()=>{
  const {externalStairPlans}=await import('../src/model/building.ts');
  const b=exterior(),root=new Group();
  drawTerrain(root,b,false);root.updateMatrixWorld();
  const stair=externalStairPlans(b,'ground')[0];
  const landing=stair.landing;
  const center=landing.reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0});
  const doorX=Math.min(...landing.map(p=>p.x)),y=center.y/1000;
  const ray=new Raycaster(new Vector3(center.x/1000,-.8,y),new Vector3(-1,0,0));
  assert.ok(ray.intersectObject(root).every(h=>h.object.name!=='plinth'||Math.abs(h.point.x*1000-doorX)>1));
});

import {buildUp} from '../src/model/materials/section-view.ts';
test('upper guard has editable breaks and the estimated slab shares the ceiling cut',t=>{
  const store=storeFor(t),{level}=balconyExample('supported'),command=flightExample('straight');
  command.staircase.openingGuard={rail:'glass',height:1050,omit:[1]};
  const [plan]=stairPlans(store.apply(0,[level,command]).building);
  assert.equal(plan.guards.length,plan.count*2);
  assert.ok(drawStairs(new Group(),[plan]).get('upper').length>=plan.guards.length);
  const shape=new Shape();shape.moveTo(0,0);shape.lineTo(0,-10);shape.lineTo(10,-10);shape.lineTo(10,0);shape.closePath();
  const floor=cutStairs(new ShapeGeometry(shape),[plan],'upper',false);
  const ceiling=cutStairs(new ShapeGeometry(shape),[plan],'ground',true);
  assert.deepEqual(floor.attributes.position.array,ceiling.attributes.position.array);
  const root=new Group();buildUp(root,floor,[],'top',0,undefined,200);
  assert.equal(root.getObjectByName('construction-surface').position.y,-.2);
  assert.equal(store.undo(1).building.staircases,undefined);
});

import {liftPlans,liftCuts,liftCar} from '../src/model/lift.ts';
test('lift crosses a skipped floor, interlocks doors, returns to a stop and undoes',t=>{
  const store=storeFor(t),{level}=balconyExample('supported');
  const top={...level,id:'top',room:{...level.room,id:'high'},elevation:6200};
  const lift={id:'car',x:5100,y:5000,width:1900,depth:2200,wall:150,pit:600,headroom:2600,cabinWidth:1300,cabinDepth:1600,cabinHeight:2250,doorWidth:900,doorHeight:2100,side:'south',stops:['ground','top']};
  const snapshot=store.apply(0,[level,top,{type:'upsertLift',lift}]);
  const plans=liftPlans(snapshot.building),car=liftCar(plans[0]);
  assert.equal(liftCuts(plans,'upper',true).length,1);
  assert.equal(liftCuts(plans,'top',true).length,0);
  assert.equal(car.request('upper',false),false);
  assert.ok(car.request('ground',false));car.advance(1);
  assert.equal(car.state.open,1);
  assert.equal(car.nearby(lift,'ground'),'inside');
  car.request('top',true);car.advance(1);
  assert.equal(car.state.open,0);assert.equal(car.state.z,0);
  car.advance(1);assert.equal(car.state.z,1300);assert.equal(car.barriers('ground').length,1);
  car.advance(6);car.advance(1);assert.equal(car.state.open,1);assert.equal(car.state.z,6200);
  assert.throws(()=>store.apply(1,[{type:'upsertLift',lift:{...lift,cabinWidth:2300}}]));
  assert.equal(store.apply(1,[{type:'removeLift',id:'car'}]).building.lifts,undefined);
  assert.deepEqual(store.undo(2).building.lifts,[lift]);
});

import {walkStep as moveWalker} from '../src/model/scene-geometry.ts';
import {drawLift} from '../src/model/lift-view.ts';
test('lift doors and cabin move together in a cut floor',t=>{
  const store=storeFor(t),{level}=balconyExample('supported');
  const lift={id:'cabin',x:5000,y:5000,width:1900,depth:2200,wall:150,pit:600,headroom:2600,cabinWidth:1300,cabinDepth:1600,cabinHeight:2250,doorWidth:900,doorHeight:2100,side:'north',stops:['ground','upper']};
  const plans=liftPlans(store.apply(0,[level,{type:'upsertLift',lift}]).building);
  const g=new Group(),view=drawLift(g,plans[0]);
  const shape=new Shape();shape.moveTo(0,0);shape.lineTo(0,-10);shape.lineTo(10,-10);shape.lineTo(10,0);shape.closePath();
  const floor=new Mesh(cutStairs(new ShapeGeometry(shape),[],'upper',false,liftCuts(plans,'upper',false)),new MeshBasicMaterial({side:DoubleSide}));
  floor.rotateX(-Math.PI/2);floor.position.y=3.1;g.add(floor);
  const ray=new Raycaster(new Vector3(5,1.5,5),new Vector3(0,-1,0));
  g.updateMatrixWorld();assert.ok(Math.abs(ray.intersectObject(g)[0].point.y)<.001);
  view.request('upper',true);view.update(1);g.updateMatrixWorld();
  assert.ok(Math.abs(ray.intersectObject(g)[0].point.y-1.3)<.001);
  view.update(5);view.update(1);g.updateMatrixWorld();
  ray.ray.origin.y=4.2;
  assert.ok(Math.abs(ray.intersectObject(g)[0].point.y-3.1)<.001);
  assert.equal(view.nearby({x:5000,y:3500},'upper'),'call');
  assert.ok(Math.abs(moveWalker(lift,{x:0,y:-1500},220,view.barriers('upper')).y-3500)<.001);
  assert.ok(moveWalker({x:5000,y:3500},{x:0,y:1500},220,view.barriers('ground')).y<3900);
});

for(const kind of ['straight','arc'])test('folding platform on '+kind+' flight',t=>{
  const store=storeFor(t),{level}=balconyExample('supported'),command=flightExample(kind);
  command.staircase.platform={side:'right',width:800,length:1100,capacityKg:260,park:'bottom',folded:true};
  const plans=stairPlans(store.apply(0,[level,command]).building);
  const scene=new Group();drawStairs(scene,plans);
  assert.equal(scene.getObjectByName('platform:inside').rotation.x,Math.PI/2);
  command.staircase.platform.width=2000;
  assert.throws(()=>store.apply(1,[command]));
});
