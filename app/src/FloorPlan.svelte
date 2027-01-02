<script lang="ts">
  import {planSymbol} from './model/object-catalog/symbol.mjs';
  import {laundryPlanObjects,type PlacedObject} from './model/placed-objects';
  import {markings} from './model/materials/geometry';
  import AssemblyPlan from './AssemblyPlan.svelte';
  import {floorLayouts} from './model/assembly/report';
  import {roomHeight} from './model/assembly/host';
  import {section,type Construction} from './model/materials/composites';
  import {skinBoundary} from './model/materials/geometry';
  import {floorFinish} from './model/materials/model';
  import TerrainPlan from "./TerrainPlan.svelte";
  import { sliderPose, divisions } from './model/catalog';
  import { outerBoundsOf, wallsOf, pointAlong, wallPath, wallStrokePaths, roomNetArea, netRoomDimensions, displayRoomOutline, roomLabelBox, openingFrame, openingLeaves, type AtticAccess, type Building,type ChimneyView,annexLadderPlans, externalStairPlans } from './model/building';
  import {avoidFurniture,roomAnnotation,dimensionGeometry,clearRoomFaces,faceDimension,arrangeDimensions,textBox,wallLabelObstacles,defaultAnnotations,type AnnotationOptions,type DimensionSpec} from './model/annotations';
  import {kindLabel,routeColor,type ServiceView} from './model/services';
  import type {Balcony} from "./model/platform";
  import type {StairPlan} from './model/staircase';
  let { indoorPools=[],lifts=[],findings=[],construction,levelId='ground',staircases=[],balconies=[],zoom=1,electrical=false,building, selected, roomLabel, select, locale, accesses=[],services={routes:[],devices:[]},schematic=false,stairs=[],annotations=defaultAnnotations,objects=[],chimneys=[],annexLadders=[] }: {indoorPools?:import('./model/indoor-pool').IndoorPool[];lifts?:import('./model/lift').LiftPlan[];findings?:import('./model/clearance').Finding[];construction?:Construction;staircases?:StairPlan[];levelId?:string;balconies?:Balcony[];zoom?:number;electrical?:boolean;building:Building; selected:string; roomLabel:(id:string)=>string;select:(id:string)=>void;locale:string;accesses?:AtticAccess[];services?:ServiceView;schematic?:boolean;stairs?:ReturnType<typeof externalStairPlans>;annotations?:AnnotationOptions;objects?:PlacedObject[];chimneys?:ChimneyView[];annexLadders?:ReturnType<typeof annexLadderPlans>}=$props();
  let bounds=$derived.by(()=>{const b=outerBoundsOf(building),points=[...staircases.flatMap(s=>s.treads.flatMap(t=>t.outline)),...balconies.flatMap(s=>s.outline),...(building.terrain?.publicSpace?.boundary??[]),...(building.terrain?.boundary??[]),...services.routes.flatMap(r=>[r.a,r.b]),...services.devices.map(d=>d.position),...stairs.flatMap(s=>[...s.landing,...s.flight]),...annexLadders.flatMap(s=>[{x:s.x,y:s.y},{x:s.x+s.width,y:s.y+s.depth}])];if(!points.length)return b;const x=Math.min(b.x,...points.map(p=>p.x)),y=Math.min(b.y,...points.map(p=>p.y));return {...b,x,y,width:Math.max(b.x+b.width,...points.map(p=>p.x))-x,height:Math.max(b.y+b.height,...points.map(p=>p.y))-y};});
  let walls=$derived(wallsOf(building));

  let font=$derived(Math.max(110,Math.min(300,Math.max(bounds.width,bounds.height)/75)));
  const units=(mm:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(mm/1000)+' m';
  const area=(m2:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(m2)+' m²';
  let pixelsWide=$state(1),pixelsHigh=$state(1);
  let occupied=$derived(annotations.objects?objects.filter(o=>o.parts.length).map(o=>{
    const a=o.item.rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const xs:number[]=[],ys:number[]=[];
    for(const p of o.parts)for(const x of [p.x,p.x+p.w])for(const y of [p.y,p.y+p.d]){
      xs.push(o.position.x+x*c-y*s);ys.push(o.position.y+x*s+y*c);
    }
    return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
  }):[]);
  function heightLabel(id:string){
    const owner=levelId==='ground'?building.outbuildings?.find(o=>o.floor.rooms.some(r=>r.id===id)):undefined;
    const h=owner?.floor.wallHeight??building.wallHeight;
    const clear=roomHeight(owner?.floor??building,construction,owner?.id??levelId,id);
    return clear===h?undefined:(locale==='hu'?'Belmagasság ':'Clear height ')+units(clear);
  }
  let labels=$derived(building.rooms.map(r=>{const box=roomLabelBox(r,walls),net=netRoomDimensions(r,building.wallThickness,walls);return {id:r.id,...avoidFurniture(box,roomAnnotation(box,roomLabel(r.id),area(roomNetArea(building,r,walls)),net?`${units(net.width).replace(' m','')} × ${units(net.depth)}`:null,font*1.15,annotations,heightLabel(r.id)),occupied)};}));
  let placedDimensions=$derived.by(()=>{const specs:DimensionSpec[]=[];const sizeFor=(length:number,label:string)=>Math.max(115,Math.min(font*.74,length/Math.max(4,label.length*.60)));
    if(annotations.walls)for(const r of building.rooms)for(const f of clearRoomFaces(building,r.id,walls)){const label=`${f.curve?(locale==='hu'?'ív ':'arc '):''}${units(f.length)}`;const outer=-(f.thickness+230);const preferred=f.exterior?[outer,outer-230,outer-460,outer-690,220,440,660,880,1100]:[220,400,580,760,940,1120,1300,1500];specs.push({id:f.id,label,size:sizeFor(f.length,label),preferred,geometry:o=>faceDimension(f,o)});}
    if(annotations.openings)for(const w of walls)for(const o of building.openings.filter(o=>o.wallId===w.id)){const label=`${units(o.width).replace(' m','')} × ${units(o.height)}`;specs.push({id:'opening:'+o.id,label,size:sizeFor(o.width,label),preferred:[220,440,660,880,1100,1320,1540,1760],geometry:dist=>dimensionGeometry(building,w,o.offset,o.offset+o.width,dist)});}
    const obstacles=labels.flatMap(r=>r.lines.map(l=>textBox(l.text,l.size,{x:r.box.x+r.box.width/2,y:l.y-l.size*.35})));const structures=annotations.accesses?[...accesses.map(a=>({left:a.x-50,right:a.x+a.width+50,top:a.y-50,bottom:a.y+a.depth+50})),...stairs.map(s=>{const ps=[...s.landing,...s.flight];return {left:Math.min(...ps.map(p=>p.x))-50,right:Math.max(...ps.map(p=>p.x))+50,top:Math.min(...ps.map(p=>p.y))-50,bottom:Math.max(...ps.map(p=>p.y))+50};})]:[];return arrangeDimensions(specs,obstacles,[...wallLabelObstacles(walls),...structures]);});
  let margin=$derived(Math.max(building.terrain?1600:650,...placedDimensions.flatMap(d=>[bounds.x-d.box.left,d.box.right-(bounds.x+bounds.width),bounds.y-d.box.top,d.box.bottom-(bounds.y+bounds.height)]).map(v=>Math.max(0,v)+200)));
  const electricalKind=(kind:string)=>kind==='switch'||kind==='outlet';
  let icons=$derived([
    ...services.devices.filter(d=>electricalKind(d.device.kind)).map(d=>({kind:d.device.kind,at:d.position})),
    ...objects.filter(o=>electrical&&electricalKind(o.item.type)&&!o.item.link).map(o=>({kind:o.item.type,at:o.position}))
  ]);
  let iconSize=$derived(Math.max(100,10*Math.max((bounds.width+2*margin)/Math.max(1,pixelsWide),(bounds.height+2*margin)/Math.max(1,pixelsHigh))/zoom));
</script>
<svg bind:clientWidth={pixelsWide} bind:clientHeight={pixelsHigh} class="plan" viewBox={`${bounds.x-margin} ${bounds.y-margin} ${bounds.width+2*margin} ${bounds.height+2*margin}`} aria-label={locale==='hu'?'Méretezett alaprajz':'Dimensioned floor plan'}>
  <defs>
    {#each construction?.materials??[] as mat}
      <pattern id={'skin-'+mat.id} width="65" height="65" patternUnits="userSpaceOnUse">
        <rect width="65" height="65" fill={mat.color}/>
        {#if mat.hatch==='dots'}<circle cx="32" cy="32" r="8" fill="#192d31" opacity=".55"/>
        {:else if mat.hatch!=='solid'}<path d={mat.hatch==='cross'?'M0 0L65 65M65 0L0 65':'M0 65L65 0'} stroke="#192d31" stroke-width="7" opacity=".48"/>{/if}
      </pattern>
    {/each}
  </defs>
  <defs><pattern id="grid" width="500" height="500" patternUnits="userSpaceOnUse"><path d="M500 0H0V500" fill="none" stroke="var(--border)" stroke-width="8"/></pattern></defs>
  <rect x={bounds.x-margin} y={bounds.y-margin} width={bounds.width+2*margin} height={bounds.height+2*margin} fill="url(#grid)"/>
  {#if building.terrain?.publicSpace}<TerrainPlan terrain={building.terrain.publicSpace} {locale} objects={annotations.objects}/>{/if}
  {#if building.terrain}<TerrainPlan terrain={building.terrain} {locale} objects={annotations.objects}/>{/if}
  <g opacity={schematic?.38:1}>
  {#each building.rooms as r(r.id)}
    {const finish=$derived(floorFinish(building,r.id))}
    {const net=$derived(netRoomDimensions(r,building.wallThickness,walls))}
    <g role="button" tabindex="0" aria-label={roomLabel(r.id)} aria-pressed={selected===r.id} onclick={()=>select(r.id)} onkeydown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(r.id);}}}>
      <polygon style:fill={finish?.color} style:fill-opacity={finish?(selected===r.id ? .6 : .32):undefined} points={displayRoomOutline(building,r).map(p=>`${p.x},${p.y}`).join(' ')} class={["room",{chosen:selected===r.id}]}/>
      <title>{heightLabel(r.id)?heightLabel(r.id)+' · ':''}{finish?finish.material+" · ":""}{roomLabel(r.id)} · {area(roomNetArea(building,r,walls))}{net?` · ${units(net.width)} × ${units(net.depth)}`:''}</title>

    </g>

  {/each}
  {#each balconies as s}
    <g pointer-events="none">
      <title>{locale==='hu'?'Erkély':'Balcony'} · {s.id} {s.estimated?'≈':''}</title>
      <polygon points={s.outline.map(p=>p.x+','+p.y).join(' ')} fill={s.finish.color} stroke="#695e52" stroke-width="20"/>
      {#each s.railEdges as i}
        {const a=$derived(s.outline[i])}
        {const d=$derived(s.outline[(i+1)%s.outline.length])}
        <line x1={a.x} y1={a.y} x2={d.x} y2={d.y} stroke={s.rail==='glass'?'#477f94':'#303e44'} stroke-width="65"/>
      {/each}
      {#each s.columns as c}<rect x={c.x-c.width/2} y={c.y-c.width/2} width={c.width} height={c.width} fill="#545454"/>{/each}
    </g>
  {/each}
  {#if annotations.objects}
  {#each laundryPlanObjects(objects) as {object,stacked}(object.item.id)}
    {const symbol=$derived(planSymbol(object.item.type,object.item.parameters))}
    <g class="placed-object" transform={`translate(${object.position.x} ${object.position.y}) rotate(${object.item.rotation})`} pointer-events="none">
      <title>{object.label.split('|')[locale==='hu'?0:1]} · {object.item.id}</title>
      {#if symbol}
        {#each symbol as path}<path d={path.d} fill={path.fill} stroke={path.stroke} stroke-width={path.strokeWidth} stroke-linejoin="round"/>{/each}
        {#if object.item.type==='washer'||object.item.type==='dryer'}
          {const cx=$derived(Number(object.item.parameters.width)/2)}
          {const cy=$derived(Number(object.item.parameters.depth)*.47)}
          <text x={cx} y={cy} transform={`rotate(${-object.item.rotation} ${cx} ${cy})`} text-anchor="middle" dominant-baseline="central" fill="#49534f" font-size={Math.min(95,cx*.33)} font-weight="600">{stacked?(locale==='hu'?'M+SZ':'W+D'):object.item.type==='washer'?(locale==='hu'?'M':'W'):(locale==='hu'?'SZ':'D')}</text>
        {/if}
      {:else}
      {#each [...object.parts].sort((a,b)=>a.z+a.h-b.z-b.h) as part}
        {#if part.oval}<ellipse cx={part.x+part.w/2} cy={part.y+part.d/2} rx={part.w/2} ry={part.d/2} fill={part.color} opacity={part.opacity}/>
        {:else}<rect x={part.x} y={part.y} width={part.w} height={part.d} fill={part.color} opacity={part.opacity}/>{/if}
      {/each}
      {/if}
    </g>
  {/each}
  {/if}
  {#each staircases as s}
    {const down=$derived(levelId===s.to.id&&s.to.zone!==s.from.zone)}
    {const start=$derived(down?s.path.at(-1)!:s.path[0])}
    <g pointer-events="none">
      <title>{s.spec.id} · {s.spec.mode?(s.slope*100).toFixed(1)+'%':s.count+' × '+Math.round(s.rise)+' mm'} {s.spec.estimated?'≈':''}</title>
      {#each s.treads as step}
        <polygon points={step.outline.map(p=>p.x+','+p.y).join(' ')} fill={s.spec.finish.color} stroke="#3b443e" stroke-width="16"/>
      {/each}
      {#if s.spec.platform}
        {const lift=$derived(s.spec.platform)}
        {const end=$derived(lift.park==='top'?s.path.at(-1)!:s.path[0])}
        <circle cx={end.x} cy={end.y} r="230" fill="#16496c"/>
        <text x={end.x} y={end.y+80} text-anchor="middle" fill="white" font-size="240">P</text>
      {/if}
      {#if down}
        {#each s.guards as [a,b]}<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#406378" stroke-width="55"/>{/each}
      {/if}
      <polyline points={s.path.map(p=>p.x+','+p.y).join(' ')} stroke="#254837" stroke-width="30" fill="none" stroke-dasharray="70 28"/>
      <text x={start.x} y={start.y} text-anchor="middle" font-size="190" font-weight="bold" stroke="#fff" stroke-width="36" paint-order="stroke" fill="#204339">{down?(locale==='hu'?'↓ Le':'↓ Down'):(locale==='hu'?'↑ Fel':'↑ Up')} {s.spec.mode?(s.slope*100).toFixed(1)+'%':''}</text>
    </g>
  {/each}
  {#each wallStrokePaths(building,walls) as stroke(stroke.id)}
    <path d={stroke.path} fill="none" stroke="var(--text)" stroke-width={stroke.thickness} stroke-linecap="square" stroke-linejoin="round" pointer-events="none"/>
  {/each}
  {#if building.assemblies?.length}
    <AssemblyPlan items={floorLayouts(building).filter(l=>!l.spec.included&&l.spec.phase!=='remove'&&l.spec.kind!=='ceiling'&&l.spec.kind!=='partition')}
      flags={{finish:true,boards:false,frame:false,insulation:false,layer:0}}/>
  {/if}
  {#each walls as w(w.id)}
    {#each section(construction,'wall',levelId,w.id) as band}
      <polygon points={skinBoundary(building,w,0,w.length,band.from,band.to).map(p=>p.x+','+p.y).join(' ')}
        fill={'url(#skin-'+band.material.id+')'} stroke="var(--text)" stroke-width="5" pointer-events="none">
        <title>{band.material.name} · {band.to-band.from} mm</title>
      </polygon>
    {/each}
    {#each markings(building,w) as mark}
      <path d={mark.path} stroke={mark.color} stroke-width={mark.width} fill="none"><title>{mark.label}</title></path>
    {/each}
    {#each building.openings.filter(o=>o.wallId===w.id) as o(o.id)}
      {const a=$derived(pointAlong(w,o.offset))}
      {const b=$derived(pointAlong(w,o.offset+o.width))}
      <path d={wallPath(w,o.offset,o.offset+o.width)} fill="none" stroke="var(--surface)" stroke-width={w.thickness+15} stroke-linejoin="round" pointer-events="none"/>
      {#if o.kind==='window'}
        {const frame=$derived(openingFrame(building,w,o,80))}
        <line x1={frame.a.x} y1={frame.a.y} x2={frame.b.x} y2={frame.b.y} stroke="#5d9bb4" stroke-width={Math.min(80,w.thickness*.38)} pointer-events="none"/>
        {#if o.framePosition==='exterior-face'}
          <line x1={a.x} y1={a.y} x2={frame.a.x} y2={frame.a.y} stroke="var(--text)" stroke-width="24" pointer-events="none"/>
          <line x1={b.x} y1={b.y} x2={frame.b.x} y2={frame.b.y} stroke="var(--text)" stroke-width="24" pointer-events="none"/>
        {/if}
      {:else if o.kind==='door'}
        {const frame=$derived(openingFrame(building,w,o,80))}
        <line x1={frame.a.x} y1={frame.a.y} x2={frame.b.x} y2={frame.b.y} stroke="#719181" stroke-width="28" stroke-dasharray="80 50" pointer-events="none"/>
      {/if}
      {#if o.operation && 'frameWidth' in o.operation}
        {const profile=$derived(o.operation)}
        {const ends=$derived(openingFrame(building,w,o))}
        <g transform={`translate(${ends.a.x} ${ends.a.y}) rotate(${Math.atan2(ends.b.y-ends.a.y,ends.b.x-ends.a.x)*180/Math.PI})`} fill={profile.color} pointer-events="none">
          {#if profile.type==='wood-slider'}
            {const pose=$derived(sliderPose(w,o,1,building))}
            <g transform={`translate(0 ${pose.y})`}>
              <rect width={o.width} height={profile.frameDepth} y={-profile.frameDepth/2}/>
              <rect x={pose.x} width={o.width} height={profile.frameDepth} y={-profile.frameDepth/2} fill="none" stroke={profile.color} stroke-width="12" stroke-dasharray="50 25"/>
              <path transform={`translate(${o.width/2} ${pose.side*130}) scale(${pose.direction} 1)`} d="M-150 0H150L80 -50M150 0L80 50" fill="none" stroke={profile.color} stroke-width="20"/>
            </g>
          {:else}
          {#each [profile.frameWidth/2,...divisions(o.width,profile.type==='fixed'?profile.columns:1,profile.frameWidth),o.width-profile.frameWidth/2] as x}
            <rect x={x-profile.frameWidth/2} y={-profile.frameDepth/2} width={profile.frameWidth} height={profile.frameDepth}/>
          {/each}
          {/if}
          {#if profile.type==='garage'}
            <rect x={profile.frameWidth} y="-35" width={o.width-2*profile.frameWidth} height="70"/>
            <path d={`M0 120H${o.width}`} stroke={profile.color} stroke-width="20" stroke-dasharray="75 35"/>
          {:else if profile.type==='sliding'}
            <path d={`M0 -35H${o.width/2} M${o.width/2} 35H${o.width}`} stroke={profile.color} stroke-width="40"/>
            <path transform={`translate(${o.width/2} 155) scale(${profile.slideSide==='right'?1:-1} 1)`} d="M-180 0H180L100 -65M180 0L100 65" stroke={profile.color} stroke-width="22" fill="none"/>
          {:else if profile.type==='tilt'}
            <path d={`M${o.width/2-80} -65 l80 130 80 -130`} fill="none" stroke={profile.color} stroke-width="24"/>
          {/if}
        </g>
      {/if}
      {#each openingLeaves(building,w,o,80) as leaf}
        {const radius=$derived(Math.hypot(leaf.latch.x-leaf.hinge.x,leaf.latch.y-leaf.hinge.y))}
        <path d={`M${leaf.hinge.x} ${leaf.hinge.y}L${leaf.tip.x} ${leaf.tip.y} M${leaf.latch.x} ${leaf.latch.y}A${radius} ${radius} 0 0 ${leaf.sweep} ${leaf.tip.x} ${leaf.tip.y}`} fill="none" stroke={o.kind==='window'?'#5d9bb4':'#719181'} stroke-width="24" stroke-dasharray={leaf.passive||o.kind==='window'?'70 40':undefined} pointer-events="none"/>
      {/each}
    {/each}
  {/each}
  {#each chimneys as c(c.id)}
    <g class="chimney" pointer-events="none">
      <title>{c.name} · {units(c.width)} × {units(c.depth)}{c.dimensionsEstimated?(locale==='hu'?' · becsült':' · estimated'):''}</title>
      <rect x={c.x-c.width/2} y={c.y-c.depth/2} width={c.width} height={c.depth} fill="#b9a998" stroke="#514b43" stroke-width="25" stroke-dasharray={c.dimensionsEstimated?'45 25':undefined}/>
      <path d={`M${c.x-c.width/2} ${c.y-c.depth/2}L${c.x+c.width/2} ${c.y+c.depth/2} M${c.x+c.width/2} ${c.y-c.depth/2}L${c.x-c.width/2} ${c.y+c.depth/2}`} stroke="#514b43" stroke-width="15"/>
    </g>
  {/each}
  {#each placedDimensions as dim(dim.id)}
    <g class="dimension-string"><title>{dim.label}</title>
      <polyline points={dim.g.path.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke-width="18"/>
      {#each dim.g.witness as l}<line x1={l[0].x} y1={l[0].y} x2={l[1].x} y2={l[1].y} stroke-width="15"/>{/each}
      {#each dim.g.ends as p}<circle cx={p.x} cy={p.y} r="25"/>{/each}
      {#if dim.leader}<polyline points={dim.leader.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke-width="15" stroke-dasharray="65 35"/>{/if}
      <text class="wall-length" x={dim.g.text.x} y={dim.g.text.y} font-size={dim.size} text-anchor="middle" dominant-baseline="central" transform={`rotate(${dim.g.angle} ${dim.g.text.x} ${dim.g.text.y})`}>{dim.label}</text>
    </g>
  {/each}
  {#if annotations.accesses}
  {#each accesses as access(access.id)}
    <g>
      <title>{locale==='hu'?'Padlásfeljáró · méret és lenyitási hely ellenőrizendő':'Attic access · verify size and deployment clearance'}</title>
      <rect x={access.x} y={access.y} width={access.width} height={access.depth} fill="#b8cdbb44" stroke="#719181" stroke-width="28" stroke-dasharray="75 40"/>
      <line x1={access.x} y1={access.y+(access.hingeSide==='south'?access.depth:0)} x2={access.x+access.width} y2={access.y+(access.hingeSide==='south'?access.depth:0)} stroke="#496c56" stroke-width="40"/>
      {#each [0.2,0.4,0.6,0.8] as fraction}
        <line x1={access.x+access.width*.15} y1={access.y+access.depth*fraction} x2={access.x+access.width*.85} y2={access.y+access.depth*fraction} stroke="#719181" stroke-width="20"/>
      {/each}
    </g>
  {/each}
  {#each annexLadders as ladder(ladder.id)}<g><title>{locale==='hu'?'Kültéri padláslétra – becsült':'External attic ladder – estimated'}</title>
    <rect x={ladder.x} y={ladder.y} width={ladder.width} height={ladder.depth} fill="#b8cdbb44" stroke="#719181" stroke-width="25" stroke-dasharray="65 35"/>
    {#each [.2,.4,.6,.8] as f}<line x1={ladder.x} y1={ladder.y+ladder.depth*f} x2={ladder.x+ladder.width} y2={ladder.y+ladder.depth*f} stroke="#719181" stroke-width="18"/>{/each}
  </g>{/each}
  {#each stairs as stair(stair.id)}<g><title>{locale==='hu'?'Külső pincelejáró – vázlatos, nem méretezett lépcső':'Exterior basement stairs – schematic, not dimensioned'}</title>
    <polygon points={stair.landing.map(p=>`${p.x},${p.y}`).join(' ')} fill="#a5bba544" stroke="#587963" stroke-width="35" stroke-dasharray="90 60"/>
    <polygon points={stair.flight.map(p=>`${p.x},${p.y}`).join(' ')} fill="#a5bba53d" stroke="#587963" stroke-width="35" stroke-dasharray="90 60"/>
    {#each stair.steps as step}<line x1={step[0].x} y1={step[0].y} x2={step[1].x} y2={step[1].y} stroke="#587963" stroke-width="25"/>{/each}
    <text x={stair.landing[0].x+170} y={stair.landing[0].y-120} font-size={font}>{locale==='hu'?'Pincelejáró':'Basement stairs'}</text>
  </g>{/each}
  {/if}
  </g>
  {#each services.routes as r,i (r.systemId+':'+r.route.id+':'+i)}
    <g>
      <title>{r.systemName} · {kindLabel(r.route.kind,locale==='hu')} · {kindLabel(r.route.placement,locale==='hu')} · z {units(r.a.z)} → {units(r.b.z)}{r.route.estimated?(locale==='hu'?' · becsült':' · estimated'):''}</title>
      <line x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} stroke={routeColor(r.systemKind,r.route.kind)} stroke-width="62" stroke-linecap="round" stroke-dasharray={r.route.estimated?'165 90':undefined}/>
      {#if r.crossLevel||r.a.x===r.b.x&&r.a.y===r.b.y}<circle cx={r.a.x} cy={r.a.y} r="105" fill="var(--surface)" stroke={routeColor(r.systemKind,r.route.kind)} stroke-width="38"/><text x={r.a.x} y={r.a.y+48} font-size="120" text-anchor="middle">↕</text>{/if}
    </g>
  {/each}
  {#each (annotations.objects?services.devices.filter(d=>!electricalKind(d.device.kind)&&!objects.some(o=>o.item.link?.systemId===d.systemId&&o.item.link.deviceId===d.device.id)):[]) as d (d.systemId+':'+d.device.id)}
    <g><title>{d.device.name} · {kindLabel(d.device.kind,locale==='hu')} · z {units(d.position.z)}{d.device.estimated?(locale==='hu'?' · becsült':' · estimated'):''}</title>
      <rect x={d.position.x-160} y={d.position.y-115} width="320" height="230" rx="25" fill="var(--surface)" stroke={['heating','cooling','ventilation'].includes(d.systemKind)?'#bd5937':'#7752c2'} stroke-width="38" stroke-dasharray={d.device.estimated?'65 40':undefined}/>
      <text x={d.position.x} y={d.position.y+45} text-anchor="middle" font-size="110">{kindLabel(d.device.kind,locale==='hu').slice(0,3).toUpperCase()}</text>
      <text x={d.position.x+210} y={d.position.y-85} font-size={font}>{d.device.name}</text>
    </g>
  {/each}
  <!-- Annotation paint order is deliberately after all symbols and geometry. -->
  <g class="room-annotations" opacity={schematic?.72:1} pointer-events="none">
  {#each labels as item(item.id)}
    {#each item.lines as line}
      <text class={{dimension:line.weight<600}} x={item.box.x+item.box.width/2} y={line.y} font-size={line.size} font-weight={line.weight} text-anchor="middle">{line.text}</text>
    {/each}
  {/each}
  </g>
  {#each icons as icon}
    <g transform={`translate(${icon.at.x} ${icon.at.y}) scale(${iconSize/10})`} stroke="#42227b" stroke-width="2" fill="white">
      <title>{kindLabel(icon.kind,locale==='hu')}</title>
      <circle r="9" stroke="white" stroke-width="5"/><circle r="9"/>
      {#if icon.kind==='outlet'}
        <circle cx="-3" r="1.3" fill="#42227b"/><circle cx="3" r="1.3" fill="#42227b"/>
      {:else}
        <path d="M-4 4L4 -4M1 -4H4V-1" fill="none" stroke-width="2.5"/>
      {/if}
    </g>
  {/each}
  {#each indoorPools as s}
    <g transform={`translate(${s.x} ${s.y})`} pointer-events="none">
      <rect x={-s.width/2} y={-s.length/2} width={s.width} height={s.length} fill="#b5e7ed" stroke="#307e91" stroke-width="65"/>
      <path d={`M-230 ${s.length/2+110}v-410h460v410m0 -200h-460`} stroke="#294d54" stroke-width="36" fill="none"/>
      <text text-anchor="middle" font-size="145" fill="#204853">{locale==='hu'?'Vízmélység':'Water depth'} {s.depth-s.freeboard} mm</text>
    </g>
  {/each}
  {#each lifts as lift}
    {const s=$derived(lift.s)}
    <g transform={`translate(${s.x} ${s.y})`} pointer-events="none">
      <rect x={-s.width/2} y={-s.depth/2} width={s.width} height={s.depth} fill="#becdd1" stroke="#394a54" stroke-width="28"/>
      <rect x={-s.cabinWidth/2} y={lift.sign>0?s.depth/2-s.wall-s.cabinDepth:-s.depth/2+s.wall} width={s.cabinWidth} height={s.cabinDepth} fill="white" stroke="#546874" stroke-width="34"/>
      {#if s.stops.includes(levelId)}<rect x={-s.doorWidth/2} y={lift.sign*s.depth/2-s.wall/2} width={s.doorWidth} height={s.wall} fill="#467e6d"/>{/if}
      <text text-anchor="middle" font-size="190" fill="#274254">{locale==='hu'?'Lift':'Elevator'} ↕</text>
    </g>
  {/each}
  {#each findings as f,i}
    <g pointer-events="none">
      <circle cx={f.x} cy={f.y} r="145" fill="#b52437" stroke="white" stroke-width="16"/>
      <text x={f.x} y={f.y} text-anchor="middle" dominant-baseline="central" fill="white" font-size="145">{i+1}</text>
    </g>
  {/each}
</svg>
<style>
  .plan{width:100%;height:100%;min-height:320px;display:block;}
  .room{fill:var(--surface);stroke:transparent;cursor:pointer}
  .room.chosen{fill:#8caf9c36;}
  text{fill:var(--text);pointer-events:none}
  .dimension{fill:var(--muted)}
  .room-annotations text{paint-order:stroke;stroke:var(--surface);stroke-width:35;stroke-linejoin:round;}
  .dimension-string{color:#4a7768;stroke:currentColor;fill:currentColor;pointer-events:none}
  .wall-length{fill:#4a7768;paint-order:stroke;stroke:var(--surface);stroke-width:32;stroke-linejoin:round;font-weight:600;}
  g:focus-visible .room{stroke:#6f9884;stroke-width:35}
</style>
