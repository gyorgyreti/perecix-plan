import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group} from 'three';
import {presets,preset,previewStair} from '../src/model/stair-lab.ts';
import {drawStairs} from '../src/model/stair-view.ts';
import {emptyBuilding} from '../src/model/building.ts';
import {toSite} from '../src/model/site.ts';
import {execute,parseSiteCommand,writeSite,readModel} from '../server/site-commands.mjs';

for(const name of presets)test('stair lab '+name+' renders and round-trips through site commands',()=>{
  const params=preset(name),{plan,json,viewBox,clear}=previewStair(params);
  const site=execute(toSite(emptyBuilding()),parseSiteCommand(JSON.parse(json)));
  assert.deepEqual(readModel(writeSite(site)).staircases,[plan.spec]);
  assert.ok(clear&&viewBox.split(' ').map(Number).every(Number.isFinite));
  const g=new Group();drawStairs(g,[plan]);
  const box=new Box3().setFromObject(g);
  assert.ok(!box.isEmpty()&&Number.isFinite(box.max.y)&&box.max.y-box.min.y>=params.height/1000);
  const changed=previewStair({...params,left:true,width:params.width+40,height:params.height+60,count:params.count+1});
  assert.equal(changed.plan.count,params.count+1);
  assert.equal(changed.plan.to.z-changed.plan.from.z,params.height+60);
});
test('invalid width, turning radius and count stop export',()=>{
  for(const patch of [{width:0},{radius:100},{count:0}])assert.throws(()=>previewStair({...preset('spiral'),...patch}));
});
