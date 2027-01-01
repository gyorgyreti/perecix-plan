import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleBuilding,emptyBuilding,validate,applyCommand,wallsOf,encode,decode,roomArea,pointAlong} from '../src/model/building.ts';
test('sample is valid, shared edge is a single wall, area is metric',()=>{
  const b=sampleBuilding(); validate(b); assert.equal(wallsOf(b).length,7);
  const shared=wallsOf(b).find(w=>w.roomIds.length===2);
  assert.equal(shared.id,'room-1:east'); assert.equal(shared.length,4000);
  assert.deepEqual(pointAlong(shared,1500),{x:4200,y:1500}); assert.equal(roomArea(b.rooms[0]),16.8);
});
test('editing a room uses immutable commands and shared wall remains single',()=>{
  const b=sampleBuilding();const next=applyCommand(b,{type:'updateRoom',id:'room-2',patch:{width:3600,name:'Study'}});
  assert.equal(b.rooms[1].width,3300);assert.equal(next.rooms[1].width,3600);assert.equal(wallsOf(next).length,7);
});
test('reject overlap, partial joins, negative sizes, broken opening references and collisions',()=>{
  const b=sampleBuilding();
  for(const patch of [{x:4000},{depth:3500},{width:-1}]) assert.throws(()=>applyCommand(b,{type:'updateRoom',id:'room-2',patch}));
  assert.throws(()=>applyCommand(b,{type:'addOpening',opening:{id:'bad',wallId:'missing',kind:'window',offset:0,width:900,sill:800,height:900}}));
  assert.throws(()=>applyCommand(b,{type:'addOpening',opening:{id:'bad',wallId:'room-1:east',kind:'window',offset:1500,width:900,sill:800,height:900}}));
  assert.throws(()=>applyCommand(b,{type:'wallDimensions',thickness:200,height:2000}));
});
test('new room and opening, removal, round trip and invalid import',()=>{
  const b=applyCommand(emptyBuilding(),{type:'addRoom',room:{id:'r',name:'',x:0,y:0,width:3500,depth:3000}});
  const withDoor=applyCommand(b,{type:'addOpening',opening:{id:'d',wallId:'r:south',kind:'door',offset:500,width:900,sill:0,height:2100}});
  assert.deepEqual(decode(encode(withDoor)),withDoor);
  assert.deepEqual(applyCommand(withDoor,{type:'removeOpening',id:'d'}),b);
  assert.throws(()=>decode('{"schema":999}'));
});
test('opening edits and explicit room removal preserve references',()=>{
  const b=sampleBuilding();
  const next=applyCommand(b,{type:'updateOpening',id:'window-1',patch:{width:1300}});
  assert.equal(next.openings.find(o=>o.id==='window-1').width,1300);
  assert.throws(()=>applyCommand(b,{type:'updateOpening',id:'door-1',patch:{sill:100}}));
  assert.throws(()=>applyCommand(b,{type:'removeRoom',id:'room-2'}));
  const detached=applyCommand(applyCommand(b,{type:'removeOpening',id:'window-2'}),{type:'removeOpening',id:'door-2'});
  const removed=applyCommand(detached,{type:'removeRoom',id:'room-2'});
  assert.equal(removed.rooms.length,1);validate(removed);
});
