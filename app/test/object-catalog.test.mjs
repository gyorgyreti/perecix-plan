import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { catalog, variants, resolve, externalAssets, search } from '../src/model/object-catalog/catalog.mjs';
import { parts } from '../src/model/object-catalog/geometry.mjs';
import { model, dispose, coplanarDepthRanks } from '../src/model/object-catalog/preview.mjs';
import { match, schema, validateData, validDocument } from '../src/model/object-catalog/technical.mjs';
import { applyObjects } from '../src/model/object-catalog/commands.mjs';
const get = (id) => catalog.find((o) => o.id === id);
test('inventory, sources, filters and stable keys', () => {
  assert.equal(new Set(catalog.map((o) => o.id)).size, 62);
  assert.deepEqual(externalAssets, []);
  for (const o of catalog) {
    assert.equal(o.source.license, 'MIT');
    assert.equal(o.source.author, 'Perecix');
    assert.equal(o.source.kind, 'procedural');
    assert.equal(o.documents.length, 0);
    assert.ok(o.estimated && o.label.includes('|'));
  }
  assert.equal(search('hoszivattyu', 'hvac')[0].id, 'heat-pump');
  assert.equal(search('washing machine')[0].id, 'washer');
  assert.deepEqual(search('sofa', 'kitchen'), []);
});
test('all closed variants have distinct geometry and exact millimetre bounds', () => {
  assert.equal(catalog.flatMap(variants).length, 150);
  for (const o of catalog) {
    const seen = new Set();
    for (const preset of variants(o)) {
      const p = resolve(o.fields, preset.overrides);
      const shapes = parts(o, p);
      const group = model(shapes);
      const hash = createHash('sha256');
      for (const mesh of group.children) {
        hash.update(JSON.stringify([mesh.position, mesh.rotation, mesh.scale]));
        hash.update(mesh.geometry.attributes.position.array);
        if (mesh.geometry.attributes.color) hash.update(mesh.geometry.attributes.color.array);
      }
      const signature = hash.digest('hex');
      assert.ok(!seen.has(signature),o.id);
      seen.add(signature);
      const b = new Box3().setFromObject(group);
      assert.ok(
        b.min.length() < 0.001 && b.max.distanceTo(new Vector3(p.width, p.height, p.depth)) < 0.001,
        o.id + ' ' + JSON.stringify(b),
      );
      dispose(group);
    }
  }
});
test('every supported endpoint generates finite positive solids', () => {
  for (const o of catalog)
    for (const [k, f] of Object.entries(o.fields)) {
      const values = f.options ? Object.keys(f.options) : f.type === 'integer' ? [f.min, f.max] : ['#010203'];
      for (const v of values)
        for (const s of parts(o, { [k]: v })) {
          assert.ok(
            [s.w, s.h, s.d].every((n) => Number.isFinite(n) && n > 0),
            o.id,
          );
        }
    }
});
test('configuration changes structure and movement', () => {
  const gen = (id, p) => parts(get(id), p);
  assert.ok(gen('wardrobe', { width: 1201 }).length > gen('wardrobe', { width: 1200 }).length);
  assert.ok(gen('cabinet', { open: 100 }).some((s) => s.y + s.d > 450));
  assert.notDeepEqual(
    gen('sofa', { layout: 'L', side: 'left' }),
    gen('sofa', { layout: 'L', side: 'right' }),
  );
  assert.ok(gen('radiator', { panels: 3 }).length > gen('radiator', { panels: 1 }).length);
  for (const p of [
    { width: NaN },
    { seats: 1.2 },
    { layout: 'constructor' },
    { color: '#abc' },
    { unknown: 1 },
  ])
    assert.throws(() => gen('sofa', p));
});
const given = (value) => ({ value, origin: 'provided' });
test('unknown values, electrical input, thermal output, energy and period', () => {
  const o = get('heat-pump'),
    f = schema(o);
  assert.deepEqual(validateData(o, {}, {}), {});
  assert.deepEqual(
    [f.ratedInput.unit, f.thermalOutput.unit, f.energy.unit, f.maxCurrent.unit, f.voltage.unit],
    ['W', 'W', 'kWh', 'A', 'V'],
  );
  assert.throws(() => validateData(o, {}, { energy: given(42) }));
  assert.throws(() => validateData(o, {}, { ratedInput: given(8), maxInput: given(3) }));
  assert.throws(() => validateData(o, {}, { maxInput: given('3 kWh') }));
  validateData(
    o,
    {},
    { thermalOutput: given(20), ratedInput: given(10), energy: given(2), period: given('day') },
  );
  validateData(get('coffee'), {}, { maxInput: given(100) });
  assert.throws(() => validateData(get('table'), {}, { maxInput: given(10) }));
});
test('product identity, complete applicability and value evidence', () => {
  const o = structuredClone(get('coffee'));
  const doc = {
    id: 'test',
    title: 'Synthetic',
    kind: 'datasheet',
    version: '1',
    url: 'https://example.invalid/test',
    manufacturer: 'A',
    model: 'B',
    variant: 'C',
    family: o.id,
    scope: { ...resolve(o.fields), width: [260, 290], maxInput: 200 },
  };
  o.documents.push(doc);
  const data = {
    manufacturer: given('A'),
    model: given('B'),
    variant: given('C'),
    maxInput: { value: 200, origin: 'document', documentId: 'test' },
  };
  assert.equal(match(o, {}, data, doc), 'match');
  validateData(o, {}, data);
  assert.equal(match(o, { width: 300 }, data, doc), 'mismatch');
  assert.equal(match(o, {}, data, { ...doc, scope: {} }), 'unknown');
  assert.equal(match(o, {}, data, { ...doc, variant: 'D' }), 'mismatch');
  assert.throws(() => validateData(o, { width: 300 }, data));
  assert.throws(() => validateData(o, {}, { ...data, maxInput: { ...data.maxInput, value: 201 } }));
  assert.ok(!validDocument({ ...doc, url: 'javascript:alert(1)' }));
});
test('MCP command batch is atomic, linked visuals use only the device position', () => {
  const context = { levels: [{ id: 'l' }], services: [{ id: 's', devices: [{ id: 'd', kind: 'pump' }] }] };
  const add = {
    type: 'addObject',
    id: 'a',
    object: { type: 'desk', rotation: 90, position: { levelId: 'l', x: 1, y: 2, z: 3 } },
  };
  const run = (items, ...commands) => applyObjects(items, commands, context);
  const items = run([], add);
  const linked = {
    type: 'replaceObject',
    id: 'a',
    object: { type: 'pump', rotation: 0, link: { systemId: 's', deviceId: 'd' } },
  };
  assert.throws(() => run(items, linked, add));
  assert.equal(items[0].type, 'desk');
  const result = run(items, linked);
  assert.ok(!result[0].position);
  assert.throws(() => run(result, { ...linked, type: 'addObject', id: 'b' }));
  assert.throws(() => run([], { ...add, object: { ...add.object, rotation: 360 } }));
  assert.deepEqual(run(result, { type: 'removeObject', id: 'a' }), []);
});

