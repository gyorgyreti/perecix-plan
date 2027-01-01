import {catalog,resolve} from './catalog.mjs';

// A plan symbol may be authored independently of the 3D mesh, but uses the
// same dimensions, local origin, handedness and structural parameters.
function roundedPolygon(points,r){
  const corners=points.map((p,i)=>{const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
    const near=q=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]),s=Math.min(r,d*.42)/d;return [p[0]+(q[0]-p[0])*s,p[1]+(q[1]-p[1])*s]};
    return {p,a:near(a),b:near(b)};});
  return corners.map(({p,a,b},i)=>`${i?'L':'M'}${a.join(' ')} Q${p.join(' ')} ${b.join(' ')}`).join(' ')+'Z';
}
export function planSymbol(id,input={}){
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
