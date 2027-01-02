import {existsSync,watch} from 'node:fs';
import {basename,dirname} from 'node:path';
import {Registry} from './project-registry.mjs';
import {ProjectStore} from './project-store.mjs';

// Project contents remain read-only. Registry requests can change local selection. Filesystem notifications
// wake a read of committed SQLite state; periodic reconciliation covers missed
// filesystem events. The browser does not poll the database.
export function projectViewer(path,registryPath) {
  let registry;
  if(registryPath)path=registryPath;
  const clients=new Set();
  let watcher,debounce,reconcile,heartbeat;
  let previous=null;
  // Only expose a fixed diagnostic code. SQLite messages can contain private paths.
  function unavailable(error,catalog){
    const reason=error.code==='project-not-found'?'missing':[5,6].includes(error.errcode)?'busy':'read';
    return {error:'project-unavailable',reason,catalog};
  }
  function readSnapshot(){
    if(registry){
      let catalog;
      try{
        catalog=registry.list();
        if(!catalog.active)return {error:'no-project',catalog};
        return registry.active(store=>{
          const {site,...project}=store.read();
          return {project,catalog:registry.list()};
        },true);
      }catch(error){return unavailable(error,catalog);}
    }
    if(!path||!existsSync(path))return {error:'no-project'};
    let store;
    try{store=new ProjectStore(path,{readOnly:true});const {site,...project}=store.read();return {project};}
    catch(error){return unavailable(error);}
    finally{store?.close();}
  }
  function frame(value){return 'data: '+JSON.stringify(value)+'\n\n';}
  function send(client,message){
    if(client.destroyed||client.writableEnded){clients.delete(client);return;}
    // Slow or suspended viewers reconnect from SQLite rather than accumulating data.
    if(client.writableLength>33_554_432){disconnect(client);client.end();return;}
    client.write(message);
  }
  function stateKey(value){
    return (value.catalog?.generation??0)+':'+(value.project?`${value.project.projectHandle}:${value.project.revision}`:value.error+':'+value.reason);
  }
  function publish(){
    if(!clients.size)return;
    const value=readSnapshot(),key=stateKey(value);
    if(key===previous)return;
    previous=key;
    for(const client of clients)send(client,frame(value));
  }
  function schedule(){
    if(debounce)return;
    debounce=setTimeout(()=>{debounce=undefined;publish();},15);
  }
  function ensureWatcher(){
    if(watcher||!path||!existsSync(dirname(path)))return;
    try{
      const name=basename(path);
      watcher=watch(dirname(path),{persistent:false},(_event,file)=>{
        if(file===null||file===name||file.startsWith(name+'-'))schedule();
      });
      watcher.on('error',()=>{watcher?.close();watcher=undefined;});
    }catch{watcher=undefined;}
  }
  function start(){
    ensureWatcher();
    reconcile=setInterval(()=>{ensureWatcher();publish();},1000);
    heartbeat=setInterval(()=>{for(const client of clients)send(client,': heartbeat\n\n');},8000);
    reconcile.unref();heartbeat.unref();
  }
  function stop(){
    watcher?.close();watcher=undefined;clearTimeout(debounce);debounce=undefined;
    clearInterval(reconcile);clearInterval(heartbeat);previous=null;
  }
  function disconnect(client){
    clients.delete(client);if(!clients.size)stop();
  }
  function guard(req,res,write=false){
    const localHost=/^127\.0\.0\.1:[0-9]+$/.test(req.headers.host??'');
    const origin=req.headers.origin;
    res.setHeader('Cache-Control','no-store');
    if(!localHost||req.socket.remoteAddress!=='127.0.0.1'||req.method!==(write?'POST':'GET')||write&&(!origin||req.headers['content-type']!=='application/json')||req.headers['x-perecix-viewer']!=='1'||
      (origin&&origin!==`http://${req.headers.host}`)||req.headers['sec-fetch-site']==='cross-site'){
      res.statusCode=403;res.setHeader('Content-Type','application/json');res.end('{"error":"forbidden"}');return false;
    }
    return true;
  }
  return {
    name:'perecix-local-project-viewer',
    configureServer(server){
      if(registryPath){
        registry=new Registry(registryPath);
        server.middlewares.use('/__plan/projects',async(req,res)=>{
          const write=req.method!=='GET';
          if(!guard(req,res,write))return;
          res.setHeader('Content-Type','application/json');
          try{
            if(req.url!=='/')throw Error('invalid-path');
            if(!write){res.end(JSON.stringify(registry.list()));return;}
            let body='';
            req.setEncoding('utf8');
            for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error('too-large');}
            res.end(JSON.stringify(registry.change(JSON.parse(body))));
            publish();
          }catch{res.statusCode=400;res.end('{"error":"registry-request-failed"}');}
        });
      }
      server.middlewares.use('/__plan/project',(req,res)=>{
        if(!guard(req,res))return;
        res.setHeader('Content-Type','application/json; charset=utf-8');
        const value=readSnapshot();
        if(value.error){res.statusCode=value.error==='no-project'?404:503;res.end(JSON.stringify(value));}
        else res.end(JSON.stringify(value.project));
      });
      server.middlewares.use('/__plan/events',(req,res)=>{
        if(!guard(req,res))return;
        res.setHeader('Content-Type','text/event-stream; charset=utf-8');
        res.setHeader('Connection','keep-alive');
        res.setHeader('X-Accel-Buffering','no');
        res.flushHeaders();
        const first=clients.size===0;
        clients.add(res);
        res.on('close',()=>disconnect(res));
        res.on('error',()=>disconnect(res));
        if(first)start();
        // Send current committed state immediately on every new connection.
        const value=readSnapshot();
        if(first)previous=stateKey(value);
        send(res,frame(value));
        // Reconcile any commit between the initial read and watcher setup.
        schedule();
      });
      server.httpServer?.on('close',()=>{for(const client of clients)client.end();clients.clear();stop();});
    },
    closeBundle(){registry?.close();registry=undefined;for(const client of clients)client.end();clients.clear();stop();}
  };
}
