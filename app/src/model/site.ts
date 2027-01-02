import {checkIncluded} from './assembly/host.ts';
import {validateFinish,type Finish} from './materials/model.ts';
import {annexAtticLevel,coreBoundsOf,decode,type Building,type Level,type AnnexAttic,type Outbuilding} from './building.ts';

export type Roof={
  finish?:Finish;
  id:string;kind:'gable'|'hip'|'flat';ridgeLength?:number;ridgeAxis:'x'|'y';x:number;y:number;width:number;depth:number;
  eaveElevation:number;overhang:number;rise?:number;pitchDegrees?:number;estimated:boolean;
};
type Floor=Pick<Building,'schema'|'rooms'|'openings'|'wallHeight'|'wallThickness'|'exteriorWallThickness'|'bays'|'materials'|'wallSpecs'|'assemblies'>;
type SiteLevel=Omit<Level,'floor'|'kind'|'buildingId'>&{kind:Level['kind']|'ground';floor:Floor};
type Ladder={levelId:string;doorId:string;width:number;gableRise:number;estimated:boolean};
type Structure={id:string;name:string;dimensionsEstimated?:boolean;levels:SiteLevel[];roofs:Roof[];ladder?:Ladder};
export type Site=Pick<Building,'construction'|'indoorPools'|'lifts'|'staircases'|'balconies'|'terrain'|'services'|'objects'|'accesses'|'chimneys'|'externalStairs'>&{schema:2;buildings:Structure[]};

export function roofRise(r:Roof){
  return r.rise??Math.tan(r.pitchDegrees!*Math.PI/180)*((r.ridgeAxis==='y'?r.width:r.depth)/(r.kind==='flat'?1:2)+(r.kind==='flat'?2:1)*r.overhang);
}
export function checkRoof(r:Roof){
  const mm=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
  if(r?.finish!==undefined)validateFinish(r.finish);
  if(!r||Object.keys(r).some(k=>!['finish','id','kind','ridgeLength','ridgeAxis','x','y','width','depth','eaveElevation','overhang','rise','pitchDegrees','estimated'].includes(k))||
    typeof r.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(r.id)||!['gable','hip','flat'].includes(r.kind)||
    (r.kind==='hip'?!mm(r.ridgeLength!,1,(r.ridgeAxis==='x'?r.width:r.depth)+2*r.overhang-1):r.ridgeLength!==undefined)||!['x','y'].includes(r.ridgeAxis)||
    ![r.x,r.y,r.width,r.depth].every(Number.isFinite)||!mm(r.x*2,-220000,220000)||!mm(r.y*2,-220000,220000)||!mm(r.width*2,1,420000)||!mm(r.depth*2,1,420000)||
    !mm(r.eaveElevation,-50000,56000)||!mm(r.overhang,0,10000)||typeof r.estimated!=='boolean'||
    (r.rise===undefined)===(r.pitchDegrees===undefined)||
    (r.pitchDegrees!==undefined&&(!Number.isFinite(r.pitchDegrees)||(r.kind==='flat'?r.pitchDegrees<0:r.pitchDegrees<=0)||r.pitchDegrees>=90))||
    !Number.isFinite(roofRise(r))||(r.kind==='flat'?roofRise(r)<0:roofRise(r)<=0)||roofRise(r)>50000)throw Error('invalid-roof');
}
export function roofVertices(r:Roof){
  const x=r.x-r.overhang,y=r.y-r.overhang,w=r.width+2*r.overhang,d=r.depth+2*r.overhang;
  const alongX=r.ridgeAxis==='x';
  const length=alongX?w:d;
  return [0,1].flatMap(side=>[0,.5,1].flatMap(t=>{
    const end=t===.5&&r.kind==='hip' ? length/2+(side-.5)*r.ridgeLength! : side*length;
    return [
    (x+(alongX?end:w*t))/1000,(r.eaveElevation+(r.kind==='flat'?t*roofRise(r):t===.5?roofRise(r):0))/1000,(y+(alongX?d*t:end))/1000
    ];
  }));
}
// Same four planes as the rendered triangles. Coordinates and height in mm.
export function roofHeight(r:Roof,p:{x:number;y:number}){
  const x=Math.abs(p.x-r.x-r.width/2),y=Math.abs(p.y-r.y-r.depth/2);
  const a=r.ridgeAxis==='x',along=a?x:y,across=a?y:x;
  const length=(a?r.width:r.depth)/2+r.overhang,span=(a?r.depth:r.width)/2+r.overhang;
  if(along>length||across>span)return Infinity;
  if(r.kind==='flat')return r.eaveElevation+roofRise(r)*((a?p.y-r.y:p.x-r.x)+r.overhang)/(2*span);
  const end=r.kind==='hip'?(length-along)/(length-r.ridgeLength!/2):1;
  return r.eaveElevation+roofRise(r)*Math.min(end,1-across/span);
}
export function clearance(roofs:Roof[],point:{x:number;y:number},floor:number,radius=0){
  let limit=Infinity;
  for(const r of roofs){
    if(r.eaveElevation+roofRise(r)<floor)continue;
    // Clip the footprint to each roof. Even a narrow overhang between
    // corners can restrict headroom. The lowest plane wins at an overlap.
    const left=Math.max(point.x-radius,r.x-r.overhang),right=Math.min(point.x+radius,r.x+r.width+r.overhang);
    const top=Math.max(point.y-radius,r.y-r.overhang),bottom=Math.min(point.y+radius,r.y+r.depth+r.overhang);
    if(left>right||top>bottom)continue;
    for(const x of [left,right])for(const y of [top,bottom])limit=Math.min(limit,roofHeight(r,{x,y})-floor);
  }
  return limit;
}

