import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {openSync,closeSync,existsSync,lstatSync,realpathSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {ProjectStore,createProject} from './project-store.mjs';

function check(value){if(!value)throw Error('invalid-registry-request');}
function label(name){
  check(typeof name==='string'&&name.trim().length>0&&name.length<=100&&!/[\x00-\x1f]/.test(name));
  return name.trim();
}
// File paths are local CLI inputs only. The web and MCP clients never select a path.
export class Registry {
  #db;
  #dir;
  constructor(path){
    this.#dir=realpathSync(dirname(path));
    const fresh=!existsSync(path);
    if(fresh)closeSync(openSync(path,'wx',0o600));
    check(lstatSync(path).isFile());
    const db=new DatabaseSync(path);
    try{
      db.exec('PRAGMA busy_timeout=2000');
      if(fresh)db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE projects(id TEXT PRIMARY KEY,name TEXT NOT NULL,path TEXT UNIQUE NOT NULL,handle TEXT UNIQUE NOT NULL);
        CREATE TABLE selection(active TEXT,generation INTEGER NOT NULL);
        INSERT INTO selection VALUES(NULL,0);
        COMMIT;`);
      db.prepare('SELECT generation FROM selection').get();
      this.#db=db;
    }catch(error){db.close();throw error;}
  }
  close(){this.#db.close();}
  #locked(fn){
    this.#db.exec('BEGIN IMMEDIATE');
    try{const result=fn();this.#db.exec('COMMIT');return result;}
    catch(error){this.#db.exec('ROLLBACK');throw error;}
  }
  list(){
    return {...this.#db.prepare('SELECT active,generation FROM selection').get(),
      projects:this.#db.prepare('SELECT id,name FROM projects ORDER BY rowid').all()};
  }
  #add(path,name,id){
    const store=new ProjectStore(path,{readOnly:true});
    try{
      const handle=store.read().projectHandle;
      this.#db.prepare('INSERT INTO projects VALUES(?,?,?,?)').run(id,label(name),realpathSync(path),handle);
      this.#db.prepare('UPDATE selection SET active=?,generation=generation+1').run(id);
      return this.list();
    }finally{store.close();}
  }
  register(path,name){return this.#locked(()=>this.#add(path,name,randomUUID()));}
  // A read of an unselected project must never switch the viewer.
  snapshot({id,generation,expectedProject,expectedRevision}){
    return this.#locked(()=>{
      check(this.list().generation===generation);
      const entry=this.#db.prepare('SELECT * FROM projects WHERE id=?').get(id);
      return this.#use(entry,true,store=>{
        const current=store.read();
        check(current.projectHandle===expectedProject&&current.revision===expectedRevision);
        return current;
      });
    });
  }
  describe(){
    return this.#locked(()=>{
      const catalog=this.list();
      return {...catalog,projects:catalog.projects.map(({id,name})=>{
        const entry=this.#db.prepare('SELECT * FROM projects WHERE id=?').get(id);
        try{
          return this.#use(entry,true,store=>{
            const {projectHandle,revision}=store.read();
            return {id,name,projectHandle,revision};
          });
        }catch{return {id,name,unavailable:true};}
      })};
    });
  }
  change(request,guard){
    return this.#locked(()=>{
      const {action,id,name,generation}=request;
      check(generation===this.list().generation);
      if(guard){
        const {active,projects}=this.list();
        check(active===guard.expectedActive);
        if(action==='create'){
          const key=s=>label(s).normalize('NFC').toLowerCase();
          check(!projects.some(p=>key(p.name)===key(name)));
        }else{
          check(action==='select');
          const entry=this.#db.prepare('SELECT * FROM projects WHERE id=?').get(id);
          this.#use(entry,true,store=>{
            const snapshot=store.read();
            check(snapshot.projectHandle===guard.expectedProject&&snapshot.revision===guard.expectedRevision);
          });
        }
      }
      const fields=action==='create'?['name']:action==='rename'?['id','name']:['id'];
      check(Object.keys(request).every(k=>['action','generation',...fields].includes(k)));
      if(action==='create'){
        const key=randomUUID(),file=join(this.#dir,key+'.sqlite');
        label(name);createProject(file);return this.#add(file,name,key);
      }
      check(typeof id==='string');
      const entry=this.#db.prepare('SELECT * FROM projects WHERE id=?').get(id);
      check(entry);
      if(action==='rename')this.#db.prepare('UPDATE projects SET name=? WHERE id=?').run(label(name),id);
      else {
        check(action==='select');
        this.#use(entry,true,()=>{});
        this.#db.prepare('UPDATE selection SET active=?').run(id);
      }
      this.#db.exec('UPDATE selection SET generation=generation+1');
      return this.list();
    });
  }
  #use(entry,readOnly,fn){
    check(entry);
    const store=new ProjectStore(entry.path,{readOnly});
    try{check(store.read().projectHandle===entry.handle);return fn(store);}
    finally{store.close();}
  }
  // Serialize project switches with the entire checked edit, including commit.
  active(fn,readOnly=false){
    return this.#locked(()=>this.#use(this.#db.prepare('SELECT * FROM projects JOIN selection ON id=active').get(),readOnly,fn));
  }
}
