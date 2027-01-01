import {interior} from './models/interior.mjs';
import {laundry,radiator,fanCoil} from './models/appliances.mjs';
import {sanitary} from './models/sanitary.mjs';
import * as T from 'three';
import { parts } from './geometry.mjs';
import { planSymbol } from './symbol.mjs';
import { catalog, categories } from './catalog.mjs';
// Decorative pieces may intentionally layer on a shared plane. Resolve precisely
// those overlapping same-facing surfaces deterministically, without moving model dimensions.
export function coplanarDepthRanks(shapes) {
  const limits=s=>[[s.x,s.x+s.w],[s.y,s.y+s.d],[s.z,s.z+s.h]];
  const bounds=shapes.map(limits),ranks=[];
  const near=(a,b)=>Math.abs(a-b)<0.00001;
  for(let i=0;i<bounds.length;i++){
    let rank=0;
    for(let j=0;j<i;j++){
      const a=bounds[i],b=bounds[j];
      for(let axis=0;axis<3;axis++){
        if(!near(a[axis][0],b[axis][0])&&!near(a[axis][1],b[axis][1]))continue;
        if([0,1,2].filter(k=>k!==axis).every(k=>Math.min(a[k][1],b[k][1])-Math.max(a[k][0],b[k][0])>0.00001)){
          rank=Math.max(rank,ranks[j]+1);break;
        }
      }
    }
    ranks.push(rank);
  }
  return ranks;
}
export function model(shapes, {quality='visual',technical={},doorSide}={}) {
  const {id,p}=shapes.design??{};
  if(['rug','curtain','plant','pool','fireplace','sauna'].includes(id))return interior(id,p,quality);
  if(id==='washer'||id==='dryer')return laundry(id,p,quality);
  if(id==='radiator')return radiator(p,quality,technical,doorSide);
  if(id==='fan-coil')return fanCoil(p,quality);
  if(['bath','basin','corner-bath','wc','tap','bath-vanity','sink'].includes(id))return sanitary(id,p,quality);
  const group = new T.Group();
  const ranks=coplanarDepthRanks(shapes);
  for (const [index,s] of shapes.entries()) {
    const geometry = s.oval ? new T.CylinderGeometry(0.5, 0.5, 1, 48) : new T.BoxGeometry();
    const material = new T.MeshStandardMaterial({
      color: s.color,
      metalness: s.material === 'metal' ? 0.55 : 0,
      roughness: { wood: 0.96, metal: 0.35, gloss: 0.12 }[s.material] ?? 0.69,
      transparent: s.opacity < 1,
      opacity: s.opacity,
      polygonOffset: ranks[index]>0,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: -2*Math.min(ranks[index],64),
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
export function projection(shapes,symbol=null) {
  if(symbol)return symbol.map(p=>{const el=document.createElementNS('http://www.w3.org/2000/svg','path');for(const [k,v] of Object.entries({d:p.d,fill:p.fill,stroke:p.stroke,'stroke-width':p.strokeWidth,'stroke-linejoin':'round'}))el.setAttribute(k,String(v));return el;});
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
  preview(o, p, technical={}) {
    const shapes = parts(o, p);
    return { group: model(shapes,{technical}), plan: projection(shapes,planSymbol(o.id,p)) };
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
  const group = model(shapes,{technical:item.technical});
  group.position.set(pos.x, level.elevation + pos.z, pos.y);
  group.rotation.y = (-item.rotation * Math.PI) / 180;
  return {
    group,
    levelId: pos.levelId,
    transform: 'translate(' + pos.x + ' ' + pos.y + ') rotate(' + item.rotation + ')',
    plan: () => projection(shapes,planSymbol(o.id,item.parameters)),
  };
}
