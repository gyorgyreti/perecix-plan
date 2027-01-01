import { kit, loop, inset } from './form.mjs';
import * as T from 'three';

function faucet(k, x, z, y, w, d, h, controls = 1, side = 'left', finish = k.steel) {
  const { box, cylinder, steel, dark } = k;
  cylinder(x, y, z, w * 0.18, h * 0.07, d * 0.15, steel);
  cylinder(x, y + h * 0.06, z, w * 0.135, h * 0.62, d * 0.11, finish);
  cylinder(x, y + h * 0.66, z, w * 0.132, h * 0.025, d * 0.109, dark);
  cylinder(x, y + h * 0.685, z, w * 0.135, h * 0.23, d * 0.11, finish);
  box(x - 0.078 * w, y + 0.902 * h, z - 0.055 * d, 0.156 * w, 0.098 * h, 0.54 * d, 0.43, finish);
  for (let i = 0; i < controls; i++) {
    const left = (side === 'left') === (i === 0);
    box(x + (left ? -0.48 : 0) * w, y + 0.39 * h, z - 0.044 * d, 0.48 * w, 0.105 * h, 0.088 * d, 0.44, steel);
  }
  const pts = [
    [0, 0.56],
    [0.28, 0.6],
    [0.66, 0.68],
    [0.79, 0.65],
    [0.8, 0.54],
  ].map(([u, v]) => new T.Vector3(x * k.w, (y + h * v) * k.h, (z + d * u) * k.d));
  const radius = Math.min(0.078 * w * k.w, 0.09 * d * k.d, 0.086 * h * k.h);
  k.put(
    new T.TubeGeometry(new T.CatmullRomCurve3(pts), k.fast ? 10 : 28, radius, k.fast ? 8 : 20, false),
    finish,
  );
  cylinder(x, y + h * 0.49, z + d * 0.8, radius / k.w, 0.06 * h, radius / k.d, steel);
}

function tub(k, outer, inner, top, bottom, cx, cz, mat, baseScale = 0.85) {
  const o = (s) => inset(outer, s, cx, cz),
    i = (s) => inset(inner, s, cx, cz);
  const ring = (r, y, t) => [r, bottom + (top - bottom) * y, t];
  k.loft(
    [
      ring(o(0.001), 0),
      ring(o(baseScale), 0),
      ring(o(baseScale + 0.017), 0.04),
      ring(o(0.994), 0.84),
      ring(outer, 0.94),
      ring(outer, 0.98),
      ring(o(0.988), 1),
      ring(i(1.035), 1),
      ring(inner, 0.982, 0.92),
      ring(i(0.97), 0.92, 0.78),
      ring(i(0.84), 0.32, 0.68),
      ring(i(0.78), 0.22, 0.7),
      ring(i(0.69), 0.16, 0.74),
      ring(i(0.52), 0.14, 0.8),
      ring(i(0.001), 0.14, 0.81),
    ],
    mat,
  );
  const r = Math.min(k.w * 0.032, k.d * 0.033, 28);
  k.cylinder(cx, bottom + 0.136 * (top - bottom), cz, r / k.w, 0.016 * (top - bottom), r / k.d, k.dark);
  k.cylinder(
    cx,
    bottom + 0.151 * (top - bottom),
    cz,
    (r * 0.8) / k.w,
    0.009 * (top - bottom),
    (r * 0.8) / k.d,
    k.steel,
  );
}

function corner(n) {
  // Follow the symbol's quarter ellipse from the right wall towards the left.
  const outer = [],
    inner = [];
  const q = n / 4;
  for (let j = 0; j < n; j++) {
    const u = j / n,
      t = (u - 0.25) * Math.PI;
    outer.push(u < 0.25 ? [u * 4, 0] : u < 0.75 ? [Math.cos(t), Math.sin(t)] : [0, 4 * (1 - u)]);
    const v = (j + 2.5 * q) % n;
    const a = (v / n) * 2 * Math.PI;
    const x = Math.cos(a),
      z = Math.sin(a);
    const scale = Math.pow(Math.abs(x) ** 5 + Math.abs(z) ** 5, -0.2);
    const m = 1 - 0.31 * Math.max(0, Math.min(x, z));
    inner.push([0.415 + 0.308 * x * scale * m, 0.415 + 0.308 * z * scale * m]);
  }
  return { outer, inner };
}

