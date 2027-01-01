// Original procedural models by Perecix, MIT. Local front is +Z, up is +Y.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {Vehicle} from './vehicle-spec.ts';

import {vehicleGeometry} from './vehicle-plan.ts';
export function vehicleModel(o:Vehicle){
  const {axles,radius:r,belt,roofStart,roofEnd,glassStart,glassEnd,top,van,w,l,h}=vehicleGeometry(o);
  const group=new T.Group();
  const paint=o.color,dark='#20272d',rim='#cbd1d4',glass='#263f51';
  function add(geometry:T.BufferGeometry,color:string,x=0,y=0,z=0){
    const material=new T.MeshStandardMaterial({color,side:T.DoubleSide,
      roughness:color===glass?.16:color===paint?.28:.56,metalness:color===rim?.42:.09});
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);group.add(mesh);return mesh;
  }
  function box(color:string,x:number,y:number,z:number,a:number,b:number,c:number,round=10){
    return add(new RoundedBoxGeometry(a,b,c,2,round),color,x,y,z);
  }
  // Loft rounded horizontal profiles through varying shoulder and roof widths.
  function loft(color:string,rows:number[][][]){
    const g=new T.BufferGeometry(),indices:number[]=[];
    const n=rows[0].length;
    for(let i=1;i<rows.length;i++)for(let j=0;j<n;j++){
      const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
      indices.push(a,b,a+n,b,b+n,a+n);
    }
    for(let i=1;i<n-1;i++){
      const k=(rows.length-1)*n;
      indices.push(0,i+1,i,k,k+i,k+i+1);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));
    g.setIndex(indices);g.computeVertexNormals();add(g,color);
  }
  function profile(y:number,x:number,back:number,front:number,corner:number){
    const row:number[][]=[];
    for(let i=0;i<4;i++)for(let j=0;j<=5;j++){
      const a=(i+j/5)*Math.PI/2;
      row.push([(i===0||i===3?1:-1)*(x*w-corner)+Math.cos(a)*corner,y*h,
        i<2?front*l-corner+Math.sin(a)*corner:back*l+corner+Math.sin(a)*corner]);
    }
    return row;
  }
  const c=w*.112;
  loft(paint,[profile(.105,.43,-.47,.47,c),profile(.145,.466,-.494,.491,c),
    profile(.24,.477,-.5,.5,c),profile(belt-.09,.476,-.499,.492,c),
    profile(belt-.033,.463,-.493,.461,c),profile(belt,.444,-.48,glassEnd+.035,c)]);
  loft(van?paint:glass,[profile(belt-.004,.444,glassStart,glassEnd,c*.57),
    profile(.942,top+.018,roofStart-.016,roofEnd+.022,c*.7),
    profile(.972,top,roofStart,roofEnd,c*.76)]);
  loft(paint,[profile(.954,top+.015,roofStart-.009,roofEnd+.012,c*.8),
    profile(.99,top-.009,roofStart+.006,roofEnd-.006,c*.8),
    profile(1,top-.055,roofStart+.035,roofEnd-.036,c*.7)]);
  function panel(color:string,ps:number[][]){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(ps.flat(),3));
    g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();add(g,color);
  }
  if(van)panel(glass,[[-.39*w,.531*h,.375*l],[.39*w,.531*h,.375*l],[.38*w,.94*h,.232*l],[-.38*w,.94*h,.232*l]]);
  for(const s of [-1,1]){
    const side=s*w;
    if(van)panel(glass,[[side*.447,.528*h,.044*l],[side*.447,.528*h,.344*l],[side*.448,.927*h,.196*l],[side*.448,.927*h,.044*l]]);
    else {
      for(const [a,b,size] of [[-.329,-.211,.026],[-.04,-.055,.019],[.274,.077,.012]]){
        panel(a===-.04?dark:paint,[[side*.448,belt*h,(a-size)*l],[side*.448,belt*h,(a+size)*l],
          [side*(top+.019),.95*h,(b+size)*l],[side*(top+.019),.95*h,(b-size)*l]]);
      }
    }
    box(dark,side*.472,.145*h,0,26,65,.436*l);
    box(paint,side*.469,(belt+.024)*h,.202*l,.061*w,84,150,34);
    for(const z of [-.206,.002])box(rim,side*.48,(belt-.074)*h,z*l,16,23,145);
    box(dark,side*.481,.36*h,van?.028*l:-.048*l,5,(belt-.2)*h,6);
    for(const axle of axles){
      const z=l*axle;
      function disk(color:string,rad:number,x:number,thickness:number){
        const m=add(new T.CylinderGeometry(rad,rad,thickness,48),color,side*x,r,z);
        m.rotation.z=Math.PI/2;
      }
      disk('#11171b',r,.444,.092*w);
      disk('#42474b',r*.68,.491,6);
      disk('#161e24',r*.56,.493,5);
      const ring=add(new T.TorusGeometry(.627*r,.036*r,8,48),rim,side*.494,r,z);
      ring.rotation.y=Math.PI/2;
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5;
        box(rim,side*.495,r+.36*r*Math.cos(a),z+.36*r*Math.sin(a),12,.51*r,.074*r,4).rotation.x=a;
      }
      disk(rim,r*.185,.496,12);disk(dark,r*.092,.499,3);
      const arch=add(new T.TorusGeometry(r*1.04,18,8,48,Math.PI),dark,side*.479,r,z);
      arch.rotation.y=Math.PI/2;
    }
    box(dark,side*.284,(belt-.124)*h,.496*l,.197*w,.072*h,45,19);
    box('#d7e8ef',side*.282,(belt-.125)*h,.496*l+9,.184*w,.052*h,42,19);
    box('#ffffff',side*.282,(belt-.106)*h,.496*l+29,.161*w,8,7,3);
    box('#b91d2a',side*.322,(belt-.12)*h,-.497*l,.155*w,.074*h,40,16);
    box('#ffe5a0',side*.36,(belt-.125)*h,.496*l+8,29,.053*h,44);
    if(van)box('#ac2432',side*.392,.624*h,-.493*l,62,.31*h,30);
  }
  box(dark,0,(belt-.142)*h,.499*l,.374*w,.112*h,37,18);
  for(const offset of [-.027,0,.027])box('#444d55',0,(belt-.142+offset)*h,.499*l+20,.345*w,6,6,2);
  box(dark,0,.219*h,.498*l,.64*w,.102*h,36,16);
  for(const end of [-1,1])box('#e4e6df',0,.273*h,end*.503*l,405,102,17);
  if(van){
    box(dark,0,.62*h,-.495*l,9,.59*h,20);
    box(dark,0,.325*h,-.501*l,10,.34*h,18);
    box(dark,-.056*w,.46*h,-.498*l,145,38,28);
    box('#a72331',0,.91*h,-.492*l,315,38,44);
    box(dark,0,.154*h,-.493*l,.86*w,103,105);
    for(const s of [-1,1]){
      box('#767e82',s*.446*w,.71*h,-.22*l,6,9,.42*l);
      box('#767e82',s*.478*w,.37*h,-.145*l,15,12,.31*l);
    }
    for(const x of [-.28,-.14,0,.14,.28])box('#c8d0d3',x*w,h,(roofStart+roofEnd)*l/2,26,12,.54*l,6);
  }

  // Fit actual painted extremities including lights and mirrors to the requested envelope.
  const bounds=new T.Box3().setFromObject(group,true),size=bounds.getSize(new T.Vector3());
  const center=bounds.getCenter(new T.Vector3());
  for(const child of group.children)child.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));
  group.scale.set(w/size.x,h/size.y,l/size.z);group.rotation.y=-o.angle*Math.PI/180;
  return group;
}
