import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'vite';
import {spawnSync} from 'node:child_process';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {projectViewer} from '../server/viewer-plugin.mjs';
import {sampleBuilding} from '../src/model/building.ts';

test('local HTTP viewer sees the committed model and rejects external origin or writes',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-viewer-')),path=join(dir,'test.sqlite');
  createProject(path,sampleBuilding());
  const server=await createServer({configFile:false,cacheDir:join(dir,'vite-cache'),optimizeDeps:{noDiscovery:true,include:[]},plugins:[projectViewer(path)],server:{host:'127.0.0.1',port:0,cors:false,ws:false},clearScreen:false});
  const writer=new ProjectStore(path);
  try{
    await server.listen();
    const addr=server.httpServer.address();
    const url=`http://127.0.0.1:${addr.port}/__plan/project`;
    const headers={'X-Perecix-Viewer':'1'};
    const get=async()=>{const r=await fetch(url,{headers});assert.equal(r.status,200);return r.json();};
    assert.equal((await get()).revision,0);
    const messages=[
      {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'integration-test',version:'1'}}},
      {jsonrpc:'2.0',method:'notifications/initialized'},
      {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'apply_commands',arguments:{expectedProject:writer.read().projectHandle,expectedRevision:0,commands:[{type:'updateRoom',id:'room-2',patch:{width:3600,name:'Viewer study'}},{type:'upsertServiceSystem',system:{id:'fixture',name:'Synthetic electrical',kind:'power',routes:[{id:'wire',kind:'cable',placement:'wall',estimated:true,points:[{levelId:'ground',x:10,y:20,z:2300},{levelId:'ground',x:300,y:20,z:2300}]}],devices:[]}}]}}}];
    const mcp=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{
      input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
    assert.equal(mcp.status,0,mcp.stderr);
    assert.equal(JSON.parse(mcp.stdout.trim().split('\n').at(-1)).result.isError,false);
    assert.equal(writer.read().revision,1);
    const changed=await get();
    assert.equal(changed.revision,1);assert.equal(changed.building.rooms[1].width,3600);assert.equal(changed.building.services[0].routes[0].points[0].z,2300);
    assert.equal((await fetch(url,{headers:{...headers,Origin:'https://example.test'}})).status,403);
    assert.equal((await fetch(url,{method:'POST',headers})).status,403);
    assert.equal((await fetch(url)).status,403);
    assert.equal((await get()).revision,1);
  }finally{writer.close();await server.close();rmSync(dir,{recursive:true,force:true});}
});

test('chat MCP client verifies active project, edits and undoes, refuses a different file',async t=>{
  const {spawn}=await import('node:child_process');
  const dir=mkdtempSync(join(tmpdir(),'plan-chat-')),path=join(dir,'test.sqlite'),other=join(dir,'other.sqlite');
  createProject(path,sampleBuilding());createProject(other,sampleBuilding());
  const server=await createServer({configFile:false,cacheDir:join(dir,'vite-cache'),optimizeDeps:{noDiscovery:true,include:[]},plugins:[projectViewer(path)],server:{host:'127.0.0.1',port:0,cors:false,ws:false},clearScreen:false});
  const run=async(file,action,input)=>{
    const port=String(server.httpServer.address().port);
    return new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,['--experimental-strip-types',new URL('../server/dot-client.mjs',import.meta.url).pathname,file,action,port],{stdio:['pipe','pipe','pipe']});
      let stdout='',stderr='';child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d);
      child.on('error',reject);child.on('close',code=>resolve({code,stdout,stderr}));
      child.stdin.end(input?JSON.stringify(input):'');
    });
  };
  try{
    await server.listen();
    const read=await run(path,'read');assert.equal(read.code,0,read.stderr);
    const snapshot=JSON.parse(read.stdout);assert.equal(snapshot.revision,0);assert.equal(snapshot.walls.length,7);
    const catalog=await run(path,'openings');assert.equal(catalog.code,0,catalog.stderr);
    const fixed=JSON.parse(catalog.stdout).templates.find(t=>t.operation?.columns===3);
    const wrong=await run(other,'read');assert.equal(wrong.code,1);assert.match(wrong.stderr,/does not match/);
    const input={expectedProject:snapshot.projectHandle,expectedRevision:0,commands:[{type:'updateRoom',id:'room-2',patch:{name:'Chat study'}},{type:'updateOpening',id:'window-1',patch:fixed}]};
    const edited=await run(path,'apply',input);assert.equal(edited.code,0,edited.stderr);
    const result=JSON.parse(edited.stdout);assert.equal(result.viewerVerified,true);assert.equal(result.project.revision,1);
    assert.equal(result.project.building.rooms[1].name,'Chat study');
    assert.deepEqual(result.project.building.openings.find(o=>o.id==='window-1').operation,fixed.operation);
    const stale=await run(path,'apply',input);assert.equal(stale.code,1);assert.match(stale.stderr,/revision changed/);
    const undone=await run(path,'undo',{expectedProject:snapshot.projectHandle,expectedRevision:1});assert.equal(undone.code,0,undone.stderr);
    assert.equal(JSON.parse(undone.stdout).project.building.rooms[1].name,'');
  }finally{await server.close();rmSync(dir,{recursive:true,force:true});}
});

