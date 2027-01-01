import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleBuilding,emptyBuilding,validate,applyCommand,wallsOf,encode,decode,roomArea,netRoomArea,netRoomDimensions,outerBoundsOf,coreBoundsOf,displayRoomOutline,wallStrokePaths,roomNetArea,wallPolyline,openingFrame,openingLeaves,pointAlong} from '../src/model/building.ts';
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
test('reject overlap, negative sizes, broken opening references and collisions',()=>{
  const b=sampleBuilding();
  for(const patch of [{x:4000},{width:-1}]) assert.throws(()=>applyCommand(b,{type:'updateRoom',id:'room-2',patch}));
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
test('partial shared edges split at junctions into one physical segment each',()=>{
  const building=sampleBuilding();
  const next=applyCommand(building,{type:'updateRoom',id:'room-2',patch:{depth:3500}});
  const edge=wallsOf(next).filter(w=>w.a.x===4200&&w.b.x===4200);
  assert.deepEqual(edge.map(w=>[w.a.y,w.b.y,w.roomIds]),[[0,3500,['room-1','room-2']],[3500,4000,['room-1']]]);
  assert.equal(new Set(wallsOf(next).map(w=>w.id)).size,wallsOf(next).length);
  assert.equal(next.openings.find(o=>o.id==='door-2').wallId,'room-1:east');
});
test('equal split preserves the footprint, neighbor and absolute opening positions',()=>{
  const b={schema:1,wallThickness:200,wallHeight:2700,
    rooms:[{id:'room-1',name:'',x:-800,y:0,width:5000,depth:9800},{id:'room-2',name:'',x:4200,y:0,width:4800,depth:9800}],
    openings:[{id:'door-1',wallId:'room-1:south',kind:'door',offset:2100,width:900,sill:0,height:2100},
    {id:'window-1',wallId:'room-1:north',kind:'window',offset:2300,width:1500,sill:900,height:1200},
    {id:'window-2',wallId:'room-2:north',kind:'window',offset:1000,width:1200,sill:900,height:1200},
    {id:'door-2',wallId:'room-1:east',kind:'door',offset:1500,width:900,sill:0,height:2100}]};
  const points=(model)=>Object.fromEntries(model.openings.map(o=>{const w=wallsOf(model).find(w=>w.id===o.wallId);return [o.id,[pointAlong(w,o.offset),pointAlong(w,o.offset+o.width)]];}));
  const result=applyCommand(b,{type:'splitRoom',id:'room-1',newId:'room-3',axis:'y',offset:4900});
  assert.equal(result.rooms[0].depth,4900);assert.equal(result.rooms[2].depth,4900);assert.equal(result.rooms[2].y,4900);
  assert.deepEqual(result.rooms[1],b.rooms[1]);assert.deepEqual(points(result),points(b));
  assert.equal(result.openings.find(o=>o.id==='door-1').wallId,'room-3:south');
  assert.ok(wallsOf(result).some(w=>w.roomIds.includes('room-1')&&w.roomIds.includes('room-3')&&w.length===5000));
  assert.equal(result.rooms.reduce((n,r)=>n+roomArea(r),0),b.rooms.reduce((n,r)=>n+roomArea(r),0));
  assert.throws(()=>applyCommand(b,{type:'splitRoom',id:'room-1',newId:'r4',axis:'x',offset:2500}),/split-crosses-opening/);
  assert.throws(()=>applyCommand(b,{type:'splitRoom',id:'room-1',newId:'room-2',axis:'y',offset:4900}));
  assert.deepEqual(decode(encode(result)),result);
});

test('orthogonal room outline preserves concave floor, shared walls and exact area',()=>{
  let model=emptyBuilding();
  model=applyCommand(model,{type:'addRoom',room:{id:'hall',name:'Hall',x:0,y:0,width:4000,depth:6000}});
  const outline=[{x:1000,y:0},{x:4000,y:0},{x:4000,y:6000},{x:0,y:6000},{x:0,y:3000},{x:1000,y:3000}];
  const shaped=applyCommand(model,{type:'setRoomOutline',id:'hall',outline});
  assert.equal(roomArea(shaped.rooms[0]),21);
  assert.deepEqual(decode(encode(shaped)),shaped);
  const adjacent=applyCommand(shaped,{type:'addRoom',room:{id:'alcove',name:'',x:0,y:0,width:1000,depth:3000}});
  assert.equal(adjacent.rooms.reduce((n,r)=>n+roomArea(r),0),24);
  assert.equal(wallsOf(adjacent).filter(w=>w.roomIds.length===2).length,2);
  assert.equal(wallsOf(adjacent).filter(w=>w.roomIds.length===1).length,6);
  assert.throws(()=>applyCommand(shaped,{type:'addRoom',room:{id:'overlap',name:'',x:0,y:2000,width:2000,depth:3000}}));
  assert.throws(()=>applyCommand(shaped,{type:'updateRoom',id:'hall',patch:{width:5000}}));
  assert.throws(()=>applyCommand(shaped,{type:'splitRoom',id:'hall',newId:'part',axis:'x',offset:2000}));
  assert.throws(()=>applyCommand(model,{type:'setRoomOutline',id:'hall',outline:[{x:0,y:0},{x:4000,y:0},{x:4000,y:4000},{x:1000,y:4000},{x:1000,y:-1000},{x:0,y:-1000}]}));
  assert.throws(()=>applyCommand(model,{type:'setRoomOutline',id:'hall',outline:[{x:0,y:0},{x:4000,y:0},{x:3000,y:4000},{x:0,y:4000}]}));
  const door=applyCommand(model,{type:'addOpening',opening:{id:'door',wallId:'hall:south',kind:'door',offset:1500,width:900,sill:0,height:2100}});
  assert.throws(()=>applyCommand(door,{type:'setRoomOutline',id:'hall',outline}));
});

test('clear dimensions and net areas subtract wall faces, including concave rooms',()=>{
  const b=sampleBuilding(),r=b.rooms[0];
  assert.deepEqual(netRoomDimensions(r,200),{width:4000,depth:3800});
  assert.equal(netRoomArea(r,200),15.2);
  const rect={id:'test',name:'',x:0,y:0,width:3000,depth:1600};
  assert.deepEqual(netRoomDimensions(rect,150),{width:2850,depth:1450});
  assert.equal(netRoomArea(rect,150),4.1325);
  const shaped={id:'l',name:'',x:0,y:0,width:4000,depth:6000,outline:[{x:1000,y:0},{x:4000,y:0},{x:4000,y:6000},{x:0,y:6000},{x:0,y:3000},{x:1000,y:3000}]};
  assert.equal(roomArea(shaped),21);
  assert.equal(netRoomDimensions(shaped,200),null);
  assert.equal(netRoomArea(shaped,200),19.04);
  assert.equal(netRoomArea({...rect,width:1000},1000),0);
});

test('exterior walls have independent thickness; interior shared walls retain thickness',()=>{
  const b=applyCommand(sampleBuilding(),{type:'exteriorWallThickness',thickness:600});
  const walls=wallsOf(b);
  assert.equal(walls.find(w=>w.roomIds.length===2).thickness,200);
  assert.ok(walls.filter(w=>w.roomIds.length===1).every(w=>w.thickness===600));
  assert.deepEqual(netRoomDimensions(b.rooms[0],200,walls),{width:3800,depth:3400});
  assert.equal(netRoomArea(b.rooms[0],200,walls),12.92);
  assert.deepEqual(outerBoundsOf(b),{x:-300,y:-300,width:8100,height:4600});
  assert.deepEqual(decode(encode(b)),b);
  assert.throws(()=>applyCommand(b,{type:'exteriorWallThickness',thickness:0}));
});

test('attic level is an independent footprint, not an overlapping ground room',()=>{
  const base=sampleBuilding();
  const level={type:'addLevel',id:'upper',name:'Attic',kind:'attic',elevation:2700,room:{id:'loft',name:'Loft',x:0,y:0,width:7500,depth:4000}};
  const next=applyCommand(base,level);
  assert.deepEqual(next.rooms,base.rooms);
  assert.deepEqual(next.openings,base.openings);
  assert.deepEqual(wallsOf(next),wallsOf(base));
  assert.equal(next.levels[0].floor.rooms.length,1);
  assert.deepEqual(decode(encode(next)),next);
  assert.throws(()=>applyCommand(next,level));
  assert.throws(()=>applyCommand(base,{...level,elevation:2000}));
  assert.deepEqual(applyCommand(next,{type:'removeLevel',id:'upper'}),base);
});

test('opening operation and exterior frame are persisted with meaningful hinge directions',()=>{
  let model=applyCommand(sampleBuilding(),{type:'exteriorWallThickness',thickness:600});
  const window={type:'tilt-turn',hingeSide:'left',direction:'inward',view:'inside'};
  const door={type:'asymmetric-double',passiveSide:'left',passiveWidth:300,passiveOpenable:true,passiveHandle:false,direction:'inward',view:'outside'};
  model=applyCommand(model,{type:'updateOpening',id:'window-1',patch:{operation:window,framePosition:'exterior-face'}});
  model=applyCommand(model,{type:'updateOpening',id:'door-1',patch:{operation:door}});
  const w=model.openings.find(o=>o.id==='window-1'),ww=wallsOf(model).find(x=>x.id===w.wallId);
  assert.equal(openingFrame(model,ww,w).a.y,-300);
  assert.equal(openingFrame(model,ww,w,80).a.y-40,-300);
  const [leaf]=openingLeaves(model,ww,w);assert.equal(leaf.hinge.x,1500);assert.ok(leaf.tip.y>leaf.hinge.y);
  const d=model.openings.find(o=>o.id==='door-1'),dw=wallsOf(model).find(x=>x.id===d.wallId);
  const [passive,active]=openingLeaves(model,dw,d);
  assert.equal(passive.hinge.x,1300);assert.equal(passive.latch.x,1600);assert.equal(active.hinge.x,2200);assert.ok(active.tip.y<active.hinge.y);
  assert.deepEqual(decode(encode(model)),model);
  assert.throws(()=>applyCommand(model,{type:'updateOpening',id:'door-1',patch:{operation:{...door,passiveWidth:850}}}));
  assert.throws(()=>applyCommand(model,{type:'updateOpening',id:'door-2',patch:{operation:door}}));
});
test('attic ladder is a validated opening between levels, not a wall opening',()=>{
  let b=applyCommand(sampleBuilding(),{type:'addLevel',id:'upper',name:'Attic',kind:'attic',elevation:2700,room:{id:'loft',name:'Loft',x:0,y:0,width:7500,depth:4000}});
  const access={id:'hatch',fromRoom:'room-1',levelId:'upper',kind:'folding-wood-ladder',x:500,y:500,width:700,depth:1100,dimensionsEstimated:true};
  const next=applyCommand(b,{type:'addAtticAccess',access});
  assert.deepEqual(next.openings,b.openings);assert.deepEqual(decode(encode(next)),next);
  assert.throws(()=>applyCommand(b,{type:'addAtticAccess',access:{...access,x:20}}));
  assert.throws(()=>applyCommand(b,{type:'addAtticAccess',access:{...access,levelId:'missing'}}));
  assert.throws(()=>applyCommand(next,{type:'removeLevel',id:'upper'}));
  assert.equal(applyCommand(next,{type:'updateAtticAccess',id:'hatch',patch:{kind:'telescopic-ladder'}}).accesses[0].kind,'telescopic-ladder');
  assert.deepEqual(applyCommand(next,{type:'removeAtticAccess',id:'hatch'}),b);
});

test('passage is explicitly a leafless floor-level wall opening',()=>{
  const b=sampleBuilding();
  const next=applyCommand(b,{type:'updateOpening',id:'door-2',patch:{kind:'passage'}});
  const p=next.openings.find(o=>o.id==='door-2');
  assert.equal(p.kind,'passage');assert.equal(p.width,900);assert.equal(p.sill,0);
  assert.deepEqual(openingLeaves(next,wallsOf(next).find(w=>w.id===p.wallId),p),[]);
  assert.deepEqual(decode(encode(next)),next);
  assert.throws(()=>applyCommand(next,{type:'updateOpening',id:p.id,patch:{sill:100}}));
  assert.throws(()=>applyCommand(next,{type:'updateOpening',id:p.id,patch:{framePosition:'center'}}));
});

test('a circular external bay preserves core dimensions and replaces the chord with a true arc',()=>{
  const base=sampleBuilding();
  const bay={id:'bow',wallId:'room-1:west',offset:1000,chord:2000,rise:1000,dimensionsEstimated:true};
  const b=applyCommand(base,{type:'addBay',bay});
  assert.deepEqual(coreBoundsOf(b),outerBoundsOf(base));
  assert.equal(outerBoundsOf(b).width,outerBoundsOf(base).width+1000);
  const arc=wallsOf(b).find(w=>w.id==='bow:arc');
  assert.ok(arc.curve);assert.ok(Math.abs(arc.length-Math.PI*1000)<1e-8);
  assert.deepEqual(pointAlong(arc,arc.length/2),{x:-1000,y:2000});
  assert.equal(wallsOf(b).find(w=>w.id==='room-1:west').length,1000);
  assert.equal(wallsOf(b).find(w=>w.id==='room-1:west:after-bow').length,1000);
  assert.ok(displayRoomOutline(b,b.rooms[0]).some(p=>p.x<-990));
  assert.ok(wallPolyline(arc).length>=30);
  const strokes=wallStrokePaths(b);assert.equal(strokes.length,wallsOf(b).length-2);assert.equal(strokes.find(p=>p.id==='bow').path.split('M').length,2);
  assert.ok(roomNetArea(b,b.rooms[0])>roomNetArea(base,base.rooms[0]));
  const withWindow=applyCommand(b,{type:'addOpening',opening:{id:'bay-window',wallId:arc.id,kind:'window',offset:1000,width:650,sill:900,height:1200}});
  assert.deepEqual(decode(encode(withWindow)),withWindow);
  assert.throws(()=>applyCommand(withWindow,{type:'removeBay',id:'bow'}));
  assert.throws(()=>applyCommand(base,{type:'addBay',bay:{...bay,wallId:'room-1:east'}}));
  assert.throws(()=>applyCommand(base,{type:'addBay',bay:{...bay,rise:1100}}));
  assert.deepEqual(applyCommand(b,{type:'removeBay',id:'bow'}),base);
});

test('double casement has independent opposite hinges and both handles',()=>{
  const base=sampleBuilding();
  const operation={type:'double-casement',direction:'inward',view:'inside',handles:'both'};
  const b=applyCommand(base,{type:'updateOpening',id:'window-1',patch:{operation}});
  const o=b.openings.find(o=>o.id==='window-1'),w=wallsOf(b).find(w=>w.id===o.wallId);
  const [a,c]=openingLeaves(b,w,o);
  assert.deepEqual(a.latch,c.latch);assert.notDeepEqual(a.hinge,c.hinge);
  assert.ok(a.tip.y>a.hinge.y&&c.tip.y>c.hinge.y);
  assert.deepEqual(decode(encode(b)),b);
  assert.throws(()=>applyCommand(base,{type:'updateOpening',id:'door-1',patch:{operation}}));
});

test('attic hatch hinge side is optional, validated and preserved in JSON',async()=>{const {parseCommand}=await import('../src/model/commands.ts');const {atticPath}=await import('../src/model/walk-levels.ts');const cmd=parseCommand({type:'updateAtticAccess',id:'a',patch:{hingeSide:'south'}});assert.equal(cmd.patch.hingeSide,'south');assert.throws(()=>parseCommand({type:'updateAtticAccess',id:'a',patch:{hingeSide:'west'}}));const a={id:'a',fromRoom:'room-1',levelId:'attic',kind:'folding-wood-ladder',x:200,y:300,width:600,depth:1200,dimensionsEstimated:true};assert.equal(atticPath(a,2700).at(-1).y,-100);assert.equal(atticPath({...a,hingeSide:'south'},2700).at(-1).y,1900);});
