import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openingPreview,openingExamples} from '../src/model/opening-preview.ts';
import {inspectFloor} from '../src/model/clearance.ts';

const floor=openingPreview(openingExamples().at(-1),100).building;
function solid(id,x,y,z=0,type='box'){
  return {item:{id,type,rotation:90},position:{x,y,z},parts:[{x:0,y:0,z:0,w:200,d:200,h:400,opacity:1}]};
}
test('parked door, wall, approach and measured width warnings',()=>{
  const flags=inspectFloor(floor,[solid('a',1200,60),solid('b',650,300),solid('c',1650,-50)],900).findings;
  for(const kind of ['travel','wall','approach','width'])assert.ok(flags.some(f=>f.kind===kind),kind);
  assert.equal(flags.find(f=>f.kind==='width').mm,800);
});
test('stacking, touching and intentional nesting are not object clashes',()=>{
  const count=(b,type)=>inspectFloor(floor,[solid('a',1200,1200,0,type),b]).findings.filter(f=>f.kind==='object').length;
  assert.equal(count(solid('b',1200,1200)),1);
  assert.equal(count(solid('b',1200,1200,400)),0);
  assert.equal(count(solid('b',1400,1200)),0);
  assert.equal(count(solid('b',1200,1200,0,'chair'),'table'),0);
});
test('direct room route reports a narrow sample beyond the approach zone',()=>{
  const flags=inspectFloor(floor,[solid('b',1380,1250)],800).findings;
  assert.ok(flags.some(f=>f.kind==='route'&&f.ids.includes('b')&&f.mm<800));
});
