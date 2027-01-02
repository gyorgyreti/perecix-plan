// Original procedural landscaping. Coordinates are local mm about the centre.
import * as T from 'three';
import {gatePost} from './outdoor-obstacles.ts';
import type {Garden} from './terrain.ts';

const tau=Math.PI*2;
export function gardenModel(o:Garden,grade=(localX:number)=>0,detailed=true){
  const root=new T.Group(),{width:w,depth:d,height:h}=o;
  root.rotation.y=-o.angle*Math.PI/180;
  const vertices:number[]=[],colors:number[]=[];
  const base=new T.Color(o.color??(o.kind==='conifer'?'#365f50':'#638440'));
  let seed=8129;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function face(a:T.Vector3,b:T.Vector3,c:T.Vector3,tint:T.Color){
    for(const p of [a,b,c]){vertices.push(p.x,p.y,p.z);colors.push(tint.r,tint.g,tint.b);}
  }
  // Scatter small leaf sprays on the exposed surface, batched into the crown.
  function leaves(p:T.Vector3,size:number,tint:T.Color){
    for(let i=0;i<3;i++){
      const a=rand()*tau,s=size*(.35+rand()*.65),dx=Math.cos(a)*s,dz=Math.sin(a)*s;
      const tip=p.clone().add(new T.Vector3(dx,s*(rand()-.34),dz));
      const mid=p.clone().lerp(tip,.54),across=new T.Vector3(-dz*.3,s*.12,dx*.3);
      const left=mid.clone().add(across),right=mid.clone().sub(across);
      const shade=tint.clone().multiplyScalar(.7+rand()*.9);
      face(p,left,right,shade);face(tip,right,left,shade);
    }
  }
  // Uneven, overlapping layers of leaf clusters with lifted tips and darker undersides.
  function crown(x:number,y:number,z:number,rx:number,ry:number,rz:number,needle=false){
    const count=needle?32:16,phase=rand()*tau;
    let last:T.Vector3[]=[];
    for(let i=0;i<=6;i++){
      const t=i/6,r=needle?Math.min(1,t*6)*(1-t)*1.2:Math.sin(Math.PI*t);
      const ring=Array.from({length:count},(_,j)=>{
        const a=tau*j/count+phase,u=r*(.81+.19*rand())*(needle&&j%2?.63:1);
        return new T.Vector3(x+rx*u*Math.cos(a),y+ry*(needle?2*t-1:-Math.cos(t*Math.PI))+ry*r*(rand()-.5)*.24,z+rz*u*Math.sin(a));
      });
      if(i)for(let j=0;j<count;j++){
        const k=(j+1)%count,c=base.clone().multiplyScalar(.36+.52*t+.48*rand());
        if(i>1)face(last[j],ring[j],last[k],c);
        if(i<6){
          face(ring[j],ring[k],last[k],c);
          if(!detailed)continue;
          const size=Math.min(rx,ry,rz)*.23;
          leaves(ring[j],size,c);
          leaves(ring[j].clone().lerp(last[k],.52),size,c);
        }
      }
      last=ring;
    }
  }
  function trunk(x:number,y:number,z:number,top:number,r:number){
    const axis=new T.Vector3(x,top-y,z),mesh=new T.Mesh(new T.CylinderGeometry(r*.45,r,axis.length(),9),new T.MeshStandardMaterial({color:'#695044'}));
    mesh.position.set(x/2,(y+top)/2,z/2);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());root.add(mesh);
  }
  if(o.kind==='fence'||o.kind==='gate'){
    const style=o.style??(o.kind==='gate'?'vertical':'wood'),wire=style==='wire',masonry=style==='masonry';
    const color=new T.Color(o.color??(style==='wood'?'#946849':'#354448'));
    // Sample the two ends of each member independently. Posts remain vertical.
    function member(x:number,width:number,y:number,height:number,depth:number,tint=color){
      const shape=new T.BoxGeometry(width,height,depth).toNonIndexed(),p=shape.attributes.position;
      for(let i=0;i<p.count;i++){
        const a=x+p.getX(i);
        vertices.push(a,y+p.getY(i)+grade(a),p.getZ(i));colors.push(tint.r,tint.g,tint.b);
      }
      shape.dispose();
    }
    const bays=o.kind==='gate'?1:Math.min(32,Math.ceil(w/2150)),post=gatePost(w/bays,style);
    for(let i=0;i<=bays;i++){
      const x=(i/bays-.5)*(w-post);
      if(o.kind==='gate'){
        const pillar=new T.Mesh(new T.BoxGeometry(post,h,d),new T.MeshStandardMaterial({color:masonry?'#bda88e':color}));
        pillar.position.set(x,grade(x)+h/2,0);root.add(pillar);
      }else member(x,post,h/2,h,d,masonry?new T.Color('#bda88e'):color);
      if(masonry&&o.kind!=='gate')member(x,post,h-35,70,d,new T.Color('#796d62'));
      if(i===bays)break;
      const span=(w-post)/bays-post,mid=x+(span+post)/2;
      if(o.kind==='gate')for(const sign of [-1,1]){
        const stile=Math.min(35,span/4);
        member(mid+sign*(span-stile)/2,stile,h/2,h,d*.6);
      }
      if(style==='horizontal'||wire){
        const n=Math.min(36,Math.max(3,Math.round(h/(wire?110:145))));
        for(let j=0;j<n;j++)member(mid,span,h*(.05+.9*(j+.5)/n),wire?7:h*.71/n,d*.36);
      }else for(const y of [.23,.78])member(mid,span,y*h,Math.min(100,h*.07),d*.6);
      if(style!=='wood'&&style!=='horizontal'){
        const n=Math.min(64,Math.max(2,Math.round(span/(wire?65:130))));
        for(let j=0;j<n;j++)member(mid+span*((j+.5)/n-.5),Math.min(wire?6:34,span/n*.7),h*.51,h*.9,d*.35);
      }
    }
  }else if(o.kind==='conifer'){
    trunk(0,0,0,h*.94,Math.min(w,d)*.044);
    for(let i=0;i<10;i++){
      const s=1-i/11;
      crown(0,h*(.24+i*.072),0,w*.5*s,h*(.19-.08*i/9),d*.5*s,true);
    }
  }else if(o.kind==='hedge'){
    const n=Math.max(2,Math.min(28,Math.ceil(w/d*1.6)));
    for(let i=0;i<n;i++){
      const x=w*((i+.5)/n-.5);
      crown(x,grade(x)+h*.46,0,w/n*.86,h*(.50+.04*rand()),d*.5);
    }
  }else{
    const tree=o.kind==='tree',r=tree?.35:.5;
    if(tree)trunk(0,0,0,h*.74,Math.min(w,d)*.042);
    for(let i=0;i<18;i++){
      const t=i/18,a=i*2.39996,u=Math.sqrt(1-t*t),x=.29*w*u*Math.cos(a),z=.29*d*u*Math.sin(a);
      const top=h*(1-1.42*r+.82*r*t)+h*.045*(rand()-.5);
      if(tree&&i<7)trunk(x,.28*h,z,top,.017*Math.min(w,d));
      crown(x,top,z,.223*w,h*r*.6,.223*d);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  root.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.88})));
  return root;
}

