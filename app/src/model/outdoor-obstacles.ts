import type {Terrain} from './terrain.ts';
import {leafObstacle,type Obstacle} from './scene-geometry.ts';

type Item=Terrain['objects'][number];
export const gatePost=(width:number,style?:string)=>Math.min(width/4,style==='masonry'?300:style==='wire'?45:90);

export function outdoorObstacles(o:Item,progress=0):Obstacle[]{
  const {width:w,depth:d}=o,t=o.angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
  const world=(x:number,y=0)=>({x:o.x+c*x-s*y,y:o.y+s*x+c*y});
  const strip=(a:number,b:number,depth=d)=>leafObstacle(world(a),world(b),depth);
  if(o.kind==='gate'){
    const p=gatePost(w,o.style),travel=(w-2*p)*progress;
    return [strip(-w/2,-w/2+p),strip(w/2-p,w/2),strip(-w/2+p+travel,w/2-p+travel,d*.6)];
  }
  if(o.kind==='tree'||o.kind==='conifer'||o.kind==='shrub'){
    const r=Math.min(w,d)*(o.kind==='tree'?.042:.044);
    const rx=o.kind==='shrub'?w/2:r,ry=o.kind==='shrub'?d/2:r;
    const polygon=Array.from({length:24},(_,i)=>world(rx*Math.cos(i*Math.PI/12),ry*Math.sin(i*Math.PI/12)));
    const extent=Math.max(rx,ry);
    return [{polygon,minX:o.x-extent,maxX:o.x+extent,minY:o.y-extent,maxY:o.y+extent}];
  }
  return [strip(-w/2,w/2)];
}
