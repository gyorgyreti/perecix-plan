import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createServer} from 'vite';
import {Registry} from '../server/project-registry.mjs';
import {projectViewer} from '../server/viewer-plugin.mjs';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {sampleBuilding} from '../src/model/building.ts';

function pair(t){
  const dir=mkdtempSync(join(tmpdir(),'plan-registry-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const index=join(dir,'registry.sqlite'),a=join(dir,'a.sqlite'),b=join(dir,'b.sqlite');
  createProject(a,sampleBuilding());createProject(b);
  const writer=new ProjectStore(a);
  const first=writer.apply(0,[{type:'updateRoom',id:'room-1',patch:{name:'First'}}]);
  writer.close();
  const registry=new Registry(index);
  const {active:id}=registry.register(a,'First');
  const second=registry.register(b,'Second');
  registry.close();
  return {dir,index,a,b,id,first,second};
}
test('registry preserves existing revisions and rejects stale or cross-project MCP writes',t=>{
  const {index,a,id,first,second}=pair(t);
  const registry=new Registry(index);
  t.after(()=>registry.close());
  const rpc=(name,args={},file)=>{
    const messages=[{id:1,method:'initialize'},{method:'notifications/initialized'},{id:2,method:'tools/call',params:{name,arguments:args}}];
    const env={...process.env,PERECIX_PLAN_REGISTRY:index};delete env.PERECIX_PLAN_PROJECT;
    const run=spawnSync(process.execPath,['--experimental-strip-types','server/mcp.mjs',...(file?[file]:[])],{env,encoding:'utf8',
      input:messages.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n'});
    assert.equal(run.status,0,run.stderr);
    const part=JSON.parse(run.stdout.trim().split('\n').at(-1)).result.content[0];
    return part.type==='image'?part:JSON.parse(part.text);
  };
  const catalog=rpc('list_projects');
  assert.equal(catalog.active,second.active);assert.equal(catalog.projects[0].revision,1);
  assert.ok(!JSON.stringify(catalog).includes('.sqlite'));
  const guard={generation:catalog.generation,expectedActive:catalog.active};
  assert.ok(rpc('create_project',{...guard,name:' first '}).code);
  assert.ok(rpc('select_project',{...guard,id,expectedProject:first.projectHandle,expectedRevision:0}).code);
  assert.equal(registry.list().generation,second.generation);
  const image={generation:catalog.generation,id,expectedProject:first.projectHandle,expectedRevision:1,view:'3d',levelId:'ground',azimuth:28,elevation:40};
  const png=rpc('project_image',image);
  assert.equal(png.mimeType,'image/png');
  assert.equal(Buffer.from(png.data,'base64').readUInt32BE(16),960);
  assert.notEqual(rpc('project_image',{...image,view:'2d'}).data,png.data);
  assert.ok(rpc('project_image',{...image,expectedRevision:0}).code);
  assert.ok(rpc('project_image',{...image,id:second.active}).code);
  assert.equal(registry.list().active,second.active);
  const b=rpc('get_project');
  assert.equal(b.revision,0);
  assert.equal(rpc('get_project',{},a).projectHandle,first.projectHandle);
  assert.equal(rpc('undo',{expectedProject:first.projectHandle,expectedRevision:1}).code,'project-mismatch');
  const current=registry.change({action:'select',id,generation:second.generation});
  assert.equal(rpc('get_history').length,2);
  assert.equal(rpc('undo',{expectedProject:first.projectHandle,expectedRevision:0}).code,'revision-conflict');
  assert.equal(rpc('undo',{expectedProject:first.projectHandle,expectedRevision:1}).revision,2);
  assert.throws(()=>registry.change({action:'select',id:second.active,generation:second.generation}));
  const renamed=registry.change({action:'rename',name:'Renamed',id,generation:current.generation});
  assert.equal(renamed.projects[0].name,'Renamed');
  const fresh=registry.change({action:'create',name:'New',generation:renamed.generation});
  assert.ok(!JSON.stringify(fresh).includes('.sqlite'));
  assert.equal(rpc('get_project').building.rooms.length,0);
  const selected=rpc('select_project',{generation:fresh.generation,expectedActive:fresh.active,id,expectedProject:first.projectHandle,expectedRevision:2});
  assert.equal(selected.active,id);
  const created=rpc('create_project',{generation:selected.generation,expectedActive:id,name:'Test house'});
  assert.equal(created.projects.length,4);assert.notEqual(created.active,id);
  assert.ok(rpc('create_project',{generation:selected.generation,expectedActive:id,name:'Stale'}).code);
});
test('guarded selection publishes new handle even at a lower revision, recovers from missing SQLite',async t=>{
  const {dir,index,a,id,second}=pair(t);
  const server=await createServer({configFile:false,cacheDir:join(dir,'vite'),plugins:[projectViewer(undefined,index)],
    optimizeDeps:{noDiscovery:true,include:[]},server:{host:'127.0.0.1',port:0,cors:false,ws:false}});
  try{
    await server.listen();
    const origin='http://127.0.0.1:'+server.httpServer.address().port;
    const headers={'X-Perecix-Viewer':'1','Content-Type':'application/json',origin};
    const select=(value,extra={})=>fetch(origin+'/__plan/projects',{method:'POST',headers:{...headers,...extra},body:JSON.stringify({id:value,action:'select',generation:second.generation})});
    assert.equal((await select('../a.sqlite')).status,400);
    assert.equal((await select(id,{origin:'https://example.org'})).status,403);
    const stream=await fetch(origin+'/__plan/events',{headers,signal:AbortSignal.timeout(9000)});
    const reader=stream.body.pipeThrough(new TextDecoderStream()).getReader();
    const next=async()=>JSON.parse((await reader.read()).value.slice(6));
    try{
      const before=await next();
      assert.equal((await select(id)).status,200);
      const after=await next();
      assert.notEqual(after.project.projectHandle,before.project.projectHandle);
      renameSync(a,a+'.offline');
      const offline=await next();
      assert.equal(offline.error,'project-unavailable');
      assert.equal(offline.reason,'missing');
      assert.ok(!JSON.stringify(offline).includes(dir));
      renameSync(a+'.offline',a);
      assert.equal((await next()).project.revision,1);
      const back=await fetch(origin+'/__plan/projects',{method:'POST',headers,body:JSON.stringify({id:second.active,action:'select',generation:second.generation+1})});
      assert.equal(back.status,200);
      const restored=await next();
      assert.equal(restored.project.projectHandle,before.project.projectHandle);
      assert.equal(restored.project.revision,0);
    }finally{await reader.cancel();}
  }finally{await server.close();}
});
