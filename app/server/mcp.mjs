import {projectImage} from './project-image.mjs';
import {inspectFloor} from '../src/model/clearance.ts';
import {placedObjects} from '../src/model/placed-objects.ts';
import {sheetPlan} from '../src/model/assembly/takeoff.ts';
import {levels} from '../src/model/platform.ts';
import {assemblyReport,floorLayouts} from '../src/model/assembly/report.ts';
import {rules} from '../src/model/assembly/layout.ts';
import {execute,executeBatch,parseSiteCommand,readModel,writeSite} from './site-commands.mjs';
function queryAssembly(snapshot,args){
  if(snapshot.projectHandle!==args.expectedProject)throw Error('project-mismatch');
  if(snapshot.revision!==args.expectedRevision)throw Error('revision-conflict');
  let building=snapshot.building;
  if(Object.hasOwn(args,'section')){
    const level=levels(building).find(l=>l.id===args.levelId);
    if(!level||!Number.isSafeInteger(args.offset)||args.offset<0)throw Error('invalid-arguments');
    const host=level.elevation===0?{...level.floor,accesses:building.accesses}:level.floor;
    const l=floorLayouts(host,false,building,level.id).find(l=>l.spec.id===args.id);
    if(!l)throw Error('missing-assembly');
    const rows=args.section==='parts'?l.parts:args.section==='sheets'?l.sheets:args.section==='stock'?sheetPlan(l):null;
    if(!rows||args.offset>rows.length)throw Error('invalid-arguments');
    const {width,height,holes,curve,point}=l.plane,end=args.offset+50;
    return {revision:snapshot.revision,levelId:level.id,spec:l.spec,ruleId:rules.id,warnings:l.warnings,
      plane:{width,height,holes,curve,origin:point(0,0,0),end:point(width,0,0),finished:point(0,0,l.spec.depth)},
      section:args.section,total:rows.length,next:end<rows.length?end:null,items:rows.slice(args.offset,end)};
  }
  if(args.command){
    if(!['upsertAssembly','removeAssembly'].includes(args.command.type))throw Error('invalid-command');
    const proposed=execute(structuredClone(snapshot.site),parseSiteCommand(args.command));
    building=readModel(writeSite(proposed));
  }
  return {revision:snapshot.revision,preview:!!args.command,rules,...assemblyReport(building)};
}
import {assemblyCommands} from './assembly.mjs';
import {constructionCommands} from './construction.mjs';
import {emptyConstruction} from '../src/model/materials/composites.ts';
import {gardenItems} from '../src/model/garden-catalog.mjs';
import {floorCommands} from './site-commands.mjs';
import {vehicleSpecs} from '../src/model/vehicle-spec.ts';
import {finishes,fenceStyles,outdoorKinds} from '../src/model/terrain.ts';
import {catalog as objects, categories} from '../src/model/object-catalog/catalog.mjs';
import {schema as technicalSchema} from '../src/model/object-catalog/technical.mjs';
import {materialOperations} from './materials.mjs';
import {objectOperations} from '../src/model/object-catalog/commands.mjs';
import {bounds,textFields,documentKinds} from '../src/model/opening-documents.ts';
import {catalog,operations} from './opening-catalog.mjs';
// Local stdio server. One explicitly selected project; no filesystem or account tools.
import {once} from 'node:events';
import { ProjectStore } from './project-store.mjs';
import {Registry} from './project-registry.mjs';
const path=process.argv[2]??process.env.PERECIX_PLAN_PROJECT;
const registry=!path&&process.env.PERECIX_PLAN_REGISTRY?new Registry(process.env.PERECIX_PLAN_REGISTRY):null;
if((!path&&!registry)||process.argv.length>3){console.error('Usage: node mcp.mjs <project.sqlite>');process.exit(2);}
let pinned;
try {if(path)pinned=new ProjectStore(path);} catch(error){console.error(error.message);process.exit(1);}

