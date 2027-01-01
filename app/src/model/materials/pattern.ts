import type {Finish} from './model';

// Original periodic grayscale patterns. Tint in the renderer so colors share maps.
const fract=(x:number)=>x-Math.floor(x);
const noise=(x:number,y:number)=>fract(Math.sin(x*127.1+y*311.7)*43758.5453);
const tau=2*Math.PI;
function stone(u:number,v:number){
  // Periodic Voronoi cells, with slightly uneven joints.
  const x=u*5+.065*Math.sin(tau*v*4),y=v*5+.06*Math.sin(tau*u*3);
  let nearest=Infinity,second=Infinity,tone=0;
  for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
    for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
      const a=(i+5)%5,b=(j+5)%5;
      const d=Math.hypot(x-i-.12-.76*noise(a,b),y-j-.12-.76*noise(b+11,a));
      if(d<nearest){second=nearest;nearest=d;tone=165+84*noise(a+7,b);}
      else second=Math.min(second,d);
    }
  }
  return second-nearest<.052?106:tone+noise(u,v)*12;
}
function shade(pattern:Finish['pattern'],u:number,v:number){
  if(pattern==='solid')return 255;
  if(pattern==='stone')return stone(u,v);
  if(pattern==='plaster')return 227+28*noise(u,v);
  if(pattern==='parquet'){
    const vertical=(Math.floor(u*2)+Math.floor(v*2))%2;
    const a=fract((vertical?v:u)*2),b=fract((vertical?u:v)*6);
    return a<.012||b<.03?118:214+22*Math.sin(40*b+Math.sin(6*a))+17*vertical;
  }
  const board=pattern==='wood'||pattern==='laminate';
  const y=v*(pattern==='tile'?1:2),row=Math.floor(y);
  const x=fract(u+(row ? (board ? .36 : .5) : 0)),h=fract(y);
  if(board){
    if(x<.004||h<.018)return 125;
    return 222+12*row+12*Math.sin(98*h+4*Math.sin(6*x+h))+10*noise(x,h);
  }
  const edge=Math.min(x,1-x,h,1-h);
  if(edge<.017)return 139;
  if(pattern==='brick')return 195+25*row+35*noise(x,h);
  return pattern==='subway'&&edge<.07?(h<.5?194:255):240;
}
export function pixels(pattern:Finish['pattern'],size:number){
  const data=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++){
    const c=Math.min(255,shade(pattern,(i%size+.5)/size,(Math.floor(i/size)+.5)/size));
    data.set([c,c,c,255],i*4);
  }
  return data;
}
// Width and height describe one unit for regular tiles and boards.
export function uv(f:Finish,x:number,y:number){
  const a=f.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const rows=['brick','subway','laminate','wood'].includes(f.pattern)?2:1;
  return [(x*c+y*s)/f.width,(y*c-x*s)/(rows*f.height)];
}
