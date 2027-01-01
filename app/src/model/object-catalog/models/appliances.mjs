import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { kit } from './form.mjs';

export function laundry(id, p, quality) {
  const { w, h, d, n, group, put, box, steel, dark, finish, fast } = kit(p, quality);
  const top = p.load === 'top',
    dryer = id === 'dryer';
  const body = top ? 1 : 0.927;
  box(0.036, 0, 0.03, 0.928, 0.06, body - 0.06, 0.24, dark);
  box(0, 0.026, 0, 1, 0.948, body, 0.026);
  box(0, 0.971, 0, 1, top ? 0.017 : 0.029, body + 0.006 * (top ? 0 : 1), 0.29);
  if (top) {
    box(0.055, 0.987, 0.18, 0.89, 0.007, 0.76, 0.35, dark);
    box(0.066, 0.993, 0.19, 0.868, 0.005, 0.738, 0.4, steel);
    box(0.32, 0.997, 0.842, 0.36, 0.003, 0.038, 0.34, dark);
    box(0.08, 0.987, 0.03, 0.84, 0.013, 0.087, 0.24, dark);
    return group;
  }
  const face = (x, y, z, r, depth, mat) =>
    put(new T.CylinderGeometry(r, r, depth, n).rotateX(Math.PI / 2), mat, x, y, z);
  const radius = Math.min(0.363 * w, 0.261 * h);
  box(0.012, 0.814, 0.92, 0.976, 0.14, 0.027, 0.29, finish);
  box(0.063, 0.866, 0.946, 0.244, 0.019, 0.005, 0.44, steel);
  box(0.621, 0.839, 0.946, 0.305, 0.088, 0.007, 0.26, dark);
  face(0.464, 0.884, 0.953, radius * 0.183, 0.045 * d, steel);
  face(0.464, 0.884, 0.978, radius * 0.147, 0.009 * d, dark);
  for (let i = 0; i < 3; i++)
    face(0.687 + 0.043 * i, 0.885, 0.953, radius * 0.017, 0.004 * d, { color: '#77dcd3' });
  const cy = 0.482;
  face(0.5, cy, 0.929, radius, 0.022 * d, dark);
  face(0.5, cy, 0.946, radius * 0.958, 0.02 * d, steel);
  face(0.5, cy, 0.959, radius * 0.862, 0.017 * d, dark);
  function rim(r, t, z, mat) {
    const g = new T.TorusGeometry(radius * r, radius * t, fast ? 8 : 16, n);
    g.scale(1, 1, (d * 0.028) / (radius * t));
    put(g, mat, 0.5, cy, z);
  }
  rim(0.882, 0.095, 0.972, dryer ? finish : steel);
  rim(0.752, 0.049, 0.965, dark);
  const glass = put(
    new T.SphereGeometry(1, n, n / 2).scale(radius * 0.712, radius * 0.712, d * 0.029),
    {
      color: dryer ? '#779093' : '#416074',
      roughness: 0.08,
      transparent: true,
      opacity: 0.83,
      depthWrite: false,
    },
    0.5,
    cy,
    0.97,
  );
  glass.name = 'porthole';
  if (!fast) {
    const arc = new T.TorusGeometry(radius * 0.58, Math.min(radius * 0.017, d * 0.009), 8, 36, 1.12);
    arc.rotateZ(1.69);
    put(arc, { color: '#c7e3ed', opacity: 0.43, transparent: true }, 0.5, cy, 0.989);
  }
  if (dryer) for (let j = 0; j < 5; j++) box(0.085, 0.062 + j * 0.016, 0.924, 0.83, 0.008, 0.012, 0.33, dark);
  else face(0.843, 0.102, 0.928, radius * 0.185, 0.009 * d, steel);
  return group;
}

export function connections(data = {}, doorSide) {
  const arrangement = data.connectionArrangement?.value;
  const read = (entry) => {
    const side = entry?.value === 'door-side' ? doorSide : entry?.value;
    return ['left', 'right'].includes(side) ? side : null;
  };
  const supply = read(data.supplySide),
    back = read(data.returnSide);
  if (
    supply &&
    back &&
    ['same-side', 'opposite-sides'].includes(arrangement) &&
    (supply === back) !== (arrangement === 'same-side')
  )
    return [];
  return [
    ['supply', supply],
    ['return', back],
  ].filter(([, side]) => side);
}