// Close the underside only at a matching attic floor. The opening in this
// rim keeps the whole floor (including any ladder cut-outs) untouched.
export function soffit(r:Roof,level:SiteLevel){
  if(level.kind!=='attic'||level.elevation!==r.eaveElevation||!level.floor.rooms.length)return [];
  const b=coreBoundsOf(level.floor);
  if(b.x!==r.x||b.y!==r.y||b.width!==r.width||b.height!==r.depth)return [];
  const {rooms}=level.floor;
  const x0=r.x-r.overhang,x1=r.x+r.width+r.overhang,y0=r.y-r.overhang,y1=r.y+r.depth+r.overhang;
  const left=Math.min(...rooms.map(q=>q.x)),right=Math.max(...rooms.map(q=>q.x+q.width));
  const top=Math.min(...rooms.map(q=>q.y)),bottom=Math.max(...rooms.map(q=>q.y+q.depth));
  return [[x0,y0,x1,top],[x0,bottom,x1,y1],[x0,top,left,bottom],[right,top,x1,bottom]];
}
// A north-facing ladder needs an opening in the gable, even with an overhang.
// Keep the independent wall sketch when the roof has a different footprint.
export function ladderGable(annex:Outbuilding){
  const level=annexAtticLevel(annex);
  if(!level||!annex.attic)return;
  const {x,y,width,height}=coreBoundsOf(level.floor);
  const roofs=annex.roofs??legacyRoof(level.floor,annex.floor.wallHeight,annex.attic);
  const match=roofs.find(r=>r.kind==='gable'&&r.ridgeAxis==='y'&&r.x===x&&r.y===y&&
    r.width===width&&r.depth===height&&r.eaveElevation===level.elevation);
  const overhang=match?.overhang??0;
  return {left:x-overhang,right:x+width+overhang,rise:match?roofRise(match):annex.attic.rise};
}

function legacyRoof(floor:Building,eaveElevation:number,attic?:AnnexAttic):Roof[]{
  if(!floor.rooms.length)return [];
  const {x,y,width,height}=coreBoundsOf(floor);
  return [{id:'roof',kind:'gable',ridgeAxis:'y',x,y,width,depth:height,eaveElevation,overhang:200,
    rise:attic?.rise??Math.min(3000,Math.max(1200,(width+400)*.24)),estimated:true}];
}

