import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {legacyFixture,room} from './site-fixture.mjs';
import {finish} from './material-sample.mjs';
import {street} from './street-fixture.mjs';
import {emptyBuilding,applyCommand} from '../src/model/building.ts';
import {placedObjects} from '../src/model/placed-objects.ts';
function project(t,model){
  const dir=mkdtempSync(join(tmpdir(),'plan-integration-')),path=join(dir,'fixture.sqlite');
  createProject(path,model);
  const store=new ProjectStore(path);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return store;
}
test('level finishes, sloping site, chimney and roof persist together and undo',t=>{
  const store=project(t,legacyFixture()),before=store.read();
  const terrain=structuredClone(street);
  terrain.boundary[0].z=-440;
  const {site}=store.apply(0,[{type:'setTerrain',terrain},
    {type:'setFloorFinish',levelId:'shed-loft',roomId:'shed-loft-room',finish:finish('stone')},
    {type:'setChimneyFinish',id:'stack',finish:finish('brick')},
    {type:'setFloorFinish',levelId:'upper',roomId:'upper-room',finish:finish('parquet')}]);
  assert.deepEqual(site.terrain,terrain);
  assert.equal(site.buildings[1].levels[1].floor.materials[0].finish.pattern,'stone');
  assert.equal(site.chimneys[0].finish.pattern,'brick');
  assert.deepEqual(site.buildings[0].roofs,before.site.buildings[0].roofs);
  assert.deepEqual(store.undo(1).site,before.site);
});
for(const [name,n,count] of [['panel',8,65],['villa',17,155]]){
  test(name+' synthetic furnishing persists across revisions',t=>{
    const model=Array.from({length:n},(_,i)=>room('room'+i,i*4000,4000))
      .reduce((b,room)=>applyCommand(b,{type:'addRoom',room}),emptyBuilding());
    const store=project(t,model);
    const commands=Array.from({length:count},(_,i)=>({type:'addObject',id:'chair'+i,object:{
      type:'desk',rotation:0,position:{levelId:'ground',x:4000*(i%n)+200,y:300+300*Math.floor(i/n),z:0}}}));
    for(let i=0;i<count;i+=50)store.apply(i/50,commands.slice(i,i+50));
    assert.equal(placedObjects(store.read().building,'ground').length,count);
    assert.equal(store.history().length,1+Math.ceil(count/50));
  });
}
