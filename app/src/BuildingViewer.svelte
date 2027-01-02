<script lang="ts">
  import {liftPlans} from './model/lift';
  import {inspectFloor} from './model/clearance';
  let checking=$state(false);
  const issueLabels={route:['Egyenes út a helyiség közepéig','Direct route to room centre'],object:['Tárgyak','Objects'],wall:['Fal','Wall'],travel:['Ajtómozgás','Door travel'],approach:['Megközelítés','Approach'],width:['Szabad szélesség','Clear width']};
  import {onMount} from 'svelte';
  import {annexLadderPlans,allLevels,chimneyView,decode,roomNetArea,netRoomDimensions,wallsOf,outerBoundsOf,coreBoundsOf,siteGround,externalStairPlans,sampleBuilding,type Building} from './model/building';
  import {createEventParser} from './model/event-stream';
  import {copy,type Language} from './i18n';
  import {serviceView,serviceKinds,disciplineOf,kindLabel,routeColor,type Discipline,type ServiceKind} from './model/services';
  import {defaultAnnotations,clearRoomFaces,type AnnotationOptions} from './model/annotations';
  import {stairPlans} from './model/staircase';
  import {balconyPlans} from './model/platform';
  import {roomHeight} from './model/assembly/host';
  import {navigation,sessionKey,saveSession,carryWalk} from './model/presentation';
  import DrywallViewer from './DrywallViewer.svelte';
  import FloorPlan from './FloorPlan.svelte';
  import SpatialPreview from './SpatialPreview.svelte';
  import {placedObjects} from './model/placed-objects';
  import ThreeViewport from './ThreeViewport.svelte';
  let {dimension=$bindable(),style3d=$bindable(),drywall=false,language,view,discipline='architecture',mechanicalOverlay=false,electricalOverlay=false}:{dimension:'2d'|'3d';style3d:'real'|'sketch';drywall?:boolean;language:Language;view:'2d'|'3d'|'real3d';discipline?:Discipline;mechanicalOverlay?:boolean;electricalOverlay?:boolean}=$props();
  let serviceFilter=$state<ServiceKind|'all'>('all');
  $effect(()=>{if(serviceFilter!=='all'&&disciplineOf(serviceFilter)!==discipline)serviceFilter='all';});
  let t=$derived(copy[language]);
  let building=$state<Building>(sampleBuilding());
  let levelId=$state('ground');
  let levels=$derived(allLevels(building));
  let activeLevel=$derived(levels.find(l=>l.id===levelId));
  let activeAnnex=$derived(building.outbuildings?.find(o=>o.attic?.id===levelId));
  let chimneys=$derived(chimneyView(building,levelId));
  let annexLadders=$derived(annexLadderPlans(building,levelId));
  let activeObjects=$derived(levelId==='ground'
    ? [ ...placedObjects(building,levelId), ...(building.outbuildings??[]).flatMap(o=>placedObjects(building,o.id)) ]
    : placedObjects(building,levelId));
  let activeBuilding=$derived(activeLevel?.floor??siteGround(building));
  let stairs=$derived(externalStairPlans(building,levelId));
  let activeAccesses=$derived((building.accesses??[]).filter(a=>!activeLevel||a.levelId===activeLevel.id||activeLevel.elevation===0&&activeLevel.floor.rooms.some(r=>r.id===a.fromRoom)));
  let schematic=$derived(discipline!=='architecture'||mechanicalOverlay||electricalOverlay);
  let activeServices=$derived.by(()=>{const serviceLevels=[{id:'ground',elevation:0},...levels],systems=building.services??[];if(discipline!=='architecture')return serviceView(systems,serviceLevels,levelId,discipline,serviceFilter);const m=serviceView(systems,serviceLevels,levelId,mechanicalOverlay?'mechanical':'architecture'),e=serviceView(systems,serviceLevels,levelId,electricalOverlay?'electrical':'architecture');return {routes:[...m.routes,...e.routes],devices:[...m.devices,...e.devices]};});
  let legend=$derived([...new Map(activeServices.routes.map(r=>[r.systemKind+':'+r.route.kind,{kind:r.route.kind,system:r.systemKind,color:routeColor(r.systemKind,r.route.kind)}])).values()]);
  let physicalWalls=$derived(wallsOf(activeBuilding));
  let outer=$derived(outerBoundsOf(activeBuilding));
  let core=$derived(coreBoundsOf(activeLevel?.floor??building));
  let mainOuter=$derived(outerBoundsOf(activeLevel?.floor??building));
  let isAttic=$derived(activeLevel?.kind==='attic');
  let revision=$state<number|null>(null);
  let projectHandle=$state<string|null>(null);
  $effect(()=>{
    if(projectHandle&&!drywall&&!schematic)saveSession(sessionKey(projectHandle),{level:levelId,view});
  });
  let live=$state(false);
  let failed=$state(false),reason=$state('connection');
  const diagnostic:Record<string,[string,string]>={
    missing:['A projektfájl nem érhető el','Project file unavailable'],
    busy:['A helyi adatbázis foglalt','Local database busy'],
    read:['A projekt nem olvasható','Cannot read the project'],
    connection:['A kapcsolat megszakadt','Connection interrupted']
  };
  type Catalog={active:string|null;generation:number;projects:{id:string;name:string}[]};
  let catalog=$state<Catalog>(),busy=$state(false),problem=$state(false);
  let action=$state<'create'|'rename'|null>(null),projectName=$state('');
  async function changeProject(kind:'select'|'create'|'rename',id?:string){
    if(!catalog||busy)return;
    busy=true;problem=false;
    try{
      const payload={action:kind,generation:catalog.generation,id,name:kind==='select'?undefined:projectName};
      const response=await fetch('/__plan/projects',{method:'POST',headers:{'X-Perecix-Viewer':'1','Content-Type':'application/json'},body:JSON.stringify(payload)});
      if(!response.ok)throw Error('project-change-failed');
      action=null;
    }catch{problem=true;}
    finally{busy=false;}
  }
  let selected=$state('');
  let annotations=$state<AnnotationOptions>({...defaultAnnotations});
  let selectedRoom=$derived(activeBuilding.rooms.find(r=>r.id===selected));
  let selectedHeight=$derived.by(()=>{
    const owner=levelId==='ground'?building.outbuildings?.find(o=>o.floor.rooms.some(r=>r.id===selected)):undefined;
    return roomHeight(owner?.floor??activeBuilding,building.construction,owner?.id??levelId,selected);
  });
  let selectedDimensions=$derived(selectedRoom?netRoomDimensions(selectedRoom,activeBuilding.wallThickness,physicalWalls):null);
  let selectedWalls=$derived(clearRoomFaces(activeBuilding,selected,physicalWalls));

  let zoom=$state(1),panX=$state(0),panY=$state(0),yaw=$state(Math.PI/4),pitch=$state(.55);
  let pointer:{id:number;x:number;y:number;orbit:boolean}|null=null;
  const fmt=(n:number)=>new Intl.NumberFormat(language,{maximumFractionDigits:2}).format(n);
  const label=(id:string)=>{const i=activeBuilding.rooms.findIndex(r=>r.id===id);return activeBuilding.rooms[i]?.name||`${t.room} ${i+1}`;};
  function receive(value:unknown){
    if(!value||typeof value!=='object')throw new Error('invalid-event');
    const event=value as {catalog?:Catalog;error?:string;reason?:string;project?:{schema:number;projectHandle:string;revision:number;building:unknown}};
    if(event.catalog&&catalog&&event.catalog.generation<catalog.generation)return;
    if(event.catalog){
      if(catalog?.active!==event.catalog.active)action=null;
      catalog=event.catalog;
    }
    if(event.error){reason=event.reason??'missing';live=false;failed=event.error!=='no-project'||revision!==null;return;}
    const result=event.project;
    if(!result||result.schema!==1||typeof result.projectHandle!=='string'||!Number.isSafeInteger(result.revision)||result.revision<0)throw new Error('invalid-event');
    if(revision!==result.revision||projectHandle!==result.projectHandle){
      const next=decode(JSON.stringify(result.building));
      if(projectHandle!==result.projectHandle){
        const nav=navigation(result.projectHandle);
        levelId=nav?.level??'ground';selected='';reset();
        if(!drywall&&discipline==='architecture'){
          dimension=!nav||nav.view==='2d'?'2d':'3d';
          style3d=nav?.view==='3d'?'sketch':'real';
        }
      }
      building=next;
      revision=result.revision;projectHandle=result.projectHandle;
      if(levelId!=='ground'&&!allLevels(building).some(l=>l.id===levelId)){
        if(view==='real3d'&&!drywall&&!schematic)carryWalk(result.projectHandle,levelId);
        levelId='ground';
      }
      if(!activeBuilding.rooms.some(r=>r.id===selected))selected='';
    }
    live=true;failed=false;
  }
  onMount(()=>{
    let stopped=false,controller:AbortController|undefined,reconnect:ReturnType<typeof setTimeout>|undefined;
    async function connect(){
      if(stopped||controller)return;
      const current=new AbortController();controller=current;
      let watchdog:ReturnType<typeof setTimeout>|undefined;
      const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>current.abort(),18000);};
      arm();
      try{
        const response=await fetch('/__plan/events',{headers:{'X-Perecix-Viewer':'1'},cache:'no-store',signal:current.signal});
        if(!response.ok||!response.body||!response.headers.get('Content-Type')?.startsWith('text/event-stream'))throw new Error('stream-unavailable');
        const reader=response.body.getReader(),decoder=new TextDecoder(),parse=createEventParser(receive);
        try{
          while(!stopped){
            const {done,value}=await reader.read();
            if(done)break;
            arm();parse(decoder.decode(value,{stream:true}));
          }
        }finally{reader.releaseLock();}
      }catch{ /* reconnect from committed state */ }
      finally{
        current.abort();clearTimeout(watchdog);
        if(controller===current)controller=undefined;
        if(!stopped){live=false;failed=true;reason='connection';reconnect=setTimeout(connect,500);}
      }
    }
    const resume=()=>{if(document.visibilityState==='visible'){clearTimeout(reconnect);if(controller)controller.abort();else void connect();}};
    document.addEventListener('visibilitychange',resume);
    void connect();
    return()=>{stopped=true;clearTimeout(reconnect);controller?.abort();document.removeEventListener('visibilitychange',resume);};
  });
  const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
  function reset(){zoom=1;panX=0;panY=0;yaw=Math.PI/4;pitch=.55;}
  function down(e:PointerEvent){
    if(e.button!==0&&e.button!==1)return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,orbit:view==='3d'&&!e.shiftKey&&e.button===0};
  }
  function move(e:PointerEvent){
    if(!pointer||pointer.id!==e.pointerId)return;
    if(!e.buttons){pointer=null;return;}
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(dx===0&&dy===0)return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if(pointer.orbit){yaw=(yaw+dx*.008)%(2*Math.PI);pitch=clamp(pitch+dy*.006,.15,1.35);}
    else{panX+=dx;panY+=dy;}
    pointer={...pointer,x:e.clientX,y:e.clientY};
  }
  function release(){pointer=null;}
  function wheel(e:WheelEvent){e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0015),.25,8);}
  function wheelNavigation(node:HTMLElement){node.addEventListener('wheel',wheel,{passive:false});return ()=>node.removeEventListener('wheel',wheel);}
  function key(e:KeyboardEvent){
    if(e.key==='+'||e.key==='=')zoom=clamp(zoom*1.2,.25,8);
    else if(e.key==='-')zoom=clamp(zoom/1.2,.25,8);
    else if(e.key==='0')reset();
    else if(e.key==='ArrowLeft')view==='3d'?yaw-=.15:panX+=25;
    else if(e.key==='ArrowRight')view==='3d'?yaw+=.15:panX-=25;
    else if(e.key==='ArrowUp')view==='3d'?pitch=clamp(pitch+.1,.15,1.35):panY+=25;
    else if(e.key==='ArrowDown')view==='3d'?pitch=clamp(pitch-.1,.15,1.35):panY-=25;
    else return;
    e.preventDefault();
  }
  let findings=$derived(checking?inspectFloor(activeBuilding,activeObjects).findings:[]);
