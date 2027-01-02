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

import {stairGrade} from '../src/model/staircase.ts';
import {Raycaster,Vector3} from 'three';
for(const kind of ['straight','arc','L','U'])test('continuous ramp '+kind,t=>{
  const {plan,json}=previewStair({...preset(kind),ramp:true,height:300});
  assert.equal(readModel(writeSite(execute(toSite(emptyBuilding()),parseSiteCommand(JSON.parse(json))))).staircases[0].mode,'ramp');
  const g=new Group();drawStairs(g,[plan]);g.updateMatrixWorld();
  for(const [i,step] of plan.treads.entries()){
    if(step.landing)continue;
    const p={x:(step.start.x+step.end.x)/2,y:(step.start.y+step.end.y)/2};
    const z=stairGrade([plan],p);
    assert.ok(z<step.z&&z>(i?plan.treads[i-1].z:0));
    const ray=new Raycaster(new Vector3(p.x/1000,10,p.y/1000),new Vector3(0,-1,0));
    assert.ok(ray.intersectObject(g).some(h=>Math.abs(h.point.y*1000-z)<.1));
  }
});

import {liftSample,previewLift} from '../src/model/lift-lab.ts';
test('lift and platform lab examples share the MCP model',()=>{
  const result=previewLift(liftSample,3100);
  assert.deepEqual(parseSiteCommand(JSON.parse(result.json)).lift,liftSample);
  assert.throws(()=>previewLift(liftSample,1500));
  const preview=previewStair({...preset('arc'),platform:true,folded:false});
  assert.equal(preview.plan.spec.platform.folded,false);
  assert.equal(preview.plan.to.id,'upper');
});
