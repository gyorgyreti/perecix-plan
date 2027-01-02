import * as T from 'three';
import type {Building,Wall} from '../building';
import type {WallPiece} from '../scene-geometry';
import {floorFinish,type Finish} from './model.ts';
import {maps,normalMap,uv,defaultRelief,defaultRoughness} from './pattern.ts';
import {clipPatch,facePoint} from './geometry.ts';

// Match both radii exactly at every facet joint instead of overlapping boxes.
export function taperArc(box:T.BoxGeometry,p:WallPiece){
  const c=p.wall.curve;
  if(!c)return;
  const dx=p.b.x-p.a.x,dy=p.b.y-p.a.y;
  const sign=Math.sign(dx*(p.a.y-c.center.y)-dy*(p.a.x-c.center.x));
  const half=(p.end-p.start)/(2*c.radius),pos=box.attributes.position;
  for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i);
    pos.setXYZ(i,pos.getX(i)*(1+sign*z*1000/c.radius),pos.getY(i),z*Math.cos(half));
  }
  box.computeVertexNormals();
}

// Local box axes are in metres. Align all four vertical faces to the same courses.
export function boxUV(geo:T.BoxGeometry,f:Finish,base=0){
  const {position,normal,uv:coords}=geo.attributes;
  const {width,height,depth}=geo.parameters;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const nx=normal.getX(i),nz=normal.getZ(i);
    const across=nx ? depth/2-nx*z : width/2+(nz||1)*x;
    const up=normal.getY(i) ? depth/2-z : height/2+y;
    const [u,v]=uv(f,across*1000,up*1000+base);
    coords.setXY(i,u,v);
  }
}
function texture(data:Uint8Array,linear=false){
  const map=new T.DataTexture(data,256,256,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
export class Surfaces {
  private cache=new Map<string,{color:T.DataTexture;normal:T.DataTexture;refs:number}>();
  material(f:Finish,order=0){
    const key=JSON.stringify([f.pattern,f.width,f.height,f.grout]);
    let pair=this.cache.get(key);
    if(!pair&&f.pattern!=='solid'){
      const data=maps(f);
      pair={color:texture(data.color),normal:texture(normalMap(data.height),true),refs:0};
      this.cache.set(key,pair);
    }
    const mat=new T.MeshStandardMaterial({color:f.color,map:pair?.color??null,side:T.DoubleSide,
      normalMap:pair?.normal??null,normalScale:new T.Vector2().setScalar((f.relief??defaultRelief(f.pattern))*.35),
      roughness:f.roughness??defaultRoughness(f.pattern),
      polygonOffset:order>0,polygonOffsetFactor:order?-1:0,polygonOffsetUnits:-2*order});
    if(pair){
      pair.refs++;
      const release=()=>{
        mat.removeEventListener('dispose',release);
        if(--pair.refs===0){
          this.cache.delete(key);
          pair.color.dispose();
          pair.normal.dispose();
        }
      };
      mat.addEventListener('dispose',release);
    }
    return mat;
  }
  floor(b:Building,id:string,geo:T.ShapeGeometry,ceiling=false){
    const treatment=b.materials?.find(t=>t.type==='setCeilingFinish'&&t.roomId===id);
    const f=ceiling?(treatment?.type==='setCeilingFinish'?treatment.finish:null):floorFinish(b,id);
    if(!f)return;
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const [u,v]=uv(f,pos.getX(i)*1000,pos.getY(i)*1000);
      geo.attributes.uv.setXY(i,u,v);
    }
    return this.material(f);
  }
  wall(root:T.Group,b:Building,w:Wall,pieces:WallPiece[],walls:Wall[]=[w]){
    // Extend exposed ends to the square cap, never across a neighbouring face.
    const cap=(point:Wall['a'])=>w.curve||walls.some(other=>other!==w&&
      (other.curve||(other.a.x===other.b.x)===(w.a.x===w.b.x))&&
      [other.a,other.b].some(q=>q.x===point.x&&q.y===point.y))?0:w.thickness/2;
    const startCap=cap(w.a),endCap=cap(w.b);
    for(const t of b.materials??[]){
      if(t.type!=='setWallFace'||t.wallId!==w.id)continue;
      t.patches.forEach((p,index)=>{
        const positions:number[]=[],coords:number[]=[],indices:number[]=[];
        for(const piece of pieces){
          const rect=clipPatch(piece,p);
          if(!rect)continue;
          const lining=t.side.startsWith('room:')?w.lining?.[t.side.slice(5)]??0:0;
          const a=facePoint(b,w,t.side,piece.start,-lining),z=facePoint(b,w,t.side,piece.end,-lining);
          if(t.side==='outside'){
            if(rect.start===0)rect.start-=startCap;
            if(rect.end===w.length)rect.end+=endCap;
          }
          const base=positions.length/3;
          for(const d of [rect.start,rect.end]){
            const k=(d-piece.start)/(piece.end-piece.start);
            for(const h of [rect.low,rect.high]){
              positions.push((a.x+k*(z.x-a.x))/1000,h/1000,(a.y+k*(z.y-a.y))/1000);
              coords.push(...uv(p.finish,a.u+k*(z.u-a.u),h));
            }
          }
          indices.push(base,base+1,base+2,base+2,base+1,base+3);
        }
        if(!positions.length)return;
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh=new T.Mesh(geo,this.material(p.finish,index+1));
        mesh.renderOrder=index+1;
        root.add(mesh);
      });
    }
  }
}
