import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Dimensionless local coordinates (right, up, front). Bake mm into vertices
// before computing normals, including when the user changes aspect ratios.
export function kit(p, quality) {
  const { width: w, depth: d, height: h } = p;
  const group = new T.Group(),
    fast = quality === 'fast',
    n = fast ? 32 : 80;
  const finish = {
    color: p.color,
    roughness: { wood: 0.78, metal: 0.31, gloss: 0.16 }[p.material] ?? 0.42,
    metalness: p.material === 'metal' ? 0.44 : 0,
  };
  const steel = { color: '#a6bac4', metalness: 0.54, roughness: 0.22 };
  const dark = { color: '#25343d', roughness: 0.34 };
  function put(geometry, material = finish, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial(material));
    mesh.position.set(x * w, y * h, z * d);
    group.add(mesh);
    return mesh;
  }
  function box(x, y, z, a, b, c, r, mat) {
    const dims = [a * w, b * h, c * d];
    return put(
      r ? new RoundedBoxGeometry(...dims, fast ? 1 : 3, Math.min(...dims) * r) : new T.BoxGeometry(...dims),
      mat,
      x + a / 2,
      y + b / 2,
      z + c / 2,
    );
  }
  function cylinder(x, y, z, rx, length, rz, mat = steel) {
    return put(
      new T.CylinderGeometry(1, 1, 1, n).scale(w * rx, h * length, d * rz),
      mat,
      x,
      y + length / 2,
      z,
    );
  }
  function loft(rings, mat = finish, closed = false) {
    const positions = [],
      indices = [],
      colors = [];
    for (const [loop, y, tint = 1] of rings) {
      for (const [x, z] of loop) {
        positions.push(x * w, y * h, z * d);
        colors.push(tint, tint, tint);
      }
    }
    const count = rings[0][0].length;
    for (let row = 0; row < rings.length - (closed ? 0 : 1); row++) {
      const a = row * count,
        b = ((row + 1) % rings.length) * count;
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        indices.push(a + i, b + i, a + j, a + j, b + i, b + j);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return put(geo, { ...mat, vertexColors: true, side: T.DoubleSide });
  }
  return { group, box, put, loft, cylinder, n, fast, finish, steel, dark, w, h, d };
}

// Superellipses sampled with axis-aligned extrema for exact dimensions.
export function loop(n, cx, cz, a, b, power = 1) {
  const pow = (t) => (Math.abs(t) < 1e-10 ? 0 : Math.sign(t) * Math.pow(Math.abs(t), power));
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [cx + a * pow(Math.cos(t)), cz + b * pow(Math.sin(t))];
  });
}
export const inset = (ring, k, x = 0.5, z = 0.5) => ring.map(([a, b]) => [x + (a - x) * k, z + (b - z) * k]);