</script>
{#if catalog}
  <div class="level-picker">
    <label>{t.project}
      <select value={catalog.active??''} disabled={busy} onchange={e=>changeProject('select',e.currentTarget.value)}>
        {#each catalog.projects as item}<option value={item.id}>{item.name}</option>{/each}
      </select>
    </label>
    <button disabled={busy} onclick={()=>{projectName='';action='create';}}>{language==='hu'?'Új projekt':'New project'}</button>
    <button disabled={busy||!catalog.active} onclick={()=>{projectName=catalog?.projects.find(p=>p.id===catalog?.active)?.name??'';action='rename';}}>{language==='hu'?'Átnevezés':'Rename'}</button>
    {#if action}
      <form onsubmit={e=>{e.preventDefault();if(action)void changeProject(action,action==='rename'?catalog?.active??undefined:undefined);}}>
        <input aria-label={language==='hu'?'Projektnév':'Project name'} maxlength="100" required bind:value={projectName}/>
        <button disabled={busy||!projectName.trim()}>{language==='hu'?'Mentés':'Save'}</button>
        <button type="button" onclick={()=>action=null}>{language==='hu'?'Mégse':'Cancel'}</button>
      </form>
    {/if}
    {#if problem}<span role="alert">{language==='hu'?'A módosítás nem sikerült. Ellenőrizd a kiválasztást.':'Change failed. Check the selection.'}</span>{/if}
  </div>
{/if}
<div class="tools">
  <span class="project">{revision===null?t.sample:t.project} · {activeBuilding.rooms.length} {t.room.toLowerCase()} · {isAttic?t.footprintArea:t.area}: {fmt(activeBuilding.rooms.reduce((n,r)=>n+roomNetArea(activeBuilding,r,physicalWalls),0))} m² · {fmt(core.width/1000)} × {fmt(core.height/1000)} m{#if activeBuilding.bays?.length} ({language==='hu'?'háztest':'core'}) · {fmt(mainOuter.width/1000)} × {fmt(mainOuter.height/1000)} m ({language==='hu'?'teljes befoglalás':'overall'}){/if}{#if !activeLevel&&building.outbuildings?.length} · {language==='hu'?'Telephely befoglalása':'Site envelope'}: {fmt(outer.width/1000)} × {fmt(outer.height/1000)} m{/if}</span>
  <div class="actions">
    {#if revision!==null}<span class="revision">{t.revision} {revision}</span>{/if}
    {#if !drywall&&view!=='real3d'}<button onclick={()=>zoom=clamp(zoom/1.2,.25,8)} aria-label={t.zoomOut}>−</button>
    <button onclick={reset} title={t.resetView}>{Math.round(zoom*100)}%</button>
    <button onclick={()=>zoom=clamp(zoom*1.2,.25,8)} aria-label={t.zoomIn}>+</button>{/if}
  </div>
</div>
{#if levels.length}
  <div class="level-picker" aria-label={t.level}>
    <button class={{levelActive:levelId==='ground'}} aria-pressed={levelId==='ground'} onclick={()=>{levelId='ground';selected='';reset();}}>{t.ground}</button>
    {#each levels as level(level.id)}
      <button class={{levelActive:levelId===level.id}} aria-pressed={levelId===level.id} onclick={()=>{levelId=level.id;selected='';reset();}}>{level.name}</button>
    {/each}
  </div>
{/if}
{#if schematic}
  {#if discipline!=='architecture'}<div class="level-picker" aria-label={language==='hu'?'Szakági rétegek':'Service layers'}>
    <button class={{levelActive:serviceFilter==='all'}} aria-pressed={serviceFilter==='all'} onclick={()=>serviceFilter='all'}>{language==='hu'?'Mind':'All'}</button>
    {#each serviceKinds.filter(k=>disciplineOf(k)===discipline) as k}<button class={{levelActive:serviceFilter===k}} aria-pressed={serviceFilter===k} onclick={()=>serviceFilter=k}>{kindLabel(k,language==='hu')}</button>{/each}
  </div>{/if}
  <p class="hint">{language==='hu'?'Vázlatos szakági modell · folytonos és szaggatott vonalak: rögzített és becsült nyomvonal · a hálózat működése és megfelelősége nincs ellenőrizve.':'Schematic services · solid and dashed lines: recorded and estimated routes · connectivity and compliance not verified.'}</p>
  {#if legend.length}<div class="badges" aria-label={language==='hu'?'Jelmagyarázat':'Legend'}>{#each legend as l}<span><i style:background={l.color}></i>{kindLabel(l.system,language==='hu')} · {kindLabel(l.kind,language==='hu')}</span>{/each}</div>{/if}
  {#if !activeServices.routes.length&&!activeServices.devices.length}<p class="hint">{language==='hu'?'Ezen a szinten még nincs rögzített szakági elem.':'No service elements recorded on this level.'}</p>{/if}
{/if}
{#if isAttic}<p class="hint">{t.atticHint}</p>{:else if activeLevel}<p class="hint">{language==='hu'?'Szint magassága:':'Level elevation:'} {fmt(activeLevel.elevation/1000)} m{activeLevel.elevationEstimated?(language==='hu'?' (becsült, ellenőrizendő)':' (estimated, verify)'):''} · {language==='hu'?'Falmagasság':'Wall height'}: {fmt(activeLevel.floor.wallHeight/1000)} m</p>{/if}
{#if stairs.some(s=>s.estimated)}<p class="hint">{language==='hu'?'Külső pincelejáró: vázlatos elhelyezés, méret és lépcsőgeometria ellenőrizendő.':'External basement stair: schematic position, dimensions and stair geometry to verify.'}</p>{/if}
{#if !activeLevel&&building.outbuildings?.some(o=>o.dimensionsEstimated)}<p class="hint">{language==='hu'?'Melléképület: helye, méretei és szerkezeti adatai becsültek.':'Outbuilding: position, dimensions and construction are estimated.'}</p>{/if}
<div class="badges">{#if activeBuilding.bays?.some(b=>b.dimensionsEstimated)}<span>{language==='hu'?'Íves kiugrás: becsült méretek':'Curved bay: estimated dimensions'}</span>{/if}<span>{live?t.liveProject:failed?(revision===null?(language==='hu'?'Újracsatlakozás…':'Reconnecting…'):t.projectOffline)+' · '+(diagnostic[reason]??diagnostic.read)[language==='hu'?0:1]:t.sampleOnly}</span><span>{t.engineeringUnchecked}</span></div>
{#if !drywall&&(view==='2d'||view==='real3d')}
  <label><input type="checkbox" bind:checked={checking}/>{language==='hu'?'Geometriai jelzések · szintnézet · 800 mm becslés':'Geometry checks · level view · 800 mm estimate'}</label>
  {#if checking}
    <details><summary>{findings.length} {language==='hu'?'ellenőrizendő hely':'locations to review'}</summary>
      {#each findings as f,i}<div>{i+1}. {issueLabels[f.kind][language==='hu'?0:1]} · {f.ids.join(' / ')} {f.kind==='width'||f.kind==='route'?f.mm+' mm':''}</div>{/each}
    </details>
  {/if}
{/if}
{#if !drywall&&view==='2d'}
  <div class="annotation-controls" aria-label={language==='hu'?'Rajzi feliratok':'Plan annotations'}>
    <label><input type="checkbox" bind:checked={annotations.names}/>{language==='hu'?'Helyiségnevek':'Room names'}</label>
    <label><input type="checkbox" bind:checked={annotations.areas}/>{language==='hu'?'Alapterületek':'Areas'}</label>
    <label><input type="checkbox" bind:checked={annotations.dimensions}/>{language==='hu'?'Belméretek':'Clear dimensions'}</label>
    <label><input type="checkbox" bind:checked={annotations.walls}/>{language==='hu'?'Falhosszak':'Wall lengths'}</label>
    <label><input type="checkbox" bind:checked={annotations.openings}/>{language==='hu'?'Nyílászáróméretek':'Opening dimensions'}</label>
    <label><input type="checkbox" bind:checked={annotations.objects}/>{language==='hu'?'Objektumok':'Objects'}</label>
    <label><input type="checkbox" bind:checked={annotations.accesses}/>{language==='hu'?'Fel-/lejárók':'Access stairs'}</label>
    {#if annotations.walls}<span>{language==='hu'?'Falhossz: belső falsík; ívnél belső ívhossz.':'Wall lengths: inner wall face; inner arc length.'}</span>{/if}
  </div>
  {#if selectedRoom}<div class="details"><strong>{label(selectedRoom.id)}</strong><span>{fmt(roomNetArea(activeBuilding,selectedRoom,physicalWalls))} m²</span>{#if selectedDimensions}<span>{fmt(selectedDimensions.width/1000)} × {fmt(selectedDimensions.depth/1000)} m</span>{/if}{#if !isAttic}<span>{language==='hu'?'Belmagasság':'Clear height'} {fmt(selectedHeight/1000)} m</span>{/if}<span>{language==='hu'?'Falszakaszok (belméret):':'Wall segments (clear face):'} {selectedWalls.map(w=>`${w.curve?(language==='hu'?'ív ':'arc '):''}${fmt(w.length/1000)} m`).join(' · ')}</span><button aria-label={language==='hu'?'Kijelölés törlése':'Clear selection'} onclick={()=>selected=''}>×</button></div>{/if}
{/if}
{#if drywall}
  {#key projectHandle+':'+levelId}<DrywallViewer {levelId} project={building} floor={activeBuilding} en={language==='en'} flat={view==='2d'}/>{/key}
{:else if view==='real3d'}
  {#key projectHandle+':'+levelId}<ThreeViewport {findings} {projectHandle} building={activeBuilding} accesses={activeAccesses} attic={isAttic} {language} services={activeServices} {schematic} wholeBuilding={building} {levelId} objects={activeObjects} {chimneys} annex={activeAnnex}/>{/key}
{:else}
<section class="canvas" aria-label={view==='2d'?t.view2d:t.view3d}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (The custom camera application is keyboard and pointer operable.) -->
  <div class="viewport" role="application" aria-label={view==='2d'?t.navigationHint:t.orbitHint} tabindex="0"
       onpointerdown={down} onpointermove={move} onpointerup={release} onpointercancel={release} onpointerleave={()=>{if(!pointer)return;release();}}
       {@attach wheelNavigation} onkeydown={key}>
    {#if activeBuilding.rooms.length}
      <div class="projection" style:transform={`translate(${panX}px,${panY}px) scale(${zoom})`}>
      {#if view==='2d'}<FloorPlan indoorPools={building.indoorPools?.filter(s=>s.levelId===levelId)} lifts={liftPlans(building).filter(p=>p.floors.some(l=>l.id===levelId))} {findings} construction={building.construction} staircases={stairPlans(building).filter(s=>[s.from.id,s.to.id].includes(levelId)||levelId==='ground'&&[s.from.zone,s.to.zone].includes('ground'))} {levelId} balconies={balconyPlans(building).filter(s=>s.levelId===levelId||levelId==='ground'&&s.zone==='ground')} {zoom} electrical={discipline==='electrical'||electricalOverlay} building={activeBuilding} accesses={activeAccesses} {selected} roomLabel={label} select={id=>selected=id} locale={language} {stairs} {annotations} objects={activeObjects} {chimneys} {annexLadders} services={activeServices} {schematic}/>
      {:else}<SpatialPreview building={activeBuilding} roomLabel={label} {yaw} {pitch} outlineOnly={isAttic} accesses={activeAccesses} overlayLevels={activeLevel?[]:(building.levels??[]).filter(l=>l.elevation>0)}/>{/if}
      </div>
    {:else}<p>{t.emptyViewer}</p>{/if}
  </div>
  <div class="hint">{view==='2d'?t.planHint:t.spatialHint} · {view==='2d'?t.navigationHint:t.orbitHint}</div>
</section>
{/if}
<p class="hint">{t.aiOnly}</p>
<style>
  .annotation-controls,.details{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;margin:0 0 8px;color:var(--text)}.annotation-controls label{display:flex;align-items:center;gap:5px;cursor:pointer}.annotation-controls span,.details span{color:var(--muted)}.details{padding:7px 10px;background:var(--surface-2);border-radius:8px}.details button{margin-left:auto;padding:2px 6px}
  .tools,.actions,.badges,.level-picker{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
  .tools{justify-content:space-between;margin-bottom:8px}.project{font-weight:600;font-size:13px;}
  button{font:inherit;font-size:12px;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:8px;cursor:pointer}
  .level-picker{margin-bottom:8px}.levelActive{background:var(--surface-2);font-weight:600}
  .revision,.badges{font-size:12px;color:var(--muted)}
  .badges i{display:inline-block;width:14px;height:4px;vertical-align:middle;border-radius:4px;margin-right:5px;}
  .badges{margin-bottom:12px}.badges span{background:var(--surface-2);border-radius:999px;padding:6px 9px;}
  .canvas{height:clamp(380px,calc(100vh - 240px),800px);background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);display:flex;flex-direction:column;overflow:hidden;padding:8px;min-width:0;}
  .viewport{flex:1;min-height:0;overflow:hidden;touch-action:none;cursor:grab;display:grid;grid-template: minmax(0,1fr) / minmax(0,1fr);place-items:center;}
  .viewport:active{cursor:grabbing}.projection{width:100%;height:100%;min-width:0;min-height:0;transform-origin:center;pointer-events:auto}
  .hint{font-size:12px;color:var(--muted);padding:4px;}
</style>
