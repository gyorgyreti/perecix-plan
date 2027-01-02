import {indoorPlans,poolCuts,type IndoorPlan} from './indoor-pool.ts';
import {drawBasin} from './terrain-view.ts';
import {recoverPoint,type Scene,type Pose} from './presentation.ts';
import {drawAssembly,initialVisibility} from './assembly/draw';
import {floorLayouts} from './assembly/report';
import {roomHeight} from './assembly/host';
import {section,type Construction} from './materials/composites';
import {uv} from './materials/pattern';
import {buildUp,wallCap} from './materials/section-view';
import {stairPlans,stairsBlock,stairGrade,stairClear,type StairPlan} from './staircase';
import {drawStairs,cutStairs} from './stair-view';
import {balconyPlans,inside,onFloor} from './platform';
import {drawBalconies} from './platform-view';
import {clearance,ladderGable,soffit,toSite,roofVertices,type Roof} from './site';
import {Surfaces,taperArc,boxUV} from './materials/render';
import {gatePost,outdoorObstacles} from './outdoor-obstacles.ts';
import {liftPlans,liftCuts} from './lift.ts';
import {drawLift} from './lift-view.ts';
import {poolBarrier,poolTransfer,swimPoint,waterLevel,type Pool} from './pool.ts';
import {drawTerrain} from './terrain-view';
import {radiatorDoorSide} from './object-catalog/door-side';
import {sliderPose,divisions} from './catalog.ts';
import * as T from 'three';
import {sceneMaterial} from './scene-material';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {ladderAnchor,rectangleInside,allLevels,annexAtticLevel,annexLadderGeometry,chimneyView,type AnnexAttic,type Outbuilding,type ChimneyView,externalStairPlans,wallsOf,outerBoundsOf,coreBoundsOf,siteGround,displayRoomOutline,pointAlong,openingFrame,openingLeaves,inwardNormal,type Building,type Opening,type Point,type AtticAccess,type Wall,type Room} from './building';
import {placedObjects,type PlacedObject} from './placed-objects';
import {model as objectModel} from './object-catalog/preview.mjs';
import {routeColor,type ServiceView} from './services';
import {liningObstacles,wallPieces,circleHits,segmentObstacle,leafObstacle,doorObstacle,objectObstacles,walkStep,clearLanding,walkControls,walkSpeed,canReachOpening,type Obstacle} from './scene-geometry';

