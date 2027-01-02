<script lang="ts">
  import {onMount} from 'svelte';
  import {orbitPreview} from './model/orbit-preview';
  import {liftSample,previewLift} from './model/lift-lab';
  import {drawLift} from './model/lift-view';
  import type {LiftPlan} from './model/lift';
  let {en}:{en:boolean}=$props();
  const t=(hu:string,eng:string)=>en?eng:hu;
  const inputs=[
    ['width','Akna szélessége','Shaft width'],['depth','Akna mélysége','Shaft depth'],
    ['wall','Aknafal','Shaft wall'],['pit','Süllyesztés','Pit depth'],['headroom','Fejmagasság','Headroom'],
    ['cabinWidth','Kabin szélessége','Cabin width'],['cabinDepth','Kabin mélysége','Cabin depth'],
    ['cabinHeight','Kabin magassága','Cabin height'],['doorWidth','Ajtószélesség','Door width'],['doorHeight','Ajtómagasság','Door height']
  ] as const;
  let lift=$state(structuredClone(liftSample)),rise=$state(3100),canvas:HTMLCanvasElement;
  let upper=$state(false),flat=$state(false),failed=$state(false);
  let result=$derived.by(()=>{try{return previewLift($state.snapshot(lift),rise);}catch{return null;}});
  let preview=$state.raw<ReturnType<typeof orbitPreview<LiftPlan>>>();
  onMount(()=>{
    try{
      preview=orbitPreview<LiftPlan>(canvas,(root,plan)=>{
        const car=drawLift(root,plan);
        car.state.z=car.state.target=upper?plan.top:plan.bottom;
        car.state.open=1;car.update(0);
      });
    }catch{flat=true;failed=true;}
    return ()=>preview?.dispose();
  });
  $effect(()=>{if(preview&&result)preview.update(result.plan);});
</script>
<div class="layout">
  <section>
    <button onclick={()=>flat=!flat} disabled={failed}>{flat?'3D':'2D'}</button>
    <button onclick={()=>upper=!upper}>{upper?t('Földszintre','Ground floor'):t('Emeletre','Upper floor')}</button>
    <canvas bind:this={canvas} hidden={flat||!result}></canvas>
    {#if !result}<p role="alert">{t('Ellenőrizd a kabin, az akna és az ajtó méreteit.','Check cabin, shaft and door dimensions.')}</p>
    {:else if flat}
      <svg viewBox={`0 0 ${lift.width} ${lift.depth}`}>
        <rect width={lift.width} height={lift.depth} fill="#b5c3c6"/>
        <rect x={(lift.width-lift.cabinWidth)/2} y={lift.side==='south'?lift.depth-lift.wall-lift.cabinDepth:lift.wall} width={lift.cabinWidth} height={lift.cabinDepth} fill="white" stroke="#3b5560" stroke-width="24"/>
        <rect x={(lift.width-lift.doorWidth)/2} y={lift.side==='south'?lift.depth-lift.wall:0} width={lift.doorWidth} height={lift.wall} fill="#346f60"/>
      </svg>
    {/if}
  </section>
  <aside>
    <h2>{t('Lift · mm','Elevator · mm')}</h2>
    <label>{t('Szintkülönbség','Floor spacing')}<input type="number" bind:value={rise}/></label>
    {#each inputs as [key,hu,eng]}
      <label>{t(hu,eng)}<input type="number" bind:value={lift[key]}/></label>
    {/each}
    <label>{t('Nyílás oldala','Door side')}<select bind:value={lift.side}><option value="north">{t('Észak','North')}</option><option value="south">{t('Dél','South')}</option></select></label>
    <p>{t('Becsült példa. Használat előtt igazítsd az akna közepét és a megállók azonosítóit a tervhez.','Estimated example. Match shaft centre and stop IDs to your project before use.')}</p>
    {#if result}<details><summary>MCP · upsertLift</summary><textarea readonly aria-label="MCP JSON" value={result.json}></textarea></details>{/if}
  </aside>
</div>
<style>
  .layout{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:22px}
  canvas,svg{width:100%;height:60vh;margin-top:12px}
  label{display:flex;justify-content:space-between;align-items:center;margin:8px 0}
  input,select{width:110px}textarea{width:100%;height:220px}
  @media(max-width:820px){.layout{grid-template-columns:1fr}}
</style>