export function sanitary(id, p, quality) {
  const k = kit(p, quality),
    { box, n, steel, dark, finish } = k;
  const ceramic = { ...finish, roughness: p.material === 'matte' ? 0.28 : finish.roughness };
  if (id === 'corner-bath') {
    const { outer, inner } = corner(n);
    tub(k, outer, inner, 1, 0, 0.32, 0.34, ceramic, 0.975);
  } else if (id === 'tap') {
    box(0, 0, 0, 1, 0.075, 0.29, 0.45, steel);
    faucet(k, 0.5, 0.15, 0.06, 1, 0.95, 0.94, p.controls, p.side, finish);
    k.group.scale.z = k.d / new T.Box3().setFromObject(k.group).max.z;
  } else if (id === 'wc') {
    const tank = p.mount === 'tank',
      wall = p.mount === 'wall',
      z = tank ? 0.22 : 0,
      depth = 1 - z,
      top = tank ? 0.56 : 1;
    if (tank) {
      box(0.04, 0.08, 0, 0.92, 0.92, 0.237, 0.19, ceramic);
      k.cylinder(0.5, 0.996, 0.112, 0.075, 0.004, 0.041, steel);
    }
    const outer = loop(n, 0.5, z + 0.5 * depth, 0.5, depth * 0.5, 0.71);
    const inner = loop(n, 0.5, z + 0.56 * depth, 0.322, 0.32 * depth);
    tub(
      k,
      outer,
      inner,
      0.905 * top,
      wall ? 0.085 * top : 0,
      0.5,
      z + 0.56 * depth,
      ceramic,
      wall ? 0.52 : 0.6,
    );
    box(0.14, 0, z, 0.72, 0.845 * top, 0.175 * depth, 0.2, ceramic);
    const rim = (s, h) => [loop(n, 0.5, z + 0.55 * depth, 0.434 * s, 0.426 * depth * s, 0.91), h * top];
    k.loft(
      [
        rim(0.96, 0.922),
        rim(1, 0.943),
        rim(1, 0.975),
        rim(0.97, 1),
        rim(0.76, 1),
        rim(0.72, 0.975),
        rim(0.72, 0.94),
        rim(0.75, 0.922),
      ],
      { ...ceramic, color: '#fcfcf8' },
      true,
    );
  } else {
    const vanity = id === 'bath-vanity',
      bath = id === 'bath',
      oval = p.shape === 'oval';
    if (vanity) {
      box(0.03, 0, 0.02, 0.94, 0.778, 0.904, 0.037, finish);
      for (let i = 0; i < p.doors; i++) {
        const a = 0.94 / p.doors,
          x = 0.03 + a * i;
        box(x + 0.004, 0.025, 0.923, a - 0.008, 0.75, 0.041, 0.14, finish);
        box(x + a * 0.35, 0.668, 0.963, a * 0.3, 0.017, 0.031, 0.45, steel);
      }
    }
    const bowls = p.bowls ?? 1,
      cell = 1 / bowls,
      top = vanity
        ? 0.85
        : p.tap === 'none'
          ? 1
          : bath
            ? p.tap === 'high'
              ? 0.72
              : 0.82
            : p.tap === 'high'
              ? 0.55
              : 0.72;
    for (let j = 0; j < bowls; j++) {
      const x = (j + 0.5) * cell;
      const outer = loop(n, x, 0.5, cell * 0.5, 0.5, oval ? 1 : 0.18);
      const inner = loop(
        n,
        x,
        bath ? 0.5 : 0.57,
        cell * (oval ? 0.385 : 0.414),
        bath ? 0.376 : 0.328,
        oval ? 1 : bath ? 0.59 : 0.42,
      );
      tub(
        k,
        outer,
        inner,
        top,
        vanity ? 0.767 : 0,
        x,
        bath ? 0.5 : 0.6,
        vanity ? { ...ceramic, color: '#fafbf9' } : ceramic,
        bath || vanity ? 0.974 : 0.79,
      );
      if (top < 1)
        faucet(
          k,
          x,
          bath ? 0.069 : 0.123,
          top - 0.006,
          cell * (bath ? 0.11 : 0.32),
          bath ? 0.34 : 0.39,
          1 - top + 0.006,
        );
    }
  }
  return k.group;
}
