import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,BoxGeometry} from 'three';
import {sample,commands,finish,stack,facing} from './material-sample.mjs';
import {chimneyView,applyCommand,encode,decode,sampleBuilding,wallsOf} from '../src/model/building.ts';
import {wallPieces} from '../src/model/scene-geometry.ts';
import {markings,facePoint} from '../src/model/materials/geometry.ts';
import {boxUV,Surfaces,taperArc} from '../src/model/materials/render.ts';
import {patterns} from '../src/model/materials/model.ts';
import {maps,uv} from '../src/model/materials/pattern.ts';

test('legacy and scoped round trip, unknown layer, independent clears',()=>{
  assert.deepEqual(decode(encode(sampleBuilding())),sampleBuilding());
  const b=sample();
  assert.deepEqual(decode(encode(b)),b);
  const next=applyCommand(b,{type:'addLevel',id:'up',kind:'storey',name:'Up',elevation:3000,room:{...b.rooms[0],id:'upper'}});
  const upper=applyCommand(next,{...commands[6],roomId:'upper',levelId:'up',finish:finish('parquet')});
  assert.equal(decode(encode(upper)).levels[0].floor.materials[0].finish.pattern,'parquet');
  const cleared=applyCommand(b,{...commands[2],patches:[]});
  assert.equal(cleared.materials.length,b.materials.length-1);
  assert.equal(cleared.materials.at(-1).layers[1].thickness,null);
});
test('reject invalid surfaces and inconsistent sums on edit and import',()=>{
  const b=sample(),face=commands[3],patch=face.patches[1],layer=commands.at(-1).layers[0];
  for(const cmd of [{...face,side:'outside'},{...face,levelId:'none'},
    ...[{start:3900},{end:4100},{bottom:-1},{top:2701},{finish:finish('url')},{finish:finish('tile','red')},{extra:1}]
      .map(change=>({...face,patches:[{...patch,...change}]})),
    {...commands.at(-1),layers:[layer]},{...commands.at(-1),layers:[layer,layer]}]){
    assert.throws(()=>applyCommand(b,cmd));
  }
  const exact=applyCommand(b,{...commands.at(-1),layers:[{...layer,status:'known',thickness:200}]});
  assert.throws(()=>applyCommand(exact,{type:'wallDimensions',height:2700,thickness:210}));
  exact.materials[0].privateField=true;
  assert.throws(()=>decode(JSON.stringify(exact)));
});
test('actual Three meshes exclude doors and windows, scale continuously on the outside radius',()=>{
  const b=sample(),surfaces=new Surfaces();
  for(const id of ['room-1:north','room-1:south','room-1:east','bay:arc']){
    const w=wallsOf(b).find(w=>w.id===id),pieces=wallPieces(b,w),root=new Group();
    surfaces.wall(root,b,w,pieces);
    assert.equal(root.children.length,markings(b,w).length);
    if(w.curve){
      const attr=root.children[0].geometry.attributes.uv;
      assert.ok(Math.abs(attr.getX(attr.count-1)-w.length*(1+100/w.curve.radius)/1000)<1e-6);
      for(let i=4;i<attr.count;i+=4)assert.equal(attr.getX(i),attr.getX(i-2));
      const box=new BoxGeometry(.1,2.7,.2);
      taperArc(box,pieces[0]);
      assert.ok(box.attributes.position.array.every(Number.isFinite));
      assert.ok(facePoint(b,w,'room:room-1',w.length).u<w.length);
    }else{
      const o=b.openings.find(o=>o.wallId===id);
      for(const mesh of root.children){
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i+=4){
          const d=j=>Math.round(1000*(w.a.x===w.b.x?pos.getZ(j):pos.getX(j)));
          assert.ok(d(i+2)<=o.offset||d(i)>=o.offset+o.width||Math.round(pos.getY(i+1)*1000)<=o.sill||Math.round(pos.getY(i)*1000)>=o.sill+o.height);
        }
      }
    }
  }
});
test('repeatable original patterns and physical board direction',()=>{
  for(const pattern of patterns)assert.deepEqual(maps(finish(pattern),32),maps(finish(pattern),32));
  const [u,v]=uv(finish('laminate','#aaaaaa',1200,180,90),0,1200);
  assert.ok(Math.abs(u-1)<1e-9&&Math.abs(v)<1e-9);
});