import {ceilingZones,ceilingLimit,atticAllows,atticPath,stairPath,stairTreads,walkPointAlong,containsPoint,distance,garageStart,entranceStart,floorContains,walkerEye,walkGait,followCameraOffset,annexAtticPath,type WalkPoint} from './walk-levels';
type Mode='orbit'|'walk';
export type WalkHints={pool?:'enter'|'exit';platform?:boolean;lift?:{action:'call'|'inside'|'wait';target:string};opening?:'open-door'|'close-door'|'open-window'|'close-window'|'open-hatch'|'close-hatch';access?:'up'|'down'|'hatch-closed'};
type Unit={motion?:(open:boolean,blend:number)=>Obstacle[];id:string;kind:'door'|'window'|'ladder';parts:{pivot:T.Group;closed:number;open:number;tilt?:T.Group;passive?:boolean;length:number;panelDepth?:number;collision?:Obstacle;tiltSign:number}[];state:'closed'|'open'|'tilted';obstacle?:Obstacle;fold?:T.Group;ladder?:T.Group;openable:boolean;tiltOnly?:boolean;passiveOpen?:boolean;passiveOpenable?:boolean;canTilt?:boolean};
const m=(mm:number)=>mm/1000;
const material=sceneMaterial;
const geometry=(x:number,y:number,z:number)=>new T.BoxGeometry(Math.max(x,.001),Math.max(y,.001),Math.max(z,.001));
const normalAngle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
function slabGaps(site:ReturnType<typeof toSite>){
  const gaps=new Map<string,number>();
  for(const structure of site.buildings){
    const sorted=[...structure.levels].sort((a,b)=>a.elevation-b.elevation);
    sorted.slice(1).forEach((upper,i)=>{
      const lower=sorted[i],gap=upper.elevation-lower.elevation-lower.floor.wallHeight;
      if(gap>0&&gap<=1000)gaps.set(upper.id,gap);
    });
  }
  return gaps;
}
const ceilingHeight=1.7; // camera eye, not a design dimension
export class ThreePlanView{
  readonly renderer:T.WebGLRenderer;
  readonly scene=new T.Scene();
  readonly camera=new T.PerspectiveCamera(60,1,.04,150);
  readonly orbit:OrbitControls;
  private model:T.Group|null=null;
  private whole=false;private ground:T.Mesh;
  private quality:'fast'|'visual'='visual';private schematicLighting=false;
  private readonly daylight=new T.DirectionalLight(0xfff0db,2.8);
  private readonly skylight=new T.HemisphereLight(0xdce9ff,0xa4a093,1.35);
  private walkHeight:1000|1700=1700;private perspective:'first'|'third'='first';private walker=new T.Vector3();
  private avatar=new T.Group();private avatarArms:T.Group[]=[];private avatarLegs:T.Group[]=[];private gaitPhase=0;private gaitBlend=0;private cameraRay=new T.Raycaster();private eyeNow=walkerEye(1700);private walkObjectsVisible=true;
  private walkProject:Building|null=null;private walkLevel='ground';private walkElevation=0;
  private walkBarriers=new Map<string,Obstacle[]>();private unitLevels=new Map<string,string>();
  private travel:{platform?:StairPlan;start:Pose;follow:boolean;path:WalkPoint[];to:string;progress:number;duration:number;fromEye:number;toEye:number;yaw:number}|null=null;
  private ceiling:T.Group|null=null;
  private readonly ray=new T.Raycaster();
  private units=new Map<string,Unit>();private obstacles:Obstacle[]=[];
  private keyset=new Set<string>();private mode:Mode='orbit';private building:Building|null=null;
  private access:AtticAccess[]=[];private isAttic=false;
  private frame=0;private last=0;private observer:ResizeObserver;
  private drag:{x:number;y:number;startX:number;startY:number;id:number}|null=null;
  private yaw=0;private pitch=0;private disposed=false;
  private stateMessage:(s:string)=>void;private hintKey='';private hintAt=0;
  private readonly euler=new T.Euler(0,0,0,'YXZ');
  constructor(private host:HTMLElement,report:(s:string)=>void,private reportHints:(h:WalkHints)=>void=()=>{}){
    this.stateMessage=report;
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    this.renderer.setClearColor(0xe4e9e9);
    this.renderer.domElement.tabIndex=0;
    this.renderer.domElement.setAttribute('aria-label','3D scene');
    host.appendChild(this.renderer.domElement);
    this.scene.add(this.skylight,this.daylight,this.daylight.target);
    this.daylight.shadow.mapSize.set(2048,2048);
    this.daylight.shadow.bias=-.00015;this.daylight.shadow.normalBias=.025;
    this.daylight.shadow.radius=2;
    this.renderer.shadowMap.type=T.PCFShadowMap;
    const skin=material(0xd0a47d),shirt=material(0x4b7764),pants=material(0x34433f),shoe=material(0x262b29);
    const head=new T.Mesh(new T.SphereGeometry(.17,16,12),skin);head.position.y=1.53;this.avatar.add(head);
    this.box(this.avatar,.34,.58,.22,0,1.08,0,shirt);
    // Independent pivots at shoulders and hips give the avatar a distance-driven gait.
    for(const x of [-.235,.235]){const arm=new T.Group();arm.position.set(x,1.31,0);this.avatar.add(arm);this.box(arm,.12,.46,.13,0,-.23,0,shirt);this.box(arm,.105,.12,.12,0,-.52,0,skin);this.avatarArms.push(arm);}
    for(const x of [-.09,.09]){const leg=new T.Group();leg.position.set(x,.74,0);this.avatar.add(leg);this.box(leg,.15,.68,.18,0,-.34,0,pants);this.box(leg,.16,.12,.29,0,-.68,-.045,shoe);this.avatarLegs.push(leg);}
    this.avatar.visible=false;this.scene.add(this.avatar);
    const ground=new T.Mesh(new T.PlaneGeometry(200,200),material(0xd0d5c8));ground.rotateX(-Math.PI/2);ground.position.y=-.035;this.scene.add(ground);this.ground=ground;
    this.camera.position.set(13,11,15);
    this.orbit=new OrbitControls(this.camera,this.renderer.domElement);
    this.orbit.enableDamping=true;this.orbit.minDistance=.12;this.orbit.maxDistance=60;this.orbit.zoomToCursor=true;this.orbit.maxPolarAngle=Math.PI*.48;
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);
    const canvas=this.renderer.domElement;
    canvas.addEventListener('pointerdown',this.down);canvas.addEventListener('pointermove',this.move);
    canvas.addEventListener('pointerup',this.up);canvas.addEventListener('pointercancel',this.cancel);
    canvas.addEventListener('keydown',this.keyDown);canvas.addEventListener('keyup',this.keyUp);canvas.addEventListener('blur',this.blur);
    this.resize();this.frame=requestAnimationFrame(this.tick);
  }
  setQuality(quality:'fast'|'visual'){
    this.quality=quality;this.refreshLighting();
  }
  private sun={azimuth:142,altitude:50,strength:2.8};
  setSun(azimuth:number,altitude:number,strength:number){
    this.sun={azimuth,altitude,strength};
    if(this.whole)this.refreshLighting();
  }
  private refreshLighting(){
    const visual=this.quality==='visual'&&!this.schematicLighting;
    this.renderer.shadowMap.enabled=visual;
    this.renderer.toneMapping=visual?T.ACESFilmicToneMapping:T.NoToneMapping;
    this.renderer.toneMappingExposure=1.1;
    this.renderer.setClearColor(visual?0xcbdde9:0xe4e9e9);
    this.daylight.color.set(visual?0xfff0db:0xffffff);
    this.daylight.intensity=visual?2.8:2.1;
    this.skylight.color.set(visual?0xdce9ff:0xfffaf0);
    this.skylight.groundColor.set(visual?0xa4a093:0x939789);
    this.skylight.intensity=visual?1.35:2.4;
    this.daylight.castShadow=visual;
    const b=this.building?outerBoundsOf(this.building):{x:0,y:0,width:10000,height:10000};
    const cx=m(b.x+b.width/2),cz=m(b.y+b.height/2),extent=Math.max(9,m(Math.max(b.width,b.height))*.9);
    this.daylight.target.position.set(cx,0,cz);
    this.daylight.position.set(cx-extent*.9,extent*1.35,cz+extent*.7);
    if(this.whole){
      const {azimuth,altitude,strength}=this.sun;
      const a=azimuth*Math.PI/180,b=altitude*Math.PI/180,arm=extent*1.9;
      const dusk=Math.max(0,1-altitude/38);
      this.daylight.position.set(cx+arm*Math.cos(a)*Math.cos(b),arm*Math.sin(b),cz+arm*Math.sin(a)*Math.cos(b));
      this.daylight.intensity=strength*(visual?1:.8);
      this.daylight.color.lerp(new T.Color(0xff9a5d),dusk);
      this.skylight.intensity*=1-.56*dusk;
      this.skylight.color.lerp(new T.Color(0xa6b6ed),dusk);
      this.renderer.setClearColor(new T.Color(0xcbdde9).lerp(new T.Color(0x465575),dusk));
    }
    Object.assign(this.daylight.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.1,far:extent*4});
    this.daylight.shadow.camera.updateProjectionMatrix();
    const flags=(root:T.Object3D)=>root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const mats=Array.isArray(o.material)?o.material:[o.material];
      const solid=mats.some(mat=>!mat.transparent&&mat.opacity>=.99&&mat.depthWrite);
      o.castShadow=visual&&solid&&!o.userData.openingTarget;
      o.receiveShadow=visual&&solid&&!o.userData.openingTarget;
      // Huge terrain extent should receive shadows but not occlude the whole preview.
      o.geometry.computeBoundingBox();const bounds=o.geometry.boundingBox;
      if(bounds&&bounds.getSize(new T.Vector3()).length()>80)o.castShadow=false;
    });
    if(this.model)flags(this.model);flags(this.avatar);this.ground.receiveShadow=visual;this.ground.castShadow=false;
  }
  private resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
  }
  private disposeObject(obj:T.Object3D){const mats=new Set<T.Material>(),geos=new Set<T.BufferGeometry>();obj.traverse(o=>{if(o instanceof T.Mesh){geos.add(o.geometry);for(const mat of Array.isArray(o.material)?o.material:[o.material])mats.add(mat);}});for(const g of geos)g.dispose();for(const mat of mats)mat.dispose();}
  private box(parent:T.Group,w:number,h:number,d:number,x:number,y:number,z:number,mat:T.Material,id?:string){
    const object=new T.Mesh(geometry(w,h,d),mat);object.position.set(x,y,z);if(id)object.userData.unit=id;parent.add(object);return object;
  }
  private shape(room:Room,holes:AtticAccess[]=[]){
    const shape=new T.Shape();displayRoomOutline(this.building!,room).forEach((p,i)=>i?shape.lineTo(m(p.x),-m(p.y)):shape.moveTo(m(p.x),-m(p.y)));shape.closePath();
    for(const a of holes){
      const path=new T.Path();path.moveTo(m(a.x),-m(a.y));path.lineTo(m(a.x),-m(a.y+a.depth));path.lineTo(m(a.x+a.width),-m(a.y+a.depth));path.lineTo(m(a.x+a.width),-m(a.y));path.closePath();shape.holes.push(path);
    }return shape;
  }
  setModel(building:Building,accesses:AtticAccess[],attic:boolean,services:ServiceView={routes:[],devices:[]},schematic=false,objects:PlacedObject[]=[],chimneys:ChimneyView[]=[],annex?:Outbuilding,siteProject?:Building,levelId?:string){
    if(this.disposed)return;
    const first=!this.model||this.isAttic!==attic||this.whole||!!this.walkProject;this.whole=false;this.walkProject=null;this.travel=null;this.avatar.visible=false;this.ground.visible=true;this.orbit.maxPolarAngle=Math.PI*.48;
    const oldStates=new Map([...this.units].map(([id,u])=>[id,{state:u.state,passiveOpen:u.passiveOpen}]));
    if(this.model){this.scene.remove(this.model);this.disposeObject(this.model);}
    this.units.clear();this.obstacles=[];this.building=building;this.access=accesses;this.isAttic=attic;
    const root=new T.Group();this.model=root;this.scene.add(root);
    this.construction=siteProject?.construction??building.construction;
    this.flights=siteProject?stairPlans(siteProject):[];
    drawStairs(root,this.flights,levelId,this.construction);
    this.installVerticalFeatures(root,siteProject??building,levelId??'ground');
    this.slabGaps.clear();
    this.populateFloor(root,building,accesses,attic,services,schematic,oldStates,true,objects,annex?.attic?.doorId,undefined,levelId);
    this.drawChimneys(root,chimneys);
    if(siteProject)drawBalconies(root,siteProject,levelId);
    if(annex?.attic&&attic)this.drawAnnexGable(root,annex,0,false);
    if(first){
      if(attic)this.setMode('orbit');
      else this.resetCamera();
    }
    if(this.mode==='walk'&&attic)this.setMode('orbit');
    this.schematicLighting=schematic;this.refreshLighting();
  }
  private slabGaps=new Map<string,number>();
  private populateFloor(root:T.Group,building:Building,accesses:AtticAccess[],attic:boolean,services:ServiceView,schematic:boolean,oldStates:Map<string,{state:Unit['state'];passiveOpen?:boolean}>,drawAccesses=true,objects:PlacedObject[]=[],ladderDoor?:string,walkId?:string,hostId=walkId??"ground"){
    const surfaces=new Surfaces();
    const floor=material(0xb18a61),wallMat=material(0xe1dfd7),white=material(0xf1eee6),wood=material(0x9a6e42),metal=material(0x5e635c);
    const glass=new T.MeshStandardMaterial({color:0x9dcedd,transparent:true,opacity:.38,roughness:.25,side:T.DoubleSide});
    for(const l of floorLayouts(building)){
      if(!l.spec.included&&l.spec.phase!=='remove'&&l.spec.kind!=='ceiling'&&l.spec.kind!=='partition')drawAssembly(root,l,{...initialVisibility(),finish:true});
    }
    for(const {pool,below,clearance} of this.indoor){
      if(pool.levelId===hostId){
        const basin=new T.Group();basin.scale.setScalar(.001);root.add(basin);
        drawBasin(basin,{...pool,rim:0},true);
        this.obstacles.push(poolBarrier(pool));
      }else if(below===hostId){
        if(clearance<this.walkHeight)this.obstacles.push(poolBarrier(pool));
      }
    }
    this.ceiling=new T.Group();root.add(this.ceiling);this.ceiling.visible=this.mode==='walk'&&!attic;
    for(const r of building.rooms){
      const holes=attic?accesses.filter(a=>rectangleInside(a,r,wallsOf(building))):[],geo=cutStairs(new T.ShapeGeometry(this.shape(r,holes)),this.flights,hostId,false,[...liftCuts(this.shafts,hostId,false),...poolCuts(this.indoor,hostId,false)]);
      buildUp(root,geo,section(this.construction,'slab',hostId,r.id),'top',0,undefined,this.slabGaps.get(hostId));
      const mesh=new T.Mesh(geo,surfaces.floor(building,r.id,geo)??floor);
      mesh.rotateX(-Math.PI/2);mesh.position.y=.006;root.add(mesh);
      if(!attic){
        const shape=cutStairs(new T.ShapeGeometry(this.shape(r,accesses.filter(a=>a.fromRoom===r.id))),this.flights,hostId,true,[...liftCuts(this.shafts,hostId,true),...poolCuts(this.indoor,hostId,true)]);
        const height=roomHeight(building,this.construction,hostId,r.id);
        buildUp(this.whole?root:this.ceiling,shape,section(this.construction,'ceiling',hostId,r.id),'bottom',m(height));
        const surface=surfaces.floor(building,r.id,shape,true)??new T.MeshStandardMaterial({color:0xe9e5db,roughness:.9});
        surface.side=T.DoubleSide;
        surface.polygonOffset=true;surface.polygonOffsetFactor=-1;surface.polygonOffsetUnits=-2;
        const cover=new T.Mesh(shape,surface);
        cover.rotateX(-Math.PI/2);cover.position.y=m(height)-.001;this.ceiling.add(cover);
      }
    }
    const walls=wallsOf(building);
    {
      const junctions=walls.filter(w=>w.curve).flatMap(w=>[w.a,w.b].map(p=>({p,t:w.thickness})));
      const joins=(p:Point)=>junctions.some(j=>j.p.x===p.x&&j.p.y===p.y);
      for(const j of junctions){const column=new T.Mesh(new T.CylinderGeometry(m(j.t/2),m(j.t/2),m(building.wallHeight),24),wallMat);column.position.set(m(j.p.x),m(building.wallHeight/2),m(j.p.y));root.add(column);}
      for(const w of walls){
        // A footprint alone does not imply full-height perimeter walls.
        if(attic&&w.roomIds.length===1&&!building.openings.some(o=>o.wallId===w.id&&o.id!==ladderDoor))continue;
        const pieces=wallPieces(building,w);this.obstacles.push(...liningObstacles(building,pieces,this.walkHeight));
        wallCap(root,building,w,pieces,section(this.construction,'wall',hostId,w.id));
        surfaces.wall(root,building,w,pieces,walls);
        for(const piece of pieces){
          const dx=piece.b.x-piece.a.x,dz=piece.b.y-piece.a.y,d=Math.hypot(dx,dz);
          const startCap=piece.a.x===w.a.x&&piece.a.y===w.a.y?(joins(piece.a)?0:w.thickness/2):0;
          const endCap=piece.b.x===w.b.x&&piece.b.y===w.b.y?(joins(piece.b)?0:w.thickness/2):0;
          const shift=(endCap-startCap)/2;
          const mesh=this.box(root,m(d+startCap+endCap),m(piece.high-piece.low),m(w.thickness),
            m((piece.a.x+piece.b.x)/2+dx/d*shift),m((piece.low+piece.high)/2),m((piece.a.y+piece.b.y)/2+dz/d*shift),wallMat);
          taperArc(mesh.geometry,piece);
          mesh.rotation.y=Math.atan2(-dz,dx);
          if(piece.low<(this.walkProject?this.walkHeight:Math.min(ceilingHeight*1000,building.wallHeight-220))&&piece.high>100)this.obstacles.push(segmentObstacle(piece.a,piece.b,w.thickness));
        }
        for(const o of building.openings.filter(o=>o.wallId===w.id&&o.kind!=='passage')){
          const instance=walkId?{...o,id:walkId+':'+o.id}:o;
          const u=this.makeOpening(root,building,w,instance,white,wood,glass,metal);
          const previous=oldStates.get(u.id);
          if(u.openable&&previous)u.state=previous.state==='closed'?'closed':u.tiltOnly||u.canTilt&&previous.state==='tilted'?'tilted':'open';
          u.passiveOpen=!!(u.passiveOpenable&&previous?.passiveOpen);this.units.set(u.id,u);
        }
      }
    }
    if(drawAccesses)for(const a of accesses){const unit=this.makeHatch(root,a,attic?0:m(building.wallHeight),m(building.wallHeight),wood,metal);unit.state=oldStates.get(unit.id)?.state??'closed';this.units.set(unit.id,unit);}
    for(const object of objects){
      const group=objectModel(object.parts,{quality:this.quality,technical:object.item.technical,doorSide:radiatorDoorSide(building,walls,object)});group.scale.multiplyScalar(.001);
      group.position.set(m(object.position.x),m(object.position.z),m(object.position.y));group.rotation.y=-object.item.rotation*Math.PI/180;
      root.add(group);group.updateMatrixWorld(true);
      this.obstacles.push(...objectObstacles(object.parts,object.position,object.item.rotation,Math.min(this.walkHeight,building.wallHeight-100)));
    }
    if(schematic){
      // X-ray schematic: buried routes remain visible without pretending to be actual diameters.
      root.traverse(o=>{if(o instanceof T.Mesh&&!o.userData.openingTarget){for(const mat of Array.isArray(o.material)?o.material:[o.material]){mat.transparent=true;mat.opacity=.18;mat.depthWrite=false;}}});
      const pos=(p:{x:number;y:number;z:number})=>new T.Vector3(m(p.x),m(p.z),m(p.y));
      const line=(a:T.Vector3,b:T.Vector3,radius:number,color:string)=>{const axis=b.clone().sub(a);if(axis.length()<.0001)return;const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,axis.length(),8),new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true}));mesh.position.copy(a.clone().add(b).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());mesh.renderOrder=10;root.add(mesh);};
      for(const r of services.routes){const a=pos(r.a),b=pos(r.b),radius=m(r.route.diameter??40)/2,color=routeColor(r.systemKind,r.route.kind);if(r.route.estimated){const count=Math.max(1,Math.ceil(a.distanceTo(b)/.2));for(let i=0;i<count;i++)line(a.clone().lerp(b,i/count),a.clone().lerp(b,(i+.65)/count),radius,color);}else line(a,b,radius,color);}
      for(const d of services.devices.filter(d=>!objects.some(o=>o.item.link?.systemId===d.systemId&&o.item.link.deviceId===d.device.id))){const point=pos(d.position),mat=new T.MeshBasicMaterial({color:['power','lighting','data'].includes(d.systemKind)?0x7752c2:0xbd5937,depthTest:false,depthWrite:false,transparent:true,opacity:d.device.estimated?.6:1});const box=this.box(root,.22,.22,.22,point.x,point.y,point.z,mat);box.renderOrder=11;}
    }
  }
  markFindings(points:Point[]){
    for(const p of points){
      const pin=new T.Mesh(new T.SphereGeometry(.115,12,8),new T.MeshBasicMaterial({color:0xb52437,depthTest:false,transparent:true,opacity:.88,depthWrite:false}));
      pin.position.set(m(p.x),.9,m(p.y));pin.renderOrder=10;this.model?.add(pin);
    }
  }
  setWholeModel(building:Building,showRoof=true,showObjects=true,showTerrain=true){
    if(this.disposed)return;
    const first=!this.whole;
    if(this.model){this.scene.remove(this.model);this.disposeObject(this.model);}
    this.whole=true;this.walkProject=null;this.travel=null;this.avatar.visible=false;this.ground.visible=false;this.mode='orbit';this.orbit.enabled=true;this.orbit.maxPolarAngle=Math.PI-.01;this.keyset.clear();
    this.units.clear();this.obstacles=[];this.isAttic=false;
    const site=new T.Group();this.model=site;this.scene.add(site);
    const model=toSite(building);
    this.construction=building.construction;
    this.installVerticalFeatures(site,building);
    this.slabGaps=slabGaps(model);
    this.flights=stairPlans(building);drawStairs(site,this.flights,undefined,this.construction);
    const add=(floor:Building,elevation:number,id:string,attic=false,objects:PlacedObject[]=[],ladderDoor?:string)=>{
      this.building=floor;
      const group=new T.Group();group.position.y=m(elevation);site.add(group);
      this.populateFloor(group,floor,[],attic,{routes:[],devices:[]},false,new Map(),true,objects,ladderDoor,undefined,id);
      if(this.ceiling)this.ceiling.visible=false;
    };
    drawBalconies(site,building);
    if(showTerrain)drawTerrain(site,building,showObjects);
    this.drawSiteStairs(site,building,false);
    this.drawChimneys(site,chimneyView(building));
    for(const structure of model.buildings){
      for(const level of structure.levels){
        const door=structure.ladder?.levelId===level.id?structure.ladder.doorId:undefined;
        add(level.floor,level.elevation,level.id,level.kind==='attic',showObjects?placedObjects(building,level.id):[],door);
      }
    }
    for(const annex of building.outbuildings??[]){
      const level=annexAtticLevel(annex);
      if(level){
        this.drawAnnexLadder(site,annex);
        this.drawAnnexGable(site,annex,level.elevation,false);
      }
    }
    if(showRoof){
      this.drawRoofs(site,building,false);
      // The exact bay roof is unknown; at least cover its outward projection with a schematic cap.
      this.building=building;
      if(model.buildings[0].roofs.length)for(const room of building.rooms.filter(r=>(building.bays??[]).some(b=>b.wallId.startsWith(r.id+':')))){
        const cover=new T.Mesh(new T.ShapeGeometry(this.shape(room)),new T.MeshStandardMaterial({color:0x815545,roughness:.9,side:T.DoubleSide}));
        cover.rotateX(-Math.PI/2);cover.position.y=m(building.wallHeight)+.014;site.add(cover);
      }
    }
    this.building=siteGround(building);this.ceiling=null;this.units.clear();this.obstacles=[];
    if(first)this.resetCamera();
    this.schematicLighting=false;this.refreshLighting();
  }
  private construction?:Construction;
  private flights:StairPlan[]=[];
  private walkRoofs=new Map<string,Roof[]>();
  private suspended:ReturnType<typeof ceilingZones>=[];
  private fitsRoof(id:string,p:Point,z:number){
    const radius=this.walkHeight===1700?160:95;
    if(this.indoor.some(s=>s.below===id&&s.bottom-z<this.walkHeight&&circleHits(p,radius,poolBarrier(s.pool))))return false;
    return clearance(this.walkRoofs.get(id)??[],p,z,radius)>=this.walkHeight&&
      ceilingLimit(this.suspended,id,p,radius,z)-z>=this.walkHeight;
  }
  private eye(_level=this.walkLevel){return this.walkProject?walkerEye(this.walkHeight):ceilingHeight;}
  setWalkerSettings(perspective:'first'|'third',height:1000|1700){
    const changed=this.walkHeight!==height;
    if(changed&&this.mode==='walk'&&height===1700){
      const p={x:this.walker.x*1000,y:this.walker.z*1000},old=this.walkHeight;
      this.walkHeight=height;
      const allowed=!this.travel&&this.floorAllows(p);
      this.walkHeight=old;
      if(!allowed){this.stateMessage('low-roof');return false;}
    }
    this.perspective=perspective;this.walkHeight=height;
    if(this.mode!=='walk')return;
    if(changed&&this.walkProject){this.setWalkSite(this.walkProject,'ground',this.walkObjectsVisible);}
    this.eyeNow=this.eye();this.walker.y=m(this.walkElevation)+this.eyeNow;this.applyLook();
  }
  private updateWalkCamera(){
    if(this.mode!=='walk'){this.avatar.visible=false;return;}
    this.euler.set(this.pitch,this.yaw,0,'YXZ');
    if(this.perspective==='first'){
      this.avatar.visible=false;this.camera.position.copy(this.walker);this.camera.quaternion.setFromEuler(this.euler);return;
    }
    const scale=this.walkHeight/1700,offset=followCameraOffset(this.yaw,this.pitch,this.walkHeight);
    const desired=this.walker.clone().add(new T.Vector3(offset.x,offset.y,offset.z));
    const delta=desired.clone().sub(this.walker),length=delta.length();
    this.cameraRay.set(this.walker,delta.clone().normalize());this.cameraRay.far=length;
    let distance=length;
    if(this.model)for(const hit of this.cameraRay.intersectObject(this.model,true)){
      if(!(hit.object instanceof T.Mesh)||hit.object.userData.openingTarget)continue;
      let node:T.Object3D|null=hit.object,visible=true;while(node){if(!node.visible){visible=false;break;}node=node.parent;}
      const material=hit.object.material;
      if(!visible||!Array.isArray(material)&&material.transparent&&material.opacity<.85)continue;
      distance=Math.min(distance,Math.max(.09,hit.distance-.12));break;
    }
    this.camera.position.copy(this.walker).addScaledVector(delta.normalize(),distance);
    const roofs=this.walkRoofs.get(this.walkLevel)??this.walkRoofs.get(this.travel?.to??'')??[];
    const point={x:this.camera.position.x*1000,y:this.camera.position.z*1000};
    const cap=Math.min(clearance(roofs,point,this.walkElevation),
      ceilingLimit(this.suspended,this.walkLevel,point,0,this.walkElevation)-this.walkElevation);
    this.camera.position.y=Math.min(this.camera.position.y,m(this.walkElevation+cap-60));
    const forward=new T.Vector3(0,0,-1).applyEuler(this.euler);
    this.camera.lookAt(this.walker.clone().addScaledVector(forward,3.5).add(new T.Vector3(0,-.28*scale,0)));
    this.avatar.visible=distance>.45*scale;
    this.avatar.scale.setScalar(scale);
    this.avatar.position.set(this.walker.x,this.walker.y-this.eyeNow,this.walker.z);
  }
  setWalkSite(project:Building,initialLevel='ground',showObjects=true){
    if(this.disposed)return;
    const first=!this.walkProject,previous=first?null:this.pose();
    this.travel=null;
    const oldStates=new Map([...this.units].map(([id,u])=>[id,{state:u.state,passiveOpen:u.passiveOpen}]));
    if(this.model){this.scene.remove(this.model);this.disposeObject(this.model);}
    this.walkProject=project;this.walkObjectsVisible=showObjects;this.whole=false;this.isAttic=false;this.ground.visible=false;this.mode='walk';this.orbit.enabled=false;
    this.units.clear();this.walkBarriers.clear();this.unitLevels.clear();
    const site=new T.Group();this.model=site;this.scene.add(site);
    this.construction=project.construction;
    this.flights=stairPlans(project);
    this.suspended=ceilingZones(project,this.flights);
    this.walkRoofs.clear();
    this.drawRoofs(site,project,true);
    this.installVerticalFeatures(site,project);
    const siteModel=toSite(project);this.slabGaps=slabGaps(siteModel);
    for(const structure of siteModel.buildings){
      for(const {id,floor,elevation,kind} of structure.levels){
        const roofZone=kind==='ground'?'ground':id;
        this.walkRoofs.set(roofZone,[...(this.walkRoofs.get(roofZone)??[]),...structure.roofs]);
        this.building=floor;this.obstacles=[];
        const group=new T.Group();group.position.y=m(elevation);site.add(group);
        const annex=project.outbuildings?.find(o=>o.attic?.id===id);
        const accesses=(project.accesses??[]).filter(a=>a.levelId===id||kind==='ground'&&floor.rooms.some(r=>r.id===a.fromRoom));
        const attic=kind==='attic';
        // All exterior ground footprints share the same walkable terrain.
        const zone=kind==='ground'?'ground':id;
        const oldKeys=new Set(this.units.keys());
        this.populateFloor(group,floor,accesses,attic,{routes:[],devices:[]},false,oldStates,!attic,
          showObjects?placedObjects(project,id):[],annex?.attic?.doorId,id);
        if(annex){
          this.drawAnnexGable(group,annex,0,true);
          this.drawAnnexLadder(site,annex);
        }
        const shafts=chimneyView(project,id).map(c=>({minX:c.x-c.width/2,maxX:c.x+c.width/2,minY:c.y-c.depth/2,maxY:c.y+c.depth/2}));
        this.walkBarriers.set(zone,[...(this.walkBarriers.get(zone)??[]),...this.obstacles,...shafts]);
        for(const key of this.units.keys())if(!oldKeys.has(key))this.unitLevels.set(key,zone);
      }
    }
    this.drawChimneys(site,chimneyView(project));
    this.decks=balconyPlans(project);
    for(const [zone,barriers] of drawBalconies(site,project)){
      this.walkBarriers.set(zone,[...(this.walkBarriers.get(zone)??[]),...barriers]);
    }
    for(const [zone,rails] of drawStairs(site,this.flights,undefined,this.construction)){
      this.walkBarriers.set(zone,[...(this.walkBarriers.get(zone)??[]),...rails]);
    }
    const ground=drawTerrain(site,project,showObjects);
    if(showObjects&&project.terrain){
      const barriers=this.walkBarriers.get('ground')??[];
      for(const region of [project.terrain,project.terrain.publicSpace]){
        for(const item of region?.objects??[])if(item.kind!=='gate')barriers.push(...outdoorObstacles(item));
      }
      this.walkBarriers.set('ground',barriers);
      site.traverse(panel=>{
        const item=panel.userData.gate;
        if(!item)return;
        const id=panel.userData.unit,open=oldStates.get(id)?.state==='open';
        let progress=Number(open);
        this.unitLevels.set(id,'ground');
        this.units.set(id,{id,kind:'door',parts:[],openable:true,state:open?'open':'closed',motion:(opened,blend)=>{
          progress+=(Number(opened)-progress)*blend;
          panel.position.x=(item.width-2*gatePost(item.width,item.style))*progress;
          return outdoorObstacles(item,progress);
        }});
      });
    }
    this.grade=point=>stairGrade(this.flights,point)??ground?.(point);
    this.drawSiteStairs(site,project,true);
    this.building=siteGround(project);this.ceiling=null;this.obstacles=[];
    if(first){
      this.walkLevel='ground';this.walkElevation=0;this.travel=null;this.keyset.clear();
      if(initialLevel!=='ground'&&allLevels(project).some(l=>l.id===initialLevel)){
        const l=allLevels(project).find(l=>l.id===initialLevel)!;
        const pool=this.indoor.find(p=>p.pool.levelId===initialLevel)?.pool;
        if(pool){this.setWalkStart('pool:'+pool.id);this.refreshLighting();return;}
        const b=l.floor.rooms[0];if(!b){this.resetCamera();return;}this.placeWalk({x:b.x+b.width/2,y:b.y+b.depth/2,z:l.elevation},l.elevation===0?'ground':l.id,0);
      }else this.resetCamera();
    }
    if(previous){
      this.animateOpenings(1);
      this.resumeWalk(previous);
    }
    this.schematicLighting=false;this.refreshLighting();
  }
  private decks:ReturnType<typeof balconyPlans>=[];
  private deckAt(p:Point){return this.decks.find(s=>s.zone===this.walkLevel&&inside(s.outline,p));}
  private grade?: (point:Point)=>number|undefined;
  private drawSiteStairs(site:T.Group,project:Building,fallback:boolean){
    const stairs=externalStairPlans(project,'ground');
    // Terrain opening exposes the actual stairwell, not an imaginary tunnel.
    const terrain=new T.Shape();terrain.moveTo(-100,-100);terrain.lineTo(100,-100);terrain.lineTo(100,100);terrain.lineTo(-100,100);terrain.closePath();
    for(const stair of stairs){
      const ps=[...stair.flight,...stair.landing],x0=m(Math.min(...ps.map(p=>p.x))),x1=m(Math.max(...ps.map(p=>p.x))),z0=-m(Math.max(...ps.map(p=>p.y))),z1=-m(Math.min(...ps.map(p=>p.y)));
      const hole=new T.Path();hole.moveTo(x0,z0);hole.lineTo(x1,z0);hole.lineTo(x1,z1);hole.lineTo(x0,z1);hole.closePath();terrain.holes.push(hole);
      const stairMat=material(0x92908a);
      const slab=(outline:Point[],z:number)=>{
        const x0=Math.min(...outline.map(p=>p.x)),x1=Math.max(...outline.map(p=>p.x)),y0=Math.min(...outline.map(p=>p.y)),y1=Math.max(...outline.map(p=>p.y));
        const bottom=stair.elevation-180;
        this.box(site,m(x1-x0),m(z-bottom),m(y1-y0),m((x0+x1)/2),m((z+bottom)/2),m((y0+y1)/2),stairMat);
      };
      slab(stair.landing,stair.elevation);
      for(const step of stairTreads(stair,project.terrain))slab(step.outline,step.z);
    }
    if(project.terrain||!fallback)return;
    const land=new T.Mesh(cutStairs(new T.ShapeGeometry(terrain),[],'ground',false,poolCuts(this.indoor,'ground',false)),material(0xd0d5c8));land.rotateX(-Math.PI/2);land.position.y=-.035;site.add(land);
  }
  private placeWalk(point:WalkPoint,level:string,yaw:number){
    this.walkLevel=level;this.walkElevation=point.z;this.yaw=yaw;this.pitch=0;
    const safe=clearLanding(point,this.walkHeight===1700?220:140,this.barriers(level),p=>this.floorAllows(p));
    if(!this.fitsRoof(level,safe,point.z)||level!=='ground'&&!this.floorAllows(safe)){
      this.resetCamera();this.stateMessage('low-roof');return;
    }
    this.eyeNow=this.eye(level);this.walker.set(m(safe.x),m(point.z)+this.eyeNow,m(safe.y));this.applyLook();
    this.stateMessage('level:'+level);
  }
  setWalkStart(spot:string){
    const p=this.walkProject;if(!p||this.rideStart)return;this.swimming=undefined;this.travel=null;this.keyset.clear();
    if(spot==='entry'){this.resetCamera();return;}
    if(spot.startsWith('lift:')){
      const shaft=this.shafts.find(l=>l.s.id===spot.slice(5));
      if(!shaft)return;
      const start=shaft.stops[0],q=shaft.world(0,shaft.s.depth/2+650);
      this.placeWalk({...q,z:start.elevation},start.id,shaft.sign>0?0:Math.PI);
    }else if(spot.startsWith('pool:')){
      const indoor=this.indoor.find(p=>p.pool.id===spot.slice(5))?.pool;
      const pool=indoor??p.terrain?.pools?.find(s=>s.id===spot.slice(5));
      if(!pool)return;
      const q={x:pool.x,y:pool.y+pool.length/2+420};
      this.placeWalk({...q,z:indoor?.rim??this.grade?.(q)??pool.rim},indoor?.levelId??'ground',0);
    }else if(spot.startsWith('slider:')){
      const o=p.openings.find(o=>o.id===spot.slice(7)),w=wallsOf(p).find(w=>w.id===o?.wallId);
      if(!o||!w)return;
      const {a,b}=sliderPose(w,o,0,p),yaw=Math.atan2(a.y-b.y,b.x-a.x);
      this.placeWalk({x:(a.x+b.x)/2+1000*Math.sin(yaw),y:(a.y+b.y)/2+1000*Math.cos(yaw),z:0},'ground',yaw);
    }else if(spot.startsWith('flight:')){
      const s=this.flights.find(s=>s.spec.id===spot.slice(7));if(!s)return;
      const a=s.before,b=s.path[0];
      this.placeWalk({...a,z:s.from.z},s.from.zone,Math.atan2(a.x-b.x,a.y-b.y));
    }else if(spot.startsWith('garage:')){
      const start=garageStart(p,spot.slice(7));if(start)this.placeWalk(start.point,'ground',start.yaw);
    }else if(spot.startsWith('stair:')){
      const stair=externalStairPlans(p,'ground').find(s=>s.id===spot.slice(6));if(!stair)return;
      const path=stairPath(stair,p.terrain),a=path[0],b=path[1];this.placeWalk(a,'ground',Math.atan2(a.x-b.x,a.y-b.y));
    }else if(spot.startsWith('annex-attic:')){
      const o=p.outbuildings?.find(o=>o.id===spot.slice(12));if(o?.attic)this.placeWalk(annexAtticPath(o)[0],'ground',Math.PI);
    }else if(spot.startsWith('access:')){
      const a=p.accesses?.find(a=>a.id===spot.slice(7));if(!a)return;
      const reverse=a.hingeSide==='south',foot={x:a.x+a.width/2,y:a.y+a.depth*(reverse?.25:.75),z:0};this.placeWalk(foot,'ground',reverse?Math.PI:0);this.pitch=1.15;this.applyLook();
    }
  }
  private nearbyAccess():{path:WalkPoint[];to:string;yaw:number;direction:'up'|'down';hatchId?:string;flight?:StairPlan}|undefined{
    const project=this.walkProject;if(!project||this.travel)return;
    const from={x:this.walker.x*1000,y:this.walker.z*1000,z:this.walkElevation};
    for(const flight of this.flights){
      const {before,after,from:bottom,to:top}=flight;
      // Same-level exterior treads use normal movement and door collisions.
      if(bottom.zone===top.zone)continue;
      const up=this.walkLevel===bottom.zone&&distance(from,before)<660;
      const down=this.walkLevel===top.zone&&distance(from,after)<660;
      if(!up&&!down)continue;
      const path=up?[...flight.path]:[...flight.path].reverse(),a=path.at(-1)!;
      const end=up?after:before,target=up?top:bottom;
      path.push({...end,z:target.z});
      return {flight,path,to:target.zone,yaw:Math.atan2(a.x-end.x,a.y-end.y),direction:up?'up':'down'};
    }
    for(const stair of externalStairPlans(project,'ground')){
      const path=stairPath(stair,project.terrain),level=project.externalStairs!.find(s=>s.id===stair.id)!.levelId;
      if(this.walkLevel==='ground'&&distance(from,path[0])<1300){const landing=path.at(-1)!;const doorCenter={x:stair.landing[0].x+stair.landing[1].x,y:stair.landing[0].y+stair.landing[1].y};return {path,to:level,yaw:Math.atan2(landing.x-doorCenter.x/2,landing.y-doorCenter.y/2),direction:'down'};}
      if(this.walkLevel===level&&containsPoint(stair.landing,from)&&distance(from,path.at(-1)!)<850)return {path:[...path].reverse(),to:'ground',yaw:Math.atan2(path[1].x-path[0].x,path[1].y-path[0].y),direction:'up'};
    }
    for(const o of project.outbuildings??[]){
      if(!o.attic)continue;const path=annexAtticPath(o);
      if(this.walkLevel==='ground'&&distance(from,path[0])<1000)return {path,to:o.attic.id,yaw:Math.PI,direction:'up'};
      if(this.walkLevel===o.attic.id&&distance(from,path.at(-1)!)<850&&from.y<=ladderAnchor(o).y)return {path:[...path].reverse(),to:'ground',yaw:0,direction:'down'};
    }
    for(const a of project.accesses??[]){
      const level=allLevels(project).find(l=>l.id===a.levelId);if(!level)continue;
      const path=atticPath(a,level.elevation),up=this.walkLevel==='ground',down=this.walkLevel===level.id;
      if((up&&containsPoint([{x:a.x-250,y:a.y-250},{x:a.x+a.width+250,y:a.y+a.depth+250}],from)||down&&distance(from,path.at(-1)!)<1300))return {path:up?path:[...path].reverse(),to:up?level.id:'ground',yaw:this.yaw,direction:up?'up':'down',hatchId:a.id};
    }
  }
  private useAccess(platform=false){
    if(this.travel||this.swimming)return;
    const next=this.nearbyAccess();if(!next){this.stateMessage('no-access');return;}
    if(platform&&!next.flight?.spec.platform)return;
    if(next.hatchId&&this.units.get(next.hatchId)?.state!=='open'){this.stateMessage('open-hatch');return;}
    if(next.flight){
      const s=next.flight,r=this.walkHeight===1700?220:140;
      if(!stairClear(s,this.walkHeight)){this.stateMessage('low-roof');return;}
      const obstacles=new Map([s.from,s.to].map(e=>[e.zone,this.barriers(e.zone)]));
      const path=[{x:this.walker.x*1000,y:this.walker.z*1000,z:this.walkElevation},...next.path];
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],n=Math.max(1,Math.ceil(distance(a,b)/80));
        for(let j=1;j<=n;j++){
          const p={x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n,z:a.z+(b.z-a.z)*j/n};
          if(!this.fitsRoof(next.to,p,p.z)||!this.fitsRoof(this.walkLevel,p,p.z)){
            this.stateMessage('low-roof');return;
          }
          for(const endpoint of [s.from,s.to]){
            if(p.z>endpoint.z+this.walkHeight||p.z+this.walkHeight<endpoint.z)continue;
            if(obstacles.get(endpoint.zone)?.some(o=>circleHits(p,r,o))){
              this.stateMessage('blocked');return;
            }
          }
        }
      }
    }
    if(next.path.some(p=>!this.fitsRoof(next.to,p,p.z)||!this.fitsRoof(this.walkLevel,p,p.z))){
      this.stateMessage('low-roof');return;
    }
    const from={x:this.walker.x*1000,y:this.walker.z*1000,z:this.walkElevation},route=[from,...next.path];
    this.travel={platform:platform?next.flight:undefined,start:this.pose(),follow:!!next.flight,path:route,to:next.to,progress:0,duration:Math.max(1.3,route.slice(1).reduce((n,b,i)=>n+Math.hypot(b.x-route[i].x,b.y-route[i].y,b.z-route[i].z),0)/(platform?550:1800)),fromEye:this.eye(),toEye:this.eye(next.to),yaw:next.yaw};
    this.keyset.clear();this.stateMessage('travelling');this.refreshHints();
  }
  private shafts:ReturnType<typeof liftPlans>=[];
  private cars:ReturnType<typeof drawLift>[]=[];
  private rideStart?:Pose;
  private choice=0;
  private indoor:IndoorPlan[]=[];
  private installVerticalFeatures(root:T.Group,project:Building,only?:string){
    this.swimming=undefined;this.rideStart=undefined;this.choice=0;
    this.indoor=indoorPlans(project);
    if(only&&this.indoor.some(p=>p.pool.levelId===only))this.ground.visible=false;
    this.shafts=liftPlans(project);
    this.cars=this.shafts.filter(p=>!only||p.floors.some(l=>l.id===only)).map(p=>drawLift(root,p,only));
  }
  private swimming?:Pool;
  private nearPool(){
    if(!this.walkProject)return;
    const pos={x:this.walker.x*1000,y:this.walker.z*1000};
    const pools:Pool[]=this.indoor.filter(p=>p.pool.levelId===this.walkLevel).map(p=>p.pool);
    if(this.walkLevel==='ground')pools.push(...this.walkProject.terrain?.pools??[]);
    for(const pool of this.swimming?[this.swimming]:pools){
      const indoor=this.indoor.some(p=>p.pool===pool);
      const point=poolTransfer(pool,pos,!!this.swimming,indoor?()=>pool.rim:this.grade??(()=>undefined),this.barriers(this.walkLevel),indoor);
      if(point&&(!indoor||!this.swimming||this.fitsRoof(this.walkLevel,point,point.z)))return {pool,point};
    }
  }
  private usePool(){
    const near=this.nearPool();
    if(!near)return !!this.swimming;
    this.swimming=this.swimming?undefined:near.pool;
    this.walkElevation=near.point.z;this.eyeNow=this.swimming?.18:this.eye();
    this.walker.set(m(near.point.x),m(near.point.z)+this.eyeNow,m(near.point.y));
    this.keyset.clear();this.applyLook();return true;
  }
  private nearLift(){
    const p={x:this.walker.x*1000,y:this.walker.z*1000};
    for(const car of this.cars){
      const action=car.nearby(p,this.walkLevel);
      if(!action)continue;
      const options=car.plan.stops.filter(l=>l.id!==this.walkLevel);
      const target=options[this.choice%options.length];
      return {car,action,target};
    }
  }
  private useLift(select:boolean){
    const near=this.nearLift();
    if(!near)return false;
    const {car,action,target}=near;
    if(select){this.choice++;return true;}
    if(action==='call')car.request(this.walkLevel,false);
    else {
      const {s,world}=car.plan;
      const landing=world(0,s.depth/2+300);
      const here={x:this.walker.x*1000,y:this.walker.z*1000};
      if(![here,landing].every(q=>this.fitsRoof(target.id,q,target.elevation))){
        this.stateMessage('low-roof');return true;
      }
      if(!onFloor(target.floor,landing)||this.walkBarriers.get(target.id)?.some(o=>circleHits(landing,220,o))){
        this.stateMessage('blocked');return true;
      }
      if(!car.request(target.id,true))return true;
      this.rideStart=this.pose();this.keyset.clear();this.choice=0;
    }
    return true;
  }
  private refreshHints(){
    const hints:WalkHints={};
    if(this.mode==='walk'&&!this.travel){
      const hit=this.hit();
      if(hit?.unit.openable){const {unit,passive}=hit;const opened=unit.passiveOpenable&&passive?!!unit.passiveOpen:unit.state!=='closed';const kind=unit.kind==='ladder'?'hatch':unit.kind;hints.opening=`${opened?'close':'open'}-${kind}`;}
      const near=this.nearLift();
      if(this.nearPool()){hints.pool=this.swimming?'exit':'enter';delete hints.opening;}
      else if(near){
        hints.lift={action:near.car.state.requested?'wait':near.action,target:near.target.name||near.target.id};
        delete hints.opening;
      }
      const next=this.nearbyAccess();if(next?.flight?.spec.platform)hints.platform=true;
      if(next)hints.access=next.hatchId&&this.units.get(next.hatchId)?.state!=='open'?'hatch-closed':next.direction;
    }
    const key=JSON.stringify(hints);if(key!==this.hintKey){this.hintKey=key;this.reportHints(hints);}
  }
  private barriers(zone:string){
    const barriers=[...(this.walkProject?this.walkBarriers.get(zone)??[]:this.obstacles)];
    for(const u of this.units.values())if(u.kind==='door'&&(!this.walkProject||this.unitLevels.get(u.id)===zone)){
      if(u.motion)barriers.push(...u.motion(u.state==='open',0));
      for(const leaf of u.parts){
        if(!leaf.collision)continue;
        const angle=leaf.pivot.rotation.y;
        if(Math.abs(normalAngle(angle-leaf.closed))<.001){barriers.push(leaf.collision);continue;}
        const a={x:leaf.pivot.position.x*1000,y:leaf.pivot.position.z*1000},b={x:a.x+Math.cos(angle)*leaf.length*1000,y:a.y-Math.sin(angle)*leaf.length*1000};
        barriers.push(leafObstacle(a,b,leaf.panelDepth??45));
      }
    }
    if(zone==='ground')for(const pool of this.walkProject?.terrain?.pools??[])barriers.push(poolBarrier(pool));
    if(this.walkProject)for(const car of this.cars)barriers.push(...car.barriers(zone));
    return barriers;
  }
  private floorAllows(point:Point){
    const p=this.walkProject;if(!p)return true;
    const level=allLevels(p).find(l=>l.id===this.walkLevel);
    const deck=this.deckAt(point);
    const z=deck?.z??level?.elevation??this.grade?.(point)??0;
    if(Math.abs(z-this.walkElevation)>250)return false;
    if(this.decks.some(s=>s.zone!==this.walkLevel&&s.z>z&&s.z-s.thickness<z+this.walkHeight&&inside(s.outline,point)))return false;
    if(!this.fitsRoof(this.walkLevel,point,z))return false;
    if(stairsBlock(this.flights,this.walkLevel,point,z,this.walkHeight))return false;
    if(deck)return true;
    if(level&&level.kind!=='attic'&&level.floor.wallHeight<this.walkHeight&&onFloor(level.floor,point))return false;
    if(level?.kind==='attic'){
      if(!this.fitsRoof(level.id,point,level.elevation))return false;
      const annex=p.outbuildings?.find(o=>o.attic?.id===level.id);
      if(annex?.attic){const b=ladderAnchor(annex),mid=b.x;return floorContains(level.floor,point)||point.y>=b.y-850&&point.y<=b.y&&Math.abs(point.x-mid)<annex.attic.doorWidth/2;}
      return atticAllows(level.floor,this.walkRoofs.get(level.id)??[],point,z,this.walkHeight);
    }
    const stairs=externalStairPlans(p,'ground');
    if(level?.kind==='storey'||level?.kind==='garage')return onFloor(level.floor,point);
    if(level?.kind==='basement')return floorContains(level.floor,point)||stairs.some(s=>s.elevation===level.elevation&&containsPoint(s.landing,point));
    if(this.walkLevel==='ground'&&this.grade&&Math.abs((this.grade(point)??0)-this.walkElevation)>250)return false;
    // No unsafe jump into an excavated stairwell; use F at the top.
    return !stairs.some(s=>containsPoint(s.flight,point)||containsPoint(s.landing,point));
  }
  private drawChimneys(root:T.Group,chimneys:ChimneyView[]){
    const surfaces=new Surfaces();
    for(const c of chimneys){
      const mat=c.finish?surfaces.material(c.finish):material(c.material==='metal'?0x777e81:0x9b8071,1);
      if(c.finish){mat.polygonOffset=true;mat.polygonOffsetUnits=-4;}
      const mesh=this.box(root,m(c.width),m(c.top-c.bottom),m(c.depth),m(c.x),m((c.top+c.bottom)/2),m(c.y),mat);
      if(c.finish)boxUV(mesh.geometry,c.finish,c.finishOffset??c.bottom);
    }
  }
  private drawAnnexLadder(root:T.Group,annex:Outbuilding){
    const a=annex.attic;if(!a)return;
    const g=annexLadderGeometry(annex),w=m(g.width),mat=material(0x73767b);
    const foot=new T.Vector3(m(g.foot.x),-.035,m(g.foot.y)),top=new T.Vector3(m(g.top.x),m(g.top.z),m(g.top.y));
    const delta=top.clone().sub(foot),length=delta.length(),mid=foot.clone().addScaledVector(delta,.5);
    for(const side of [-1,1]){const rail=this.box(root,.055,length,.055,mid.x+side*w/2,mid.y,mid.z,mat);rail.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());}
    for(let t=.22;t<length-.07;t+=.26){const p=foot.clone().addScaledVector(delta,t/length);this.box(root,w,.045,.055,p.x,p.y,p.z,mat);}
  }
  private drawAnnexGable(root:T.Group,annex:Outbuilding,elevation:number,inside:boolean){
    const a=annex.attic,level=annexAtticLevel(annex);if(!a||!level)return;
    const floor=level.floor,b=coreBoundsOf(floor),gable=ladderGable(annex)!;
    const x0=m(gable.left),x1=m(gable.right),z0=m(b.y),z1=m(b.y+b.height),h=m(elevation),mid=(x0+x1)/2;
    const group=new T.Group();group.position.y=h;root.add(group);
    const mat=new T.MeshStandardMaterial({color:0xe1dfd7,side:T.DoubleSide});
    for(const north of [true,false]){
      const shape=new T.Shape();shape.moveTo(x0,0);
      if(north){const center=m(ladderAnchor(annex).x),left=center-m(a.doorWidth)/2,right=center+m(a.doorWidth)/2;shape.lineTo(left,0);shape.lineTo(left,m(a.doorHeight));shape.lineTo(right,m(a.doorHeight));shape.lineTo(right,0);}
      shape.lineTo(x1,0);shape.lineTo(mid,m(gable.rise));shape.closePath();
      const mesh=new T.Mesh(new T.ShapeGeometry(shape),mat);mesh.position.z=north?z0:z1;group.add(mesh);
    }
    const door=floor.openings.find(d=>d.id===a.doorId)!,wall=wallsOf(floor).find(w=>w.id===door.wallId)!;
    const u=this.makeOpening(group,floor,wall,inside?{...door,id:level.id+':'+door.id}:door,material(0xf1eee6),material(0x9a6e42),new T.MeshStandardMaterial({color:0x9dcedd}),material(0x5e635c));
    this.units.set(u.id,u);
    if(this.walkProject&&inside){
      const center=pointAlong(wall,door.offset+door.width/2),th=wall.thickness;
      const left={x:center.x-door.width/2,y:wall.a.y},right={x:center.x+door.width/2,y:wall.a.y};
      this.obstacles.push(segmentObstacle(wall.a,left,th),segmentObstacle(right,wall.b,th));
      if(this.walkHeight>door.height)this.obstacles.push(segmentObstacle(left,right,th));
    }
  }
  private drawRoofs(root:T.Group,building:Building,inside:boolean){
    for(const structure of toSite(building).buildings){
      for(const roof of structure.roofs){
        this.addRoof(root,structure.id,roof,inside,!!structure.ladder&&roof.ridgeAxis==='y');
        for(const level of structure.levels){
          const rim=soffit(roof,level);
          if(!rim.length)continue;
          const finish=material(0x9d8e78);
          for(const [x,y,right,bottom] of rim){
            this.box(root,m(right-x),.02,m(bottom-y),m((x+right)/2),m(level.elevation)-.01,m((y+bottom)/2),finish);
          }
        }
      }
    }
  }
  private addRoof(root:T.Group,owner:string,roof:Roof,walkInterior:boolean,hasGableWalls:boolean){
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(roofVertices(roof),3));
    const indices=[0,3,4,0,4,1,1,4,5,1,5,2];
    const bands=section(this.construction,'roof',owner,roof.id);
    const outer=roof.finish?new Surfaces().material(roof.finish):new T.MeshStandardMaterial({color:0x815545,roughness:.9,side:T.DoubleSide});
    if(roof.finish){
      const p=geom.attributes.position,coords:number[]=[];
      for(let i=0;i<p.count;i++)coords.push(...uv(roof.finish,p.getX(i)*1000,p.getZ(i)*1000));
      geom.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
    }
    if(bands.length){
      geom.setIndex([...indices,...(roof.kind==='hip'?[0,1,2,3,5,4]:[])]);
      geom.computeVertexNormals();buildUp(root,geom,bands,'underside',0,outer);
    }
    if(roof.kind!=='flat'&&(!hasGableWalls||roof.kind==='hip'))indices.push(0,1,2,3,5,4);
    geom.setIndex(indices);geom.computeVertexNormals();
    const inner=bands.length>0||walkInterior&&!roof.finish;
    if(!bands.length&&inner)outer.dispose();
    root.add(new T.Mesh(geom,inner?new T.MeshStandardMaterial({color:walkInterior?0xc0ad93:0x815545,roughness:.9,side:T.DoubleSide}):outer));
  }
  private makeOpening(root:T.Group,building:Building,w:Wall,o:Opening,frameMat:T.Material,wood:T.Material,glass:T.Material,metal:T.Material):Unit{
    const frame=openingFrame(building,w,o,80);
    const center={x:(frame.a.x+frame.b.x)/2,y:(frame.a.y+frame.b.y)/2};
    const distance=w.curve?Math.hypot(w.curve.center.x-center.x,w.curve.center.y-center.y):1;
    const n=w.curve?{x:(w.curve.center.x-center.x)/distance,y:(w.curve.center.y-center.y)/distance}:inwardNormal(building,w);
    const turn=(from:Point,to:Point)=>Math.atan2(-(to.y-from.y),to.x-from.x);
    const closedAngle=turn(frame.a,frame.b);
    const fixture=new T.Group();fixture.position.set(m(frame.a.x),m(o.sill),m(frame.a.y));fixture.rotation.y=closedAngle;root.add(fixture);
    const op=o.operation;
    const profile=op&&'frameDepth' in op?op:undefined;
    if(profile)frameMat=new T.MeshStandardMaterial({color:profile.color,
      metalness:profile.material==='aluminium'?.55:0,roughness:profile.material==='wood'?.85:.45});
    const depth=m(profile?.frameDepth??80);
    const width=m(Math.hypot(frame.b.x-frame.a.x,frame.b.y-frame.a.y)),height=m(o.height),trim=m(profile?.frameWidth??45);
    if(profile?.type==='wood-slider'){
      const pose=sliderPose(w,o,0,building);
      this.box(fixture,2*width,trim,depth,width*(1+pose.direction)/2,height+trim/2,m(pose.y),metal,o.id);
      const leaf=this.box(fixture,width,height,depth,width/2,height/2,m(pose.y),frameMat,o.id);
      const target=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
      this.box(fixture,width,height,.006,width/2,height/2,0,target,o.id).userData.openingTarget=true;
      let progress=0;
      return {id:o.id,kind:'door',state:'closed',openable:true,parts:[],motion:(open,blend)=>{
        progress+=(Number(open)-progress)*blend;
        const p=sliderPose(w,o,progress,building);
        leaf.position.x=width/2+m(p.x);
        return [leafObstacle(p.a,p.b,profile.frameDepth)];
      }};
    }
    this.box(fixture,trim,height,depth,trim/2,height/2,0,frameMat,o.id);
    this.box(fixture,trim,height,depth,width-trim/2,height/2,0,frameMat,o.id);
    this.box(fixture,width,trim,depth,width/2,height-trim/2,0,frameMat,o.id);
    if(o.kind==='window')this.box(fixture,width,trim,depth,width/2,trim/2,0,frameMat,o.id);
    if(profile){
      const bottom=o.kind==='door'?0:trim;
      const span=width-2*trim,h=height-bottom-trim;
      if(profile.type==='fixed'){
        this.box(fixture,span,h,.012,width/2,height/2,0,glass,o.id);
        for(const x of divisions(width,profile.columns,trim))
          this.box(fixture,trim,h,depth,x,height/2,0,frameMat,o.id);
        for(const y of divisions(height,profile.rows,trim))
          this.box(fixture,span,trim,depth,width/2,y,0,frameMat,o.id);
        return {id:o.id,kind:'window',parts:[],state:'closed',openable:false};
      }
      if(profile.type==='garage'||profile.type==='sliding'){
        const target=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
        this.box(fixture,span,h,.006,width/2,h/2,0,target,o.id).userData.openingTarget=true;
        const axis=(x:number)=>({x:frame.a.x+Math.cos(closedAngle)*x*1000,y:frame.a.y-Math.sin(closedAngle)*x*1000});
        const barrier=(x:number,len:number)=>segmentObstacle(axis(x),axis(x+len),profile.frameDepth);
        this.obstacles.push(barrier(0,trim),barrier(width-trim,trim));
        let progress=0;
        const unit:Unit={id:o.id,kind:'door',state:'closed',openable:true,parts:[]};
        if(profile.type==='garage'){
          const pitch=h/profile.slats;
          const slats=Array.from({length:profile.slats},(_,i)=>this.box(fixture,span,pitch-.003,depth*.5,width/2,(i+.5)*pitch,0,frameMat,o.id));
          unit.motion=(open,blend)=>{
            progress+=(Number(open)-progress)*blend;
            slats.forEach((slat,i)=>{
              const base=i*pitch+h*progress,visible=Math.min(pitch,h-base);
              slat.visible=visible>.004;
              slat.scale.y=Math.max(.001,visible/pitch);slat.position.y=base+visible/2;
            });
            return h*progress<this.walkHeight/1000?[barrier(trim,span)]:[];
          };
        }else{
          const pane=span/2,toRight=profile.slideSide==='right',fixed=trim+(toRight?pane:0);
          const moving=new T.Group();fixture.add(moving);
          for(const [group,x,z] of [[fixture,fixed,-depth/4],[moving,0,depth/4]] as const){
            this.box(group,pane-.06,h-.06,.012,x+pane/2,h/2,z,glass,o.id);
            for(const edge of [x+.015,x+pane-.015])this.box(group,.03,h,depth*.4,edge,h/2,z,frameMat,o.id);
            for(const y of [.015,h-.015])this.box(group,pane-.06,.03,depth*.4,x+pane/2,y,z,frameMat,o.id);
          }
          unit.motion=(open,blend)=>{
            progress+=(Number(open)-progress)*blend;
            moving.position.x=trim+pane*(toRight?progress:1-progress);
            return [barrier(fixed,pane),barrier(moving.position.x,pane)];
          };
          unit.motion(false,1);
        }
        return unit;
      }
      const leaf=openingLeaves(building,w,o)[0];
      const closed=leaf?turn(leaf.hinge,leaf.latch):closedAngle;
      const end=leaf?turn(leaf.hinge,leaf.tip):Math.atan2(-n.y,n.x);
      const open=closed+normalAngle(end-closed);
      const pivot=new T.Group(),panel=new T.Group();
      pivot.position.set(m(frame.a.x)+trim*Math.cos(closedAngle),m(o.sill)+bottom,m(frame.a.y)-trim*Math.sin(closedAngle));
      if(leaf)pivot.position.set(m(leaf.hinge.x),m(o.sill)+bottom,m(leaf.hinge.y));
      pivot.rotation.y=closed;root.add(pivot);pivot.add(panel);
      const bar=m(profile.sashWidth),d=depth*.75;
      for(const x of [bar/2,span-bar/2])this.box(panel,bar,h,d,x,h/2,0,frameMat,o.id);
      for(const y of [bar/2,h-bar/2])this.box(panel,span-2*bar,bar,d,span/2,y,0,frameMat,o.id);
      const solid=o.kind==='door'&&!(profile.type==='side-hung'&&profile.glazed);
      this.box(panel,span-2*bar,h-2*bar,solid?d*.8:.012,span/2,h/2,0,solid?wood:glass,o.id);
      if(profile.type==='tilt')this.box(panel,.10,.018,d+.06,span/2,h-bar/2,0,metal,o.id);
      else this.box(panel,.10,.022,d+.06,span-bar/2-.04,m(profile.handleHeight),0,metal,o.id);
      const targetMat=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
      const target=this.box(fixture,span,h,.006,width/2,bottom+h/2,0,targetMat,o.id);target.userData.openingTarget=true;
      const tiltOnly=profile.type==='tilt';
      if(o.kind==='door'){
        const first=Math.hypot(frame.a.x-leaf.hinge.x,frame.a.y-leaf.hinge.y)<o.width/2;
        this.obstacles.push(segmentObstacle(frame.a,first?leaf.hinge:leaf.latch,profile.frameDepth),
          segmentObstacle(frame.b,first?leaf.latch:leaf.hinge,profile.frameDepth));
      }
      return {id:o.id,kind:o.kind==='door'?'door':'window',state:'closed',openable:true,tiltOnly,canTilt:tiltOnly,
        parts:[{pivot,closed,open,tilt:tiltOnly?panel:undefined,length:span,panelDepth:d*1000,tiltSign:Math.sign(Math.sin(open-closed)),
          collision:o.kind==='door'?segmentObstacle(leaf.hinge,leaf.latch,profile.frameDepth):undefined}]};
    }
    const defined=openingLeaves(building,w,o,80);
    const leaves=defined.length?defined:[{hinge:frame.a,latch:frame.b,tip:{x:frame.a.x+n.x*width*1000,y:frame.a.y+n.y*width*1000},passive:false,sweep:0}];
    const parts:Unit['parts']=[];
    const targetMat=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
    // The opening itself remains targetable after its movable leaf swings away.
    for(const leaf of leaves){
      const len=m(Math.hypot(leaf.latch.x-leaf.hinge.x,leaf.latch.y-leaf.hinge.y));
      const target=this.box(root,len,m(o.height),.006,m((leaf.hinge.x+leaf.latch.x)/2),m(o.sill+o.height/2),m((leaf.hinge.y+leaf.latch.y)/2),targetMat,o.id);
      target.rotation.y=turn(leaf.hinge,leaf.latch);target.userData.passive=leaf.passive;target.userData.openingTarget=true;
    }
    for(const leaf of leaves){
      const len=m(Math.hypot(leaf.latch.x-leaf.hinge.x,leaf.latch.y-leaf.hinge.y));
      const hinge=new T.Group();hinge.position.set(m(leaf.hinge.x),m(o.sill),m(leaf.hinge.y));root.add(hinge);
      const closed=turn(leaf.hinge,leaf.latch),open=closed+normalAngle(turn(leaf.hinge,leaf.tip)-closed);hinge.rotation.y=closed;
      const tilt=new T.Group();hinge.add(tilt);
      if(o.kind==='door'){
        this.box(tilt,len-.035,height-.035,.045,len/2,height/2,0,wood,o.id).userData.passive=leaf.passive;
        if(!leaf.passive||o.operation?.type==='asymmetric-double'&&o.operation.passiveHandle)this.box(tilt,.12,.028,.12,len-.10,Math.min(1.05,height*.52),0,metal,o.id);
      }else{
        this.box(tilt,len-.06,height-.07,.025,len/2,height/2,0,glass,o.id).userData.passive=leaf.passive;
        this.box(tilt,.05,height,.065,.025,height/2,0,frameMat,o.id);
        this.box(tilt,.05,height,.065,len-.025,height/2,0,frameMat,o.id);
        this.box(tilt,len,.05,.065,len/2,.025,0,frameMat,o.id);
        this.box(tilt,len,.05,.065,len/2,height-.025,0,frameMat,o.id);
        if(o.operation?.type==='double-casement')this.box(tilt,.028,.12,.08,len-.10,height/2,0,metal,o.id).userData.passive=leaf.passive;
      }
      parts.push({pivot:hinge,closed,open,tilt:o.kind==='window'?tilt:undefined,passive:leaf.passive,length:len,collision:o.kind==='door'?segmentObstacle(leaf.hinge,leaf.latch,w.thickness):undefined,tiltSign:Math.sign(Math.sin(open-closed))||1});
    }
    return {id:o.id,kind:o.kind==='window'?'window':'door',parts,state:'closed',openable:true,obstacle:o.kind==='door'?doorObstacle(w,o):undefined,passiveOpen:false,passiveOpenable:o.operation?.type==='double-casement'||o.operation?.type==='asymmetric-double'&&o.operation.passiveOpenable,canTilt:o.operation?.type==='tilt-turn'};
  }
  private makeHatch(root:T.Group,a:AtticAccess,y:number,dropHeight:number,wood:T.Material,metal:T.Material):Unit{
    const anchor=new T.Group(),reverse=a.hingeSide==='south';anchor.position.set(m(a.x+a.width/2),y,m(a.y+(reverse?a.depth:0)));anchor.rotation.y=reverse?Math.PI:0;root.add(anchor);const fold=new T.Group();anchor.add(fold);
    const w=m(a.width),d=m(a.depth);
    this.box(fold,w,.06,d,0,-.015,d/2,wood,a.id);
    const ladder=new T.Group();fold.add(ladder);
    // A deliberately schematic ladder; not a clearance or load-bearing simulation.
    const length=dropHeight/Math.sin(1.1);this.box(ladder,.07,.07,length,-w*.31,.07,length/2,wood,a.id);
    this.box(ladder,.07,.07,length,w*.31,.07,length/2,wood,a.id);
    for(let i=1;i<9;i++)this.box(ladder,w*.62,.055,.06,0,.07,length*i/9,metal,a.id);
    ladder.visible=false;
    return {id:a.id,kind:'ladder',parts:[],state:'closed',fold,ladder,openable:true};
  }
  resetCamera(){
    if(this.rideStart)return;
    this.swimming=undefined;
    if(!this.building)return;const b={...outerBoundsOf(this.building)};
    if(this.whole&&this.building.terrain){
      for(const p of [...this.building.terrain.boundary,...(this.building.terrain.publicSpace?.boundary??[])]){
        const right=Math.max(b.x+b.width,p.x),bottom=Math.max(b.y+b.height,p.y);
        b.x=Math.min(b.x,p.x);b.y=Math.min(b.y,p.y);b.width=right-b.x;b.height=bottom-b.y;
      }
    }
    const x=m(b.x+b.width/2),z=m(b.y+b.height/2),size=m(Math.max(b.width,b.height));
    this.orbit.maxDistance=this.whole?Math.max(60,size*3):60;
    this.camera.far=Math.max(150,this.orbit.maxDistance*2);this.camera.updateProjectionMatrix();
    if(this.mode==='walk'){
      if(this.walkProject){this.walkLevel='ground';this.walkElevation=0;this.travel=null;this.stateMessage('level:ground');}
      const door=this.building.openings.find(o=>o.kind==='door'&&wallsOf(this.building!).some(w=>w.id===o.wallId&&w.roomIds.length===1));
      const wall=door&&wallsOf(this.building).find(w=>w.id===door.wallId);
      if(door&&wall){const start=entranceStart(this.building,wall,door,this.walkProject?this.grade:undefined);
        this.walkElevation=start.point.z;this.eyeNow=this.eye();
        this.walker.set(m(start.point.x),m(this.walkElevation)+this.eyeNow,m(start.point.y));
        this.yaw=start.yaw;this.pitch=-.02;
      }else{this.eyeNow=this.eye();this.walker.set(x,this.eyeNow,z+size/2+2);this.yaw=0;this.pitch=0;}
      if(this.walkProject){
        const p={x:this.walker.x*1000,y:this.walker.z*1000};
        const indoor=this.indoor.find(q=>(q.pool.levelId==='ground'||q.below==='ground'&&q.clearance<this.walkHeight)&&circleHits(p,220,poolBarrier(q.pool)));
        if(indoor){
          const q={x:indoor.pool.x,y:indoor.pool.y+indoor.pool.length/2+420};
          const safe=recoverPoint(q,220,this.barriers('ground'),v=>this.floorAllows(v));
          if(safe)this.walker.set(m(safe.x),this.eyeNow,m(safe.y));
        }
        const pool=this.walkProject.terrain?.pools?.find(s=>circleHits(p,220,poolBarrier(s)));
        if(pool){
          const dry=poolTransfer(pool,swimPoint(pool,p),true,this.grade??(()=>undefined),this.barriers('ground'));
          if(dry)this.walker.set(m(dry.x),this.eyeNow+m(dry.z),m(dry.y));
          else {
            const edge={x:pool.x,y:pool.y+pool.length/2+420};
            const safe=recoverPoint(edge,220,this.barriers('ground'),q=>this.grade?.(q)!==undefined);
            if(safe)this.walker.set(m(safe.x),this.eyeNow+m(this.grade?.(safe)??pool.rim),m(safe.y));
          }
        }
      }
      this.applyLook();
    }else{
      this.orbit.target.set(x,this.whole?1.5:.7,z);this.camera.position.set(x+size*(this.whole?.63:.8),size*(this.whole?.62:.80),z+size*(this.whole?.67:.85));this.orbit.update();
    }
  }
  setMode(mode:Mode){this.mode=this.isAttic||this.whole?'orbit':mode;this.orbit.enabled=this.mode==='orbit';if(this.ceiling)this.ceiling.visible=this.mode==='walk';this.keyset.clear();this.resetCamera();}
  private applyLook(){this.updateWalkCamera();}
  private hit(x?:number,y?:number){
    if(!this.model||this.whole||this.travel)return undefined;
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.camera.updateMatrixWorld();
    if(this.mode==='walk'&&this.perspective==='third'&&x===undefined&&y===undefined){
      this.ray.set(this.walker,new T.Vector3(0,0,-1).applyEuler(this.euler));
    }else this.ray.setFromCamera(new T.Vector2(x===undefined?0:((x-rect.left)/rect.width)*2-1,y===undefined?0:1-((y-rect.top)/rect.height)*2),this.camera);
    const hits=this.ray.intersectObject(this.model,true);
    for(const hit of hits){
      if(this.mode==='walk'&&hit.point.distanceTo(this.walker)>3.5)continue;
      let object:T.Object3D|null=hit.object,visible=true;
      while(object){if(!object.visible){visible=false;break;}object=object.parent;}
      if(!visible)continue;
      if(hit.object.userData.openingTarget&&this.mode!=='walk'&&!this.units.get(hit.object.userData.unit)?.motion)continue;
      const id=hit.object.userData.unit as string|undefined;
      if(id){const unit=this.units.get(id);if(unit){if(this.mode==='walk'&&!canReachOpening(hit.point.distanceTo(this.walker),unit.kind))return;return {unit,passive:hit.object.userData.passive===true};}}
      // A wall in front of a leaf is not clickable through.
      if(hit.object instanceof T.Mesh&&!(hit.object.material instanceof T.Material&&hit.object.material.transparent))break;
    }
  }
  setOpeningState(id:string,state:'closed'|'open'|'tilted',passiveOpen=false){
    const unit=this.units.get(id);
    if(!unit||unit.kind==='ladder'||!unit.openable||state==='tilted'&&!unit.canTilt||
       state==='open'&&unit.tiltOnly||passiveOpen&&!unit.passiveOpenable)return false;
    unit.state=state;
    unit.passiveOpen=passiveOpen;
    return true;
  }
  toggle(tilt=false,x?:number,y?:number){
    const hit=this.hit(x,y);if(!hit?.unit.openable){this.stateMessage('no-target');return;}
    const {unit,passive}=hit;
    if(unit.passiveOpenable&&(passive||(unit.kind==='door'&&tilt))){unit.passiveOpen=!unit.passiveOpen;this.stateMessage(unit.passiveOpen?'opened':'closed');return;}
    unit.state=unit.tiltOnly||tilt&&unit.canTilt?(unit.state==='tilted'?'closed':'tilted'):(unit.state==='closed'?'open':'closed');
    this.stateMessage(unit.state==='closed'?'closed':unit.state==='tilted'?'tilted':'opened');
  }
  private down=(e:PointerEvent)=>{
    this.renderer.domElement.focus();if(e.button!==0)return;
    this.drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,id:e.pointerId};
    if(this.mode==='walk')this.renderer.domElement.setPointerCapture(e.pointerId);
  };
  private move=(e:PointerEvent)=>{
    if(this.mode!=='walk'||!this.drag||this.drag.id!==e.pointerId)return;
    this.yaw-= (e.clientX-this.drag.x)*.004;this.pitch=T.MathUtils.clamp(this.pitch-(e.clientY-this.drag.y)*.004,-1.45,1.45);
    this.drag.x=e.clientX;this.drag.y=e.clientY;this.applyLook();
  };
  private up=(e:PointerEvent)=>{
    if(this.drag&&this.drag.id===e.pointerId&&Math.hypot(e.clientX-this.drag.startX,e.clientY-this.drag.startY)<5)this.toggle(e.shiftKey,e.clientX,e.clientY);
    this.drag=null;
  };
  private cancel=()=>{this.drag=null;};private blur=()=>{this.keyset.clear();this.drag=null;};
  private keyDown=(e:KeyboardEvent)=>{
    if(this.mode!=='walk'||this.rideStart)return;
    const key=e.key.toLowerCase();
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','t','f','r','p','shift'].includes(key)){
      e.preventDefault();this.keyset.add(key);if(e.shiftKey)this.keyset.add('shift');
      if(!e.repeat&&key==='r'&&!this.travel)this.useLift(true);
      if(!e.repeat&&key==='e'&&!this.travel&&!this.usePool()&&!this.useLift(false))this.toggle();
      if(!e.repeat&&key==='p')this.useAccess(true);
      if(!e.repeat&&key==='f')this.useAccess();
      if(!e.repeat&&key==='t')this.toggle(true);
    }
  };
  private keyUp=(e:KeyboardEvent)=>{this.keyset.delete(e.key.toLowerCase());};
  private animateOpenings(lerp:number){
    for(const u of this.units.values()){
      u.motion?.(u.state==='open',lerp);
      for(const leaf of u.parts){
        const leafOpened=leaf.passive?u.passiveOpen:u.state==='open';
        const angle=leafOpened?leaf.open:leaf.closed;
        leaf.pivot.rotation.y+=normalAngle(angle-leaf.pivot.rotation.y)*lerp;
        if(leaf.tilt)leaf.tilt.rotation.x+=((u.state==='tilted'?-.22*leaf.tiltSign:0)-leaf.tilt.rotation.x)*lerp;
      }
      if(u.fold){u.fold.rotation.x+=((u.state==='open'?1.1:0)-u.fold.rotation.x)*lerp;if(u.ladder)u.ladder.visible=u.state==='open'||u.fold.rotation.x>.08;}
    }
  }
  private pose():Pose{
    // During travel resume at the last stationary endpoint, never mid-air.
    return this.rideStart??this.travel?.start??{...(this.swimming?{pool:this.swimming.id}:{}),x:this.walker.x*1000,y:this.walker.z*1000,z:this.walkElevation,
      level:this.walkLevel,yaw:normalAngle(this.yaw),pitch:this.pitch};
  }
  snapshot():Scene{
    const openings:Scene['openings']=[];
    for(const u of this.units.values())if(u.state!=='closed'||u.passiveOpen)
      openings.push({id:u.id,kind:u.kind,state:u.state,passive:!!u.passiveOpen});
    return this.mode==='walk'?{openings,pose:this.pose()}:
      {openings,camera:this.camera.position.toArray(),target:this.orbit.target.toArray()};
  }
  restore(scene:Scene){
    for(const item of scene.openings){
      const u=this.units.get(item.id);
      if(!u||u.kind!==item.kind)continue;
      if(u.kind==='ladder'){u.state=item.state==='open'?'open':'closed';continue;}
      this.setOpeningState(u.id,item.state,item.passive&&!!u.passiveOpenable);
    }
    // Collision tests need the final leaf transforms before the first frame.
    this.animateOpenings(1);
    if(this.mode==='walk'&&scene.pose)this.resumeWalk(scene.pose);
    else if(this.mode==='orbit'&&scene.camera&&scene.target){
      this.camera.position.fromArray(scene.camera);this.orbit.target.fromArray(scene.target);this.orbit.update();
    }
  }
  private resumeWalk(pose:Pose){
    const project=this.walkProject;if(!project)return;
    const attempt=(p:Pose)=>{
      const level=allLevels(project).find(l=>l.id===p.level);
      if(p.level!=='ground'&&!level)return false;
      this.walkLevel=p.level;
      const pool=this.indoor.find(q=>q.pool.levelId===p.level&&q.pool.id===p.pool)?.pool??
        (p.level==='ground'?project.terrain?.pools?.find(s=>s.id===p.pool):undefined);
      if(pool&&distance(p,swimPoint(pool,p))<1){
        this.swimming=pool;this.walkElevation=waterLevel(pool);this.eyeNow=.18;
        this.walker.set(m(p.x),m(this.walkElevation)+this.eyeNow,m(p.y));
        this.yaw=p.yaw;this.pitch=p.pitch;this.applyLook();return true;
      }
      for(const car of this.cars){
        const {s,sign,stops}=car.plan,stop=stops.find(l=>l.id===p.level);
        const y=(p.y-s.y)*sign;
        if(stop&&Math.abs(p.x-s.x)<s.cabinWidth/2&&y<=s.depth/2&&y>=s.depth/2-s.wall-s.cabinDepth){
          car.state.z=car.state.target=stop.elevation;car.state.open=1;car.update(0);
        }
      }
      const elevation=(q:Point)=>this.deckAt(q)?.z??level?.elevation??this.grade?.(q)??0;
      this.walkElevation=elevation(p);
      const q=recoverPoint(p,this.walkHeight===1700?220:140,this.barriers(p.level),v=>this.floorAllows(v));
      if(!q)return false;
      this.walkElevation=elevation(q);this.eyeNow=this.eye();
      this.walker.set(m(q.x),m(this.walkElevation)+this.eyeNow,m(q.y));
      this.yaw=p.yaw;this.pitch=p.pitch;this.applyLook();
      if(q!==p||Math.abs(this.walkElevation-p.z)>1)this.stateMessage('relocated');
      else this.stateMessage('level:'+p.level);
      return true;
    };
    if(attempt(pose))return;
    this.resetCamera();
    if(!attempt(this.pose())){
      const b=outerBoundsOf(this.building!);
      attempt({level:'ground',x:b.x+b.width/2,y:b.y+b.height+2000,z:0,pitch:0,yaw:0});
    }
    this.stateMessage('relocated');
  }
  private tick=(now:number)=>{
    if(this.disposed)return;
    const dt=Math.min(.05,Math.max(0,(now-(this.last||now))/1000));this.last=now;
    const lerp=1-Math.exp(-dt*12),before=this.walker.clone();
    this.animateOpenings(lerp);
    const riding=this.cars.find(c=>c.state.riding);
    for(const car of this.cars)car.update(dt);
    if(riding&&this.rideStart){
      this.walkElevation=riding.state.z;
      this.walker.y=m(this.walkElevation)+this.eyeNow;
      if(!riding.state.riding){
        this.walkLevel=riding.plan.stops.find(l=>l.elevation===riding.state.z)!.id;
        this.yaw=riding.plan.sign===1?Math.PI:0;this.pitch=0;
        this.rideStart=undefined;this.stateMessage('level:'+this.walkLevel);
      }
    }else if(this.mode==='orbit'){this.avatar.visible=false;this.orbit.update();}
    else if(this.travel){
      const travel=this.travel;travel.progress=Math.min(1,travel.progress+dt/travel.duration);
      const p=walkPointAlong(travel.path,travel.progress);
      if(travel.follow){
        const ahead=walkPointAlong(travel.path,Math.min(1,travel.progress+.035));
        if(distance(p,ahead)>1)this.yaw+=normalAngle(Math.atan2(p.x-ahead.x,p.y-ahead.y)-this.yaw)*Math.min(1,dt*11);
      }
      this.eyeNow=travel.fromEye+(travel.toEye-travel.fromEye)*travel.progress;this.walker.set(m(p.x),m(p.z)+this.eyeNow,m(p.y));
      if(travel.platform){
        const {id,platform}=travel.platform.spec,cart=this.model?.getObjectByName('platform:'+id);
        if(cart&&platform){
          const side=platform.side==='left'?-1:1;
          const tangent=walkPointAlong(travel.path,Math.min(1,travel.progress+.01));
          if(distance(p,tangent)>1)cart.rotation.y=-Math.atan2(tangent.y-p.y,tangent.x-p.x);
          cart.rotation.x=travel.progress===1?side*Math.PI/2:0;
          cart.position.set(p.x+Math.sin(cart.rotation.y)*side*platform.width/2,p.z+65,p.y+Math.cos(cart.rotation.y)*side*platform.width/2);
          this.walker.y+=.065;
        }
      }
      if(travel.progress===1){this.travel=null;this.placeWalk(p,travel.to,travel.yaw);}
    }else{
      const input=walkControls(this.keyset,this.yaw,this.pitch,dt),f=input.forward,s=input.strafe;
      if(input.yaw!==this.yaw||input.pitch!==this.pitch){this.yaw=input.yaw;this.pitch=input.pitch;this.applyLook();}
      if(f||s){
        const v=new T.Vector3(-Math.sin(this.yaw)*f+Math.cos(this.yaw)*s,0,-Math.cos(this.yaw)*f-Math.sin(this.yaw)*s).normalize().multiplyScalar(dt*walkSpeed(this.keyset));
        if(this.swimming){
          const q=swimPoint(this.swimming,{x:this.walker.x*1000+v.x*.45,y:this.walker.z*1000+v.z*.45});
          this.walker.x=m(q.x);this.walker.z=m(q.y);
        }else{
        const barriers=this.barriers(this.walkLevel);
        const next=walkStep({x:this.walker.x*1000,y:this.walker.z*1000},{x:v.x,y:v.z},this.walkHeight===1700?220:140,barriers);
        if(this.floorAllows(next)){this.eyeNow=this.eye();this.walker.set(m(next.x),m(this.walkElevation)+this.eyeNow,m(next.y));}
        }
      }
    }
    if(this.mode==='walk'){
      if(this.swimming){
        this.eyeNow=.18+.025*Math.sin(now*.003);
        this.walker.y=m(this.walkElevation)+this.eyeNow;
      }else if(this.walkProject&&!this.travel&&!this.rideStart){
        const p={x:this.walker.x*1000,y:this.walker.z*1000};
        const z=this.deckAt(p)?.z??(this.walkLevel==='ground'?this.grade?.(p):allLevels(this.walkProject).find(l=>l.id===this.walkLevel)?.elevation);
        this.walkElevation=z??0;
        this.walker.y=m(this.walkElevation)+this.eyeNow;
      }
      const delta=this.walker.clone().sub(before),distance=Math.min(.20,delta.length()),gait=walkGait(this.gaitPhase,this.gaitBlend,distance,dt,this.walkHeight);
      this.gaitPhase=gait.phase;this.gaitBlend=gait.blend;
      for(let i=0;i<2;i++){const sign=i===0?1:-1;this.avatarLegs[i].rotation.x=sign*gait.leg;this.avatarArms[i].rotation.x=sign*gait.arm;}
      const heading=Math.hypot(delta.x,delta.z)>.001?Math.atan2(-delta.x,-delta.z):this.yaw;
      this.avatar.rotation.y+=normalAngle(heading-this.avatar.rotation.y)*lerp;
      this.updateWalkCamera();
      this.avatar.rotation.order='YXZ';
      this.avatar.rotation.x=this.swimming?-.92:0;
      for(const [i,arm] of this.avatarArms.entries()){
        arm.rotation.z=this.swimming?(i?1:-1)*1.1:0;
        if(this.swimming)arm.rotation.x=1.5+Math.sin(now*.004+i*Math.PI)*(.25+this.gaitBlend);
      }
      if(this.swimming){
        const scale=this.walkHeight/1700;
        this.avatar.position.y-=.8*scale;
        this.avatar.position.x+=Math.sin(this.avatar.rotation.y)*1.15*scale;
        this.avatar.position.z+=Math.cos(this.avatar.rotation.y)*1.15*scale;
      }
    }
    if(now-this.hintAt>=120){this.hintAt=now;this.refreshHints();}
    this.renderer.render(this.scene,this.camera);this.frame=requestAnimationFrame(this.tick);
  };
  dispose(){
    if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.observer.disconnect();this.orbit.dispose();
    const c=this.renderer.domElement;c.removeEventListener('pointerdown',this.down);c.removeEventListener('pointermove',this.move);c.removeEventListener('pointerup',this.up);
    c.removeEventListener('pointercancel',this.cancel);c.removeEventListener('keydown',this.keyDown);c.removeEventListener('keyup',this.keyUp);c.removeEventListener('blur',this.blur);
    this.disposeObject(this.scene);this.renderer.dispose();c.remove();
  }
}
