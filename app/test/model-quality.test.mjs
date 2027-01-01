import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { catalog, resolve } from '../src/model/object-catalog/catalog.mjs';
import { parts } from '../src/model/object-catalog/geometry.mjs';
import { model, dispose } from '../src/model/object-catalog/preview.mjs';
import { planSymbol } from '../src/model/object-catalog/symbol.mjs';
import { objectObstacles, penetrationDepth } from '../src/model/scene-geometry.ts';
const get = (id) => catalog.find((o) => o.id === id);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.002, a + ' vs ' + b);
test('sofa plan, orthographic projection and collision agree in local mm after rotation', () => {
  for (const layout of ['straight', 'L'])
    for (const side of ['left', 'right'])
      for (const seats of [3, 5, 8])
        for (const angle of [0, 90, 137, 270]) {
          const width = 2600,
            depth = 1030,
            p = { width, depth, layout, side, seats };
          const s = parts(get('sofa'), p),
            g = model(s);
          const theta = T.MathUtils.degToRad(angle);
          g.rotation.y = -theta;
          g.position.set(123, 0, -456);
          g.updateMatrixWorld();
          const camera = new T.OrthographicCamera(0, width, 0, -depth, 1, 4000);
          camera.position.set(123, 2500, -456);
          camera.up.set(Math.sin(theta), 0, -Math.cos(theta));
          camera.lookAt(123, 0, -456);
          camera.updateMatrixWorld();
          const projected = new T.Box3();
          for (const mesh of g.children) {
            const v = mesh.geometry.attributes.position;
            for (let i = 0; i < v.count; i++)
              projected.expandByPoint(
                mesh.localToWorld(new T.Vector3().fromBufferAttribute(v, i)).project(camera),
              );
          }
          near(projected.min.x, -1);
          near(projected.max.x, 1);
          near(projected.min.y, -1);
          near(projected.max.y, 1);
          const outline = planSymbol('sofa', p)[0].d;
          const vertices = Array.from(outline.matchAll(/Q([\d.]+) ([\d.]+)/g), (m) => [+m[1], +m[2]]);
          near(Math.max(...vertices.map((v) => v[1])), depth);
          near(Math.max(...vertices.map((v) => v[0])), width);
          const obstacles = objectObstacles(s, { x: 123, y: -456, z: 0 }, angle, 1700);
          for (let i = 0; i < seats; i++) {
            const x = ((i + 0.5) * width) / seats;
            const extended = layout === 'straight' || i === (side === 'left' ? 0 : seats - 1);
            const edge = extended ? depth : 0.55 * depth;
            const crossings = vertices.filter(([a, b], j) => {
              const [u, v] = vertices[(j + 1) % vertices.length];
              return b === v && x > Math.min(a, u) && x < Math.max(a, u);
            });
            near(Math.max(...crossings.map((v) => v[1])), edge);
            for (const delta of [-5, 5]) {
              const point = g.localToWorld(new T.Vector3(x, 1800, edge + delta));
              const hit =
                new T.Raycaster(point, new T.Vector3(0, -1, 0)).intersectObjects(g.children).length > 0;
              assert.equal(hit, delta < 0);
              assert.equal(
                obstacles.some((o) => penetrationDepth({ x: point.x, y: point.z }, 1, o) > 0),
                hit,
              );
            }
          }
          dispose(g);
        }
});
test('sanitary shells have recessed surfaces, exact extents and smooth normals in both modes', () => {
  for (const id of ['bath', 'basin', 'corner-bath', 'bath-vanity', 'sink', 'wc', 'tap'])
    for (const quality of ['fast', 'visual']) {
      const o = get(id),
        p = resolve(o.fields),
        group = model(parts(o, p), { quality });
      const b = new T.Box3().setFromObject(group);
      near(b.min.length(), 0);
      near(b.max.distanceTo(new T.Vector3(p.width, p.height, p.depth)), 0);
      for (const m of group.children) assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
      if (id !== 'tap') {
        const ray = new T.Raycaster(
          new T.Vector3(p.width * 0.44, p.height * 2, p.depth * 0.51),
          new T.Vector3(0, -1, 0),
        );
        const hit = ray.intersectObjects(group.children)[0];
        assert.ok(hit && hit.point.y < p.height * (id === 'bath-vanity' ? 0.82 : 0.5), id);
      }
      dispose(group);
    }
  const obs = objectObstacles(parts(get('corner-bath')), { x: 0, y: 0, z: 0 }, 0, 1600);
  assert.equal(obs.length, 1);
  assert.equal(penetrationDepth({ x: 1100, y: 1100 }, 5, obs[0]), 0);
});
test('radiator ports only render on supported, unambiguous sides', async () => {
  const { radiatorDoorSide } = await import('../src/model/object-catalog/door-side.ts');
  const { wallsOf, emptyBuilding } = await import('../src/model/building.ts');
  const b = {
    ...emptyBuilding(),
    rooms: [{ id: 'room', x: 0, y: 0, width: 5000, depth: 3000, name: 'Room' }],
  };
  const walls = wallsOf(b),
    wall = walls.find((w) => w.a.y === 0 && w.b.y === 0);
  const value = (value) => ({ value, origin: 'provided' });
  const technical = {
    connectionArrangement: value('opposite-sides'),
    supplySide: value('door-side'),
    returnSide: value('right'),
  };
  const obj = {
    item: { type: 'radiator', rotation: 0, parameters: { width: 1000, depth: 120 }, technical },
    position: { x: 2000, y: 300 },
  };
  const doors = [{ kind: 'door', wallId: wall.id, offset: 200, width: 800 }];
  b.openings = doors;
  const side = radiatorDoorSide(b, walls, obj);
  assert.equal(side, 'left');
  const names = (technical, doorSide) => {
    const group = model(parts(get('radiator')), { technical, doorSide });
    const ports = new Set(group.children.map((m) => m.name).filter(Boolean));
    dispose(group);
    return [...ports];
  };
  assert.deepEqual(names(technical, side), ['supply-left', 'return-right']);
  assert.deepEqual(names(technical), ['return-right']);
  assert.deepEqual(names({ ...technical, supplySide: value('right') }), []);
  assert.deepEqual(names({}), []);
  b.openings.push({ ...doors[0], offset: 4000 });
  assert.equal(radiatorDoorSide(b, walls, obj), undefined);
});
test('smooth front glass, compatible sizes and lower fast tessellation', () => {
  for (const id of ['washer', 'dryer', 'radiator', 'fan-coil']) {
    const s = parts(get(id));
    const counts = ['fast', 'visual'].map((quality) => {
      const g = model(s, { quality }),
        p = resolve(get(id).fields);
      const b = new T.Box3().setFromObject(g);
      near(b.min.length(), 0);
      near(b.max.distanceTo(new T.Vector3(p.width, p.height, p.depth)), 0);
      if (['washer', 'dryer'].includes(id)) assert.ok(g.getObjectByName('porthole').material.transparent);
      dispose(g);
      return g.children.reduce((sum, m) => sum + m.geometry.attributes.position.count, 0);
    });
    assert.ok(counts[0] < counts[1]);
  }
});
test('new furnishings adapt in 2D and 3D without changing placement units', () => {
  for (const [id, params] of Object.entries({
    rug: { shape: 'oval' },
    curtain: { open: 70 },
    plant: { leaves: 10 },
    sauna: { side: 'right' },
    pool: { water: 0 },
    fireplace: { hearth: 'glass' },
  })) {
    const o = get(id),
      p = resolve(o.fields, params);
    const symbol = planSymbol(id, p);
    assert.notDeepEqual(symbol, planSymbol(id));
    assert.ok(symbol.every((s) => !/(NaN|undefined|Infinity)/.test(s.d)));
    for (const quality of ['fast', 'visual']) {
      const g = model(parts(o, p), { quality });
      g.scale.multiplyScalar(0.001);
      const b = new T.Box3().setFromObject(g);
      near(b.min.length() * 1000, 0);
      near(b.max.multiplyScalar(1000).distanceTo(new T.Vector3(p.width, p.height, p.depth)), 0);
      dispose(g);
    }
  }
});
test('trim, glass, louvers and logs remain inside the envelope even at extreme aspect ratios', () => {
  for (const id of ['washer', 'dryer', 'fan-coil', 'fireplace']) {
    const o = get(id);
    for (let i = 0; i < 8; i++) {
      const p = resolve(o.fields);
      for (const [j, key] of ['width', 'height', 'depth'].entries())
        p[key] = o.fields[key][(i >> j) & 1 ? 'max' : 'min'];
      const g = model(parts(o, p)),
        b = new T.Box3().setFromObject(g);
      near(b.min.length(), 0);
      near(b.max.distanceTo(new T.Vector3(p.width, p.height, p.depth)), 0);
      dispose(g);
    }
  }
});