import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProject,ProjectStore} from '../server/project-store.mjs';
test('stdio materials batch rolls back, persists and undoes as one revision',t=>{
  const dir=mkdtempSync(join(tmpdir(),'materials-')),path=join(dir,'sample.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,sampleBuilding());
  const store=new ProjectStore(path,{readOnly:true}),initial=store.read().building,expectedProject=store.read().projectHandle;
  t.after(()=>store.close());
  const call=(id,name,args)=>({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}});
  const batch={expectedProject,expectedRevision:0,commands};
  const messages=[
    {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}},
    {jsonrpc:'2.0',method:'notifications/initialized'},
    {jsonrpc:'2.0',id:2,method:'tools/list',params:{}},
    call(3,'apply_commands',{...batch,commands:[...commands,{...commands[2],wallId:'missing'}]}),
    call(4,'apply_commands',batch),call(5,'get_project',{}),call(6,'undo',{expectedProject,expectedRevision:1})];
  const proc=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],
    {input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
  assert.equal(proc.status,0,proc.stderr);
  const responses=proc.stdout.trim().split('\n').map(line=>JSON.parse(line));
  const result=id=>responses.find(x=>x.id===id).result;
  for(const name of ['setWallFace','setFloorFinish','setWallLayers','setChimneyFinish'])assert.ok(JSON.stringify(result(2)).includes(name));
  assert.equal(result(3).isError,true);
  assert.equal(JSON.parse(result(4).content[0].text).revision,1);
  assert.deepEqual(JSON.parse(result(5).content[0].text).building,{...sample(),roofs:initial.roofs});
  assert.equal(store.read().revision,2);
  assert.deepEqual(store.read().building,initial);
});

test('chimney appearance is independent, persists on structural edits and clears explicitly',()=>{
  const b=sample(),stackView=chimneyView(b)[0];
  assert.equal(stackView.material,'concrete');
  assert.deepEqual(stackView.finish,facing.finish);
  const updated=applyCommand(b,{...stack,chimney:{...stack.chimney,material:'metal'}});
  assert.deepEqual(decode(encode(updated)).chimneys[0].finish,facing.finish);
  const cleared=applyCommand(updated,{...facing,finish:null});
  assert.equal(cleared.chimneys[0].finish,undefined);
  assert.equal(cleared.chimneys[0].material,'metal');
  assert.throws(()=>applyCommand(b,{...facing,id:'absent'}));
  for(const patch of [{scale:0},{relief:11},{grout:-1},{grout:32,height:32},{roughness:1.1},{roughness:null}]){
    assert.throws(()=>applyCommand(b,{...facing,finish:{...facing.finish,...patch}}));
  }
  const up=applyCommand(b,{type:'addLevel',id:'up',kind:'storey',name:'Up',elevation:3000,room:{...b.rooms[0],id:'upper'}});
  assert.equal(chimneyView(up,'up')[0].finishOffset,3000);
});
test('metric chimney UVs, linear normal map, physical joints and shared texture lifetime',()=>{
  const f=facing.finish,geo=new BoxGeometry(.5,1.5,.4);
  boxUV(geo,f,3000);
  const pos=geo.attributes.position,coords=geo.attributes.uv,normals=geo.attributes.normal;
  for(let i=0;i<pos.count;i++){
    if(normals.getY(i))continue;
    assert.equal(coords.getY(i),pos.getY(i)>0?30:20);
    assert.ok(coords.getX(i)>=-1e-6&&coords.getX(i)<=2.00001);
  }
  assert.deepEqual(uv({...f,scale:2},500,300),[1,1]);
  const surfaces=new Surfaces(),a=surfaces.material(f),b=surfaces.material({...f,relief:0});
  assert.equal(a.normalMap,b.normalMap);
  assert.equal(a.normalScale.x,1.4);
  assert.equal(b.normalScale.x,0);
  assert.equal(a.roughness,.85);
  assert.equal(a.normalMap.colorSpace,'');
  const texels=a.normalMap.image.data;
  assert.ok(new Set(texels.filter((_,i)=>i%4===0)).size>20);
  assert.ok(new Set(texels.filter((_,i)=>i%4===1)).size>20);
  assert.equal(texels.length,256*256*4);
  assert.notDeepEqual(maps(f,64).height,maps({...f,grout:0},64).height);
  for(const pattern of patterns.filter(x=>x!=='solid'))assert.ok(new Set(maps({...f,pattern},64).height).size>2);
  let disposed=0;
  a.normalMap.addEventListener('dispose',()=>disposed++);
  a.dispose();
  assert.equal(disposed,0);
  b.dispose();
  assert.equal(disposed,1);
});
