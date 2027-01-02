<script lang="ts">
  import {toSite} from './model/site';
  import {onMount,untrack} from 'svelte';
  import {readSession,validPresentation,sessionKey,saveSession,type Presentation} from './model/presentation';
  import type {PlacedObject} from './model/placed-objects';
  import type {ThreePlanView,WalkHints} from './model/three-view';
  import {allLevels,type Building,type AtticAccess,type ChimneyView,type Outbuilding} from './model/building';
  import type {Language} from './i18n';
  import {walkStartPoints} from './model/walk-levels';
  import type {ServiceView} from './model/services';
  let {findings=[],projectHandle,building,accesses,attic,language,services={routes:[],devices:[]},schematic=false,wholeBuilding=null,levelId='ground',objects=[],chimneys=[],annex=undefined}:{findings?:import('./model/clearance').Finding[];projectHandle:string|null;building:Building;accesses:AtticAccess[];attic:boolean;language:Language;services?:ServiceView;schematic?:boolean;wholeBuilding?:Building|null;levelId?:string;objects?:PlacedObject[];chimneys?:ChimneyView[];annex?:Outbuilding}=$props();
  let host:HTMLDivElement;
  let fullscreen=$state(false),position=$state('');
  let pending:Presentation|null=null,ready=false;
  function focus(){controller?.renderer.domElement.focus({preventScroll:true});}
  function expand(value:boolean){fullscreen=value;focus();}
  function escape(e:KeyboardEvent){
    if(fullscreen&&e.key==='Escape'){e.preventDefault();expand(false);}
  }
  let controller=$state.raw<ThreePlanView|null>(null);
  let interactionHints=$state<WalkHints>({});
  let mode=$state<'orbit'|'walk'|'whole'>('orbit'),showTerrain=$state(true),showRoof=$state(true),showObjects=$state(true),cameraPerspective=$state<'first'|'third'>('first'),walkerHeight=$state<1000|1700>(1700),startSpot=$state('entry'),message=$state(''),failed=$state(false);
  const roofs=$derived(wholeBuilding?toSite(wholeBuilding).buildings.flatMap(b=>b.roofs):[]);
  const words=$derived(language==='hu'?{
    orbit:'Körbejárás',walk:'Belső séta',whole:'Teljes épület',roof:'Tetők',wholeHint:'Minden szint együtt · a tető külön épületelem · csak bemutató',reset:'Kamera visszaállítása',intro:'Forgatás: húzás · nagyítás: görgetés · nyílászáró: kattintás',
    walkHint:'WASD: járás · Shift: futás · nyilak / húzás: körülnézés · kattintás / E: célzott nyitás-zárás · F: lépcső/feljáró közelében szintváltás · T: bukó állás · Shift+kattintás: passzív ajtószárny',
    note:'Bemutató mód: a nyitás és a kamera nem módosítja a tervet.',attic:'A tetősík ebben a nézetben rejtett.',
    unavailable:'A valódi 3D nem tudott elindulni. A vázlatnézet továbbra is használható.',opened:'Nyitva',closed:'Zárva',tilted:'Bukó állás',noTarget:'Nincs elérhető nyílászáró a célpontban.'
  }:{
    orbit:'Orbit',walk:'Walk inside',whole:'Whole building',roof:'Roofs',wholeHint:'All levels together · independent roof elements · presentation only',reset:'Reset camera',intro:'Drag to orbit · scroll to zoom · click openings',
    walkHint:'WASD: walk · Shift: run · arrows / drag: look · click / E: aimed open-close · F: use stairs/ladder nearby · T: tilt · Shift+click: passive leaf',
    note:'Presentation mode: interactions and camera do not change the plan.',attic:'Roof planes are hidden in this view.',
    unavailable:'True 3D could not start. The sketch view is still available.',opened:'Open',closed:'Closed',tilted:'Tilted',noTarget:'No reachable opening at the target.'
  });
  let checkpoint=()=>{};
  function select(next:'orbit'|'walk'|'whole'){
    if(schematic&&next==='walk'||next==='whole'&&(!wholeBuilding||schematic))return;
    if(mode===next){focus();return;}
    checkpoint();
    const key=sessionKey(projectHandle,levelId);
    pending=key&&!schematic?readSession<Presentation>(key+'.'+next,v=>validPresentation(v)&&v.mode===next):null;
    if(next!=='walk')fullscreen=false;
    if(next==='orbit'&&mode!=='orbit')controller?.setMode('orbit');
    mode=next;message='';interactionHints={};focus();
  }
  onMount(()=>{
    let cancelled=false;
    // The component is keyed by handle and level. Retain the old key for teardown.
    const key=sessionKey(projectHandle,levelId);
    pending=schematic?null:readSession<Presentation>(key,validPresentation);
    if(pending){
      mode=pending.mode;cameraPerspective=pending.perspective;walkerHeight=pending.height;
      fullscreen=mode==='walk'&&pending.fullscreen;quality=pending.quality;showTerrain=pending.terrain;
      showRoof=pending.roof;showObjects=pending.objects;azimuth=pending.azimuth;altitude=pending.altitude;
      strength=pending.strength;startSpot=spots.some(s=>s.id===pending?.start)?pending.start:'entry';
    }
    function flush(){
      if(!controller||!ready||schematic)return;
      const scene=controller.snapshot(),p=scene.pose;
      position=p?[p.level,'x '+Math.round(p.x),'y '+Math.round(p.y),'z '+Math.round(p.z)+' mm'].join(' · '):'';
      if(!key)return;
      const value={mode,perspective:cameraPerspective,height:walkerHeight,fullscreen,quality,objects:showObjects,
        terrain:showTerrain,roof:showRoof,azimuth,altitude,strength,start:startSpot,scene};
      if(validPresentation(value))saveSession(key,value);
    }
    // Only archive an inactive mode on an explicit mode switch.
    checkpoint=()=>{
      if(!key||!ready||schematic)return;
      flush();
      const last=readSession<Presentation>(key,validPresentation);
      if(last?.mode===mode)saveSession(key+'.'+mode,last);
    };
    const timer=setInterval(flush,400);
    window.addEventListener('pagehide',flush);window.addEventListener('beforeunload',flush);
    const hot=import.meta.hot;
    hot?.on('vite:beforeFullReload',flush);
    void import('./model/three-view').then(({ThreePlanView})=>{
      if(!cancelled)controller=new ThreePlanView(host,s=>message=s,h=>interactionHints=h);
    }).catch(()=>{if(!cancelled){failed=true;fullscreen=false;}});
    return()=>{
      flush();cancelled=true;clearInterval(timer);
      window.removeEventListener('pagehide',flush);window.removeEventListener('beforeunload',flush);
      hot?.off('vite:beforeFullReload',flush);controller?.dispose();controller=null;
    };
  });
  $effect(()=>{
    const c=controller;if(!c)return;
    if(!ready)untrack(()=>{
      c.setWalkerSettings(cameraPerspective,walkerHeight);
      c.setQuality(quality);
    });
    if(mode==='whole'&&wholeBuilding&&!schematic)c.setWholeModel(wholeBuilding,showRoof,showObjects,showTerrain);
    else if(mode==='walk'&&wholeBuilding&&!schematic)c.setWalkSite(wholeBuilding,levelId,showObjects);
    else{
      if(mode!=='orbit'){mode='orbit';fullscreen=false;c.setMode('orbit');}
      c.setModel(building,accesses,attic,services,schematic,showObjects?objects:[],chimneys,annex,wholeBuilding??undefined,levelId);
      c.markFindings(findings);
    }
    if(pending&&!schematic&&pending.mode===mode){
      c.restore(pending.scene);
      if(mode==='walk')focus();
    }
    ready=true;pending=null;
  });
  let azimuth=$state(142),altitude=$state(50),strength=$state(2.8);
  $effect(()=>{controller?.setSun(azimuth,altitude,strength);});
  let quality=$state<'fast'|'visual'>('visual');
  $effect(()=>{controller?.setQuality(quality);});
  let spots=$derived(wholeBuilding?walkStartPoints(wholeBuilding):[]);
  const spotName=(name:string)=>language==='hu'?({lift:'Lift',indoor:'Beltéri medence',pool:'Medence',slider:'Fa tolóajtó',flight:'Lépcső alja',entry:'Bejárati ajtó',stair:'Pincelejáró teteje',attic:'Padláslétra','annex-attic':'Garázspadlás külső létrája',garage:'Garázskapu előtt'} as Record<string,string>)[name]:({lift:'Elevator',indoor:'Indoor pool',pool:'Pool',slider:'Wood slider',flight:'Foot of stairs',entry:'Entrance',stair:'Top of basement stairs',attic:'Attic ladder','annex-attic':'Garage attic ladder',garage:'Garage entrance'} as Record<string,string>)[name];
  function walkerSettings(){
    if(controller?.setWalkerSettings(cameraPerspective,walkerHeight)===false)walkerHeight=1000;
    controller?.renderer.domElement.focus();
  }
  function startAt(){controller?.setWalkStart(startSpot);controller?.renderer.domElement.focus();}
  let levelName=$derived(message.startsWith('level:')?(message==='level:ground'?(language==='hu'?'Földszint':'Ground floor'):(wholeBuilding?allLevels(wholeBuilding):[]).find(l=>l.id===message.slice(6))?.name??''):'');
  const openingHint=(key:NonNullable<WalkHints['opening']>)=>language==='hu'?({'open-door':'Ajtó nyitása','close-door':'Ajtó zárása','open-window':'Ablak nyitása','close-window':'Ablak zárása','open-hatch':'Padlásfeljáró nyitása','close-hatch':'Padlásfeljáró zárása'}[key]):({'open-door':'Open door','close-door':'Close door','open-window':'Open window','close-window':'Close window','open-hatch':'Open attic hatch','close-hatch':'Close attic hatch'}[key]);
  let status=$derived(message==='relocated'?(language==='hu'?'A korábbi hely foglalt vagy megszűnt. A kamera új helyre került.':'Previous position unavailable. Camera relocated.'):levelName|| (message==='blocked'?(language==='hu'?'A lépcső útvonala foglalt.':'Stair path obstructed.'):message==='low-roof'?(language==='hu'?'Nincs elég fejmagasság. Próbáld 100 cm-rel.':'Insufficient headroom. Try 100 cm.'):message==='travelling'?(language==='hu'?'Szintváltás…':'Moving between levels…'):message==='open-hatch'?(language==='hu'?'Előbb nyisd ki a feljárót E-vel.':'Open the hatch with E first.'):message==='no-access'?(language==='hu'?'Nincs elérhető lépcső vagy feljáró a közelben.':'No nearby stair or ladder.'):message==='opened'?words.opened:message==='closed'?words.closed:message==='tilted'?words.tilted:message==='no-target'?words.noTarget:''));
