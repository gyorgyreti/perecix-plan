import { DatabaseSync } from 'node:sqlite';
import { existsSync, lstatSync, openSync, closeSync, unlinkSync, realpathSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { allLevels, emptyBuilding, wallsOf } from '../src/model/building.ts';
import {editableSite,execute,parseSiteCommand,readModel,writeModel,writeSite} from './site-commands.mjs';
import {toSite} from '../src/model/site.ts';

const SCHEMA=1;
const REVISION_MAX=Number.MAX_SAFE_INTEGER;
const MAX_BATCH=50;
export class ProjectError extends Error {
  constructor(code,message=code){super(message);this.code=code;}
}
const assert=(condition,code)=>{if(!condition) throw new ProjectError(code);};
function checkRevision(value) {assert(Number.isSafeInteger(value)&&value>=0&&value<REVISION_MAX,'invalid-revision');}

export function createProject(path, building=emptyBuilding()) {
  // Initialization is explicit; never replace an existing project.
  const content=writeModel(building);
  try {closeSync(openSync(path,'wx',0o600));}
  catch(error){if(error.code==='EEXIST') throw new ProjectError('project-exists');throw error;}
  const oldMask=process.umask(0o077);
  let db;
  try {
    db=new DatabaseSync(path);
    db.exec('BEGIN IMMEDIATE');
    db.exec(`
      CREATE TABLE project (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL,
        building TEXT NOT NULL, undo_revision INTEGER);
      CREATE TABLE revisions (revision INTEGER PRIMARY KEY, building TEXT NOT NULL,
        undo_revision INTEGER, operation TEXT NOT NULL, created_at TEXT NOT NULL);
      PRAGMA user_version=1;
    `);
    db.prepare('INSERT INTO project VALUES (1,0,?,NULL)').run(content);
    db.prepare('INSERT INTO revisions VALUES (0,?,NULL,?,?)').run(content,'create',new Date().toISOString());
    db.exec('COMMIT');
  } catch(error){db?.close();db=undefined;unlinkSync(path);throw error;}
  finally {db?.close();process.umask(oldMask);}
}

export class ProjectStore {
  #db;
  #handle;
  constructor(path,{readOnly=false}={}) {
    // A caller selects the one authorized project at launch; tools never receive paths.
    assert(existsSync(path) && lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(),'project-not-found');
    const resolved=realpathSync(path);
    const identity=statSync(resolved,{bigint:true});
    this.#handle=createHash('sha256').update(resolved+'\0'+identity.dev+'\0'+identity.ino).digest('hex');
    const db=new DatabaseSync(resolved,{readOnly});
    try {
      db.exec('PRAGMA busy_timeout=2000');
      assert(db.prepare('PRAGMA user_version').get().user_version===SCHEMA,'unsupported-project-schema');
      this.#db=db;
      this.read();
    } catch(error){db.close();throw error;}
  }
  close(){this.#db.close();}
  #row(){
    const row=this.#db.prepare('SELECT revision,building,undo_revision FROM project WHERE id=1').get();
    assert(row,'project-invalid');checkRevision(row.revision);return row;
  }
  #snapshot(row){
    const building=readModel(row.building);
    return {schema:SCHEMA,projectHandle:this.#handle,revision:row.revision,modelSchema:JSON.parse(row.building).schema,site:toSite(building),building,walls:wallsOf(building),
      ...(allLevels(building).length?{levelWalls:allLevels(building).map(l=>({levelId:l.id,walls:wallsOf(l.floor)}))}:{}),
      canUndo:row.undo_revision!==null,
      engineering:{status:'not-verified',jurisdiction:null,ruleSet:null}};
  }
  read(){return this.#snapshot(this.#row());}
  history(){
    return this.#db.prepare('SELECT revision,operation,created_at FROM revisions ORDER BY revision DESC LIMIT 50').all();
  }
  #transaction(expectedRevision,fn) {
    checkRevision(expectedRevision);
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const row=this.#row();
      if(row.revision!==expectedRevision) throw new ProjectError('revision-conflict',`Expected ${expectedRevision}, current ${row.revision}. Read the project and retry.`);
      const result=fn(row);
      this.#db.exec('COMMIT');return result;
    } catch(error){this.#db.exec('ROLLBACK');throw error;}
  }
  #write(row,content,undoRevision,operation){
    const revision=row.revision+1;
    checkRevision(revision);
    this.#db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)').run(revision,content,undoRevision,operation,new Date().toISOString());
    this.#db.prepare('UPDATE project SET revision=?,building=?,undo_revision=? WHERE id=1').run(revision,content,undoRevision);
    return this.#snapshot({revision,building:content,undo_revision:undoRevision});
  }
  apply(expectedRevision,commands){
    assert(Array.isArray(commands)&&commands.length>0&&commands.length<=MAX_BATCH,'invalid-command-batch');
    const parsed=commands.map(parseSiteCommand);
    return this.#transaction(expectedRevision,row=>{
      let site=editableSite(row.building);
      // A sequence is never visible until every command succeeds.
      for(let i=0;i<parsed.length;i++){
        try{site=execute(site,parsed[i]);}
        catch(error){throw new ProjectError('invalid-model',`Command ${i+1} (${parsed[i].type}) rejected: ${error.message}`);}
      }
      return this.#write(row,writeSite(site),row.revision,JSON.stringify(parsed));
    });
  }
  undo(expectedRevision){
    return this.#transaction(expectedRevision,row=>{
      assert(row.undo_revision!==null,'nothing-to-undo');
      const previous=this.#db.prepare('SELECT building,undo_revision FROM revisions WHERE revision=?').get(row.undo_revision);
      assert(previous,'project-invalid');
      return this.#write(row,previous.building,previous.undo_revision,`undo:${row.undo_revision}`);
    });
  }
}
