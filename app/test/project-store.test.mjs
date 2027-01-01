import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProject,ProjectStore} from '../server/project-store.mjs';
import {sampleBuilding} from '../src/model/building.ts';
const change=(name)=>({type:'updateRoom',id:'room-2',patch:{name}});
const invalid={type:'updateRoom',id:'room-2',patch:{width:-1}};
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'plan-store-')),path=join(dir,'test.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  createProject(path,sampleBuilding());
  const open=(options)=>{const s=new ProjectStore(path,options);t.after(()=>s.close());return s;};
  return {path,open};
}
test('real SQLite file persists and separate clients read the same revision',t=>{
  const {path,open}=fixture(t),a=open(),b=open({readOnly:true});
  assert.equal(statSync(path).mode&0o777,0o600);
  assert.throws(()=>createProject(path),/project-exists/);
  const saved=a.apply(0,[change('Synthetic study')]);
  assert.equal(saved.revision,1);assert.deepEqual(b.read(),saved);
  assert.equal(open().read().building.rooms[1].name,'Synthetic study');
  assert.equal(saved.engineering.status,'not-verified');
  assert.throws(()=>b.apply(1,[change('unauthorized')]));
});
test('batch rollback, strict input and concurrent revision checks',t=>{
  const {open}=fixture(t),a=open(),b=open();
  assert.throws(()=>a.apply(0,[change('Must roll back'),invalid]),/Command 2/);
  for(const cmd of [{...change('bad'),extra:true},{type:'updateRoom',id:'room-2',patch:{name:null}},{type:'updateRoom',id:'room-2',patch:{width:'3000'}}])
    assert.throws(()=>a.apply(0,[cmd]),/invalid-command/);
  assert.equal(a.read().revision,0);assert.equal(a.history().length,1);
  a.apply(0,[change('First')]);
  assert.throws(()=>b.apply(0,[change('Stale')]),/current 1/);
  assert.equal(b.read().building.rooms[1].name,'First');
});
test('undo survives reopen, revisions increase, branch after undo keeps history',t=>{
  const {open}=fixture(t),a=open();
  a.apply(0,[change('One')]);a.apply(1,[change('Two')]);
  const b=open();
  assert.equal(b.undo(2).building.rooms[1].name,'One');
  assert.equal(b.undo(3).building.rooms[1].name,'');
  assert.equal(b.read().revision,4);assert.equal(b.read().canUndo,false);
  assert.throws(()=>b.undo(4),/nothing-to-undo/);
  b.apply(4,[change('New branch')]);
  assert.equal(a.read().revision,5);assert.equal(a.history().length,6);
});
