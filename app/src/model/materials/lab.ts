import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {Finish} from './model.ts';
import {Surfaces,boxUV} from './render.ts';
import {repeat,uv} from './pattern.ts';

// A 1 m wide sample using the very same texels as the lit material.
function swatch(canvas:HTMLCanvasElement,f:Finish,mat:T.MeshStandardMaterial){
  const ctx=canvas.getContext('2d')!;
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const source=tile.getContext('2d')!;
  source.fillStyle=f.color;
  source.fillRect(0,0,256,256);
  if(mat.map){
    const rgba=source.getImageData(0,0,256,256);
    const data=(mat.map as T.DataTexture).image.data as Uint8Array;
    for(let i=0;i<rgba.data.length;i+=4){
      for(let c=0;c<3;c++)rgba.data[i+c]*=data[i]/255;
    }
    source.putImageData(rgba,0,0);
  }
  const [w,h]=repeat(f);
  const pattern=ctx.createPattern(tile,'repeat')!;
  pattern.setTransform(new DOMMatrix().translate(0,canvas.height).rotate(-f.angle)
    .scale(w*canvas.width/256000,-h*canvas.width/256000));
  ctx.fillStyle=pattern;
  ctx.fillRect(0,0,canvas.width,canvas.height);
}

export function preview(canvas:HTMLCanvasElement,flat:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.15;
  const scene=new T.Scene(),group=new T.Group(),surfaces=new Surfaces();
  // Fixed studio environment provides highlights that respond to roughness,
  // including when the direct sun is not reflected toward the viewer.
  const studio=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
  const ambient=pmrem.fromScene(studio,.04);
  studio.dispose();pmrem.dispose();
  scene.environment=ambient.texture;scene.environmentIntensity=.62;
  const ortho=new T.OrthographicCamera(-2,2,2,-2,.1,30);
  const perspective=new T.PerspectiveCamera(35,1,.1,30);
  for(const c of [ortho,perspective]){c.position.set(3.2,2.8,6.1);c.lookAt(0,-.12,-.1);}
  let camera:T.OrthographicCamera|T.PerspectiveCamera=perspective;
  const sun=new T.DirectionalLight(0xfff3dd,3.2);
  sun.position.set(-4,6,3);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.radius=5;
  Object.assign(sun.shadow.camera,{left:-2,right:2,top:2,bottom:-2});
  sun.shadow.normalBias=.003;
  sun.shadow.bias=-.00015;
  const sky=new T.HemisphereLight(0xf6faff,0xb0a69a,.28);
  scene.add(group,sun,sky);
  function panel(w:number,h:number,d:number,x:number,y:number,z:number){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial());
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  const back=panel(2.1,1.6,.1,0,0,-.8);
  const side=panel(.1,1.6,1.5,-1,0,0);
  const floor=panel(2.1,.1,1.6,0,-.85,-.05);
  // A small rounded sample makes specular highlights visible even when the
  // planar wall happens to be angled away from a fixed studio light.
  const radius=.20,ballGeometry=new T.SphereGeometry(radius,48,32);
  const ball=new T.Mesh(ballGeometry,new T.MeshStandardMaterial());
  const ballUV=ballGeometry.attributes.uv.array.slice();
  ball.position.set(.66,-.8+radius,.39);
  ball.castShadow=ball.receiveShadow=true;group.add(ball);
  // Wall-mounted sconce: plate and stem rooted in the rear wall, warm glass
  // globe and actual local point light. Only the lab has this preview fixture.
  const lamp=new T.Group();lamp.position.set(.35,.34,-.75);group.add(lamp);
  const lampMetal=new T.MeshStandardMaterial({color:0x393e3d,metalness:.65,roughness:.35});
  const lampGlass=new T.MeshStandardMaterial({color:0xffe6b9,roughness:.36,emissive:0xffc073,emissiveIntensity:0});
  const plate=new T.Mesh(new T.CylinderGeometry(.085,.085,.025,32),lampMetal);
  plate.rotation.x=Math.PI/2;plate.position.z=.014;lamp.add(plate);
  const stem=new T.Mesh(new T.CylinderGeometry(.018,.018,.14,24),lampMetal);
  stem.rotation.x=Math.PI/2;stem.position.z=.084;lamp.add(stem);
  const globe=new T.Mesh(new T.SphereGeometry(.088,32,24),lampGlass);globe.position.z=.18;lamp.add(globe);
  const lampLight=new T.PointLight(0xffc078,0,4,2);
  lampLight.position.copy(globe.position);lampLight.castShadow=true;
  lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.radius=4;
  lampLight.shadow.normalBias=.002;lampLight.shadow.camera.near=.04;lamp.add(lampLight);
  const draw=()=>renderer.render(scene,camera);
  function reset(){group.rotation.set(0,-.16,0);for(const c of [ortho,perspective]){c.zoom=1.1;c.updateProjectionMatrix();}draw();}
  function setNight(night:boolean){
    sun.visible=!night;sky.intensity=night?.045:.28;
    scene.environmentIntensity=night?.045:.62;
    lampLight.intensity=night?8:0;lampGlass.emissiveIntensity=night?3:0;
    draw();
  }
  function setProjection(mode:'perspective'|'orthographic'){const next=mode==='perspective'?perspective:ortho;next.zoom=camera.zoom;camera=next;camera.updateProjectionMatrix();draw();}
  const resize=new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const half=1.65*Math.max(1,h/w);
    Object.assign(ortho,{top:half,bottom:-half,left:-half*w/h,right:half*w/h});
    perspective.aspect=w/h;
    ortho.updateProjectionMatrix();perspective.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    draw();
  });
  resize.observe(canvas);
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return;
    group.rotation.y+=e.movementX*.01;
    group.rotation.x=T.MathUtils.clamp(group.rotation.x+e.movementY*.006,-.4,.85);
    draw();
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    camera.zoom=T.MathUtils.clamp(camera.zoom*Math.exp(-e.deltaY*.001),.65,3);
    camera.updateProjectionMatrix();
    draw();
  };
  reset();
  return {reset,setProjection,setNight,showGloss(visible:boolean){ball.visible=visible;draw();},update(wall:Finish,base:Finish,isFloor:boolean){
    for(const part of [back,side,floor]){
      const f=part===floor?base:wall;
      const previous=part.material;
      part.material=surfaces.material(f);
      previous.dispose();
      boxUV(part.geometry,f);
      part.geometry.attributes.uv.needsUpdate=true;
    }
    const selected=isFloor?base:wall,old=ball.material;
    ball.material=surfaces.material(selected);old.dispose();
    const coords=ballGeometry.attributes.uv;
    for(let i=0;i<coords.count;i++){const [u,v]=uv(selected,ballUV[2*i]*2*Math.PI*radius*1000,ballUV[2*i+1]*Math.PI*radius*1000);coords.setXY(i,u,v);}
    coords.needsUpdate=true;
    swatch(flat,selected,isFloor?floor.material:back.material);
    draw();
  },dispose(){
    resize.disconnect();
    canvas.onpointerdown=canvas.onpointermove=canvas.onwheel=null;
    for(const part of [back,side,floor,ball]){part.geometry.dispose();part.material.dispose();}
    for(const part of [plate,stem,globe])part.geometry.dispose();
    lampMetal.dispose();lampGlass.dispose();lampLight.shadow.dispose();
    sun.shadow.dispose();ambient.dispose();renderer.dispose();
  }};
}
