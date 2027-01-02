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
    call(8,'validate_project',{expectedProject,expectedRevision:0,commands:[cmd]}),call(4,'apply_commands',{expectedProject,expectedRevision:0,commands:[cmd]}),call(5,'apply_commands',{expectedProject,expectedRevision:0,commands:[cmd]}),
    call(6,'undo',{expectedProject,expectedRevision:1}),call(7,'get_history')];
  const result=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{
    input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  const responses=result.stdout.trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(responses.length,8);
  const get=id=>responses.find(x=>x.id===id).result;
  const data=id=>JSON.parse(get(id).content[0].text);
  assert.equal(get(1).protocolVersion,'2025-11-25');
  assert.ok(get(2).tools.some(t=>t.name==='get_construction_catalog'));assert.equal(get(2).tools.length,11);assert.equal(data(8).preview,true);assert.equal(data(8).levels[0].id,'ground');assert.equal(data(3).revision,0);assert.equal(data(4).revision,1);
  assert.equal(data(4).building.rooms[1].name,'MCP study');assert.equal(get(5).isError,true);
  assert.equal(data(5).code,'revision-conflict');assert.equal(data(6).revision,2);assert.equal(data(7).length,3);
  const store=new ProjectStore(path,{readOnly:true});t.after(()=>store.close());
  assert.equal(store.read().building.rooms[1].name,'');
});
test('catalog placement, documents, linked references and undo are real revisioned MCP changes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-object-mcp-')),path=join(dir,'test.sqlite');t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,sampleBuilding());
  const initial=new ProjectStore(path,{readOnly:true}),expectedProject=initial.read().projectHandle;initial.close();
  const rpc=(id,method,params={})=>({jsonrpc:'2.0',id,method,params});
  const call=(id,name,args={})=>rpc(id,'tools/call',{name,arguments:args});
  const object={type:'sofa',rotation:90,position:{levelId:'ground',x:1000,y:1000,z:0},parameters:{layout:'L',side:'right'}};
  const document={id:'reference',title:'User-supplied reference',version:'1',manufacturer:'Example',model:'S1',variant:'L',kind:'datasheet',url:'https://example.com/doc',family:'sofa',scope:{layout:'L'}};
  const add={type:'addObject',id:'sofa-1',object:{...object,documents:[document]}};
  const replace={type:'replaceObject',id:'sofa-1',object:{...object,parameters:{layout:'straight'},documents:[document]}};
  const furnishings=['rug','plant','curtain','sauna','pool','fireplace'].map(type=>({
    type:'addObject',id:'fixture-'+type,object:{type,rotation:0,position:object.position}
  }));
  const msgs=[rpc(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}),{jsonrpc:'2.0',method:'notifications/initialized'},
    call(2,'get_object_catalog'),call(3,'apply_commands',{expectedProject,expectedRevision:0,commands:[add]}),
    call(4,'apply_commands',{expectedProject,expectedRevision:1,commands:[replace,{type:'addObject',id:'bad',object:{...object,position:{...object.position,levelId:'missing'}}}]}),
    call(5,'get_project'),call(6,'apply_commands',{expectedProject,expectedRevision:1,commands:[replace]}),call(7,'undo',{expectedProject,expectedRevision:2}),
    call(8,'apply_commands',{expectedProject,expectedRevision:3,commands:furnishings})];
  const result=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{input:msgs.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);const responses=result.stdout.trim().split('\n').map(line=>JSON.parse(line)),get=id=>responses.find(x=>x.id===id).result,data=id=>JSON.parse(get(id).content[0].text);
  assert.deepEqual(data(8).building.objects.slice(1).map(o=>o.type),furnishings.map(c=>c.object.type));
  assert.equal(data(2).objects.length,62);assert.equal(data(3).building.objects.length,1);assert.equal(data(3).building.objects[0].documents[0].title,document.title);
  assert.equal(get(4).isError,true);assert.equal(data(5).revision,1);assert.equal(data(5).building.objects[0].parameters.layout,'L');
  assert.equal(data(6).building.objects[0].parameters.layout,'straight');assert.equal(data(7).building.objects[0].parameters.layout,'L');
  const stored=new ProjectStore(path,{readOnly:true});t.after(()=>stored.close());
  assert.equal(stored.read().building.objects[0].position.levelId,'ground');
});

