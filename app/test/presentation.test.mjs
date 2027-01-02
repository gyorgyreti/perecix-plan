import {test} from 'node:test';
import assert from 'node:assert/strict';
import {navigation,carryWalk,sessionKey,readSession,saveSession,validPresentation,recoverPoint} from '../src/model/presentation.ts';
import {circleHits} from '../src/model/scene-geometry.ts';

const handle='a'.repeat(64),other='b'.repeat(64);
const scene={pose:{level:'upper',x:200,y:1200,z:2800,yaw:1.04,pitch:-.2},
  openings:[{kind:'door',id:'ground:door',state:'open',passive:true},{kind:'window',id:'upper:light',state:'tilted',passive:false}]};
const state={mode:'walk',perspective:'third',height:1000,quality:'fast',objects:true,roof:false,terrain:true,
  fullscreen:true,azimuth:195,altitude:12,strength:1.6,start:'entry',scene};

test('tab navigation and walk scene are isolated by verified handle and level, never the placeholder',t=>{
  const data=new Map();let writes=0;
  globalThis.sessionStorage={getItem:k=>data.get(k),setItem(k,v){data.set(k,v);writes++;}};
  t.after(()=>delete globalThis.sessionStorage);
  const key=sessionKey(handle,'ground'),nav={view:'real3d',level:'ground'};
  saveSession(sessionKey(null),nav);saveSession(sessionKey('sample','ground'),state);
  assert.equal(writes,0);
  saveSession(sessionKey(handle),nav);saveSession(key,state);saveSession(key,state);
  assert.equal(writes,2);
  assert.deepEqual(navigation(handle),nav);assert.equal(navigation(other),null);
  const get=(id,level)=>readSession(sessionKey(id,level),validPresentation);
  assert.deepEqual(get(handle,'ground'),state);
  assert.equal(get(other,'ground'),null);assert.equal(get(handle,'upper'),null);
  saveSession(sessionKey(handle,'upper'),{...state,quality:'visual'});
  carryWalk(handle,'upper');
  assert.equal(get(handle,'ground').quality,'visual');assert.equal(get(other,'ground'),null);
  data.set(key,'{');assert.equal(get(handle,'ground'),null);
  data.set(key,'null');assert.equal(get(handle,'ground'),null);
  globalThis.sessionStorage={getItem(){throw Error('disabled');}};
  assert.doesNotThrow(()=>saveSession(key,state));assert.equal(get(handle,'ground'),null);
});
test('reject invalid camera or interaction records and retain bounded whole building orbit',()=>{
  assert.ok(validPresentation(state));
  for(const patch of [{height:2000},{mode:'other'},{quality:'ultra'},{strength:Infinity},{azimuth:-20},{fullscreen:'true'},
    {scene:{...scene,openings:[{id:'door',kind:'door',state:'broken',passive:false}]}},
    ...[{x:NaN},{y:null},{level:''},{z:-Infinity},{pitch:1.7},{yaw:8}].map(p=>({scene:{...scene,pose:{...scene.pose,...p}}}))])
    assert.equal(validPresentation({...state,...patch}),false);
  const whole={...state,mode:'whole',fullscreen:false,scene:{openings:[],camera:[0,1,2],target:[1,0,3]}};
  assert.ok(validPresentation(whole));
  assert.equal(validPresentation({...whole,scene:{...whole.scene,target:[1,2]}}),false);
});
test('resume preserves safe positions, moves off a new obstacle and detects a missing landing',()=>{
  const desk={minX:1400,minY:2800,maxX:2300,maxY:3400},outside={x:1750,y:2600};
  assert.equal(recoverPoint(outside,140,[desk],()=>true),outside);
  const safe=recoverPoint({x:1750,y:2876},140,[desk],()=>true);
  assert.ok(safe&&!circleHits(safe,140,desk)&&Math.abs(safe.y-2876)<300);
  assert.equal(recoverPoint(outside,140,[],()=>false),null);
  assert.equal(recoverPoint({x:0,y:0},220,[{minX:-2000,minY:-2000,maxX:2000,maxY:2000}],()=>true),null);
});
