import type {Finish} from './model';

// All textures are periodic. Height is linear data, independent of tint.
const fract=(x:number)=>x-Math.floor(x);
const noise=(x:number,y:number)=>fract(Math.sin(x*127.1+y*311.7)*43758.5453);
const tau=2*Math.PI;
export function defaultGrout(p:Finish['pattern']){
  return {stone:10,brick:8,tile:3,subway:2,wood:1,laminate:1,parquet:1,solid:0,plaster:0}[p];
}
export function defaultRoughness(p:Finish['pattern']){
  return {stone:.88,brick:.85,tile:.34,subway:.25,wood:.62,laminate:.44,parquet:.5,solid:.8,plaster:.94}[p];
}
export function defaultRelief(p:Finish['pattern']){
  return {stone:7,brick:4,tile:2,subway:3,wood:1,laminate:.6,parquet:1,solid:0,plaster:.8}[p];
}
function stone(u:number,v:number,joint:number){
  const x=u*5+.065*Math.sin(tau*v*4),y=v*5+.06*Math.sin(tau*u*3);
  let nearest=Infinity,second=Infinity,tone=0;
  for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
    for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
      const a=(i+5)%5,b=(j+5)%5;
      const d=Math.hypot(x-i-.12-.76*noise(a,b),y-j-.12-.76*noise(b+11,a));
      if(d<nearest){second=nearest;nearest=d;tone=noise(a+7,b);}
      else second=Math.min(second,d);
    }
  }
  const edge=second-nearest-joint;
  if(edge<0)return [106,22];
  return [165+78*tone+noise(u,v)*12,60+Math.min(1,edge*8)*(106+48*tone+24*Math.sin(x*8+y*5))];
}
function sample(f:Finish,u:number,v:number){
  const {pattern,width,height}=f,g=f.grout??defaultGrout(pattern);
  if(pattern==='solid')return [255,128];
  if(pattern==='stone')return stone(u,v,5*g/Math.min(width,height));
  if(pattern==='plaster')return [227+28*noise(u,v),70+135*noise(u,v)];
  if(pattern==='parquet'){
    const vertical=(Math.floor(u*2)+Math.floor(v*2))%2;
    const a=fract((vertical?v:u)*2),b=fract((vertical?u:v)*6);
    const grain=Math.sin(40*b+Math.sin(6*a));
    return a*width<2*g||b*height<6*g?[118,25]:[214+22*grain+17*vertical,172+25*grain];
  }
  const board=pattern==='wood'||pattern==='laminate';
  const y=v*(pattern==='tile'?1:2),row=Math.floor(y);
  const x=fract(u+(row ? (board ? .36 : .5) : 0)),h=fract(y);
  const edge=Math.min(Math.min(x,1-x)*width,Math.min(h,1-h)*height)-g/2;
  if(edge<0)return [pattern==='brick'?122:147,24];
  if(board){
    const grain=Math.sin(98*h+4*Math.sin(6*x+h));
    return [222+12*row+12*grain+10*noise(x,h),164+30*grain];
  }
  const bevel=Math.min(1,edge/(pattern==='subway'?6:2));
  if(pattern==='brick')return [195+25*row+35*noise(x,h),55+bevel*(139+28*noise(x,h))];
  return [pattern==='subway'&&bevel<1?(h<.5?194:255):240,45+180*bevel];
}
export function maps(f:Finish,size=256){
  const color=new Uint8Array(size*size*4),height=new Uint8Array(size*size);
  for(let i=0;i<size*size;i++){
    const [c,h]=sample(f,(i%size+.5)/size,(Math.floor(i/size)+.5)/size);
    color.set([c,c,c,255],i*4);
    height[i]=h;
  }
  return {color,height};
}
// Periodic, tangent-space normal map derived from the same material height data.
// A small neighbourhood suppresses single-texel noise while preserving rounded
// stone, bevels and recessed mortar. Linear normals are independent of tint.
export function normalMap(height:Uint8Array,size=256){
  const normal=new Uint8Array(size*size*4);
  const at=(x:number,y:number)=>height[((y+size)%size)*size+(x+size)%size]/255;
  const smooth=(x:number,y:number)=>(at(x,y)*4+at(x-1,y)+at(x+1,y)+at(x,y-1)+at(x,y+1))/8;
  const strength=size*.16;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(smooth(x+2,y)-smooth(x-2,y))*strength/4;
    const dy=(smooth(x,y+2)-smooth(x,y-2))*strength/4;
    const length=Math.hypot(dx,dy,1),k=4*(y*size+x);
    normal[k]=Math.round(127.5*(1-dx/length));
    normal[k+1]=Math.round(127.5*(1-dy/length));
    normal[k+2]=Math.round(127.5*(1+1/length));
    normal[k+3]=255;
  }
  return normal;
}
export function repeat(f:Finish){
  const rows=['brick','subway','laminate','wood'].includes(f.pattern)?2:1;
  return [f.width*(f.scale??1),rows*f.height*(f.scale??1)];
}
export function uv(f:Finish,x:number,y:number){
  const a=f.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),[width,height]=repeat(f);
  return [(x*c+y*s)/width,(y*c-x*s)/height];
}