</script>
<svelte:window onkeydown={escape}/>
<div class={{fullscreen}}>
<div class="three-tools">
  <button class={{active:mode==='orbit'}} aria-pressed={mode==='orbit'} onclick={()=>select('orbit')}>{words.orbit}</button>
  <button class={{active:mode==='walk'}} aria-pressed={mode==='walk'} disabled={schematic} onclick={()=>select('walk')}>{words.walk}</button>
  {#if wholeBuilding&&!schematic}<button class={{active:mode==='whole'}} aria-pressed={mode==='whole'} onclick={()=>select('whole')}>{words.whole}</button>{/if}
  {#if mode==='walk'}
    <button class="expand" aria-pressed={fullscreen} onclick={()=>expand(!fullscreen)}>{fullscreen?(language==='hu'?'Kilépés · Esc':'Exit · Esc'):(language==='hu'?'Teljes képernyő':'Fullscreen')}</button>
    <label class="roof-toggle">{language==='hu'?'Kamera':'Camera'} <select aria-label={language==='hu'?'Kamera':'Camera'} value={cameraPerspective} onchange={e=>{cameraPerspective=e.currentTarget.value==='third'?'third':'first';walkerSettings();}} disabled={message==='travelling'}><option value="first">FPS · {language==='hu'?'Belső':'First person'}</option><option value="third">TPS · {language==='hu'?'Külső':'Third person'}</option></select></label>
    <label class="roof-toggle">{language==='hu'?'Karakter magassága':'Character height'} <select aria-label={language==='hu'?'Karakter magassága':'Character height'} value={walkerHeight} onchange={e=>{walkerHeight=Number(e.currentTarget.value)===1000?1000:1700;walkerSettings();e.currentTarget.value=String(walkerHeight);}} disabled={message==='travelling'}><option value={1700}>170 cm</option><option value={1000}>100 cm</option></select></label>
  {/if}
  {#if mode==='walk'&&spots.length>1}<label class="roof-toggle">{language==='hu'?'Séta kezdőpontja':'Walk starting point'} <select value={startSpot} onchange={e=>{startSpot=e.currentTarget.value;startAt();}}>{#each spots as spot}<option value={spot.id}>{spotName(spot.name)}{['flight','pool','lift','slider'].includes(spot.name)?' · '+spot.id.split(':')[1]:''}</option>{/each}</select></label>{/if}
  {#if mode==='whole'}
    <details class="sun"><summary>{language==='hu'?'Napfény · szemléltető':'Sunlight · illustrative'}</summary>
      <button onclick={()=>{azimuth=142;altitude=50;strength=2.8}}>{language==='hu'?'Nappal':'Day'}</button>
      <button onclick={()=>{azimuth=195;altitude=12;strength=1.6}}>{language==='hu'?'Este':'Evening'}</button>
      <label>{language==='hu'?'Irány':'Direction'} {azimuth}° <input type="range" min="0" max="360" bind:value={azimuth}/></label>
      <label>{language==='hu'?'Napmagasság':'Altitude'} {altitude}° <input type="range" min="5" max="90" bind:value={altitude}/></label>
      <label>{language==='hu'?'Fényerő':'Intensity'} {strength} <input type="range" min="0" max="5" step="0.1" bind:value={strength}/></label>
    </details>
  {/if}
  {#if mode==='whole'&&wholeBuilding?.terrain}
    <label class="roof-toggle"><input type="checkbox" bind:checked={showTerrain}/>{language==='hu'?'Terep és lábazat':'Terrain and plinth'}</label>
  {/if}
  {#if mode==='whole'}<label class="roof-toggle"><input type="checkbox" bind:checked={showRoof}/>{words.roof} · {roofs.length}
    {#if roofs.some(r=>r.estimated)}({roofs.filter(r=>r.estimated).length} {language==='hu'?'becsült':'estimated'}){/if}</label>{/if}
  {#if !schematic}<label class="roof-toggle">{language==='hu'?'Grafika':'Graphics'} <select aria-label={language==='hu'?'Grafikai minőség':'Graphics quality'} bind:value={quality} onchange={()=>{if(mode==='walk')focus()}}><option value="fast">{language==='hu'?'Gyors':'Fast'}</option><option value="visual">{language==='hu'?'Látvány':'Visual'}</option></select></label>{/if}
  <label class="roof-toggle"><input type="checkbox" bind:checked={showObjects} onchange={()=>{if(mode==='walk')focus()}}/>{language==='hu'?'Objektumok':'Objects'}</label>
  <button onclick={()=>{controller?.resetCamera();controller?.renderer.domElement.focus();}}>{words.reset}</button>
  <span aria-live="polite">{status}</span>
  {#if mode==='walk'&&position}<span class="coordinates">{position}</span>{/if}
</div>
{#if failed}<p class="hint">{words.unavailable}</p>{/if}
<div class="three-stage" hidden={failed}>
  <div class="three-host" bind:this={host}></div>
  {#if mode==='walk'}
    <span class="walk-reticle" aria-hidden="true"></span>
    {#if interactionHints.pool||interactionHints.lift||interactionHints.opening||interactionHints.access}
      <div class="walk-interactions" aria-label={language==='hu'?'Elérhető műveletek':'Available interactions'}>
        {#if interactionHints.pool}<div><kbd>E</kbd>{interactionHints.pool==='enter'?(language==='hu'?'Belépés a medencébe · WASD úszás':'Enter pool · WASD to swim'):(language==='hu'?'Kilépés a medencéből':'Leave pool')}</div>{/if}
        {#if interactionHints.lift}
          <div>{#if interactionHints.lift.action==='wait'}{language==='hu'?'Lift mozgásban…':'Elevator moving…'}
            {:else if interactionHints.lift.action==='inside'}<kbd>R</kbd>{language==='hu'?'Szint':'Floor'} · {interactionHints.lift.target} <kbd>E</kbd>{language==='hu'?'Indítás':'Ride'}
            {:else}<kbd>E</kbd>{language==='hu'?'Lift hívása':'Call elevator'}{/if}</div>
        {/if}
        {#if interactionHints.opening}<div><kbd>E</kbd><span>{openingHint(interactionHints.opening)}</span></div>{/if}
        {#if interactionHints.platform}<div><kbd>P</kbd>{language==='hu'?'Emelőplatform':'Platform lift'}</div>{/if}
        {#if interactionHints.access==='up'||interactionHints.access==='down'}<div><kbd>F</kbd><span>{interactionHints.access==='up'?(language==='hu'?'Felmenetel':'Go up'):(language==='hu'?'Lemenetel':'Go down')}</span></div>
        {:else if interactionHints.access==='hatch-closed'&&!interactionHints.opening}<div class="access-note">{language==='hu'?'Nézz a padlásfeljáróra, nyisd ki E-vel.':'Look at the attic hatch, open with E.'}</div>{/if}
      </div>
    {/if}
  {/if}
</div>
<p class="hint">{mode==='whole'?words.wholeHint:mode==='walk'?words.walkHint:attic?words.attic:words.intro} · {words.note}</p>
</div>
<style>
  .fullscreen{position:fixed;inset:0;z-index:10000;background:var(--surface);display:flex;flex-direction:column;isolation:isolate}
  .fullscreen .three-tools{padding:8px;margin:0;max-height:34dvh;overflow:auto}
  .fullscreen .three-stage{flex:1;min-height:0}
  .fullscreen .three-host{height:100%;border-radius:0;border:0;box-sizing:border-box}
  .fullscreen .hint{margin:0;padding:6px 10px;max-height:14dvh;overflow:auto}
  :global(body:has(.fullscreen)){overflow:hidden}
  .expand{font-weight:600}
  .coordinates{font-variant-numeric:tabular-nums}

  .sun summary{cursor:pointer;color:var(--text)}
  .sun label{display:inline-flex;align-items:center;gap:4px;padding:5px;font-size:12px}
  .sun input{width:94px}
  .three-stage{position:relative}
  .walk-reticle{position:absolute;left:50%;top:50%;width:13px;height:13px;transform:translate(-50%,-50%);border:1.5px solid white;border-radius:50%;box-shadow:0 0 0 1px #141414;pointer-events:none}
  .walk-interactions{position:absolute;left:50%;top:calc(50% + 24px);transform:translateX(-50%);display:grid;gap:6px;pointer-events:none;color:white;text-align:left;white-space:nowrap;z-index:2}
  .walk-interactions div{display:flex;align-items:center;gap:8px;background:#172522e8;padding:7px 12px;border:1px solid #ffffff50;border-radius:8px;box-shadow:0 2px 6px #0005;font-size:13px;font-weight:600}
  .walk-interactions kbd{font:700 14px system-ui;min-width:24px;text-align:center;padding:3px 4px;color:#1b2926;background:#f3f5f2;border-radius:4px}
  .three-host{height:clamp(340px,calc(100vh - 340px),800px);width:100%;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:#e4e9e9}
  .three-host :global(canvas){width:100%;height:100%;display:block;touch-action:none;outline-offset:-3px}
  .three-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
  button{font:inherit;font-size:12px;border:1px solid var(--border);border-radius:8px;color:var(--text);background:var(--surface);padding:8px;cursor:pointer}
  button.active{background:var(--surface-2);font-weight:600}button:disabled{opacity:.5;cursor:default}
  select{font:inherit;max-width:180px;padding:4px;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:5px}
  .roof-toggle{display:flex;align-items:center;gap:4px;font-size:12px}
  .hint,.three-tools span{font-size:12px;color:var(--muted)}
</style>
