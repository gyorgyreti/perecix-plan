import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {sampleBuilding} from '../src/model/building.ts';
test('real stdio MCP subprocess discovers, edits, rejects stale revision and undoes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-mcp-')),path=join(dir,'test.sqlite');t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,sampleBuilding());
  const initial=new ProjectStore(path,{readOnly:true});const expectedProject=initial.read().projectHandle;initial.close();
  const rpc=(id,method,params={})=>({jsonrpc:'2.0',id,method,params});
  const cmd={type:'updateRoom',id:'room-2',patch:{name:'MCP study'}};
  const call=(id,name,args={})=>rpc(id,'tools/call',{name,arguments:args});
  const messages=[rpc(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}),
    {jsonrpc:'2.0',method:'notifications/initialized'},rpc(2,'tools/list'),call(3,'get_project'),
    call(4,'apply_commands',{expectedProject,expectedRevision:0,commands:[cmd]}),call(5,'apply_commands',{expectedProject,expectedRevision:0,commands:[cmd]}),
    call(6,'undo',{expectedProject,expectedRevision:1}),call(7,'get_history')];
  const result=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{
    input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  const responses=result.stdout.trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(responses.length,7);
  const get=id=>responses.find(x=>x.id===id).result;
  const data=id=>JSON.parse(get(id).content[0].text);
  assert.equal(get(1).protocolVersion,'2025-11-25');
  assert.equal(get(2).tools.length,4);assert.equal(data(3).revision,0);assert.equal(data(4).revision,1);
  assert.equal(data(4).building.rooms[1].name,'MCP study');assert.equal(get(5).isError,true);
  assert.equal(data(5).code,'revision-conflict');assert.equal(data(6).revision,2);assert.equal(data(7).length,3);
  const store=new ProjectStore(path,{readOnly:true});t.after(()=>store.close());
  assert.equal(store.read().building.rooms[1].name,'');
});
