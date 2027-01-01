import {MeshStandardMaterial} from 'three';
// For intentionally intersecting solids: depth rank resolves coincident rendered
// faces without shifting geometry. Keep default surfaces unbiased.
export function sceneMaterial(color:number,depthRank=0){
  return new MeshStandardMaterial({color,roughness:.82,polygonOffset:depthRank>0,polygonOffsetFactor:0,polygonOffsetUnits:-4*Math.min(16,Math.max(0,depthRank))});
}