// The compatibility view exists only at the API boundary. Persist each floor once.
export function toSite(b:Building):Site{
  const {levels=[],outbuildings=[],construction,indoorPools,lifts,staircases,balconies,terrain,services,objects,accesses,chimneys,externalStairs,roofs,...floor}=b;
  const owned=(id?:string)=>levels.filter(l=>l.buildingId===id).map(({buildingId,...l})=>l);
  const main=owned();
  const top=main.find(l=>l.kind==='attic')??main.filter(l=>l.elevation>0).sort((a,b)=>b.elevation-a.elevation)[0];
  const base=top?top.elevation+(top.kind==='attic'?0:top.floor.wallHeight):floor.wallHeight;
  const buildings:Structure[]=[{id:'main',name:'',levels:[{id:'ground',name:'',kind:'ground',elevation:0,floor},...main],
    roofs:roofs??legacyRoof(top?.floor??floor,base)}];
  for(const o of outbuildings){
    const attic=annexAtticLevel(o);
    buildings.push({id:o.id,name:o.name,dimensionsEstimated:o.dimensionsEstimated,
      levels:[{id:o.id,name:o.name,kind:'ground',elevation:0,floor:o.floor},...(attic?[attic]:[]),...owned(o.id)],
      roofs:o.roofs??legacyRoof(attic?.floor??o.floor,o.floor.wallHeight,o.attic),ladder:o.attic?{
        levelId:o.attic.id,doorId:o.attic.doorId,width:o.attic.ladderWidth,gableRise:o.attic.rise,estimated:o.attic.dimensionsEstimated
      }:undefined});
  }
  return {schema:2,buildings,construction,indoorPools,lifts,staircases,balconies,terrain,services,objects,accesses,chimneys,externalStairs};
}

export function projectView(site:Site):Building{
  const {schema,buildings,...links}=site;
  const [main,...others]=buildings;
  if(schema!==2||main.id!=='main'||main.levels[0].id!=='ground')throw Error('invalid-site');
  const levels:Level[]=[];
  const ids=new Set<string>();
  for(const s of buildings){
    const [ground,...rest]=s.levels;
    if(new Set(s.levels.map(l=>l.elevation)).size!==s.levels.length)throw Error('duplicate-elevation');
    if(ground.kind!=='ground'||ground.elevation!==0||!Array.isArray(s.roofs)||s.roofs.length>50||
      new Set(s.roofs.map(r=>r.id)).size!==s.roofs.length)throw Error('invalid-structure');
    s.roofs.forEach(checkRoof);
    for(const l of s.levels){
      if(ids.has(l.id)||Object.keys(l.floor).some(k=>!['schema','rooms','openings','wallHeight','wallThickness','exteriorWallThickness','bays','materials','wallSpecs','assemblies'].includes(k)))throw Error('invalid-site-level');
      for(const a of l.floor.assemblies??[]){
        checkIncluded(l.floor,site.construction,l.id,a);
        if(a.phase==='remove')continue;
        if(l.kind==='attic'&&a.kind==='ceiling')throw Error('unsupported-attic-ceiling');
        if(a.kind==='ceiling'){
          const existing=site.construction?.assignments.find(v=>v.target.kind==='ceiling'&&v.target.owner===l.id&&v.target.id===a.roomId);
          if(existing&&(existing.reference!=='suspended'||existing.thickness!==a.depth))throw Error('incompatible-ceiling');
        }
      }
      ids.add(l.id);
    }
    for(const l of rest){
      if(l.kind==='ground')throw Error('duplicate-ground');
      if(l.id!==s.ladder?.levelId)levels.push({...l,kind:l.kind,...(s===main?{}:{buildingId:s.id})});
    }
  }
  const outbuildings=others.map(s=>{
    const atticLevel=s.levels.find(l=>l.id===s.ladder?.levelId);
    if(s.id==='main'||s.levels[0].id!==s.id||s.ladder&&atticLevel?.kind!=='attic')throw Error('invalid-annex');
    const door=atticLevel?.floor.openings.find(d=>d.id===s.ladder?.doorId);
    if(s.ladder&&!door)throw Error('missing-ladder-door');
    const attic=s.ladder?{id:s.ladder.levelId,name:atticLevel!.name,rise:s.ladder.gableRise,doorId:s.ladder.doorId,
      doorWidth:door!.width,doorHeight:door!.height,ladderWidth:s.ladder.width,dimensionsEstimated:s.ladder.estimated}:undefined;
    return {id:s.id,name:s.name,dimensionsEstimated:s.dimensionsEstimated!,floor:s.levels[0].floor,
      roofs:s.roofs,attic,atticLevel:atticLevel as Level|undefined};
  });
  return decode(JSON.stringify({...main.levels[0].floor,...links,roofs:main.roofs,
    ...(levels.length?{levels}:{}),...(outbuildings.length?{outbuildings}:{})}));
}
