import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Vector3} from 'three';
import {vehicles} from '../src/model/vehicle-catalog.mjs';
import {vehicleGeometry} from '../src/model/vehicle-plan.ts';
import {vehicleModel} from '../src/model/vehicles.ts';
import {resolve} from '../src/model/object-catalog/catalog.mjs';
import {validateTerrain} from '../src/model/terrain.ts';
import {applyCommand,decode,encode,sampleBuilding} from '../src/model/building.ts';
import {parseCommand} from '../src/model/commands.ts';
import {drawTerrain} from '../src/model/terrain-view.ts';
import {commands,street} from './street-fixture.mjs';

for(const item of vehicles.items)test(item.id+' shares dimensions, paint and orientation between plan and model',()=>{
  assert.equal(item.source.author,'Perecix');
  assert.equal(item.source.license,'MIT');
  for(const angle of [0,90]){
    const o={kind:item.id,...resolve(item.fields,{angle,color:'#513642'})};
    const m=vehicleModel(o),plan=vehicleGeometry(o).plan;
    const b=new Box3().setFromObject(m,true),size=b.getSize(new Vector3());
    assert.ok(Math.abs(b.min.y)<.01);
    assert.ok(Math.abs(size.x-(angle?o.depth:o.width))<.01);
    assert.ok(Math.abs(size.z-(angle?o.width:o.depth))<.01);
    assert.ok(Math.abs(size.y-o.height)<.01);
    assert.equal(plan[0].fill,o.color);
    assert.ok(m.children.some(mesh=>mesh.material.color.getHexString()==='513642'));
    assert.equal(m.children.filter(mesh=>mesh.geometry.type==='TorusGeometry').length,8);
    assert.ok(plan.every(p=>!p.d.includes('NaN')));
  }
});
test('public pavement and parallel parking stay outside the parcel and clear of garage access',()=>{
  const b=commands.reduce((b,c)=>applyCommand(b,parseCommand(c)),sampleBuilding());
  assert.deepEqual(decode(encode(b)).terrain,street);
  const scene=new Group(),grade=drawTerrain(scene,b,true);
  const [pavement,road]=street.publicSpace.surfaces;
  const [car]=street.publicSpace.objects;
  const gate=street.objects[1],garage=b.outbuildings[0].floor;
  assert.equal(gate.x,garage.rooms[0].x+garage.openings[0].offset+garage.openings[0].width/2);
  assert.equal(street.surfaces[0].outline[0].x,gate.x-gate.width/2);
  assert.equal(pavement.outline[2].y-pavement.outline[0].y,900);
  assert.equal(pavement.estimated,true);
  assert.equal(car.angle,90);
  assert.ok(car.y-car.width/2>road.outline[0].y&&car.x+car.depth/2<gate.x-gate.width/2);
  assert.equal(grade(car),-180);
  assert.equal(grade({x:0,y:20000}),undefined);
  assert.equal(scene.children.length,2);
});
test('reject overlap, duplicate IDs, unsafe paint, out-of-bounds vehicles and nested public space',()=>{
  for(const edit of [p=>p.boundary[0].y--,p=>p.objects[0].id='access',p=>p.objects[0].color='url(#paint)',
    p=>p.objects[0].y=12500,p=>p.objects[0].depth=500,p=>p.publicSpace={} ]){
    const t=structuredClone(street);edit(t.publicSpace);assert.throws(()=>validateTerrain(t));
  }
});
