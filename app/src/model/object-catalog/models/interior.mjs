import * as T from 'three';
import { kit, loop, inset } from './form.mjs';

function sheet(k, rows, cols, point, material) {
  const vertices = [],
    indices = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const [x, y, z] = point(i / cols, j / rows);
      vertices.push(x * k.w, y * k.h, z * k.d);
      if (i && j) {
        const a = j * (cols + 1) + i;
        indices.push(a - cols - 2, a - cols - 1, a, a - cols - 2, a, a - 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  k.put(g, { ...material, side: T.DoubleSide });
}

function textile(k, p) {
  const { w, d, finish, steel, fast } = k;
  if (p.panels) {
    const rod = new T.CylinderGeometry(1, 1, w, k.n).rotateZ(Math.PI / 2).scale(1, k.h * 0.012, d * 0.094);
    k.put(rod, steel, 0.5, 0.988, 0.5);
    for (let panel = 0; panel < p.panels; panel++) {
      const gap = p.open / 100;
      sheet(
        k,
        fast ? 5 : 18,
        p.folds * (fast ? 8 : 20),
        (u, v) => {
          const a = 2 * Math.PI * p.folds * u;
          return [
            (panel + (panel / p.panels < 0.5 ? 0 : gap) + u * (1 - gap)) / p.panels,
            0.988 * v + 0.003 * (1 - v) * (1 + Math.cos(a)),
            0.5 + 0.5 * Math.sin(a + 0.32 * (1 - v) * Math.sin(7 * u)) * (1 - 0.38 * v),
          ];
        },
        { ...finish, roughness: 0.89 },
      );
    }
    return;
  }
  const outer = loop(k.n, 0.5, 0.5, 0.5, 0.5, p.shape === 'oval' ? 1 : 0.052);
  const edge = (s, h, color = 1) => [inset(outer, s), h, color];
  const rings = [edge(0.001, 0), edge(0.994, 0), edge(1, 0.27), edge(1, 0.79), edge(0.994, 1)];
  for (let j = 0; j < p.borders; j++) {
    const t = 0.96 - 0.051 * j;
    rings.push(edge(t, 1), edge(t - 0.003, 1, 0.43), edge(t - 0.023, 1, 0.43), edge(t - 0.026, 1));
  }
  rings.push(edge(0.001, 1));
  k.loft(rings, { ...finish, roughness: 1 });
}

function foliage(k, p) {
  const { n, loft, cylinder, fast } = k;
  const rim = (r, y) => [loop(n, 0.5, 0.5, r, r), y];
  loft([
    rim(0.001, 0),
    rim(p.pot === 'cone' ? 0.152 : 0.22, 0),
    rim(0.22, 0.269),
    rim(0.23, 0.275),
    rim(0.23, 0.31),
    rim(0.208, 0.31),
    rim(0.204, 0.285),
  ]);
  cylinder(0.5, 0.282, 0.5, 0.205, 0.01, 0.205, { color: '#443427' });
  for (let i = 0; i < p.leaves; i++) {
    const phase = i * 2.39996,
      u = i / p.leaves;
    const reach = 0.493 - 0.29 * u;
    const a = Math.cos(phase),
      b = Math.sin(phase);
    const start = 0.292 + u * 0.36;
    const end = 0.41 + u * 0.61;
    const center = (t) => [
      0.5 + a * reach * t,
      start + (end - start) * t + 0.19 * Math.sin(Math.PI * t),
      0.5 + b * reach * t,
    ];
    sheet(
      k,
      fast ? 8 : 20,
      fast ? 4 : 8,
      (s, t) => {
        const [x, y, z] = center(t),
          cross = 2 * s - 1;
        const width = (0.098 - 0.04 * u) * Math.sin(Math.PI * t) ** 0.76 + 0.003;
        return [
          x - b * cross * width,
          y + width * (0.36 * Math.abs(cross) - 0.7 * cross ** 2),
          z + a * cross * width,
        ];
      },
      { color: new T.Color('#347156').lerp(new T.Color('#9cbb65'), u * 0.83), roughness: 0.53 },
    );
  }
  cylinder(0.5, 0.29, 0.5, 0.014, 0.37, 0.014, { color: '#476642' });
}

function pool(k, p) {
  const outer = loop(k.n, 0.5, 0.5, 0.5, 0.5, p.shape === 'oval' ? 1 : 0.16);
  const edge = (s, h, tint = 1) => [inset(outer, s), h, tint];
  k.loft([
    edge(0.001, 0),
    edge(0.98, 0),
    edge(0.98, 0.94),
    edge(1, 0.94),
    edge(1, 0.99),
    edge(0.995, 1),
    edge(0.91, 1),
    edge(0.9, 0.985),
    edge(0.9, 0.12, 0.67),
    edge(0.88, 0.09, 0.72),
    edge(0.001, 0.09, 0.77),
  ]);
  if (p.water) {
    const h = 0.09 + 0.009 * p.water;
    k.loft([edge(0.9, h), edge(0.001, h)], {
      color: '#29b7c3',
      roughness: 0.14,
      opacity: 0.72,
      transparent: true,
      depthWrite: false,
    });
  }
}

function fireplace(k, p) {
  const { box, dark, steel, put, w, h, d } = k;
  box(0, 0, 0, 1, 0.11, 1, 0.08);
  box(0.034, 0.1, 0.02, 0.932, 0.87, 0.19, 0.035);
  for (const x of [0.046, 0.77]) box(x, 0.11, 0.08, 0.184, 0.77, 0.774, 0.025);
  box(0.046, 0.754, 0.08, 0.908, 0.172, 0.775, 0.046);
  box(0, 0.923, 0, 1, 0.077, 0.96, 0.095);
  box(0.219, 0.11, 0.2, 0.562, 0.64, 0.03, 0.075, dark);
  box(0.218, 0.11, 0.225, 0.566, 0.03, 0.62, 0.08, dark);
  for (let i = 0; i < p.logs; i++) {
    const r = Math.min(w * 0.046, h * 0.048, d * 0.076);
    const geo = new T.CylinderGeometry(0.92 * r, r, 0.374 * w, k.n).rotateZ(Math.PI / 2);
    const m = put(
      geo,
      { color: i % 2 ? '#855130' : '#593826' },
      0.5,
      0.14 + ((1 + 1.79 * Math.floor(i / 2)) * r) / h,
      0.34 + 0.21 * (i % 2) + 0.04 * Math.floor(i / 2),
    );
    m.rotation.y = (i % 2 ? 1 : -1) * Math.min(0.07, (0.55 * d) / w);
  }
  if (p.hearth === 'glass') {
    box(0.22, 0.122, 0.835, 0.56, 0.63, 0.009, 0.24, {
      color: '#53717a',
      opacity: 0.36,
      transparent: true,
      depthWrite: false,
    });
    box(0.718, 0.31, 0.842, 0.018, 0.22, 0.038, 0.49, steel);
  }
}

function sauna(k, p) {
  const { box, steel, dark, finish } = k;
  const wood = { color: '#d6a168', roughness: 0.72 };
  box(0, 0, 0, 1, 0.052, 1, 0.023, wood);
  box(0, 0.94, 0, 1, 0.06, 1, 0.06, wood);
  for (let i = 0; i < 17; i++) {
    const mat = { color: new T.Color(wood.color).multiplyScalar(0.87 + (0.16 * (i % 3)) / 2) };
    box(0, 0.05, 0.054 * i, 0.038, 0.89, 0.053, 0.08, mat);
    box(0.962, 0.05, 0.054 * i, 0.038, 0.89, 0.053, 0.08, mat);
    box(i / 17, 0.05, 0, 0.058, 0.89, 0.038, 0.08, mat);
  }
  for (let level = 0; level < p.tiers; level++) {
    const y = 0.18 + 0.146 * level,
      z = 0.04 + 0.205 * (p.tiers - level - 1);
    for (let j = 0; j < 4; j++) box(0.031, y, z + j * 0.051, 0.936, 0.034, 0.048, 0.12, wood);
    for (const x of [0.101, 0.87]) box(x, 0.05, z + 0.126, 0.033, y - 0.05, 0.042, 0.08, wood);
  }
  for (const x of [0, 0.952]) box(x, 0.052, 0.918, 0.048, 0.89, 0.055, 0.08, wood);
  const left = p.side === 'left';
  box(left ? 0.459 : 0.5, 0.052, 0.918, 0.041, 0.89, 0.055, 0.08, wood);
  for (const x of [0.047, 0.504])
    box(x, 0.052, 0.938, 0.448, 0.89, 0.014, 0.08, {
      ...finish,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
  box(left ? 0.393 : 0.578, 0.39, 0.949, 0.03, 0.26, 0.051, 0.23, wood);
  const x = left ? 0.762 : 0.114;
  box(x, 0.08, 0.691, 0.136, 0.312, 0.18, 0.12, dark);
  for (let i = 0; i < 6; i++) box(x - 0.003, 0.107 + i * 0.044, 0.867, 0.142, 0.017, 0.007, 0.28, steel);
}

export function interior(id, p, quality) {
  const k = kit(p, quality);
  const generate = { rug: textile, curtain: textile, plant: foliage, pool, fireplace, sauna }[id];
  generate(k, p);
  if (id === 'plant' || id === 'curtain') {
    // Fit the natural extrema of the sampled fabric and leaves to the requested envelope.
    const bounds = new T.Box3().setFromObject(k.group),
      size = bounds.getSize(new T.Vector3());
    for (const child of k.group.children) child.position.sub(bounds.min);
    k.group.scale.set(k.w / size.x, k.h / size.y, k.d / size.z);
  }
  return k.group;
}
