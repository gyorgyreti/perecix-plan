import { existsSync } from 'node:fs';
import { ProjectStore } from './project-store.mjs';

// Development bridge only. No mutation endpoint; an MCP client operates on the
// identical SQLite file through transactions. Return nothing from other origins.
export function projectViewer(path) {
  return {
    name:'perecix-local-project-viewer',
    configureServer(server){
      server.middlewares.use('/__plan/project',(req,res)=>{
        const localHost=/^127\.0\.0\.1:[0-9]+$/.test(req.headers.host??'');
        const origin=req.headers.origin;
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Content-Type','application/json; charset=utf-8');
        if(!localHost||req.method!=='GET'||req.headers['x-perecix-viewer']!=='1'||
          (origin&&origin!==`http://${req.headers.host}`)||
          req.headers['sec-fetch-site']==='cross-site'){
          res.statusCode=403;res.end('{"error":"forbidden"}');return;
        }
        if(!path||!existsSync(path)){res.statusCode=404;res.end('{"error":"no-project"}');return;}
        let store;
        try{
          store=new ProjectStore(path,{readOnly:true});
          res.end(JSON.stringify(store.read()));
        }catch{res.statusCode=503;res.end('{"error":"project-unavailable"}');}
        finally{store?.close();}
      });
    }
  };
}
