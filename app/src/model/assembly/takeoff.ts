import {rules,type Layout} from './layout.ts';
import {area,type Rect} from './geometry.ts';

export type Line={item:string;unit:'m²'|'m'|'kg'|'pcs';net:number;purchase:number;purchaseUnit:'m²'|'m'|'kg'|'pcs';stock?:number;pieces?:number;loss?:number;estimated:boolean};
const round=(n:number)=>Math.round(n*1000)/1000;

// No rotation. Reuse only full rectangular tails from the same material,
// layer stock and orientation. Cutouts are waste, never loose extra sheets.
export function sheetPlan(l:Layout){
  const {boardWidth:w,boardLength:h}=l.spec;
  const free:(Rect&{stock:number})[]=[];
  const reused:Layout['sheets']=[];
  const boards:{id:string;reused:boolean;x:number;y:number;w:number;h:number;cuts:Rect[]}[][]=[];
  for(const b of [...l.sheets].sort((a,b)=>area(b)-area(a))){
    // Tiny cuts and stacked offcuts must not consume saved tails.
    const eligible=b.h>=rules.wallStagger&&b.w>=100&&!reused.some(a=>
      a.layer===b.layer&&a.side===b.side&&a.x<b.x+b.w&&b.x<a.x+a.w&&
      (Math.abs(a.y+a.h-b.y)<.001||Math.abs(b.y+b.h-a.y)<.001));
    const i=eligible?free.findIndex(f=>f.w+.001>=b.w&&f.h+.001>=b.h):-1;
    const f=i<0?{x:0,y:0,w,h,stock:boards.length}:free.splice(i,1)[0];
    if(i<0)boards.push([]);else reused.push(b);
    boards[f.stock].push({id:b.id,reused:i>=0,x:f.x,y:f.y,w:b.w,h:b.h,
      cuts:b.cuts.map(r=>({...r,x:f.x+r.x-b.x,y:f.y+r.y-b.y}))});
    for(const piece of [{...f,x:f.x+b.w,w:f.w-b.w,h:b.h},{...f,y:f.y+b.h,h:f.h-b.h}]){
      if(piece.h>=rules.wallStagger&&piece.w>=100)free.push(piece);
    }
  }
  return boards;
}
function lengths(cuts:number[],stock:number){
  const remaining:number[]=[];let whole=0;
  for(const n of [...cuts].sort((a,b)=>b-a)){
    whole+=Math.floor(n/stock);const tail=n%stock;if(tail<.001)continue;
    const i=remaining.findIndex(v=>v+.001>=tail);
    if(i<0)remaining.push(stock-tail);else remaining[i]-=tail;
  }
  return whole+remaining.length;
}
export function takeoff(l:Layout){
  const {spec:s,parts,sheets}=l,lines:Line[]=[],factor=1+s.allowance/100;
  const sum=(kind:string)=>parts.reduce((n,p)=>p.kind===kind?n+area(p)/1e6:n,0);
  const surface=sum('board'),unit=s.boardWidth*s.boardLength/1e6,count=sheetPlan(l).length;
  const quantity=(item:string,net:number,u:Line['unit'],estimated=true)=>{
    if(net>0)lines.push({item,unit:u,net:round(net),purchase:Math.ceil(net*factor),purchaseUnit:u,estimated});
  };
  lines.push({item:'board',net:round(surface),unit:'m²',pieces:sheets.length,stock:count,purchase:Math.ceil(count*factor),
    purchaseUnit:'pcs',loss:round(Math.max(0,count*unit-surface)),estimated:s.estimated});
  const profiles=new Map<string,number[]>();
  for(const p of parts)if(p.kind==='frame'){
    const cuts=profiles.get(p.material)??[];cuts.push(p.axis==='u'?p.w:p.h);profiles.set(p.material,cuts);
  }
  let perimeter=0;
  for(const [item,cuts] of profiles){
    const net=cuts.reduce((a,b)=>a+b,0)/1000,stock=lengths(cuts,s.stockLength);
    if(item.startsWith('U'))perimeter+=net;
    lines.push({item,net:round(net),unit:'m',pieces:cuts.length,stock,loss:round(Math.max(0,stock*s.stockLength/1000-net)),
      purchase:Math.ceil(stock*factor),purchaseUnit:'pcs',estimated:s.estimated||cuts.some(n=>n>s.stockLength)});
  }
  const hangers=parts.filter(p=>p.kind==='hanger').length;
  quantity('hanger',hangers,'pcs',false);quantity('connector',l.connectors,'pcs',false);
  quantity('anchor',hangers+Math.ceil(perimeter*1000/rules.assumptions.trackAnchorPitch),'pcs');
  quantity('insulation',sum('insulation'),'m²',s.estimated);
  if(s.kind==='bonded')quantity('adhesive',surface*rules.adhesiveKg,'kg');
  else quantity('screw',Math.ceil(surface*(s.kind==='ceiling'?rules.assumptions.ceilingScrewsPerM2:rules.assumptions.screwsPerM2)),'pcs');
  quantity('tape',l.joints/1000,'m');
  quantity('filler',surface*rules.assumptions.fillerKgPerM2,'kg');
  return lines;
}
export type Report={id:string;roomId:string;levelId:string;phase:string;spec:Layout['spec'];lines:Line[];warnings:string[]};
export function totals(reports:Report[]){
  const entries=new Map<string,Line>();
  for(const r of reports)for(const l of r.lines){
    const s=r.spec;
    const key=l.item==='board'?[s.materialId,s.boardThickness,s.boardWidth,s.boardLength].join(' · '):
      l.item==='insulation'?String(s.insulation):['CW','UW','CD','UD'].includes(l.item)?
      [s.stockLength,l.item.endsWith('W')?s.depth-s.layers*s.boardThickness*(s.kind==='partition'?2:1):27].join(' · '):'';
    const id=l.item+(key?' · '+key:'');
    const old=entries.get(id);
    if(!old)entries.set(id,{...l,item:id});
    else{
      for(const field of ['net','stock','pieces','loss','purchase'] as const)if(l[field]!==undefined)old[field]=round((old[field]??0)+l[field]!);
      old.estimated||=l.estimated;
    }
  }
  return [...entries.values()];
}
