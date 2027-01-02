import {inwardNormal,pointAlong,wallPolyline,type Building,type Point,type Wall} from './building.ts';
// Pure layout for readable, independent room annotations, in plan millimetres.
export type LabelBox={x:number;y:number;width:number;depth:number};
export type LabelLine={text:string;size:number;weight:number;y:number};
export type AnnotationOptions={names:boolean;areas:boolean;dimensions:boolean;walls:boolean;openings:boolean;objects:boolean;accesses:boolean};
export const defaultAnnotations:AnnotationOptions={names:true,areas:true,dimensions:false,walls:false,openings:false,objects:true,accesses:true};
const estimatedWidth=(text:string,size:number)=>[...text].length*size*.70;
function wrap(text:string,size:number,width:number){
  const max=Math.max(1,Math.floor(width/(size*.70)));const lines:string[]=[];let current='';
  for(const word of text.split(/\s+/).filter(Boolean)){
    if(current&&[...current+' '+word].length>max){lines.push(current);current='';}
    current=current?current+' '+word:word;
  }if(current)lines.push(current);return lines;
}
export function roomAnnotation(box:LabelBox,name:string,area:string,dimensions:string|null,preferred:number,options:AnnotationOptions,height?:string):LabelLine[]{
  if(box.width<=0||box.depth<=0)return [];
  const longest=Math.max(1,...name.split(/\s+/).map(w=>[...w].length));
  const max=Math.min(preferred,340,options.names?box.width/(longest*.701):Infinity);
  const min=Math.min(max,90,box.width/4,box.depth/2);
  const combinations=[{area:options.areas,dimensions:options.dimensions},{area:options.areas,dimensions:false},{area:false,dimensions:false}];
  for(const flags of combinations)for(let size=max;size>=min;size-=10){
    const text=options.names?wrap(name,size,box.width):[];const metrics=[...(flags.area?[area,...(height?[height]:[])]:[]),...(flags.dimensions&&dimensions?[dimensions]:[])];
    const lines=[...text.map(text=>({text,size,weight:650})),...metrics.map(text=>({text,size:size*.83,weight:450}))];
    if(!lines.length)return [];
    const total=lines.reduce((n,l)=>n+l.size*1.35,0);
    if(total>box.depth||lines.some(l=>estimatedWidth(l.text,l.size)>box.width))continue;
    let top=box.y+(box.depth-total)/2;return lines.map(l=>{const y=top+l.size;top+=l.size*1.35;return {...l,y};});
  }
  return [];
}

// Associative witness lines and offset dimension strings; lengths come from the
// original centreline, never the offset drawing geometry. Exterior strings sit outside.
export function dimensionGeometry(building:Building,wall:Wall,start:number,end:number,offset:number,sideOverride?:number){
  const side=sideOverride??(wall.roomIds.length===1?-1:1);
  const normal=(p:Point)=>{if(wall.curve){const c=wall.curve.center,d=Math.hypot(c.x-p.x,c.y-p.y);return {x:(c.x-p.x)/d*side,y:(c.y-p.y)/d*side};}const n=inwardNormal(building,wall);return {x:n.x*side,y:n.y*side};};
  const on=(v:number)=>pointAlong(wall,v),shift=(p:Point,d:number)=>({x:p.x+normal(p).x*d,y:p.y+normal(p).y*d});
  const steps=wall.curve?Math.max(1,Math.ceil((end-start)/100)):1,dist=wall.thickness/2+offset;
  const a=on(start),b=on(end),qa=shift(a,dist),qb=shift(b,dist),mid=on((start+end)/2);
  const text=shift(mid,dist+95),v0=on(Math.max(start,(start+end)/2-5)),v1=on(Math.min(end,(start+end)/2+5));
  const raw=Math.atan2(v1.y-v0.y,v1.x-v0.x)*180/Math.PI,angle=raw>90?raw-180:raw<-90?raw+180:raw;
  return {path:Array.from({length:steps+1},(_,i)=>shift(on(start+(end-start)*i/steps),dist)),witness:[[shift(a,wall.thickness/2+35),shift(a,dist+60)],[shift(b,wall.thickness/2+35),shift(b,dist+60)]],ends:[qa,qb],text,angle};
}