const legacy=['2025-11-25','2025-06-18','2025-03-26'];
const serverInfo={name:'perecix-plan',version:'0.1.0'};
const capabilities={tools:{}};
const integer={type:'integer'}, str={type:'string'};
const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const kind=v=>({const:v,type:'string'});
const terrainXY={x:integer,y:integer},estimated={type:'boolean'},finish={enum:finishes};
const spot=obj({...terrainXY,z:integer,estimated});
const list=(items,maxItems,minItems=0)=>({type:'array',items,minItems,maxItems});
const outdoor={id:str,...terrainXY,width:integer,depth:integer,height:integer,angle:integer,estimated};
const region={
  boundary:list(spot,48,3),points:list(spot,128),finish,
  surfaces:list({oneOf:[
    obj({id:str,kind:{enum:['walkway','driveway','area','road']},finish,estimated,outline:list(obj(terrainXY),48,3)}),
    obj({id:str,kind:{enum:['step','terrace']},elevation:integer,finish,estimated,outline:list(obj(terrainXY),48,3)})
  ]},64),
  objects:list({oneOf:[obj({...outdoor,kind:kind('bench')}),
    ...[false,true].map(fence=>obj({...outdoor,kind:{enum:outdoorKinds.filter(k=>k!=='bench'&&(['fence','gate'].includes(k)===fence))},
      color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'},...(fence?{style:{enum:fenceStyles}}:{})},[...Object.keys(outdoor),'kind'])),...Object.entries(vehicleSpecs).map(([id,spec])=>{
    const range=([minimum,maximum])=>({...integer,minimum,maximum});
    return obj({...outdoor,kind:kind(id),width:range(spec.width),depth:range(spec.depth),height:range(spec.height),color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'}});
  })]},200)
};
const finishSchema=materialOperations(obj,kind).find(s=>s.properties.type.const==='setPlinthFinish').properties.finish.anyOf[0];
const terrainSchema={...obj({...region,pools:list(obj({id:str,x:integer,y:integer,width:integer,length:integer,depth:integer,rim:integer,freeboard:integer}),16),plinth:finishSchema,publicSpace:obj(region)},Object.keys(region)),description:'Replace entire site. Optional recessed pools use centre x/y, width along X, length along Y, depth below absolute rim, freeboard from rim to water in mm. Optional publicSpace outside parcel with separate boundary. Vehicle front points along +Y at 0 degrees. Strictly convex rings without closing duplicate. Interior spots only. Integer mm, z relative to ground floor. Objects centered, clockwise degrees.'};
const room=obj({id:str,name:str,x:integer,y:integer,width:integer,depth:integer});
const patch=obj({name:str,x:integer,y:integer,width:integer,depth:integer},[]);
const side={enum:['left','right']};
const operation={oneOf:[
  ...operations.map(fields=>obj(fields,Object.keys(fields).filter(k=>(k!=='material'||fields.type.const==='wood-slider')&&k!=='glazed'))),
  obj({type:kind('tilt-turn'),hingeSide:side,direction:kind('inward'),view:kind('inside')}),
  obj({type:kind('double-casement'),direction:kind('inward'),view:kind('inside'),handles:kind('both')}),
  obj({type:kind('asymmetric-double'),passiveSide:side,passiveWidth:integer,passiveOpenable:{type:'boolean'},passiveHandle:{type:'boolean'},direction:kind('inward'),view:kind('outside')})
]};
const documents={type:'array',maxItems:8,items:obj({
  ...Object.fromEntries(textFields.map(k=>[k,{type:'string',minLength:1,maxLength:180}])),
  kind:{enum:documentKinds},officialUrl:{type:'string',pattern:'^https://',maxLength:1024},
  sha256:{type:'string',pattern:'^[a-fA-F0-9]{64}$'},
  range:obj(Object.fromEntries(bounds.map(k=>[k,{type:'integer',minimum:1}])))
},[...textFields,'kind','officialUrl'])};
const openingProps={opensInto:str,documents,wallId:str,kind:{enum:['door','window','passage']},offset:integer,width:integer,sill:integer,height:integer,operation,framePosition:{enum:['center','exterior-face']}};
const opening=obj({id:str,...openingProps},['id','wallId','kind','offset','width','sill','height']);
const openingPatch={...obj(openingProps,[]),minProperties:1};
const accessPatchProps={kind:{enum:['folding-wood-ladder','folding-metal-ladder','telescopic-ladder','fixed-stair']},x:integer,y:integer,width:integer,depth:integer,dimensionsEstimated:{type:'boolean'},hingeSide:{enum:['north','south']}};
const access=obj({id:str,fromRoom:str,levelId:str,...accessPatchProps},['id','fromRoom','levelId','kind','x','y','width','depth','dimensionsEstimated']);

const servicePoint=obj({levelId:str,x:integer,y:integer,z:integer});
const serviceRoute=obj({id:str,kind:{enum:['supply','return','floor-loop','refrigerant','condensate','duct','cable','conduit']},placement:{enum:['floor','wall','ceiling','exposed','underground']},points:{type:'array',minItems:2,maxItems:200,items:servicePoint},estimated:{type:'boolean'},diameter:integer},['id','kind','placement','points','estimated']);
const serviceDevice=obj({id:str,kind:{enum:['radiator','fan-coil','heat-pump','gas-boiler','wood-boiler','manifold','pump','buffer-tank','valve','air-conditioner','vent','outlet','switch','light','distribution-board','junction-box','data-outlet']},name:str,position:servicePoint,estimated:{type:'boolean'}});
const system=obj({id:str,name:str,kind:{enum:['heating','cooling','ventilation','power','lighting','data']},routes:{type:'array',maxItems:200,items:serviceRoute},devices:{type:'array',maxItems:200,items:serviceDevice}});
const command={oneOf:[
  ...objectOperations,
  obj({type:kind('setWallSpec'),levelId:str,wallId:str,spec:{anyOf:[{type:'null'},obj({category:{enum:['interior','exterior','party']},thickness:{type:'integer',minimum:50,maximum:1000}})]}}),
  obj({type:kind('addObjectGroup'),items:list(obj({type:kind('addObject'),id:str,object:objectOperations[0].properties.object}),500,1)}),
  obj({type:kind('upsertServiceSystem'),system}),
  obj({type:kind('removeServiceSystem'),id:str}),
  obj({type:kind('addRoom'),room}),
  obj({type:kind('updateRoom'),id:str,patch}),
  obj({type:kind('setRoomOutline'),id:str,outline:{type:'array',minItems:4,maxItems:32,items:obj({x:integer,y:integer})}}),
  obj({type:kind('removeRoom'),id:str}),
  obj({type:kind('splitRoom'),id:str,newId:str,axis:{enum:['x','y']},offset:integer}),
  obj({type:kind('addOpening'),opening}),
  obj({type:kind('updateOpening'),id:str,patch:openingPatch}),
  obj({type:kind('removeOpening'),id:str}),
  ...materialOperations(obj,kind),
  obj({type:kind('wallDimensions'),thickness:integer,height:integer}),
  obj({type:kind('exteriorWallThickness'),thickness:integer}),
  obj({type:kind('addLevel'),id:str,name:str,kind:{enum:['attic','basement','storey','garage']},elevation:integer,room,elevationEstimated:{type:'boolean'},wallHeight:integer},['type','id','name','kind','elevation','room']),
  obj({type:kind('addOutbuilding'),id:str,name:str,room,dimensionsEstimated:{type:'boolean'},exteriorWallThickness:integer},['type','id','name','room','dimensionsEstimated']),
  obj({type:kind('addLevelOpening'),levelId:str,opening}),
  obj({type:kind('setOutbuildingAttic'),outbuildingId:str,attic:obj({id:str,name:str,rise:integer,doorId:str,doorWidth:integer,doorHeight:integer,ladderWidth:integer,dimensionsEstimated:{type:'boolean'}})}),
  obj({type:kind('removeOutbuildingAttic'),outbuildingId:str}),
  obj({type:kind('setTerrain'),terrain:terrainSchema}),obj({type:kind('removeTerrain')}),
  obj({type:kind('upsertChimney'),chimney:obj({id:str,name:str,x:integer,y:integer,width:integer,depth:integer,baseLevelId:str,topElevation:integer,dimensionsEstimated:{type:'boolean'},material:{enum:['masonry','metal','concrete']},flueCount:integer,flueDiameter:integer,reference:str,status:{enum:['existing','new','removed','unknown']},isExternal:{type:'boolean'},loadBearing:{type:'boolean'},thermalTransmittance:{type:'number',minimum:0},fireRating:str,technicalDocument:{type:'string',pattern:'^https://'}},['id','name','x','y','width','depth','baseLevelId','topElevation','dimensionsEstimated'])}),
  obj({type:kind('removeChimney'),id:str}),
  obj({type:kind('addOutbuildingOpening'),outbuildingId:str,opening}),
  obj({type:kind('updateOutbuildingOpening'),outbuildingId:str,id:str,patch:openingPatch}),
  obj({type:kind('removeOutbuildingOpening'),outbuildingId:str,id:str}),
  obj({type:kind('removeExternalStair'),id:str}),
  obj({type:kind('removeLevelOpening'),levelId:str,id:str}),
  obj({type:kind('addExternalStair'),stair:obj({id:str,levelId:str,doorId:str,wallId:str,offset:integer,width:integer,run:integer,direction:{enum:['toward-start','toward-end']},estimated:{type:'boolean'}})}),
  obj({type:kind('removeOutbuilding'),id:str}),
  obj({type:kind('removeLevel'),id:str}),
  obj({type:kind('addAtticAccess'),access}),
  obj({type:kind('updateAtticAccess'),id:str,patch:obj(accessPatchProps,[])}),
  obj({type:kind('removeAtticAccess'),id:str}),
  obj({type:kind('addBay'),bay:obj({id:str,wallId:str,offset:integer,chord:integer,rise:integer,dimensionsEstimated:{type:'boolean'}})}),
  obj({type:kind('removeBay'),id:str})
]};
const roofFields={id:str,kind:kind('gable'),ridgeAxis:{enum:['x','y']},x:{type:'number'},y:{type:'number'},width:{type:'number'},depth:{type:'number'},
  eaveElevation:integer,overhang:integer,estimated:{type:'boolean'}};
const roofVariant=props=>obj({...props,finish:finishSchema},Object.keys(props));
const hipFields={...roofFields,kind:kind('hip'),ridgeLength:{type:'integer',minimum:1}};
const stairEnds=[obj({levelId:str}),obj({elevation:integer})];
const stairSchema=obj({id:str,origin:obj(terrainXY),heading:integer,width:integer,estimated,
  from:{oneOf:[...stairEnds,obj({terrain:{const:true}})]},to:{oneOf:stairEnds},
  segments:list({oneOf:[
    obj({kind:kind('run'),count:integer,going:integer}),
    obj({kind:kind('arc'),count:integer,radius:integer,angle:integer}),
    obj({kind:kind('landing'),length:integer,turn:{enum:[0,90,-90,180,-180]}})
  ]},24,1),structure:{enum:['solid','floating','side','central']},closed:{type:'boolean'},thickness:integer,
  finish:finishSchema,rail:{enum:['none','metal','glass']},railHeight:integer,
  platform:obj({side:{enum:['left','right']},width:integer,length:integer,capacityKg:integer,park:{enum:['bottom','top']},folded:{type:'boolean'}}),
  mode:{const:'ramp'},openingGuard:obj({rail:{enum:['metal','glass']},height:integer,omit:list(integer,1200)})},
  'id origin heading width estimated from to segments structure closed thickness finish rail railHeight'.split(' '));
const byType=type=>command.oneOf.find(s=>s.properties.type.const===type);
command.oneOf.push(
  ...assemblyCommands(obj,kind),
  ...constructionCommands(obj,kind,list),
  obj({type:kind('upsertIndoorPool'),pool:obj({id:str,levelId:str,roomId:str,x:integer,y:integer,width:integer,length:integer,depth:integer,freeboard:integer})}),
  obj({type:kind('removeIndoorPool'),id:str}),
  obj({type:kind('upsertLift'),lift:obj({id:str,x:integer,y:integer,width:integer,depth:integer,wall:integer,pit:integer,headroom:integer,cabinWidth:integer,cabinDepth:integer,cabinHeight:integer,doorWidth:integer,doorHeight:integer,side:{enum:['north','south']},stops:list(str,50,2)})}),
  obj({type:kind('removeLift'),id:str}),
  obj({type:kind('upsertStaircase'),staircase:stairSchema}),
  obj({type:kind('removeStaircase'),id:str}),
  obj({type:kind('upsertBalcony'),balcony:obj({id:str,kind:{enum:['cantilever','supported','roof-terrace']},
    levelId:str,doorId:str,offset:integer,outline:list(obj(terrainXY),24,3),thickness:integer,finish:finishSchema,estimated,
    layers:list(obj({material:str,thickness:integer}),12,1),columns:list(obj({...terrainXY,id:str,width:integer,baseElevation:integer}),24),
    railEdges:list(integer,23),railHeight:integer,rail:{enum:['glass','metal']},lowerRoomId:str},
    ['id','kind','levelId','doorId','offset','outline','thickness','finish','estimated','layers','columns','railEdges','railHeight','rail'])}),
  obj({type:kind('removeBalcony'),id:str}),
  obj({type:kind('migrateSite')}),
  obj({type:kind('editLevel'),levelId:str,command:{oneOf:floorCommands.map(byType)}}),
  obj({type:kind('addBuildingLevel'),buildingId:str,level:byType('addLevel')}),
  obj({type:kind('setLevelElevation'),levelId:str,elevation:integer,estimated:{type:'boolean'}}),
  obj({type:kind('upsertRoof'),buildingId:str,roof:{oneOf:[roofVariant({...roofFields,kind:kind('flat'),rise:{type:'number'}}),roofVariant({...roofFields,kind:kind('flat'),pitchDegrees:{type:'number'}}),roofVariant({...roofFields,rise:{type:'number'}}),roofVariant({...roofFields,pitchDegrees:{type:'number'}}),roofVariant({...hipFields,rise:{type:'number'}}),roofVariant({...hipFields,pitchDegrees:{type:'number'}})]}}),
  obj({type:kind('removeRoof'),buildingId:str,id:str})
);
const revision={type:'integer',minimum:0};
const handle={type:'string',pattern:'^[a-f0-9]{64}$'};
const selection={generation:revision,expectedActive:{type:['string','null']}};
const summary={type:'boolean',description:'Return only project identity, revision, undo availability and counts.'};
const page=obj({expectedProject:handle,expectedRevision:revision,offset:revision,limit:{type:'integer',minimum:1,maximum:100}});
const tools=[
  ...(registry?[
    {name:'project_image',description:'Render a local 960×640 orthographic cutaway PNG without changing selection. Walls cut at 1200 mm. Simplified solids. Azimuth in degrees, elevation 5–90, ignored for 2D. / Helyi, egyszerűsített alaprajz vagy térbeli metszet projektváltás nélkül.',inputSchema:obj({generation:revision,id:str,expectedProject:handle,expectedRevision:revision,levelId:str,view:{enum:['2d','3d']},azimuth:{type:'number'},elevation:{type:'number'}}),annotations:{readOnlyHint:true}},
    {name:'list_projects',description:'Local IDs, handles, revisions and selection generation. / Helyi projektek és verziók.',inputSchema:obj({}),annotations:{readOnlyHint:true}},
    {name:'create_project',description:'Create and select a uniquely named empty local project. / Új üres projekt létrehozása és kiválasztása.',inputSchema:obj({...selection,name:str}),annotations:{readOnlyHint:false}},
    {name:'select_project',description:'Select a listed target at its exact revision. / Projektváltás az azonosító és a revízió ellenőrzésével.',inputSchema:obj({...selection,id:str,expectedProject:handle,expectedRevision:revision}),annotations:{readOnlyHint:false}}
  ]:[]),
  {name:'get_assembly_layout',description:'Page through generated parts, sheet blanks or cutting stock. Start at offset 0. Local mm x along wall or ceiling, y up wall or along ceiling, d towards room. Stock cuts use sheet-local coordinates. / Elemek, táblák és szabásterv, 50 sor oldalanként.',inputSchema:obj({expectedProject:handle,expectedRevision:revision,levelId:{type:'string'},id:{type:'string'},section:{enum:['parts','sheets','stock']},offset:{type:'integer',minimum:0}}),annotations:{readOnlyHint:true}},
  {name:'get_assembly_takeoff',description:'Read assemblies, planned room and project takeoffs. Net quantities, waste, stock count and purchases include no prices. / Szerkezetek és tervezett mennyiségek.',inputSchema:obj({expectedProject:handle,expectedRevision:revision}),annotations:{readOnlyHint:true}},
  {name:'validate_project',description:'Read-only geometry checks. Optional commands preview. Clearance in mm is a design preference, not a code requirement. / Geometriai ellenőrzés mentés nélkül, opcionális parancsokkal. A szabad méret tervezési beállítás.',inputSchema:obj({expectedProject:handle,expectedRevision:revision,clearance:{type:'integer',minimum:1,maximum:5000},commands:{type:'array',maxItems:50,items:command}},['expectedProject','expectedRevision']),annotations:{readOnlyHint:true}},
  {name:'validate_assembly',description:'Preview one proposed assembly change and takeoff without saving. / Kiosztás ellenőrzése mentés nélkül.',inputSchema:obj({expectedProject:handle,expectedRevision:revision,command:{oneOf:assemblyCommands(obj,kind)}}),annotations:{readOnlyHint:true}},
  {name:'get_construction_catalog',description:'Read the project construction catalog, version 1. No inferred material properties. / A terv szerkezeti anyagai és rétegrendjei.',inputSchema:obj({}),annotations:{readOnlyHint:true}},
  {name:'get_object_catalog',description:'Object families, dimensions, variants and technical parameter schemas (generic estimates).',inputSchema:obj({}),annotations:{readOnlyHint:true}},
  {name:'get_opening_catalog',description:'Opening templates and conventions / Nyílászáróminták és jelölések',inputSchema:obj({}),annotations:{readOnlyHint:true}},
  {name:'get_project',description:'Use summary=true for counts or page for revision-checked objects in insertion order. Read the selected local project and revision. site is the schema 2 document, building the compatibility view. modelSchema is the persisted version. Level IDs are site-wide, roof IDs local to a building. Use walls for ground and levelWalls for other floors. Geometry coordinates and room bounds are wall centre-line integer millimetres; displayed room dimensions are clear internal sizes. Engineering compliance is not verified.',inputSchema:obj({summary,page},[]),annotations:{readOnlyHint:true}},
  {name:'get_history',description:'Read the most recent 50 revision records.',inputSchema:obj({}),annotations:{readOnlyHint:true}},
  {name:'apply_commands',description:'Atomically apply 1–50 validated building commands to the exact expected revision. Coordinates in mm: x right, y down, z up from level. Object origin is the unrotated minimum x/y/z corner. Front +y, degrees clockwise in plan around that corner. Footprint follows local width and depth. Ports are catalog metadata, not inferred pipe positions. addObjectGroup accepts up to 500 addObject items per group, 2000 objects per project. For a wood-slider specify mountSide and slideSide without opensInto. For a hinged interior door set opensInto to the destination room ID and use side-hung inward, hingeSide seen from that room. setWallSpec overrides physical thickness and category, party means adjoining dwelling, null clears. upsertIndoorPool cuts the specified room slab at level elevation. Centre x/y, outside width along x, length along y, depth down to basin floor, freeboard down to water, ladder at positive y. Reserve the space below. upsertLift uses shaft centre x/y, outside dimensions, clear cabin dimensions and main building level IDs for stops. upsertStaircase uses origin at bottom midpoint, heading clockwise from +x. Endpoints by levelId or absolute elevation, or from terrain. Segments run (going per tread), arc (walkline radius, total signed degrees), landing (length, turn degrees). For ramps set mode=ramp. Slope is rise divided by combined run and arc length excluding landings. Optional openingGuard at upper level, omit edge indices (0 lower cross edge then tread rail edges in order). Rise is endpoint difference divided by total count. No structural or code certification. upsertBalcony uses convex outline, first edge along the host exterior wall covering doorId. Other edges extend outwards, railEdges zero-based except 0. Top = level elevation + offset in mm. Layers sum to thickness. Supported columns run from absolute baseElevation to slab underside. Only roof-terrace requires lowerRoomId at underside. setPlinthFinish sets terrain.plinth on an existing site or null for estimated stone. Garden catalog entries are terrain.objects (kind from item id, centre in mm, clockwise angle, estimated). setTerrain replaces the parcel and optional publicSpace. Terrace and step surfaces require absolute elevation in mm per tread. Read the project handle, revision and site.buildings first. Writes migrate to model schema 2. editLevel wraps a floor command for any level. addBuildingLevel wraps addLevel. Optional upsertRoof finish is visual, separate from the underside-referenced assembly. Roof coordinates and absolute eaveElevation in mm, rise above eave or pitchDegrees from horizontal, ridgeAxis along x or y. flat accepts zero rise or a single slope rising across the axis toward positive coordinates. hip requires a centered ridgeLength in mm shorter than the roof including overhang. gable spans its full length. Roofs remain independent of level edits. setWallFace replaces ordered patches on outside or room:<id>, start/end from wall.a along centreline, bottom/top above floor in mm, omitted limits span face. upsertAssembly replaces one level-scoped assembly. Interior lining adds depth on the room side. To detail an already included finish without changing geometry use included {source: wallLayers or composite, count: contiguous room-side finish layers, typeId: required only for composite}. Known thickness must sum to depth. Use all layers for a partition or suspended ceiling. Partition uses an existing shared wall of matching thickness. Ceiling depth includes the cavity below the structural plane. Dimensions in mm, allowance in percent. removeAssembly removes by levelId and id. upsertBuildingMaterial optional lambda W/(m K), density kg/m³, specificHeat J/(kg K), mu dimensionless. upsertComposite orders skins from first room out or top down. Unknown thickness must be null. assignComposite replaces selection or clears with null. Wall owner=level ID, id=wall ID, reference centre. Slab/ceiling owner=level ID, id=room ID, reference top/bottom. For a suspended ceiling use reference suspended. Its full thickness including void lowers only this room clear height, leaving structural levels unchanged. Roof owner=building ID, reference underside. Balcony/stairs owner=site, reference top. Selection thickness in mm must fit existing geometry. Optional override replaces the entire skin list for this instance. setCeilingFinish is visual only. setWallLayers replaces layers from first room outward, known and estimated thicknesses must total wall thickness if complete. setFloorFinish replaces room finish. setChimneyFinish takes chimney id and finish or null and preserves structural material. Optional finish scale multiplies unit size, grout is joint width in mm before scaling, relief is visual bump strength 0-10, roughness 0-1. Use ground or level id, repeat width/height in mm, angle degrees, empty lists or null finish to clear. addBay inserts a circular outward bay into an exterior wall; dimensions are estimated unless measured. addLevel adds an independent level footprint (negative elevation for basement, positive for attic/storey/garage); elevationEstimated marks provisional elevation. addOutbuilding creates an independent detached ground footprint without modifying the main house bounds; its room is specified by wall centreline coordinates and its exterior thickness can be specified independently and height is provisionally inherited. setOutbuildingAttic defines the detached gable attic with north external ladder and door; upsertChimney stores a continuous vertical shaft from its base level to absolute top elevation, exterior dimensions in mm, optional known flue properties; addLevelOpening adds a door or window to a non-attic footprint; addOutbuildingOpening, updateOutbuildingOpening and removeOutbuildingOpening work on a specifically identified detached building; addExternalStair links a schematic exterior stair to a basement door. setRoomOutline replaces a room with a simple orthogonal boundary of absolute mm vertices; existing changed openings must be explicitly reassigned. splitRoom divides the chosen room at an offset along its x or y axis and preserves valid physical openings. upsertServiceSystem creates or replaces one complete logical system, with routes and devices; points use levelId and x/y/z millimetres, z relative to the named level, ground is ground. Estimated is explicit. No physical network connectivity/sizing/compliance is inferred. addObject/replaceObject/removeObject store one validated catalog instance; position uses level-relative mm and rotation degrees, linked service device may supply position instead. If any command is invalid nothing is saved. Structural and regulatory compliance is not verified.',inputSchema:obj({expectedProject:handle,expectedRevision:revision,commands:{type:'array',minItems:1,maxItems:50,items:command},summary},['expectedProject','expectedRevision','commands']),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false,openWorldHint:false}},
  {name:'undo',description:'Undo one committed change, creating a new revision. Read the project first.',inputSchema:obj({expectedProject:handle,expectedRevision:revision,summary},['expectedProject','expectedRevision']),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false,openWorldHint:false}}
];
const rpc=(id,result)=>({jsonrpc:'2.0',id,result});
const err=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const content=(value,isError=false)=>({content:[{type:'text',text:JSON.stringify(value)}],isError});
let initialized=false, negotiated=null;
function dispatch(m){
  if(!m || Array.isArray(m)||m.jsonrpc!=='2.0'||typeof m.method!=='string') return err(m?.id??null,-32600,'Invalid Request');
  if(m.id===undefined){
    if(m.method==='notifications/initialized' && negotiated) initialized=true;
    return;
  }
  const {id,method,params={}}=m;
  if(method==='ping')return rpc(id,{});
  if(method==='initialize'){
    if(initialized||negotiated) return err(id,-32600,'Already initialized');
    negotiated=legacy.includes(params.protocolVersion)?params.protocolVersion:legacy[0];
    return rpc(id,{protocolVersion:negotiated,capabilities,serverInfo});
  }
  if(method==='server/discover') return err(id,-32601,'Method not found');
  if(!initialized)return err(id,-32002,'Initialize the MCP connection first');
  if(method==='tools/list')return rpc(id,{tools});
  if(method!=='tools/call')return err(id,-32601,'Method not found');
  const name=params?.name,args=params?.arguments??{};
  if(!tools.some(t=>t.name===name))return err(id,-32602,'Unknown tool');
  try {
    if(registry&&['project_image','list_projects','create_project','select_project'].includes(name)){
      const keys=tools.find(t=>t.name===name).inputSchema.required;
      if(!args||Array.isArray(args)||typeof args!=='object'||Object.keys(args).length!==keys.length||keys.some(k=>!Object.hasOwn(args,k)))throw Error('invalid-arguments');
      if(name==='project_image'){
        const snapshot=registry.snapshot(args);
        const data=projectImage(snapshot.building,args).toString('base64');
        return rpc(id,{content:[{type:'image',mimeType:'image/png',data}]});
      }
      if(name==='list_projects')return rpc(id,content(registry.describe()));
      const {generation,id:projectId,name:label}=args;
      const request=name==='create_project'?{action:'create',generation,name:label}:{action:'select',generation,id:projectId};
      return rpc(id,content(registry.change(request,args)));
    }
    const keys=name==='validate_project'?['expectedProject','expectedRevision',...['commands','clearance'].filter(k=>Object.hasOwn(args,k))]:name==='get_assembly_layout'?['expectedProject','expectedRevision','levelId','id','section','offset']:name==='validate_assembly'?['expectedProject','expectedRevision','command']:name==='apply_commands'?['expectedProject','expectedRevision','commands']:name==='undo'||name==='get_assembly_takeoff'?['expectedProject','expectedRevision']:[];
    if(['get_project','apply_commands','undo'].includes(name)&&Object.hasOwn(args,'summary')){
      if(typeof args.summary!=='boolean')throw Error('invalid-arguments');
      keys.push('summary');
    }
    if(name==='get_project'&&Object.hasOwn(args,'page')){
      const p=args.page;
      if(args.summary||!p||Object.keys(p).length!==4||typeof p.expectedProject!=='string'||
        !Number.isSafeInteger(p.expectedRevision)||p.expectedRevision<0||
        !Number.isSafeInteger(p.offset)||p.offset<0||!Number.isInteger(p.limit)||p.limit<1||p.limit>100)throw Error('invalid-arguments');
      keys.push('page');
    }
    if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==keys.length||keys.some(k=>!Object.hasOwn(args,k)))throw new Error('invalid-arguments');
    const run=store=>{
    if(keys.includes('expectedProject') && args.expectedProject!==store.projectHandle) return rpc(id,content({code:'project-mismatch',message:'Read and confirm the selected project before editing.'},true));
    if(name==='validate_project'){
      const snapshot=store.read(),{commands=[],clearance=800}=args;
      if(args.expectedRevision!==snapshot.revision)return rpc(id,content({code:'revision-conflict'},true));
      if(!Number.isSafeInteger(clearance)||clearance<1||clearance>5000||!Array.isArray(commands)||commands.length>50)throw Error('invalid-arguments');
      const site=executeBatch(structuredClone(snapshot.site),commands.map(parseSiteCommand));
      const b=commands.length?readModel(writeSite(site)):snapshot.building;
      return rpc(id,content({revision:snapshot.revision,preview:!!commands.length,clearance,source:'clearance' in args?'user':'design-default',
        levels:levels(b).map(l=>({id:l.id,...inspectFloor(l.floor,placedObjects(b,l.id),clearance)}))}));
    }
    if(name==='get_assembly_layout'||name==='get_assembly_takeoff'||name==='validate_assembly'){
      if(name==='validate_assembly'&&!args.command)throw Error('invalid-command');
      return rpc(id,content(queryAssembly(store.read(),args)));
    }
    const value=name==='get_construction_catalog'?(store.read().site.construction??emptyConstruction()):name==='get_object_catalog'?{garden: gardenItems,categories,objects:objects.map(o=>({...o,technical:technicalSchema(o)}))}:name==='get_opening_catalog'?catalog:name==='get_project'?store.read():name==='get_history'?store.history():name==='undo'?store.undo(args.expectedRevision):store.apply(args.expectedRevision,args.commands);
    if(args.summary||args.page){
      const {projectHandle,revision,canUndo,site}=value;
      const objects=site.objects??[];
      const result={projectHandle,revision,canUndo,objectCount:objects.length,
        levelCount:site.buildings.reduce((n,b)=>n+b.levels.length,0)};
      if(args.page){
        const p=args.page;
        if(projectHandle!==p.expectedProject)return rpc(id,content({code:'project-mismatch'},true));
        if(revision!==p.expectedRevision)return rpc(id,content({code:'revision-conflict'},true));
        result.offset=p.offset;
        result.objects=objects.slice(p.offset,p.offset+p.limit);
      }
      return rpc(id,content(result));
    }
    return rpc(id,content(value));
    };
    return registry?registry.active(run):run(pinned);
  }catch(error){return rpc(id,content({code:error.code??'invalid-request',message:error.message},true));}
}
// Bound incomplete lines before decoding. Discard oversized frames through LF
// so a following request on the same connection can still be processed.
async function* requests(input){
  const max=4*1024*1024;
  let parts=[],size=0;
  for await(const chunk of input){
    let start=0;
    while(start<chunk.length){
      const end=chunk.indexOf(10,start);
      const part=chunk.subarray(start,end<0?chunk.length:end);
      size+=part.length;
      if(size<=max)parts.push(part);
      else parts=[];
      if(end<0)break;
      yield size>max?null:Buffer.concat(parts,size).toString();
      parts=[];size=0;start=end+1;
    }
  }
  if(size)yield size>max?null:Buffer.concat(parts,size).toString();
}
for await(const line of requests(process.stdin)){
  let response;
  if(line===null)response=err(null,-32600,'Request too large');
  else {try {response=dispatch(JSON.parse(line));}catch{response=err(null,-32700,'Parse error');}}
  if(!response)continue;
  let output=JSON.stringify(response);
  if(Buffer.byteLength(output)>32*1024*1024){
    output=JSON.stringify(err(response.id,-32001,'Response too large. Check get_project with summary=true before retrying any write.'));
  }
  if(!process.stdout.write(output+'\n'))await once(process.stdout,'drain');
}
pinned?.close();registry?.close();
