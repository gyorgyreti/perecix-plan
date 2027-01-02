import * as T from 'three';
import {section} from './composites.ts';
import {skinBoundary} from './geometry.ts';
import type {Building,Wall} from '../building.ts';
import type {WallPiece} from '../scene-geometry.ts';

type Bands=ReturnType<typeof section>;
function cutFace(parent:T.Group,color:string,positions:number[]){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.9,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  mesh.name='construction-cut';parent.add(mesh);
}
export function wallCap(parent:T.Group,b:Building,w:Wall,pieces:WallPiece[],bands:Bands){
  for(const band of bands){
    const vertices:number[]=[];
    for(const piece of pieces){
      if(piece.high!==b.wallHeight)continue;
      const ring=skinBoundary(b,w,piece.start,piece.end,band.from,band.to);
      const n=ring.length;
      for(let i=0;i<n/2-1;i++)for(const j of [i,i+1,n-1-i,i+1,n-2-i,n-1-i]){
        vertices.push(ring[j].x/1000,b.wallHeight/1000,ring[j].y/1000);
      }
    }
    if(vertices.length)cutFace(parent,band.material.color,vertices);
  }
}

// Extrude vertically from the fixed reference surface. Keep existing openings.
// Horizontal geometries are supplied in local XY, roofs in scene XYZ.
export function buildUp(parent:T.Group,geometry:T.BufferGeometry,bands:Bands,reference:'top'|'bottom'|'underside',z=0,outerFinish?:T.Material,estimate=0){
  const layers:{from:number;to:number;material:{color:string}}[]=[...bands];
  const known=bands.at(-1)?.to??0;
  if(estimate>known)layers.push({from:known,to:estimate,material:{color:'#c7c3ba'}});
  if(!layers.length)return;
  const depth=layers.at(-1)!.to/1000,top=z+(reference==='top'?0:depth);
  const surface=geometry.clone();
  if(reference!=='underside')surface.rotateX(-Math.PI/2);
  const border=new T.EdgesGeometry(surface,180),p=border.attributes.position;
  for(const band of layers){
    const vertices:number[]=[];
    for(let i=0;i<p.count;i+=2){
      for(const [j,h] of [[i,band.from],[i+1,band.from],[i,band.to],[i,band.to],[i+1,band.from],[i+1,band.to]]){
        vertices.push(p.getX(j),p.getY(j)+top-h/1000,p.getZ(j));
      }
    }
    cutFace(parent,band.material.color,vertices);
  }
  border.dispose();
  const outer=reference==='top'?layers.at(-1)!:layers[0];
  const face=new T.Mesh(surface,outerFinish??new T.MeshStandardMaterial({color:outer.material.color,side:T.DoubleSide}));
  face.name='construction-surface';face.position.y=reference==='top'?z-depth:top;parent.add(face);
}
