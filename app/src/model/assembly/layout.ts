import {check,type Plane,type Rect,type Assembly} from './host.ts';

// Local axes: u along the host, v up the wall (along the ceiling), d into the room.
export type Part=Rect&{id:string;material:string;kind:'board'|'frame'|'hanger'|'insulation'|'dab';d:number;depth:number;axis?:'u'|'v';sheet?:string;layer?:number};
export type Sheet=Rect&{id:string;layer:number;side:number;cuts:Rect[]};
export type Layout={spec:Assembly;plane:Plane;parts:Part[];sheets:Sheet[];warnings:string[];joints:number;connectors:number};
export const rules={id:'drywall-v1',wallStagger:400,ceilingPitch:400,carrierPitch:1000,hangerPitch:900,adhesiveKg:4,
  sources:{
    walls:'https://www.rigips.hu/dokumentumok/kiadvany/kivitelezoi-kezikonyv-2023-1.pdf#page=138',
    ceiling:'https://www.rigips.hu/almennyezet-epitese',
    bonded:'https://www.rigips.hu/gyakran-ismetelt-kerdesek/Mik-a-szarazvakolat-kesz%C3%ADtesenek-fobb-szabalyai',
    adhesive:'https://www.rigips.hu/termekek/glettek-es-vakolatok/rifix'
  },
  assumptions:{cornerClearance:100,screwsPerM2:16,ceilingScrewsPerM2:20,trackAnchorPitch:600,fillerKgPerM2:.3}
};
const valid=(r:Rect)=>r.w>.00001&&r.h>.00001;
const endX=(r:Rect)=>r.x+r.w,endY=(r:Rect)=>r.y+r.h;
export const area=(r:Rect)=>r.w*r.h;
function intersection(a:Rect,b:Rect){
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
  return {x,y,w:Math.min(endX(a),endX(b))-x,h:Math.min(endY(a),endY(b))-y};
}
export function subtract(r:Rect,holes:Rect[]){
  return holes.reduce((list,h)=>list.flatMap(a=>{
    const cut=intersection(a,h);
    if(!valid(cut))return [a];
    return [{...a,h:cut.y-a.y},{...a,y:endY(cut),h:endY(a)-endY(cut)},
      {x:a.x,y:cut.y,w:cut.x-a.x,h:cut.h},{x:endX(cut),y:cut.y,w:endX(a)-endX(cut),h:cut.h}].filter(valid);
  }),[r]);
}
const unique=(values:number[])=>[...new Set(values)].sort((a,b)=>a-b);
function stations(length:number,pitch:number,margin:number){
  const start=Math.min(length/2,margin),run=length-2*start,count=Math.ceil(run/pitch);
  return Array.from({length:count+1},(_,i)=>start+run*i/(count||1));
}
function ranges(lines:number[]){
  return lines.slice(1).map((end,i)=>[lines[i],end-lines[i]]);
}
// Find two repeating joint grids. Only a clear grid may cross an opening.
function columns(width:number,board:number,holes:Rect[],double:boolean){
  const edges=holes.flatMap(h=>[h.x,endX(h)]);
  for(let delta=0;delta<board;delta+=25){
    const first=board-delta;
    const offsets=[first,first>board/2?first-board/2:first+board/2];
    const grids=offsets.map(start=>{
      const cuts=[0];
      for(let x=start;x<width-.001;x+=board)cuts.push(x);
      return [...cuts,width];
    });
    if(grids.slice(0,double?2:1).every(grid=>grid.slice(1,-1).every(x=>x>=100&&width-x>=100&&edges.every(e=>Math.abs(e-x)>=rules.assumptions.cornerClearance))))return grids;
  }
  throw Error('opening-grid');
}
function rows(height:number,length:number,odd:boolean,corners:number[],exclude:number[]=[]){
  if(height<=length)return [0,height];
  const min=rules.wallStagger;
  const first=odd?min:length;
  for(let shift=0;shift<=length-min;shift+=25){
    const start=first+(odd?shift:-shift),lines=[0];
    for(let y=start;y<height;y+=length)lines.push(y);
    if(height-lines.at(-1)!<min)continue;
    if(lines.slice(1).every(y=>corners.every(z=>Math.abs(y-z)>=rules.assumptions.cornerClearance)&&exclude.every(z=>Math.abs(y-z)>=min)))return [...lines,height];
  }
  throw Error('joint-grid');
}
export function layout(spec:Assembly,plane:Plane):Layout{
  const {width:w,height:h,holes}=plane,{layers,depth,boardThickness:t,boardWidth:b,boardLength:l,kind}=spec;
  const ceiling=kind==='ceiling',both=kind==='partition',bond=kind==='bonded',cd=ceiling||kind==='direct';
  check(w>0&&h>0&&w<=30000&&h<=30000&&holes.length<=64&&(!bond||h<=l));
  const parts:Part[]=[],sheets:Sheet[]=[],warnings:string[]=[];
  if(plane.curve)warnings.push('curve');
  const base=both?t*layers:0,back=depth-layers*t;
  const all={x:0,y:0,w,h};
  const add=(part:Omit<Part,'id'>,id:string)=>{
    if(!valid(part)||part.depth<=0)return;
    check(parts.length<12000);parts.push({...part,id:spec.id+'/'+id});
  };
  const grids=columns(w,b,ceiling?[]:holes,both||layers>1);
  const corners=ceiling?[]:holes.flatMap(o=>[o.y,endY(o)]).filter(y=>y>0&&y<h);
  const a=rows(h,l,false,corners),z=rows(h,l,true,corners,a.slice(1,-1));
  const studLines=[0,w],crossLines=[0,h];
  let joints=0,connectors=0;
  for(let side=0;side<=(both?1:0);side++)for(let layer=0;layer<layers;layer++){
    const shift=(layer+side)%2,cols=grids[shift];
    studLines.push(...cols);
    for(const [i,[x,width]] of ranges(cols).entries()){
      const seams=(i+shift)%2?z:a;
      crossLines.push(...seams);
      if(layer===layers-1&&x>0)joints+=subtract({x,y:0,w:.001,h},holes).reduce((n,r)=>n+r.h,0);
      for(const [j,[y,height]] of ranges(seams).entries()){
        const blank={x,y,w:width,h:height},cuts=subtract(blank,holes);
        if(!cuts.length)continue;
        if(layer===layers-1&&y>0)joints+=subtract({x,y,w:width,h:.001},holes).reduce((n,r)=>n+r.w,0);
        const id=spec.id+'/sheet/'+[side,layer,i,j].join('/');
        sheets.push({...blank,id,side,layer,cuts});
        for(const [k,r] of cuts.entries())add({...r,kind:'board',material:spec.materialId,layer,sheet:id,
          d:side?base-(layer+1)*t:back+layer*t,depth:t},'panel/'+[side,layer,i,j,k].join('/'));
      }
    }
  }
  const place=(x:number,y:number,d:number,depth:number,kind:'hanger'|'dab',size:number)=>{
    const rect={x:x-size/2,y:y-size/2,w:size,h:size};
    if(holes.some(h=>valid(intersection(rect,h))))return;
    add({...rect,kind,material:kind,d,depth},kind+'/'+x+'/'+y);
  };
  if(bond){
    if(spec.dabs)for(const x of stations(w,350,Math.min(65,w/2)))for(const y of stations(h,600,65))place(x,y,0,back,'dab',Math.min(86,w,h));
  }else{
    const track=cd?'UD':'UW',upright=cd?'CD':'CW',gauge=cd?27:back-base;
    const member=(axis:'u'|'v',s:number,start:number,end:number,material:string,d:number,thick:number,face:number,tag:string)=>{
      const horizontal=axis==='u',limit=horizontal?h:w;
      face=Math.min(face,limit);
      const at=Math.max(0,Math.min(limit-face,s-face/2));
      const rect=horizontal?{x:start,y:at,w:end-start,h:face}:{x:at,y:start,w:face,h:end-start};
      for(const [i,r] of subtract(rect,holes).entries())add({...r,kind:'frame',axis,material,d,depth:thick},tag+'/'+i);
    };
    for(const y of [0,h])member('u',y,0,w,track,back-gauge,gauge,27,'track/'+y);
    if(ceiling){
      for(const x of [0,w])member('v',x,0,h,track,back-gauge,gauge,27,'edge/'+x);
      for(const [i,o] of holes.entries()){
        for(const x of [o.x-13.5,endX(o)+13.5])if(x>=0&&x<=w)
          member('v',x,o.y,endY(o),track,back-gauge,gauge,27,'return/'+i+'/v/'+x);
        for(const y of [o.y-13.5,endY(o)+13.5])if(y>=0&&y<=h)
          member('u',y,o.x,endX(o),track,back-gauge,gauge,27,'return/'+i+'/u/'+y);
      }
      if(holes.length)warnings.push('cutout');
      const carriers=stations(w,rules.carrierPitch,150);
      for(const x of carriers){
        member('v',x,0,h,'CD',back-54,27,60,'carrier/'+x);
        for(const y of stations(h,rules.hangerPitch,400))place(x,y,0,back-54,'hanger',18);
      }
      const supports=unique(crossLines).flatMap((v,i,seq)=>i===0?[]:stations(v-seq[i-1],rules.ceilingPitch,0).map(k=>seq[i-1]+k));
      for(const y of unique(supports).slice(1,-1)){
        member('u',y,0,w,'CD',back-27,27,60,'cross/'+y);connectors+=carriers.filter(x=>!holes.some(o=>x>=o.x&&x<=endX(o)&&y>=o.y&&y<=endY(o))).length;
      }
    }else{
      const positions=unique(studLines);
      const studs=unique(ranges(positions).flatMap(([x,len])=>stations(len,b/2,0).map(k=>k+x)));
      for(const x of studs){
        member('v',x,0,h,upright,back-gauge,gauge,50,'stud/'+x);
        if(cd)for(const y of stations(h,900,250))place(Math.min(w-15,Math.max(15,x)),y,0,back-gauge,'hanger',24);
      }
      for(const [i,o] of holes.entries()){
        for(const x of [o.x-25,endX(o)+25])if(x>=0&&x<=w&&!studs.some(p=>Math.abs(p-x)<.1))
          member('v',x,0,h,upright,back-gauge,gauge,50,'jamb/'+i+'/'+x);
        for(const y of [o.y-14,endY(o)+14])if(y>=0&&y<=h)
          member('u',y,o.x,endX(o),track,back-gauge,gauge,28,'header/'+i+'/'+y);
      }
      if(holes.length)warnings.push('jamb');
    }
    if(spec.insulation)for(const [i,r] of subtract(all,holes).entries())
      add({...r,d:base,depth:spec.insulation,material:'insulation',kind:'insulation'},'insulation/'+i);
  }
  if(parts.some(p=>p.kind==='frame'&&(p.axis==='u'?p.w:p.h)>spec.stockLength))warnings.push('overlength');
  return {spec,plane,parts,sheets,warnings,joints,connectors};
}