export function radiator(p, quality, technical, doorSide) {
  const { w, h, d, n, group, put, box, steel, dark, finish, fast } = kit(p, quality);
  const foot = p.mount === 'floor' ? 0.14 : 0;
  const ports = connections(technical, doorSide);
  const margin = Math.min(48 / w, 0.09);
  const left = ports.some(([, s]) => s === 'left') ? margin : 0;
  const right = ports.some(([, s]) => s === 'right') ? 1 - margin : 1;
  const span = right - left;
  if (foot) for (const x of [0.16, 0.77]) box(x, 0, 0.12, 0.07, foot + 0.03, 0.76, 0.16, steel);
  for (let j = 0; j < p.panels; j++) {
    const z = j / p.panels;
    box(left, foot, z, span, 0.975 - foot, 0.43 / p.panels, 0.15);
  }
  box(left + 0.007 * span, foot + 0.01, 0.06, span * 0.986, 0.962 - foot, 0.89, 0.015, { color: '#677677' });
  for (const x of [left, right - span * 0.019]) box(x, foot, 0.002, 0.019 * span, 0.988 - foot, 0.982, 0.22);
  box(left + 0.007 * span, foot, 0.935, 0.986 * span, 0.985 - foot, 0.065, 0.37, finish);
  const pitch = (span * 0.94) / p.fins;
  for (let j = 0; j < p.fins; j++) {
    box(
      left + span * 0.03 + pitch * (j + 0.45),
      foot + 0.035,
      0.998,
      0.084 * pitch,
      0.916 - foot,
      0.002,
      0.48,
      { color: new T.Color(p.color).multiplyScalar(0.76) },
    );
  }
  // Continuous folded grille with dark gaps above the panel.
  box(left, 0.976, 0, span, 0.023, 0.99, 0.25);
  const count = Math.max(8, Math.min(96, Math.round((w * span) / 19)));
  const slots = Array.from({ length: count }, (_, j) =>
    new T.BoxGeometry((w * span * 0.48) / count, h * 0.002, d * 0.69).translate(
      w * (left + span * (0.02 + (0.96 * j) / count)),
      h * 0.999,
      d * 0.494,
    ),
  );
  put(mergeGeometries(slots), dark);
  slots.forEach((g) => g.dispose());
  for (const [role, side] of ports) {
    const supply = role === 'supply',
      y = supply ? 0.855 : foot + 0.106;
    const x = side === 'left' ? 0 : 1,
      sign = x === 0 ? 1 : -1;
    const r = Math.min(14, h * 0.04, d * 0.125);
    function pipe(start, end, radius, mat, segments) {
      const geo = new T.CylinderGeometry(radius, radius, (end - start) * margin * w, segments).rotateZ(
        Math.PI / 2,
      );
      const mesh = put(geo, mat, x + (sign * margin * (start + end)) / 2, y, 0.51);
      mesh.name = role + '-' + side;
    }
    pipe(0.003, 1.08, r, steel, n);
    pipe(0.64, 0.94, r * 1.35, steel, 6);
    pipe(0.31, 0.44, r * 1.05, { color: supply ? '#ba6453' : '#568cbc' }, n);
    pipe(0, 0.003, r * 0.76, dark, n);
  }
  return group;
}

export function fanCoil(p, quality) {
  const { group, box, steel, dark, finish } = kit(p, quality);
  const wall = p.mount === 'wall',
    base = wall ? 0 : 0.09;
  if (!wall) for (const x of [0.073, 0.843]) box(x, 0, 0.07, 0.084, 0.17, 0.84, 0.11, steel);
  box(0, base, 0, 1, 1 - base, 0.89, 0.164);
  box(0.012, wall ? 0.275 : 0.122, 0.634, 0.976, wall ? 0.718 : 0.592, 0.366, 0.31, finish);
  const y = wall ? 0.044 : 0.722;
  box(0.036, y, 0.842, 0.928, 0.208, 0.073, 0.27, dark);
  for (let j = 0; j < p.fans; j++) {
    const x = 0.044 + (j * 0.912) / p.fans;
    for (let i = 0; i < 3; i++) {
      const louver = box(
        x,
        y + 0.027 + i * 0.061,
        0.905,
        0.896 / p.fans,
        0.016,
        0.076,
        0.46,
        i === 0 ? finish : steel,
      );
      louver.rotateX(Math.min(0.21, (1.9 * p.depth) / p.height));
    }
  }
  box(0.757, wall ? 0.492 : 0.529, 0.981, 0.111, 0.044, 0.018, 0.36, dark);
  box(0.773, wall ? 0.511 : 0.548, 0.998, 0.025, 0.006, 0.002, 0.36, { color: '#91d4cb' });
  for (let i = 0; i < 5; i++) box(0.124, 0.995, 0.185 + i * 0.096, 0.752, 0.005, 0.033, 0.24, dark);
  return group;
}
