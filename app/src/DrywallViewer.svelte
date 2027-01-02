<script lang="ts">
  import {levels} from './model/platform';
  import {onMount} from 'svelte';
  import {outerBoundsOf,wallPath,wallsOf,type Building} from './model/building';
  import {floorLayouts,assemblyReport} from './model/assembly/report';
  import AssemblyPlan from './AssemblyPlan.svelte';
  import {drawAssembly,initialVisibility} from './model/assembly/draw';
  import {orbitPreview} from './model/orbit-preview';
  import type {Layout} from './model/assembly/layout';
  import AssemblyTable from './AssemblyTable.svelte';
  let {project,floor,en,flat,levelId}:{levelId:string;project:Building;floor:Building;en:boolean;flat:boolean}=$props();
  const t=(hu:string,eng:string)=>en?eng:hu;
  let mode=$state<'finish'|'boards'|'frame'|'insulation'>('frame');
  let phase=$state('current'),id=$state(''),scope=$state('');
  const report=$derived(assemblyReport(project));
  const options=$derived(floorLayouts(floor,phase==='original'||phase==='remove',project,levelId).filter(l=>phase==='current'?l.spec.phase!=='remove':phase==='original'?l.spec.phase!=='planned':l.spec.phase===phase));
  const key=(l:Layout)=>l.spec.roomId+'/'+l.spec.id;
  const items=$derived(options.filter(l=>!id||id===key(l)));
  const flags=$derived({...initialVisibility(),finish:mode==='finish',boards:mode==='boards',insulation:mode==='insulation'});
  const bounds=$derived(outerBoundsOf(floor));
  const walls=$derived(wallsOf(floor));
  let canvas:HTMLCanvasElement,failed=$state(false);
  type Preview={layouts:Layout[];mode:typeof flags};
  let view=$state.raw<ReturnType<typeof orbitPreview<Preview>>>();
  onMount(()=>{
    try{view=orbitPreview<Preview>(canvas,(root,input)=>{for(const l of input.layouts)drawAssembly(root,l,input.mode);});}
    catch{failed=true;}
    return ()=>view?.dispose();
  });
  $effect(()=>{if(view&&!flat)view.update({layouts:items,mode:flags});});
  const names=$derived({bonded:t('Szárazvakolat','Bonded lining'),direct:'CD / UD',independent:'CW / UW',partition:t('Válaszfal','Partition'),ceiling:t('Álmennyezet','Ceiling')});
  const roomName=(owner:string,room:string)=>levels(project).find(l=>l.id===owner)?.floor.rooms.find(r=>r.id===room)?.name||room;
</script>
<div class="filters">
  <select aria-label={t('Állapot','Phase')} bind:value={phase} onchange={()=>id=''}>
    <option value="current">{t('Tervezett állapot','Proposed state')}</option>
    <option value="original">{t('Eredeti állapot','Original state')}</option>
    <option value="remove">{t('Bontandó','To remove')}</option>
    <option value="planned">{t('Csak új','New only')}</option>
  </select>
  <select aria-label={t('Szerkezet','Assembly')} bind:value={id}>
    <option value="">{t('Teljes szint','All on level')}</option>
    {#each options as l}<option value={key(l)}>{names[l.spec.kind]} · {l.spec.roomId} · {l.spec.id}</option>{/each}
  </select>
  <button aria-pressed={mode==='frame'} onclick={()=>mode='frame'}>{t('Nyitott váz','Open frame')}</button>
  <button aria-pressed={mode==='boards'} onclick={()=>mode='boards'}>{t('Táblák','Boards')}</button>
  <button aria-pressed={mode==='insulation'} onclick={()=>mode='insulation'}>{t('Szigetelés','Insulation')}</button>
  <button aria-pressed={mode==='finish'} onclick={()=>mode='finish'}>{t('Kész felület','Finished face')}</button>
  {#if !flat}<button onclick={()=>view?.reset()}>{t('Nézet visszaállítása','Reset view')}</button>{/if}
</div>
<div class="stage">
  <canvas bind:this={canvas} hidden={flat||!items.length||failed} aria-label={t('Szárazépítés 3D','Drywall 3D')}></canvas>
  {#if !items.length}
    <p>{t('Ebben az állapotban nincs szerkezet a szinten.','No assemblies on this level in this phase.')}</p>
  {:else if flat||failed}
    <svg aria-label={t('Szárazépítési alaprajz','Drywall plan')} viewBox={[bounds.x-300,bounds.y-300,bounds.width+600,bounds.height+600].join(' ')}>
      {#each walls as wall}
        <path d={wallPath(wall)} stroke="var(--text)" stroke-width={wall.thickness} opacity=".2" fill="none"/>
      {/each}
      <AssemblyPlan {items} {flags}/>
    </svg>
  {/if}
</div>
<p>{flat?t('Falmetszet 1 méteren · mennyezeti vetület','Wall cut at 1 metre · ceiling projection'):t('Forgatás húzással · nagyítás görgővel','Drag to orbit · scroll to zoom')}</p>
{#if items.some(l=>l.warnings.some(w=>['jamb','cutout','curve'].includes(w)))}<p>{t('Íves burkolat hajlíthatósága, nyílások és kivágások erősítése külön ellenőrizendő.','Verify bend radii and opening reinforcement separately.')}</p>{/if}
<div class="filters">
  {#if report.assemblies.some(a=>a.warnings.includes('adhesive-depth'))}<p>{t('A ragasztóréteg kívül esik a mintarendszer 10–50 mm-es tartományán. Ellenőrizd a rendszert és a fogyást.','The adhesive layer is outside the sample system’s 10–50 mm range. Verify the system and consumption.')}</p>{/if}
  {#if report.assemblies.some(a=>a.warnings.includes('overlength'))}<p>{t('Egyes profilok hosszabbak a szálhossznál. A toldást külön ellenőrizd.','Some members exceed stock length. Verify splices separately.')}</p>{/if}
  <strong>{t('Új szerkezetek anyagjegyzéke','New assembly quantities')}</strong>
  <select aria-label={t('Összesítés','Summary')} bind:value={scope}>
    <option value="">{t('Teljes projekt','Entire project')}</option>
    {#each report.rooms as r}
      <option value={r.levelId+'/'+r.roomId}>{r.levelId} · {roomName(r.levelId,r.roomId)}</option>
    {/each}
  </select>
</div>
<AssemblyTable lines={report.rooms.find(r=>r.levelId+'/'+r.roomId===scope)?.lines??report.project} {en}/>
<style>
  .filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0}
  select,button{padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--text);max-width:100%;cursor:pointer}
  button[aria-pressed=true]{background:var(--surface-2);font-weight:bold}
  .stage{display:grid;place-items:center;height:clamp(300px,47vh,710px);border:1px solid var(--border);border-radius:12px;background:var(--surface);overflow:hidden}
  canvas,svg{min-width:0;min-height:0;width:100%;height:100%;touch-action:none}canvas{cursor:grab}
  p{color:var(--muted);font-size:13px}
</style>