test('linked device follows level and rotation in plan and space', async () => {
  const { placedPreview } = await import('../src/model/object-catalog/preview.mjs');
  const ctx = {
    levels: [{ id: 'l', elevation: -1000 }],
    services: [
      { id: 's', devices: [{ id: 'd', kind: 'radiator', position: { levelId: 'l', x: 20, y: 30, z: 100 } }] },
    ],
  };
  const [item] = applyObjects(
    [],
    [
      {
        type: 'addObject',
        id: 'r',
        object: { type: 'radiator', link: { systemId: 's', deviceId: 'd' }, rotation: 90 },
      },
    ],
    ctx,
  );
  const preview = placedPreview(item, ctx);
  assert.equal(preview.transform, 'translate(20 30) rotate(90)');
  assert.ok(preview.group.localToWorld(new Vector3(1, 0, 0)).distanceTo(new Vector3(20, -900, 31)) < 0.001);
  dispose(preview.group);
});

test('bathroom family geometry has finite dimensions and a shallow mirror',()=>{for(const id of ['bath-vanity','mirror','corner-bath','shower-niche']){const d=get(id);const p=resolve(d.fields);const group=model(parts(d,p));const b=new Box3().setFromObject(group);assert.ok(b.min.length()<.001);assert.ok(b.max.distanceTo(new Vector3(p.width,p.height,p.depth))<.001,id);dispose(group);}});

test('radiator support and unconfirmed connections are independent',()=>{const d=get('radiator');assert.notDeepEqual(parts(d,{mount:'wall'}),parts(d,{mount:'floor'}));const s=schema(d);assert.ok(s.supplySide.options['door-side']);assert.ok(s.connectionArrangement.options['opposite-sides']);assert.ok(s.returnSide.options.unknown);});

