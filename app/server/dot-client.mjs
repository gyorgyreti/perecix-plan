// A small local MCP client for chat assistants; never writes the project database directly.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';

const [path,action,port='14642']=process.argv.slice(2);
if(!path||!['read','tools','openings','objects','apply','undo'].includes(action)||!/^\d{1,5}$/.test(port)||Number(port)>65535){
  console.error('Usage: dot-client.mjs PROJECT read|tools|openings|objects|apply|undo [PORT]');process.exit(2);
}
const endpoint=`http://127.0.0.1:${port}/__plan/project`;
const server=fileURLToPath(new URL('../mcp-mac.sh',import.meta.url));
const call=(id,name,args={})=>({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}});
function exchange(requests){
  const messages=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'perecix-plan-local-chat',version:'1'}}},{jsonrpc:'2.0',method:'notifications/initialized'},...requests];
  const output=spawnSync(server,path==='@active'?[]:[path],{input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:30000,maxBuffer:36*1024*1024});
  if(output.status!==0)throw new Error('MCP transport failed; read project before any retry.');
  const responses=output.stdout.trim().split('\n').map(line=>JSON.parse(line));
  if(responses.find(r=>r.id===1)?.result?.protocolVersion!=='2025-11-25')throw new Error('MCP negotiation failed');
  return id=>{
    const response=responses.find(r=>r.id===id);
    if(!response||response.error)throw new Error(response?.error?.message??'Missing MCP response');
    const result=response.result;
    if(result.isError)throw new Error(result.content?.[0]?.text??'MCP tool failed');
    return result.content?JSON.parse(result.content[0].text):result;
  };
}
async function viewer(){
  const response=await fetch(endpoint,{headers:{'X-Perecix-Viewer':'1'},cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('No active saved Plan project in the viewer.');
  const v=await response.json();
  if(!/^[a-f0-9]{64}$/.test(v.projectHandle??'')||!Number.isSafeInteger(v.revision))throw new Error('Viewer is not connected to a supported project.');
  return v;
}
function equal(a,b){return a.projectHandle===b.projectHandle&&a.revision===b.revision&&JSON.stringify(a.building)===JSON.stringify(b.building);}
try{
  const read=exchange([{jsonrpc:'2.0',id:2,method:'tools/list'},call(3,'get_project')]);
  const model=read(3),view=await viewer();
  if(!equal(model,view))throw new Error('The MCP project does not match the live viewer. No change made.');
  if(action==='read') console.log(JSON.stringify(model));
  else if(action==='objects')console.log(JSON.stringify(exchange([call(2,'get_object_catalog')])(2)));
  else if(action==='openings')console.log(JSON.stringify(exchange([call(2,'get_opening_catalog')])(2)));
  else if(action==='tools')console.log(JSON.stringify(read(2)));
  else {
    const input=JSON.parse(readFileSync(0,'utf8'));
    if(!input||typeof input!=='object'||Array.isArray(input)||input.expectedProject!==model.projectHandle||input.expectedRevision!==model.revision)throw new Error('Project or revision changed. Read the current project again; do not retry automatically.');
    const allowed=action==='apply'?['expectedProject','expectedRevision','commands']:['expectedProject','expectedRevision'];
    if(Object.keys(input).length!==allowed.length||allowed.some(k=>!Object.hasOwn(input,k)))throw new Error('Invalid request fields');
    const tool=action==='apply'?'apply_commands':'undo';
    const result=exchange([call(2,tool,input)])(2);
    // Never claim a visible update unless the same project and revision are verified.
    let verified=false;
    try{verified=equal(result,await viewer());}catch{}
    console.log(JSON.stringify({committed:true,viewerVerified:verified,project:result}));
    if(!verified)process.exitCode=3;
  }
}catch(error){console.error(error.message);process.exitCode=1;}