// One room-facing, corner-trimmed boundary segment. Shared wall faces are separate.
export type ClearFace={id:string;roomId:string;wallId:string;a:Point;b:Point;normal:Point;length:number;thickness:number;exterior:boolean;curve?:{center:Point;radius:number;start:number;sweep:number}};
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=(a:Point,b:Point)=>dist(a,b)<.01;
const delta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function intersection(a:ClearFace,b:ClearFace,vertex:Point):Point|null{
  if(a.curve&&b.curve)return null;
  if(a.curve||b.curve){const circle=(a.curve??b.curve)!,line=a.curve?b:a;const dx=line.b.x-line.a.x,dy=line.b.y-line.a.y,A=dx*dx+dy*dy,px=line.a.x-circle.center.x,py=line.a.y-circle.center.y;
    const B=2*(px*dx+py*dy),C=px*px+py*py-circle.radius*circle.radius,D=B*B-4*A*C;if(A<1e-8||D<0)return null;
    return [(-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A)].map(t=>({x:line.a.x+t*dx,y:line.a.y+t*dy})).sort((p,q)=>dist(p,vertex)-dist(q,vertex))[0];}
  const u={x:a.b.x-a.a.x,y:a.b.y-a.a.y},v={x:b.b.x-b.a.x,y:b.b.y-b.a.y},cross=u.x*v.y-u.y*v.x;if(Math.abs(cross)<1e-8)return null;
  const d={x:b.a.x-a.a.x,y:b.a.y-a.a.y},t=(d.x*v.y-d.y*v.x)/cross;return {x:a.a.x+t*u.x,y:a.a.y+t*u.y};
}
export function clearRoomFaces(building:Building,roomId:string,walls:Wall[],merge=true):ClearFace[]{
  const todo=walls.filter(w=>w.roomIds.includes(roomId));if(!todo.length)return [];
  const ordered:{w:Wall;from:Point;to:Point}[]=[];
  const first=todo.shift()!;ordered.push({w:first,from:first.a,to:first.b});
  while(todo.length){const end=ordered.at(-1)!.to,i=todo.findIndex(w=>near(w.a,end)||near(w.b,end));if(i<0)return [];const w=todo.splice(i,1)[0];ordered.push({w,from:near(w.a,end)?w.a:w.b,to:near(w.a,end)?w.b:w.a});}
  if(!near(ordered.at(-1)!.to,ordered[0].from))return [];
  const faces:ClearFace[]=ordered.map(({w,from,to})=>{const base=inwardNormal(building,w),side=w.roomIds[0]===roomId?1:-1,n={x:base.x*side,y:base.y*side},th=w.thickness/2+(w.lining?.[roomId]??0);
    const shift=(p:Point)=>{if(w.curve){const c=w.curve.center,d=dist(p,c);return {x:p.x+(c.x-p.x)*th/d,y:p.y+(c.y-p.y)*th/d};}return {x:p.x+n.x*th,y:p.y+n.y*th};};
    const a=shift(from),b=shift(to),curve=w.curve?{center:w.curve.center,radius:w.curve.radius-th,start:Math.atan2(a.y-w.curve.center.y,a.x-w.curve.center.x),sweep:delta(Math.atan2(a.y-w.curve.center.y,a.x-w.curve.center.x),Math.atan2(b.y-w.curve.center.y,b.x-w.curve.center.x))}:undefined;
    return {id:roomId+':'+w.id,roomId,wallId:w.id,a,b,normal:n,length:dist(a,b),thickness:w.thickness,exterior:w.roomIds.length===1,...(curve?{curve}:{})};});
  for(let i=0;i<faces.length;i++){const a=faces[i],b=faces[(i+1)%faces.length],v=ordered[i].to,p=intersection(a,b,v);if(p&&dist(p,v)<=Math.max(a.thickness,b.thickness)*3+(ordered[i].w.lining?.[roomId]??0)+(ordered[(i+1)%faces.length].w.lining?.[roomId]??0)){a.b=p;b.a=p;}}
  for(const f of faces){if(f.curve){const c=f.curve;c.start=Math.atan2(f.a.y-c.center.y,f.a.x-c.center.x);c.sweep=delta(c.start,Math.atan2(f.b.y-c.center.y,f.b.x-c.center.x));f.length=Math.abs(c.sweep)*c.radius;}else f.length=dist(f.a,f.b);}
  if(!merge){
    if(faces.some(f=>walls.find(w=>w.id===f.wallId)?.lining?.[roomId])){
      for(const [i,f] of faces.entries()){
        const {from,to}=ordered[i];
        if(!f.curve&&(f.b.x-f.a.x)*(to.x-from.x)+(f.b.y-f.a.y)*(to.y-from.y)<=0)return [];
      }
    }
    return faces;
  }
  // Shared-wall splits with identical interior plane are one continuous room face.
  const merged:ClearFace[]=[];
  const canMerge=(a:ClearFace,b:ClearFace)=>!a.curve&&!b.curve&&near(a.b,b.a)&&near(a.normal,b.normal)&&a.exterior===b.exterior&&Math.abs(a.length+b.length-dist(a.a,b.b))<.01;
  for(const f of faces){const prev=merged.at(-1);if(prev&&canMerge(prev,f)){prev.b=f.b;prev.length=dist(prev.a,prev.b);}else if(f.length>.01)merged.push({...f});}
  if(merged.length>1&&canMerge(merged.at(-1)!,merged[0])){const last=merged.pop()!;merged[0].a=last.a;merged[0].length=dist(merged[0].a,merged[0].b);}
  return merged;
}
export function faceDimension(f:ClearFace,offset:number){
  const on=(t:number):Point=>f.curve?{x:f.curve.center.x+f.curve.radius*Math.cos(f.curve.start+f.curve.sweep*t),y:f.curve.center.y+f.curve.radius*Math.sin(f.curve.start+f.curve.sweep*t)}:{x:f.a.x+(f.b.x-f.a.x)*t,y:f.a.y+(f.b.y-f.a.y)*t};
  const shift=(p:Point,d:number)=>{const n=f.curve?{x:(f.curve.center.x-p.x)/f.curve.radius,y:(f.curve.center.y-p.y)/f.curve.radius}:f.normal;return {x:p.x+n.x*d,y:p.y+n.y*d};};
  const count=f.curve?Math.max(1,Math.ceil(f.length/100)):1,sign=Math.sign(offset)||1;
  const qa=shift(on(0),offset),qb=shift(on(1),offset),text=shift(on(.5),offset+sign*100),a=on(.49),b=on(.51);const raw=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,angle=raw>90?raw-180:raw<-90?raw+180:raw;
  return {path:Array.from({length:count+1},(_,i)=>shift(on(i/count),offset)),witness:[[shift(on(0),sign*35),shift(on(0),offset+sign*60)],[shift(on(1),sign*35),shift(on(1),offset+sign*60)]],ends:[qa,qb],text,angle};
}
export type DimBox={left:number;right:number;top:number;bottom:number};
export const overlapsBox=(a:DimBox,b:DimBox)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
export function textBox(text:string,size:number,p:Point,angle=0):DimBox{
  const w=estimatedWidth(text,size)+100,h=size*1.35+100,c=Math.abs(Math.cos(angle*Math.PI/180)),s=Math.abs(Math.sin(angle*Math.PI/180)),x=(w*c+h*s)/2,y=(w*s+h*c)/2;return {left:p.x-x,right:p.x+x,top:p.y-y,bottom:p.y+y};
}
const segments=(points:Point[])=>points.slice(1).map((b,i)=>[points[i],b]);
function crossing(a:Point,b:Point,c:Point,d:Point){const cross=(p:Point,q:Point,r:Point)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);return cross(a,b,c)*cross(a,b,d)<-1e-4&&cross(c,d,a)*cross(c,d,b)<-1e-4;}
function withTextGap(g:ReturnType<typeof faceDimension>,size:number){const mid=(g.path.length-1)/2,a=g.path[Math.floor(mid)],b=g.path[Math.ceil(mid)],p={x:(a.x+b.x)/2,y:(a.y+b.y)/2},d=dist(g.text,p),gap=size*.7+60;if(d>=gap||d<1e-6)return g;return {...g,text:{x:p.x+(g.text.x-p.x)*gap/d,y:p.y+(g.text.y-p.y)*gap/d}};}
// Liang–Barsky style segment/rectangle test; touching padded text boxes is avoided.
function lineHits(a:Point,b:Point,r:DimBox){let lo=0,hi=1;for(const [p,d,min,max] of [[a.x,b.x-a.x,r.left,r.right],[a.y,b.y-a.y,r.top,r.bottom]]){if(Math.abs(d)<1e-9){if(p<min||p>max)return false;}else{const t0=(min-p)/d,t1=(max-p)/d;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));if(lo>hi)return false;}}return true;}
// Wall bodies reserve label space, but witness lines may legally cross them.
export function wallLabelObstacles(walls:Wall[]):DimBox[]{return walls.flatMap(w=>segments(wallPolyline(w)).map(([a,b])=>({left:Math.min(a.x,b.x)-w.thickness/2-20,right:Math.max(a.x,b.x)+w.thickness/2+20,top:Math.min(a.y,b.y)-w.thickness/2-20,bottom:Math.max(a.y,b.y)+w.thickness/2+20})));}
export type DimensionSpec={id:string;label:string;size:number;preferred:number[];geometry:(offset:number)=>ReturnType<typeof faceDimension>};
export type PlacedDimension={id:string;label:string;size:number;g:ReturnType<typeof faceDimension>;box:DimBox;leader?:Point[]};
// Deterministic collision-aware layout. Try nearby lanes, then a short leader
// to a free text location; never stack the numeric labels on one another.
export function arrangeDimensions(specs:DimensionSpec[],obstacles:DimBox[]=[],labelObstacles:DimBox[]=[]):PlacedDimension[]{
  const boxes=[...obstacles,...labelObstacles],textBoxes=[...obstacles],placed:PlacedDimension[]=[],drawn:Point[][]=[];
  for(const d of specs){let best:PlacedDimension|undefined,bestScore=Infinity;
    for(let i=0;i<d.preferred.length;i++){
      const g=withTextGap(d.geometry(d.preferred[i]),d.size),box=textBox(d.label,d.size,g.text,g.angle);if(boxes.some(b=>overlapsBox(box,b)))continue;
      const lines=[...segments(g.path),...g.witness];const score=i+3*lines.reduce((n,l)=>n+drawn.filter(k=>crossing(l[0],l[1],k[0],k[1])).length,0)+12*drawn.filter(l=>lineHits(l[0],l[1],box)).length+10*lines.filter(l=>textBoxes.some(b=>lineHits(l[0],l[1],b))).length;
      if(score<bestScore){best={id:d.id,label:d.label,size:d.size,g,box};bestScore=score;}if(score===i)break;
    }
    if(!best){const g=withTextGap(d.geometry(d.preferred[0]??200),d.size);for(let ring=1;ring<=60&&!best;ring++)for(const [dx,dy] of [[0,ring], [ring,0],[0,-ring],[-ring,0],[ring,ring],[-ring,ring],[ring,-ring],[-ring,-ring]]){const p={x:g.text.x+dx*200,y:g.text.y+dy*200},box=textBox(d.label,d.size,p,0);if(boxes.some(b=>overlapsBox(box,b)))continue;best={id:d.id,label:d.label,size:d.size,g:{...g,text:p,angle:0},box,leader:[g.text,p]};break;}}
    if(best){placed.push(best);boxes.push(best.box);textBoxes.push(best.box);drawn.push(...segments(best.g.path),...best.g.witness);}
  }return placed;
}

// Search the room's inscribed label rectangle, preferring the centre on ties.
export function avoidFurniture(box:LabelBox,lines:LabelLine[],occupied:DimBox[]){
  if(!lines.length||!occupied.length)return {box,lines};
  const width=Math.max(...lines.map(l=>estimatedWidth(l.text,l.size)));
  const depth=lines.reduce((n,l)=>n+l.size*1.35,0);
  let cost=Infinity,dx=0,dy=0;
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const x=i*(box.width-width)/8,y=j*(box.depth-depth)/8;
    const left=box.x+(box.width-width)/2+x,top=box.y+(box.depth-depth)/2+y;
    let score=Math.hypot(i,j);
    for(const o of occupied)score+=Math.max(0,Math.min(o.right,left+width)-Math.max(o.left,left))*
      Math.max(0,Math.min(o.bottom,top+depth)-Math.max(o.top,top));
    if(score<cost){cost=score;dx=x;dy=y;}
  }
  return {box:{...box,x:box.x+dx,y:box.y+dy},lines:lines.map(l=>({...l,y:l.y+dy}))};
}