import {openingPreview,openingExamples} from '../src/model/opening-preview.ts';
test('stdio updates an existing shared passage using the solid wood template, previews and undoes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-slide-')),path=join(dir,'test.sqlite');t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const sample=openingExamples().at(-1),{building}=openingPreview(sample,100);
  const passage=building.openings[0];passage.kind='passage';delete passage.operation;
  createProject(path,building);
  const initial=new ProjectStore(path,{readOnly:true}),expectedProject=initial.read().projectHandle;initial.close();
  const commands=[{type:'updateOpening',id:passage.id,patch:{kind:'door',operation:sample.operation}}];
  const call=(id,name,args)=>({id,method:'tools/call',params:{name,arguments:{expectedProject,...args}}});
  const messages=[{id:1,method:'initialize'},{method:'notifications/initialized'},
    call(2,'validate_project',{commands,expectedRevision:0}),call(3,'apply_commands',{commands,expectedRevision:0}),
    call(4,'undo',{expectedRevision:1})];
  const result=spawnSync(process.execPath,['--experimental-strip-types','server/mcp.mjs',path],{
    input:messages.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n',encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const [preview,saved,undone]=result.stdout.trim().split('\n').slice(1).map(l=>JSON.parse(JSON.parse(l).result.content[0].text));
  assert.equal(preview.preview,true);assert.equal(saved.revision,1);
  assert.deepEqual(saved.building.openings[0],{...passage,kind:'door',operation:sample.operation});
  assert.deepEqual(undone.building.openings,[passage]);
});
test('large stdio frames, compact writes and revision-checked object pages',t=>{
  const dir=mkdtempSync(join(tmpdir(),'plan-large-')),path=join(dir,'test.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,sampleBuilding());
  const store=new ProjectStore(path,{readOnly:true});
  const expectedProject=store.read().projectHandle;
  store.close();
  const document={id:'ref',title:'Reference',version:'1',manufacturer:'Example',model:'S1',variant:'L',
    kind:'datasheet',url:'https://example.com/'+'a'.repeat(800),family:'sofa',scope:{layout:'L'}};
  const items=Array.from({length:2000},(_,i)=>({type:'addObject',id:'s'+i,object:{
    type:'sofa',rotation:0,position:{levelId:'ground',x:i,y:100,z:0},
    parameters:{layout:'L',side:'right'},documents:[document]}}));
  const group=items=>({type:'addObjectGroup',items});
  const commands=[0,500,1000,1500].map(i=>group(items.slice(i,i+500)));
  const rpc=(id,method,params={})=>({jsonrpc:'2.0',id,method,params});
  const call=(id,name,args)=>rpc(id,'tools/call',{name,arguments:args});
  const write=(id,expectedRevision,commands)=>call(id,'apply_commands',{expectedProject,expectedRevision,commands,summary:true});
  const page={expectedProject,expectedRevision:1,offset:1998,limit:10};
  const requests=[rpc(1,'initialize',{protocolVersion:'2025-11-25'}),rpc(undefined,'notifications/initialized'),
    write(2,0,[group(items.slice(0,501))]),write(3,0,commands),call(4,'get_project',{}),
    write(5,1,[{type:'removeObject',id:'s1'},items[0]]),
    write(6,1,[{...items[0],id:'overflow'}]),call(7,'get_project',{page}),
    call(8,'get_project',{page:{...page,expectedRevision:0}}),call(9,'get_project',{summary:true}),
    call(10,'undo',{expectedProject,expectedRevision:1,summary:true})];
  const result=spawnSync(process.execPath,['--experimental-strip-types',new URL('../server/mcp.mjs',import.meta.url).pathname,path],{
    input:'x'.repeat(4*1024*1024+1)+'\n'+requests.map(x=>JSON.stringify(x)).join('\n')+'\n',
    encoding:'utf8',timeout:30000,maxBuffer:12*1024*1024});
  assert.equal(result.status,0,result.stderr);
  const responses=result.stdout.trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(responses[0].error.code,-32600);
  const get=id=>responses.find(x=>x.id===id).result;
  const data=id=>JSON.parse(get(id).content[0].text);
  assert.equal(get(2).isError,true);
  assert.equal(data(3).objectCount,2000);
  assert.equal(data(3).building,undefined);
  assert.ok(Buffer.byteLength(get(4).content[0].text)>4_000_000);
  assert.equal(data(4).site.objects.length,2000);
  assert.equal(data(4).building.objects.length,2000);
  assert.equal(get(5).isError,true);
  assert.equal(get(6).isError,true);
  assert.deepEqual(data(7).objects.map(o=>o.id),['s1998','s1999']);
  assert.equal(data(8).code,'revision-conflict');
  assert.deepEqual(data(9),data(3));
  assert.equal(data(10).objectCount,0);
  assert.equal(data(10).revision,2);
});
