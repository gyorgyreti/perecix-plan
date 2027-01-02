// Orthographic software rendering for read-only MCP clients without a WebGL context.
import {crc32,deflateSync} from 'node:zlib';
import {ShapeUtils,Vector2} from 'three';
import {wallsOf,displayRoomOutline,pointAlong} from '../src/model/building.ts';
import {wallPieces,leafObstacle,objectObstacles} from '../src/model/scene-geometry.ts';
import {sliderPose} from '../src/model/catalog.ts';
import {levels,balconyPlans} from '../src/model/platform.ts';
import {placedObjects} from '../src/model/placed-objects.ts';
import {stairPlans} from '../src/model/staircase.ts';
import {liftPlans} from '../src/model/lift.ts';
import {poolOutline} from '../src/model/pool.ts';

function png(width,height,rows){
  function word(n){const data=Buffer.alloc(4);data.writeUInt32BE(n);return data;}
  function chunk(name,data){
    const body=Buffer.concat([Buffer.from(name),data]);
    return Buffer.concat([word(data.length),body,word(crc32(body))]);
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([word(width),word(height),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
export function projectImage(building,{levelId,view,azimuth,elevation}){
  const level=levels(building).find(l=>l.id===levelId);
  if(!level||!['2d','3d'].includes(view)||!Number.isFinite(azimuth)||Math.abs(azimuth)>360||
    !Number.isFinite(elevation)||elevation<5||elevation>90)throw Error('invalid-camera');
  const {floor}=level,flat=view==='2d',angle=flat?0:azimuth*Math.PI/180,tilt=flat?Math.PI/2:elevation*Math.PI/180;
  const c=Math.cos(angle),s=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
  const W=960,H=640,stride=W*3+1,rows=Buffer.alloc(stride*H,247);
  const depth=new Float64Array(W*H).fill(-Infinity);
  for(let y=0;y<H;y++)rows[y*stride]=0;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  function project(p,z){
    const u=p.x*c-p.y*s,v=p.x*s+p.y*c,y=v*st-z*ct;
    left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,y);bottom=Math.max(bottom,y);
    return {x:u,y,z:v*ct+z*st};
  }
  const faces=[];
  function solid(points,low,high,tint){
    if(!points||points.length<3)return;
    const color=/^#[0-9a-f]{6}$/i.test(tint)?parseInt(tint.slice(1),16):0x98a59e;
    const up=points.map(p=>project(p,high));
    faces.push({points:up,color,shade:1});
    if(flat||high===low)return;
    const down=points.map(p=>project(p,low));
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length;
      faces.push({points:[up[i],up[j],down[j],down[i]],color,shade:.66+.14*Math.abs(up[i].x-up[j].x)/Math.max(1,Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y))});
    }
  }
  if(levelId==='ground'&&building.terrain){
    const terrain=building.terrain;
    const elevation=Math.min(-10,...terrain.boundary.map(p=>p.z),...(terrain.pools??[]).map(s=>s.rim-s.freeboard-5));
    solid(terrain.boundary,elevation,elevation,'#dbe4ce');
    for(const surface of terrain.surfaces)solid(surface.outline,elevation,surface.elevation??elevation+1,'#c7c9bd');
  }
  for(const room of floor.rooms)solid(displayRoomOutline(floor,room),-80,0,'#e3dac7');
  for(const p of building.indoorPools??[])if(p.levelId===levelId){
    solid(poolOutline(p),0,1,'#558c99');
    solid(poolOutline({...p,width:p.width-200,length:p.length-200}),1,2,'#83d7e4');
  }
  for(const deck of balconyPlans(building))if(deck.levelId===levelId)solid(deck.outline,-deck.thickness,deck.offset,deck.finish.color);
  if(levelId==='ground')for(const p of building.terrain?.pools??[])solid(poolOutline(p),p.rim-p.freeboard,p.rim-p.freeboard,'#63bacb');
  for(const w of wallsOf(floor)){
    for(const piece of wallPieces(floor,w)){
      if(piece.low>=1200)continue;
      solid(leafObstacle(piece.a,piece.b,w.thickness).polygon,piece.low,Math.min(1200,piece.high),flat?'#344642':'#acb8b2');
    }
    for(const o of floor.openings.filter(o=>o.wallId===w.id&&o.kind!=='passage')){
      const panel=o.operation?.type==='wood-slider'?sliderPose(w,o,0,floor):{a:pointAlong(w,o.offset),b:pointAlong(w,o.offset+o.width)};
      solid(leafObstacle(panel.a,panel.b,40).polygon,o.sill,Math.min(1200,o.sill+o.height),o.kind==='window'?'#65acc4':'#965e3b');
    }
  }
  for(const f of stairPlans(building))if([f.to.id,f.from.id].includes(levelId)){
    for(const t of f.treads)solid(t.outline,t.z-level.elevation-60,t.z-level.elevation,f.spec.finish.color);
  }
  for(const p of liftPlans(building))if(p.floors.some(l=>l.id===levelId))solid(p.outline,0,900,'#8eabb7');
  for(const o of placedObjects(building,levelId))for(const p of o.parts){
    if(p.opacity<=.05)continue;
    const [b]=objectObstacles([p],{...o.position,z:1000-p.z},o.item.rotation,Infinity);
    if(!b)continue;
    const ring=b.polygon??[{x:b.minX,y:b.minY},{x:b.maxX,y:b.minY},{x:b.maxX,y:b.maxY},{x:b.minX,y:b.maxY}];
    solid(ring,o.position.z+p.z,o.position.z+p.z+p.h,p.color);
  }
  if(!faces.length)throw Error('empty-level');
  const scale=Math.min((W-64)/Math.max(1,right-left),(H-64)/Math.max(1,bottom-top));
  const cross=(a,b,x,y)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
  for(const face of faces){
    const points=face.points.map(p=>({x:W/2+(p.x-(left+right)/2)*scale,y:H/2+(p.y-(top+bottom)/2)*scale,z:p.z}));
    const triangles=ShapeUtils.triangulateShape(points.map(p=>new Vector2(p.x,p.y)),[]);
    for(const ids of triangles){
      const [a,b,c]=ids.map(i=>points[i]),area=cross(a,b,c.x,c.y);
      if(Math.abs(area)<.0001)continue;
      const x1=Math.ceil(Math.min(a.x,b.x,c.x)),x2=Math.floor(Math.max(a.x,b.x,c.x));
      const y1=Math.ceil(Math.min(a.y,b.y,c.y)),y2=Math.floor(Math.max(a.y,b.y,c.y));
      for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++){
        const u=cross(b,c,x,y)/area,v=cross(c,a,x,y)/area,w=1-u-v;
        if(Math.min(u,v,w)<-1e-8)continue;
        const z=u*a.z+v*b.z+w*c.z,index=y*W+x;
        if(depth[index]>z+.001)continue;
        depth[index]=z;
        const offset=y*stride+1+x*3;
        for(let i=0;i<3;i++)rows[offset+i]=((face.color>>(16-8*i))&255)*face.shade;
      }
    }
  }
  return png(W,H,rows);
}
