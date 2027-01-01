import * as T from 'three';
import { parts } from './geometry.mjs';
import { catalog, categories } from './catalog.mjs';
export function model(shapes) {
  const group = new T.Group();
  for (const s of shapes) {
    const geometry = s.oval ? new T.CylinderGeometry(0.5, 0.5, 1, 48) : new T.BoxGeometry();
    const material = new T.MeshStandardMaterial({
      color: s.color,
      metalness: s.material === 'metal' ? 0.55 : 0,
      roughness: { wood: 0.96, metal: 0.35, gloss: 0.12 }[s.material] ?? 0.69,
      transparent: s.opacity < 1,
      opacity: s.opacity,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.scale.set(s.w, s.h, s.d);
    mesh.position.set(s.x + s.w / 2, s.z + s.h / 2, s.y + s.d / 2);
    group.add(mesh);
  }
  return group;
}
export function dispose(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) for (const m of [o.material].flat()) m.dispose();
  });
}
export function projection(shapes) {
  return shapes
    .slice()
    .sort((a, b) => a.z + a.h - b.z - b.h)
    .map((s) => {
      const tag = s.oval ? 'ellipse' : 'rect';
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      const attrs = s.oval
        ? { cx: s.x + s.w / 2, cy: s.y + s.d / 2, rx: s.w / 2, ry: s.d / 2 }
        : { x: s.x, y: s.y, width: s.w, height: s.d };
      for (const [k, v] of Object.entries({ ...attrs, fill: s.color, opacity: s.opacity }))
        el.setAttribute(k, String(v));
      return el;
    });
}
export const household = {
  categories,
  items: catalog,
  preview(o, p) {
    const shapes = parts(o, p);
    return { group: model(shapes), plan: projection(shapes) };
  },
};

// Validated instances. Level elevations and coordinates remain in millimetres.
// Positive rotation turns plan +x toward +y around the rear left corner.
export function placedPreview(item, { levels, services = [] }) {
  const o = catalog.find((d) => d.id === item.type);
  const pos =
    item.position ??
    services
      .find((s) => s.id === item.link.systemId)
      ?.devices.find((d) => d.id === item.link.deviceId && d.kind === o.id)?.position;
  const level = levels.find((l) => l.id === pos?.levelId);
  if (!level || !pos || !o) throw new Error('placement');
  const shapes = parts(o, item.parameters);
  const group = model(shapes);
  group.position.set(pos.x, level.elevation + pos.z, pos.y);
  group.rotation.y = (-item.rotation * Math.PI) / 180;
  return {
    group,
    levelId: pos.levelId,
    transform: 'translate(' + pos.x + ' ' + pos.y + ') rotate(' + item.rotation + ')',
    plan: () => projection(shapes),
  };
}
