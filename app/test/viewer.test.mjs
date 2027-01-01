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
      {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'apply_commands',arguments:{expectedRevision:0,commands:[{type:'updateRoom',id:'room-2',patch:{width:3600,name:'Viewer study'}}]}}}];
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
