import {inwardNormal,pointAlong,type Building,type Point,type Wall} from './building.ts';
// Pure layout for readable, independent room annotations, in plan millimetres.
export type LabelBox={x:number;y:number;width:number;depth:number};
export type LabelLine={text:string;size:number;weight:number;y:number};
export type AnnotationOptions={names:boolean;areas:boolean;dimensions:boolean;walls:boolean;openings:boolean;objects:boolean;accesses:boolean};
export const defaultAnnotations:AnnotationOptions={names:true,areas:true,dimensions:false,walls:false,openings:false,objects:true,accesses:true};
const estimatedWidth=(text:string,size:number)=>[...text].length*size*.70;
function wrap(text:string,size:number,width:number){
  const max=Math.max(1,Math.floor(width/(size*.70)));const lines:string[]=[];let current='';
  for(const word of text.split(/\s+/).filter(Boolean)){
    const chunks=word.match(new RegExp(`.{1,${max}}`,'gu'))??[];
    for(const chunk of chunks){if(current&&[...current+' '+chunk].length>max){lines.push(current);current='';}current=current?current+' '+chunk:chunk;}
  }if(current)lines.push(current);return lines;
}
export function roomAnnotation(box:LabelBox,name:string,area:string,dimensions:string|null,preferred:number,options:AnnotationOptions):LabelLine[]{
  if(box.width<=0||box.depth<=0)return [];
  const min=Math.min(110,box.width/4,box.depth/2),max=Math.max(min,Math.min(preferred,340));
  const combinations=[{area:options.areas,dimensions:options.dimensions},{area:options.areas,dimensions:false},{area:false,dimensions:false}];
  for(const flags of combinations)for(let size=max;size>=min;size-=10){
    const text=options.names?wrap(name,size,box.width):[];const metrics=[...(flags.area?[area]:[]),...(flags.dimensions&&dimensions?[dimensions]:[])];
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
export function dimensionGeometry(building:Building,wall:Wall,start:number,end:number,offset:number){
  const side=wall.roomIds.length===1?-1:1;
  const normal=(p:Point)=>{if(wall.curve){const c=wall.curve.center,d=Math.hypot(c.x-p.x,c.y-p.y);return {x:(c.x-p.x)/d*side,y:(c.y-p.y)/d*side};}const n=inwardNormal(building,wall);return {x:n.x*side,y:n.y*side};};
  const on=(v:number)=>pointAlong(wall,v),shift=(p:Point,d:number)=>({x:p.x+normal(p).x*d,y:p.y+normal(p).y*d});
  const steps=wall.curve?Math.max(1,Math.ceil((end-start)/100)):1,dist=wall.thickness/2+offset;
  const a=on(start),b=on(end),qa=shift(a,dist),qb=shift(b,dist),mid=on((start+end)/2);
  const text=shift(mid,dist+95),v0=on(Math.max(start,(start+end)/2-5)),v1=on(Math.min(end,(start+end)/2+5));
  const raw=Math.atan2(v1.y-v0.y,v1.x-v0.x)*180/Math.PI,angle=raw>90?raw-180:raw<-90?raw+180:raw;
  return {path:Array.from({length:steps+1},(_,i)=>shift(on(start+(end-start)*i/steps),dist)),witness:[[shift(a,wall.thickness/2+35),shift(a,dist+60)],[shift(b,wall.thickness/2+35),shift(b,dist+60)]],ends:[qa,qb],text,angle};
}