test('coplanar decorative surfaces are ranked while separate pieces stay unbiased',()=>{const a={x:0,y:0,z:0,w:100,d:100,h:100},b={x:10,y:10,z:90,w:80,d:80,h:10},c={x:200,y:0,z:0,w:100,d:100,h:100};assert.deepEqual(coplanarDepthRanks([a,b,c]),[0,1,0]);const d=get('mirror');const shapes=parts(d);assert.deepEqual(coplanarDepthRanks(shapes),shapes.map(()=>0));});

 test('recessed shower leaves the room floor visible and has a rear linear drain',()=>{const p={width:950,depth:700,height:2000};const shapes=parts(get('shower-niche'),p);assert.ok(!shapes.some(s=>s.w===p.width&&s.d===p.depth));assert.ok(shapes.some(s=>s.y===0&&s.w===p.width&&s.d<=45&&s.h<=5));const g=model(shapes);const b=new Box3().setFromObject(g);assert.ok(b.max.distanceTo(new Vector3(p.width,p.height,p.depth))<.001);dispose(g);});

test('shower fixture is independent, parameterized and connectable',()=>{const d=get('shower-fixture');assert.deepEqual(d.services,['cold','hot']);const g=model(parts(d));const b=new Box3().setFromObject(g);assert.ok(b.max.distanceTo(new Vector3(250,1100,350))<.001);dispose(g);});

test('high-wall fan coil is visibly distinct from floor-standing unit',()=>{const d=get('fan-coil'),p={mount:'wall',width:900,depth:220,height:300};assert.notDeepEqual(parts(d,p),parts(d,{...p,mount:'floor'}));const g=model(parts(d,p));assert.ok(new Box3().setFromObject(g).max.distanceTo(new Vector3(900,300,220))<.001);assert.deepEqual(d.services,['electric','heating','drain']);dispose(g);});

test('sofa uses a clean independent plan symbol with mirrored L outline',async()=>{const {planSymbol}=await import('../src/model/object-catalog/symbol.mjs');for(const p of [{layout:'straight'},{layout:'L',side:'left'},{layout:'L',side:'right'},{layout:'U'},{layout:'C'},{layout:'U',seats:3},{layout:'C',seats:8}]){const symbol=planSymbol('sofa',p);assert.ok(symbol.length>=5);assert.ok(symbol.every(s=>!s.d.includes('NaN')&&s.strokeWidth>0));}assert.notDeepEqual(planSymbol('sofa',{layout:'L',side:'left'}),planSymbol('sofa',{layout:'L',side:'right'}));assert.equal(planSymbol('tv',{}),null);});

test('bath symbols show a continuous contour, open basin and drain at actual sizes',async()=>{const {planSymbol}=await import('../src/model/object-catalog/symbol.mjs');const corner=planSymbol('corner-bath',{width:1400,depth:1400});assert.equal(corner.length,3);assert.ok(corner[0].d.includes('A1400 1400'));assert.ok(corner[1].d.includes('C'));assert.ok(corner.every(p=>!p.d.includes('NaN')));assert.notDeepEqual(corner,planSymbol('corner-bath',{width:1200,depth:1500}));assert.equal(planSymbol('bath').length,3);});

test('sanitary plan symbols distinguish wall and tank WC, square and oval basins and taps',async()=>{const {planSymbol}=await import('../src/model/object-catalog/symbol.mjs');for(const id of ['wc','basin','bath-vanity','tap'])assert.ok(planSymbol(id).every(p=>!p.d.includes('NaN')&&p.strokeWidth>0));assert.notDeepEqual(planSymbol('wc',{mount:'wall'}),planSymbol('wc',{mount:'tank'}));assert.notDeepEqual(planSymbol('basin',{shape:'rectangle'}),planSymbol('basin',{shape:'oval'}));assert.ok(planSymbol('basin',{tap:'low'}).length>planSymbol('basin',{tap:'none'}).length);});

test('laundry symbols render a clean footprint and stacked pair collapses only in plan',async()=>{const {planSymbol}=await import('../src/model/object-catalog/symbol.mjs');const {laundryPlanObjects}=await import('../src/model/placed-objects.ts');assert.equal(planSymbol('washer').length,4);assert.equal(planSymbol('dryer').length,4);const obj=(type,z,x=0)=>({item:{id:type,type,rotation:180,parameters:{height:850}},position:{levelId:'ground',x,y:0,z}});const w=obj('washer',0),d=obj('dryer',850);const stack=laundryPlanObjects([w,d]);assert.equal(stack.length,1);assert.equal(stack[0].object.item.id,'dryer');assert.equal(stack[0].stacked,true);assert.equal(laundryPlanObjects([w,obj('dryer',850,500)]).length,2);});

test('shower symbol shows rear linear drain and glazing without obscuring tiled floor',async()=>{const {planSymbol}=await import('../src/model/object-catalog/symbol.mjs');const s=planSymbol('shower-niche',{width:950,depth:700});assert.equal(s[0].fill,'none');assert.ok(s[1].d.includes('h950v45'));assert.ok(s.some(p=>p.fill==='#dbe8e9'));assert.equal(planSymbol('shower-fixture').length,3);});
