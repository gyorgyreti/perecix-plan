import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../server/opening-catalog.mjs';
import {sampleBuilding,applyCommand,encode,decode,openingFrame,openingLeaves,wallsOf} from '../src/model/building.ts';
import {parseCommand} from '../src/model/commands.ts';
import {divisions} from '../src/model/catalog.ts';

const model=sampleBuilding();
const update=operation=>applyCommand(model,parseCommand({type:'updateOpening',id:'window-1',patch:{operation}}));
const single=catalog.templates.find(t=>t.kind==='window'&&t.operation.type==='side-hung').operation;
test('all catalog templates can be inserted and round trip',()=>{
  for(const template of catalog.templates){
    const opening={...template,id:'unit',wallId:'room-1:north',offset:0,width:1400,height:2100,sill:0};
    if(template.operation?.type==='wood-slider'){assert.throws(()=>applyCommand(model,parseCommand({type:'addOpening',opening})));continue;}
    const next=applyCommand(model,parseCommand({type:'addOpening',opening}));
    assert.deepEqual(decode(encode(next)),next);
  }
});
test('profiles reject unknown properties, invalid cuts and unsafe values',()=>{
  for(const patch of [{extra:1},{color:'red'},{frameDepth:201},{frameWidth:12.5},{handleHeight:1150},{direction:'up'},{view:'outside'},{sashWidth:'50'}])
    assert.throws(()=>update({...single,...patch}));
  const fixed=catalog.templates.find(t=>t.operation?.type==='fixed').operation;
  assert.throws(()=>update({...fixed,rows:8,frameWidth:120}));
  assert.throws(()=>update({...fixed,columns:0}));
  assert.deepEqual(divisions(1500,3,60),[510,990]);
});
test('hinge uses clear width and inside view, regardless of swing',()=>{
  for(const hingeSide of ['left','right'])for(const direction of ['inward','outward']){
    const b=update({...single,hingeSide,direction});
    const o=b.openings.find(o=>o.id==='window-1'),w=wallsOf(b).find(w=>w.id===o.wallId);
    o.framePosition='exterior-face';
    assert.equal(openingFrame(b,w,o).a.y,-60);
    const [leaf]=openingLeaves(b,w,o);
    assert.equal(leaf.hinge.x,hingeSide==='left'?1550:2950);
    assert.equal(leaf.tip.y,direction==='inward'?1340:-1460);
  }
});

import {openingPreview,openingExamples,autoColumns} from '../src/model/opening-preview.ts';
test('isolated examples, automatic equal divisions and limits',()=>{
  for(const sample of openingExamples())assert.equal(openingPreview(sample).building.openings.length,1);
  const fixed=openingExamples()[3];
  fixed.operation.material='aluminium';
  assert.equal(openingPreview(fixed,300,600).opening.operation.columns,3);
  assert.equal(fixed.operation.columns,1);
  assert.equal(autoColumns(1350,50,600),2);
  assert.equal(autoColumns(1351,50,600),3);
  assert.throws(()=>autoColumns(8000,50,600));
  assert.throws(()=>openingPreview({...fixed,operation:{...fixed.operation,material:'other'}}));
});
test('document links never certify a generic or modified object',()=>{
  const doc={productId:'example',variantId:'a',productVersion:'1',version:'2',kind:'data-sheet',title:'Example',
    officialUrl:'https://example.org/example.pdf',range:{minWidth:900,maxWidth:1400,minHeight:1000,maxHeight:1500}};
  const input={...openingExamples()[3],documents:[doc]};
  const result=openingPreview(input);
  assert.deepEqual(decode(encode(result.building)),result.building);
  assert.equal(result.documents[0].status,'unverified');
  assert.equal(openingPreview({...input,width:1401}).documents[0].status,'mismatch');
  for(const patch of [{officialUrl:'file:///example'},{officialUrl:'https://a:b@example.org'},{range:{...doc.range,maxWidth:1}},
    {sha256:'bad'},{verified:true},{kind:'other'},{variantId:''}])
    assert.throws(()=>openingPreview({...input,documents:[{...doc,...patch}]}));
});

import {sliderPose} from '../src/model/catalog.ts';
import {leafObstacle,circleHits} from '../src/model/scene-geometry.ts';
test('solid wood panel clears a full shared cut and tracks both faces during travel',()=>{
  for(const slideSide of ['left','right'])for(const mountSide of ['positive','negative']){
    const sample=openingExamples().at(-1);
    Object.assign(sample.operation,{slideSide,mountSide});
    const {building,opening:o}=openingPreview(sample,100),w=wallsOf(building).find(w=>w.id===o.wallId);
    assert.deepEqual([o.width,o.height],[800,2100]);
    if(slideSide==='right')assert.equal(o.offset,100);
    assert.deepEqual(decode(encode(building)),building);
    for(const t of [0,.5,1]){
      const p=sliderPose(w,o,t),barrier=leafObstacle(p.a,p.b,40);
      assert.equal(Math.sign(p.y),mountSide==='positive'?1:-1);
      assert.equal(circleHits({x:o.offset+(slideSide==='right'?600:200),y:p.y},50,barrier),t<1);
    }
    assert.throws(()=>applyCommand(building,{type:'updateOpening',id:o.id,patch:{operation:{...o.operation,slideSide:slideSide==='left'?'right':'left'}}}));
  }
});