test('live event stream pushes committed MCP changes, rejects foreign origins and reconnects',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-events-')),path=join(dir,'test.sqlite');
  createProject(path,sampleBuilding());
  const server=await createServer({configFile:false,cacheDir:join(dir,'vite-cache'),optimizeDeps:{noDiscovery:true,include:[]},plugins:[projectViewer(path)],server:{host:'127.0.0.1',port:0,cors:false,ws:false},clearScreen:false});
  const writer=new ProjectStore(path);
  const controllers=[];
  const headers={'X-Perecix-Viewer':'1'};
  const {createEventParser}=await import('../src/model/event-stream.ts');
  async function connect(){
    const controller=new AbortController();controllers.push(controller);
    const response=await fetch(url,{headers,signal:controller.signal});
    assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^text\/event-stream/);
    const reader=response.body.getReader(),decoder=new TextDecoder(),events=[];
    const parse=createEventParser(x=>events.push(x));
    return {controller,next:async()=>{
      while(!events.length){
        const {done,value}=await reader.read();assert.equal(done,false);parse(decoder.decode(value,{stream:true}));
      }
      return events.shift();
    }};
  }
  let url;
  try{
    await server.listen();url=`http://127.0.0.1:${server.httpServer.address().port}/__plan/events`;
    assert.equal((await fetch(url,{headers:{...headers,Origin:'https://example.test'}})).status,403);
    assert.equal((await fetch(url)).status,403);
    const stream=await connect(),initial=(await stream.next()).project;
    assert.equal(initial.revision,0);
    const since=performance.now();
    const messages=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'stream-test',version:'1'}}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'apply_commands',arguments:{expectedProject:initial.projectHandle,expectedRevision:0,commands:[{type:'updateRoom',id:'room-2',patch:{width:3600,name:'Live study'}}]}}}];
    const mcp=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{
      input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
    assert.equal(mcp.status,0,mcp.stderr);
    const timer=setTimeout(()=>stream.controller.abort(),2500);
    let next;
    try{next=(await stream.next()).project;}finally{clearTimeout(timer);}
    assert.equal(next.revision,1);assert.equal(next.building.rooms[1].name,'Live study');
    t.diagnostic('MCP request to pushed event: '+Math.round(performance.now()-since)+' ms');
    stream.controller.abort();
    const restored=await connect();
    assert.equal((await restored.next()).project.revision,1);
    restored.controller.abort();
  }finally{controllers.forEach(c=>c.abort());writer.close();await server.close();rmSync(dir,{recursive:true,force:true});}
});