export function gardenPlan(o:Garden){
  const {width:w,depth:d}=o;
  if(o.kind==='gate'||o.kind==='fence'){
    const n=o.kind==='gate'?1:Math.ceil(w/2150),post=Math.min(w/4,o.style==='masonry'?300:90);
    const line=o.style==='horizontal'?d*.45:o.style==='wire'?12:d*.26;
    let path='M'+(-w/2)+' '+(-line/2)+'h'+w+'v'+line+'h'+(-w)+'Z';
    for(let i=0;i<=n;i++)path+='M'+((i/n-.5)*(w-post)-post/2)+' '+(-d/2)+'h'+post+'v'+d+'h'+(-post)+'Z';
    return {path,fill:o.color??(o.style==='wood'||!o.style&&o.kind==='fence'?'#946849':'#354448')};
  }
  const path=Array.from({length:48},(_,i)=>{
    const a=tau*i/48,r=i%2?.49:o.kind==='conifer'?.31:.435;
    const curve=(v:number)=>o.kind==='hedge'?Math.sign(v)*Math.pow(Math.abs(v),.32):v;
    return (i?'L':'M')+w*r*curve(Math.cos(a))+' '+d*r*curve(Math.sin(a));
  }).join('')+'Z';
  return {path,fill:o.color??(o.kind==='conifer'?'#365f50':'#638440')};
}
