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
  const server=await createServer({configFile:false,plugins:[projectViewer(path)],server:{host:'127.0.0.1',port:0,cors:false,ws:false},clearScreen:false});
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
      {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'apply_commands',arguments:{expectedProject:writer.read().projectHandle,expectedRevision:0,commands:[{type:'updateRoom',id:'room-2',patch:{width:3600,name:'Viewer study'}}]}}}];
    const mcp=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{
      input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
    assert.equal(mcp.status,0,mcp.stderr);
    assert.equal(JSON.parse(mcp.stdout.trim().split('\n').at(-1)).result.isError,false);
    assert.equal(writer.read().revision,1);
    const changed=await get();
    assert.equal(changed.revision,1);assert.equal(changed.building.rooms[1].width,3600);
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
  const server=await createServer({configFile:false,plugins:[projectViewer(path)],server:{host:'127.0.0.1',port:0,cors:false,ws:false},clearScreen:false});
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
    const wrong=await run(other,'read');assert.equal(wrong.code,1);assert.match(wrong.stderr,/does not match/);
    const input={expectedProject:snapshot.projectHandle,expectedRevision:0,commands:[{type:'updateRoom',id:'room-2',patch:{name:'Chat study'}}]};
    const edited=await run(path,'apply',input);assert.equal(edited.code,0,edited.stderr);
    const result=JSON.parse(edited.stdout);assert.equal(result.viewerVerified,true);assert.equal(result.project.revision,1);
    assert.equal(result.project.building.rooms[1].name,'Chat study');
    const stale=await run(path,'apply',input);assert.equal(stale.code,1);assert.match(stale.stderr,/revision changed/);
    const undone=await run(path,'undo',{expectedProject:snapshot.projectHandle,expectedRevision:1});assert.equal(undone.code,0,undone.stderr);
    assert.equal(JSON.parse(undone.stdout).project.building.rooms[1].name,'');
  }finally{await server.close();rmSync(dir,{recursive:true,force:true});}
});
