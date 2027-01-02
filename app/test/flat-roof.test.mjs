import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkRoof,roofVertices,roofHeight,clearance,toSite} from '../src/model/site.ts';
import {sampleBuilding} from '../src/model/building.ts';
import {parseSiteCommand,execute,readModel,writeSite} from '../server/site-commands.mjs';

test('flat roof rise and pitch use full span including overhang and match walking height',()=>{
  const base={id:'flat',kind:'flat',x:0,y:0,width:4000,depth:6000,overhang:200,eaveElevation:3200,estimated:true};
  for(const ridgeAxis of ['x','y'])for(const pitch of [{rise:0},{rise:120},{pitchDegrees:1.5}]){
    const roof={...base,ridgeAxis,...pitch};checkRoof(roof);
    const v=roofVertices(roof);
    for(let i=0;i<v.length;i+=3)assert.ok(Math.abs(roofHeight(roof,{x:v[i]*1000,y:v[i+2]*1000})-v[i+1]*1000)<.01);
    assert.equal(clearance([roof],{x:-200,y:-200},0),3200);
    const site=execute(toSite(sampleBuilding()),parseSiteCommand({type:'upsertRoof',buildingId:'main',roof}));
    assert.ok(readModel(writeSite(site)).roofs.some(r=>r.kind==='flat'));
  }
  assert.throws(()=>checkRoof({...base,ridgeAxis:'x',rise:-1}));
});
