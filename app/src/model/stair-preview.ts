import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {drawStairs} from './stair-view';
import type {StairPlan} from './staircase';

export function stairPreview(canvas:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.01,600);
  const controls=new OrbitControls(camera,canvas);
  const key=new T.DirectionalLight(0xffefd7,2.4);
  key.position.set(3,8,4);
  scene.add(key,new T.HemisphereLight(0xf3faff,0xd4cabb,1.9));
  const model=new T.Group();scene.add(model);
  const draw=()=>renderer.render(scene,camera);
  controls.addEventListener('change',draw);
  let radius=1;
  function fit(){
    const dist=radius*1.12/Math.sin(Math.atan(Math.tan(Math.PI/10)*Math.min(camera.aspect,1)));
    const direction=camera.position.clone().sub(controls.target).normalize();
    controls.target.set(0,0,0);camera.position.copy(direction.multiplyScalar(dist));
    controls.minDistance=.2;controls.maxDistance=dist*5;
    camera.far=Math.max(600,dist*8);camera.updateProjectionMatrix();controls.update();draw();
  }
  function reset(){controls.target.set(0,0,0);camera.position.set(-4,3,6);fit();}
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;fit();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();reset();
  function clear(){
    const materials=new Set<T.Material>();
    model.traverse(o=>{if(o instanceof T.Mesh){
      o.geometry.dispose();
      for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
    }});
    materials.forEach(m=>m.dispose());model.clear();model.position.set(0,0,0);
  }
  return {
    reset,
    update(plan:StairPlan){
      clear();drawStairs(model,[plan]);
      const bounds=new T.Box3().setFromObject(model);
      bounds.getCenter(model.position).negate();radius=bounds.getBoundingSphere(new T.Sphere()).radius;fit();
    },
    dispose(){observer.disconnect();controls.dispose();clear();renderer.dispose();}
  };
}
