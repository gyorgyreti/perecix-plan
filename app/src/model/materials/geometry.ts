import {inwardNormal,pointAlong,type Building,type Wall} from '../building.ts';
import type {WallPiece} from '../scene-geometry';
import type {Patch} from './model';

export function facePoint(b:Building,w:Wall,side:string,d:number,inset=0){
  const p=pointAlong(w,d),inside=side==='room:'+w.roomIds[0],t=w.thickness/2-inset;
  if(w.curve){
    const c=w.curve,ratio=1+(inside?-t:t)/c.radius;
    return {x:c.center.x+(p.x-c.center.x)*ratio,y:c.center.y+(p.y-c.center.y)*ratio,u:d*ratio};
  }
  const n=inwardNormal(b,w),offset=inside?t:-t;
  return {x:p.x+n.x*offset,y:p.y+n.y*offset,u:d};
}
export function clipPatch(piece:WallPiece,p:Patch){
  const start=Math.max(piece.start,p.start??0),end=Math.min(piece.end,p.end??Infinity);
  const low=Math.max(piece.low,p.bottom??0),high=Math.min(piece.high,p.top??Infinity);
  if(end>start&&high>low)return {start,end,low,high};
}
export function markings(b:Building,w:Wall){
  const marks=[];
  for(const t of b.materials??[]){
    if(t.type!=='setWallFace'||t.wallId!==w.id)continue;
    const width=Math.min(32,w.thickness/(2*t.patches.length));
    for(const [index,p] of t.patches.entries()){
      const start=p.start??0,end=p.end??w.length,count=w.curve?Math.ceil((end-start)/100):1;
      const path=Array.from({length:count+1},(_,i)=>{
        const pt=facePoint(b,w,t.side,start+(end-start)*i/count,width*(index+.5));
        return (i?'L':'M')+pt.x+' '+pt.y;
      }).join(' ');
      marks.push({path,width,color:p.finish.color,label:p.finish.material+' · '+(p.bottom??0)+'–'+(p.top??b.wallHeight)+' mm'});
    }
  }
  return marks;
}

// Share exact radial offsets between the SVG section and the 3D wall cap.
export function skinBoundary(b:Building,w:Wall,start:number,end:number,from:number,to:number){
  const n=w.curve?Math.max(1,Math.ceil((end-start)/100)):1;
  const line=(depth:number)=>Array.from({length:n+1},(_,i)=>
    facePoint(b,w,'room:'+w.roomIds[0],start+(end-start)*i/n,depth));
  return [...line(from),...line(to).reverse()];
}
