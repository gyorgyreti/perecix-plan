import {interiorSymbol} from './models/interior-symbol.mjs';
import {catalog,resolve} from './catalog.mjs';

// A plan symbol may be authored independently of the 3D mesh, but uses the
// same dimensions, local origin, handedness and structural parameters.
function roundedPolygon(points,r){
  const corners=points.map((p,i)=>{const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
    const near=q=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]),s=Math.min(r,d*.42)/d;return [p[0]+(q[0]-p[0])*s,p[1]+(q[1]-p[1])*s]};
    return {p,a:near(a),b:near(b)};});
  return corners.map(({p,a,b},i)=>`${i?'L':'M'}${a.join(' ')} Q${p.join(' ')} ${b.join(' ')}`).join(' ')+'Z';
}
function bathSymbol(id,input){
  const p=resolve(catalog.find(d=>d.id===id).fields,input),w=p.width,h=p.depth,line=Math.min(18,w*.018,h*.018),ink='#49534f',surface='#f3f5f2',inner='#ffffff';
  const shape=(d,fill=surface,strokeWidth=line)=>({d,fill,stroke:ink,strokeWidth});
  const xy=(x,y)=>`${x*w} ${y*h}`;
  const r=Math.min(w,h)*.022,cx=w*.32,cy=h*.34;
  const drain=`M${cx-r} ${cy} a${r} ${r} 0 1 0 ${r*2} 0 a${r} ${r} 0 1 0 ${-r*2} 0Z`;
  if(id==='corner-bath')return [
    shape(`M0 0 L${w} 0 A${w} ${h} 0 0 1 0 ${h} Z`),
    shape(`M${xy(.105,.22)} Q${xy(.105,.10)} ${xy(.23,.10)} L${xy(.70,.10)} Q${xy(.86,.10)} ${xy(.81,.25)} C${xy(.69,.56)} ${xy(.53,.71)} ${xy(.25,.81)} Q${xy(.105,.86)} ${xy(.105,.70)} Z`,inner,line*.8),
    shape(drain,'#c4cece',line*.7)
  ];
  return [shape(roundedPolygon([[0,0],[w,0],[w,h],[0,h]],Math.min(w,h)*.06)),shape(roundedPolygon([[w*.08,h*.12],[w*.92,h*.12],[w*.92,h*.88],[w*.08,h*.88]],Math.min(w,h)*.26),inner,line*.8),shape(drain,'#c4cece',line*.7)];
}
function sanitarySymbol(id,input){
  const p=resolve(catalog.find(d=>d.id===id).fields,input),w=p.width,h=p.depth,line=Math.min(18,w*.035,h*.035),ink='#49534f',surface='#f3f5f2',inner='#ffffff';
  const result=[],path=(d,fill=surface,strokeWidth=line)=>result.push({d,fill,stroke:ink,strokeWidth});
  const rect=(x,y,a,b,r,fill=surface)=>path(roundedPolygon([[x,y],[x+a,y],[x+a,y+b],[x,y+b]],r),fill);
  const oval=(x,y,rx,ry,fill=inner)=>path(`M${x-rx} ${y} a${rx} ${ry} 0 1 0 ${2*rx} 0 a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`,fill,line*.8);
  if(id==='wc'){
    const tank=p.mount==='tank',start=tank?.22*h:0,depth=h-start;
    if(tank)rect(.04*w,0,.92*w,.25*h,.055*w);
    path(`M${.12*w} ${start} H${.88*w} Q${w} ${start} ${w} ${start+.24*depth} V${start+.46*depth} C${w} ${start+.84*depth} ${.76*w} ${h} ${.5*w} ${h} C${.24*w} ${h} 0 ${start+.84*depth} 0 ${start+.46*depth} V${start+.24*depth} Q0 ${start} ${.12*w} ${start}Z`);
    oval(w*.5,start+depth*.55,w*.40,depth*.40,'#ffffff');oval(w*.5,start+depth*.56,w*.30,depth*.30,'#e5eaea');
    return result;
  }
  if(id==='basin'||id==='bath-vanity'){
    const ovalShape=p.shape==='oval',n=p.bowls??1,cell=w/n;
    for(let i=0;i<n;i++){
      const x=i*cell,c=x+cell/2;
      if(ovalShape)oval(c,h*.5,cell*.5,h*.5,surface);else rect(x,0,cell,h,Math.min(cell,h)*.08);
      if(ovalShape)oval(c,h*.57,cell*.39,h*.33);else rect(x+cell*.09,h*.25,cell*.82,h*.65,Math.min(cell,h)*.17,inner);
      oval(c,h*.6,Math.min(cell,h)*.035,Math.min(cell,h)*.035,'#c4cece');
      if(p.tap!=='none'){const r=Math.min(cell,h)*.055;oval(c,h*.135,r,r,'#c4cece');rect(c-r*.42,h*.13,r*.84,h*.18,r*.25,'#c4cece');}
    }return result;
  }
  if(id==='tap'){
    rect(0,0,w,h*.26,Math.min(w,h)*.1,'#c4cece');oval(w*.5,h*.21,w*.17,h*.17,'#aebdbd');rect(w*.42,h*.21,w*.16,h*.79,Math.min(w,h)*.06,'#c4cece');return result;
  }
  return null;
}
function laundrySymbol(id,input){
  const p=resolve(catalog.find(d=>d.id===id).fields,input),w=p.width,h=p.depth,line=Math.min(18,w*.025,h*.025),ink='#49534f',surface='#f3f5f2',r=Math.min(w,h)*.32,cx=w/2,cy=h*.47;
  const circle=(r,fill)=>({d:`M${cx-r} ${cy} a${r} ${r} 0 1 0 ${2*r} 0 a${r} ${r} 0 1 0 ${-2*r} 0Z`,fill,stroke:ink,strokeWidth:line*.75});
  return [{d:roundedPolygon([[0,0],[w,0],[w,h],[0,h]],Math.min(w,h)*.035),fill:surface,stroke:ink,strokeWidth:line},
    {d:`M0 ${h*.84} H${w}`,fill:'none',stroke:ink,strokeWidth:line*.75},circle(r,'#d7dfdc'),circle(r*.85,'#f9faf9')];
}
function showerSymbol(id,input){
  const p=resolve(catalog.find(d=>d.id===id).fields,input),w=p.width,h=p.depth,line=Math.min(15,w*.025,h*.025),ink='#49534f',result=[];
  const draw=(d,fill='none',stroke=ink,strokeWidth=line)=>result.push({d,fill,stroke,strokeWidth});
  const rect=(x,y,a,b,fill,stroke=ink)=>draw(`M${x} ${y}h${a}v${b}h${-a}Z`,fill,stroke);
  if(id==='shower-niche'){
    const drain=Math.min(.10*h,45);
    // Open tiled floor: only edges, drain and existing glazing are drawn.
    draw(`M0 ${h}V0H${w}V${h}`,'none','#a6b0a9',line*.7);
    rect(0,0,w,drain,'#c4cece');
    for(let i=1;i<13;i++)draw(`M${w*i/13} ${drain*.2}v${drain*.6}`,'none','#788782',line*.55);
    rect(0,h*.965,w*.42,h*.035,'#dbe8e9','#627d80');
    draw(`M${w*.42} ${h}H${w}`,'none','#a6b0a9',line*.55);
  }else if(id==='shower-fixture'){
    rect(0,0,w,h*.28,'#d8dfdf');
    rect(w*.46,h*.13,w*.08,h*.61,'#c4cece');
    const cx=w*.5,cy=h*.73,rx=w*.47,ry=h*.27;
    draw(`M${cx-rx} ${cy} a${rx} ${ry} 0 1 0 ${2*rx} 0 a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`,'#eff3f3','#627d80');
  }
  return result;
}
export function planSymbol(id,input={}){
  if(['rug','curtain','plant','pool','fireplace','sauna'].includes(id))return interiorSymbol(id,resolve(catalog.find(o=>o.id===id).fields,input));
  if(id==='shower-niche'||id==='shower-fixture')return showerSymbol(id,input);
  if(id==='washer'||id==='dryer')return laundrySymbol(id,input);
  if(id==='corner-bath'||id==='bath')return bathSymbol(id,input);
  if(['wc','basin','bath-vanity','tap'].includes(id))return sanitarySymbol(id,input);
  if(id!=='sofa')return null;
  const p=resolve(catalog.find(d=>d.id===id).fields,input),w=p.width,d=p.depth,n=p.seats;
  const short=(p.layout==='straight'||n===1||(n===2&&['U','C'].includes(p.layout)))?d:.55*d,cell=w/n,left=p.layout==='L'?p.side==='left':p.layout!=='straight',right=p.layout==='L'?p.side==='right':p.layout!=='straight';
  const outline=[[0,0],[w,0],[w,short]];
  if(right&&short<d)outline.push([w,d],[w-cell,d],[w-cell,short]);
  if(left&&short<d)outline.push([cell,short],[cell,d],[0,d]);else outline.push([0,short]);
  // Avoid repeated or collinear corner points on the same straight edge.
  const clean=outline.filter((q,i,a)=>{const r=a[(i+1)%a.length];return q[0]!==r[0]||q[1]!==r[1]});
  const ink='#49534f',outer='#e4e9e5',upholstery='#f3f5f2',seams='#c7d0ca',radius=Math.min(48,w*.04,d*.06),line=Math.min(18,w*.009,d*.018);
  const result=[{d:roundedPolygon(clean,radius),fill:outer,stroke:ink,strokeWidth:line}];
  const rect=(x,y,a,b,fill,stroke=ink)=>{if(a>0&&b>0)result.push({d:roundedPolygon([[x,y],[x+a,y],[x+a,y+b],[x,y+b]],Math.min(radius*.7,a*.18,b*.18)),fill,stroke,strokeWidth:line*.75});};
  rect(w*.065,d*.018,w*.87,d*.13,seams);
  for(let i=0;i<n;i++){
    const end=(i===0&&left)||(i===n-1&&right)?d:short;
    const x=i*cell+(i===0?.073*w:.016*cell),to=(i+1)*cell-(i===n-1?.073*w:.016*cell);
    rect(x,d*.175,to-x,end-d*.195,upholstery);
  }
  rect(w*.012,d*.04,w*.048,(left&&p.layout==='C'?d:short)-d*.07,seams);
  rect(w*.94,d*.04,w*.048,(right&&p.layout==='C'?d:short)-d*.07,seams);
  return result;
}
