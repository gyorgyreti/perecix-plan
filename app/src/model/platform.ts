import {displayRoomOutline,allLevels,inwardNormal,openingFrame,wallsOf,type Building,type Point} from './building.ts';
import {validateFinish,type Finish} from './materials/model.ts';
import {cross,edges,positive} from './terrain.ts';

export type Column=Point&{id:string;width:number;baseElevation:number};
export type Balcony={
  id:string;kind:'cantilever'|'supported'|'roof-terrace';levelId:string;doorId:string;
  offset:number;outline:Point[];thickness:number;finish:Finish;estimated:boolean;
  layers:{material:string;thickness:number}[];columns:Column[];railEdges:number[];
  railHeight:number;rail:'metal'|'glass';lowerRoomId?:string;
};
export function check(value:unknown):asserts value{if(!value)throw Error('invalid-platform');}
export function fields(obj:object,keys:string,optional=''){
  const required=keys.split(' '),allowed=[...required,...optional.split(' ').filter(Boolean)];
  check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&required.every(k=>Object.hasOwn(obj,k))&&Object.keys(obj).every(k=>allowed.includes(k)));
}
export const mm=(n:number,min=-100000,max=100000)=>Number.isInteger(n)&&n>=min&&n<=max;
export const validId=(s:string)=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
export function levels(b:Building){return [{id:'ground',floor:b,elevation:0,kind:'ground'},...allLevels(b)];}
export function inside(poly:Point[],p:Point){
  return edges(positive(poly)).every(([a,b])=>cross(a,b,p)>=-.001);
}
export function onFloor(floor:Building,p:Point){
  return floor.rooms.some(r=>{
    let hit=false;
    for(const [a,d] of edges(displayRoomOutline(floor,r))){
      if(cross(a,d,p)===0&&(a.x-p.x)*(d.x-p.x)<=0&&(a.y-p.y)*(d.y-p.y)<=0)return true;
      if((a.y>p.y)!==(d.y>p.y)&&p.x<a.x+(d.x-a.x)*(p.y-a.y)/(d.y-a.y))hit=!hit;
    }
    return hit;
  });
}
export function balconyPlans(b:Building){
  const floors=levels(b);
  return (b.balconies??[]).map(s=>{
    const host=floors.find(l=>l.id===s.levelId)!;
    return {...s,z:host.elevation+s.offset,zone:host.elevation===0?'ground':host.id};
  });
}
export function validateBalconies(b:Building){
  if(b.balconies===undefined)return;
  check(Array.isArray(b.balconies)&&b.balconies.length<=48);
  const ids=new Set<string>(),floors=levels(b);
  for(const s of b.balconies){
    fields(s,'id kind levelId doorId offset outline thickness finish estimated layers columns railEdges railHeight rail','lowerRoomId');
    check(validId(s.id)&&!ids.has(s.id)&&typeof s.estimated==='boolean');ids.add(s.id);
    check(['cantilever','supported','roof-terrace'].includes(s.kind)&&mm(s.thickness,20,1500)&&mm(s.offset,-250,250));
    check(Array.isArray(s.outline)&&s.outline.length>=3&&s.outline.length<=24);
    for(const p of s.outline){fields(p,'x y');check(mm(p.x)&&mm(p.y));}
    const polygon=positive(s.outline);
    for(const [a,d] of edges(polygon))check(polygon.every(p=>p===a||p===d||cross(a,d,p)>0));
    const host=floors.find(l=>l.id===s.levelId),door=host?.floor.openings.find(d=>d.id===s.doorId&&d.kind==='door');
    check(host&&door&&Math.abs(door.sill-s.offset)<=250);
    const wall=wallsOf(host.floor).find(w=>w.id===door.wallId);
    check(wall&&!wall.curve&&wall.roomIds.length===1);
    const [a,d]=s.outline,normal=inwardNormal(host.floor,wall);
    const frame=openingFrame(host.floor,wall,door);
    for(const p of [frame.a,frame.b]){
      const along=(p.x-a.x)*(d.x-a.x)+(p.y-a.y)*(d.y-a.y);
      check(along>=0&&along<=(d.x-a.x)**2+(d.y-a.y)**2);
    }
    check(cross(wall.a,wall.b,a)===0&&cross(wall.a,wall.b,d)===0);
    check(s.outline.slice(2).every(p=>(p.x-a.x)*normal.x+(p.y-a.y)*normal.y<0));
    validateFinish(s.finish);
    check(Array.isArray(s.layers)&&s.layers.length>0&&s.layers.length<=12);
    for(const layer of s.layers){
      fields(layer,'material thickness');
      check(typeof layer.material==='string'&&layer.material.trim()&&layer.material.length<=80&&mm(layer.thickness,1));
    }
    check(s.layers.reduce((n,l)=>n+l.thickness,0)===s.thickness);
    check(['glass','metal'].includes(s.rail)&&mm(s.railHeight,100,3000)&&Array.isArray(s.railEdges)&&
      new Set(s.railEdges).size===s.railEdges.length&&s.railEdges.every(i=>mm(i,1,s.outline.length-1)));
    check(Array.isArray(s.columns)&&s.columns.length<=24&&(s.columns.length>0)===(s.kind==='supported'));
    const bottom=host.elevation+s.offset-s.thickness;
    for(const c of s.columns){
      fields(c,'id x y width baseElevation');
      check(validId(c.id)&&!ids.has(c.id)&&mm(c.x)&&mm(c.y)&&inside(polygon,c)&&mm(c.width,30,2000)&&mm(c.baseElevation,-50000,bottom-1));
      ids.add(c.id);
    }
    if(s.kind==='roof-terrace'){
      check(floors.some(l=>l.elevation<host.elevation&&l.elevation+l.floor.wallHeight===bottom&&
        l.floor.rooms.some(r=>r.id===s.lowerRoomId&&!r.outline&&polygon.every(p=>p.x>=r.x&&p.x<=r.x+r.width&&p.y>=r.y&&p.y<=r.y+r.depth))));
    }else check(s.lowerRoomId===undefined);
  }
}
