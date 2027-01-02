<script lang="ts">
  import {onMount} from 'svelte';
  import LiftLab from './LiftLab.svelte';
  let lift=$state(false);
  import LabHeader from './LabHeader.svelte';
  import {presets,preset,previewStair} from './model/stair-lab';
  import {stairPreview} from './model/stair-preview';

  let en=$state(localStorage.getItem('lab-language')==='en');
  const t=(hu:string,eng:string)=>en?eng:hu;
  const labels=[['Egyenes','Straight'],['L alakú','L-shaped'],['U alakú','U-shaped'],['Íves','Curved'],['Csiga','Spiral'],['Kültéri','Entrance']];
  let d=$state(preset('straight')),flat=$state(false),failed=$state(false),copied=$state('');
  let canvas:HTMLCanvasElement,json=$state<HTMLTextAreaElement>();
  let view=$state.raw<ReturnType<typeof stairPreview>>();
  let result=$derived.by(()=>{try{return previewStair(d);}catch{return null;}});
  let curved=$derived(d.kind==='arc'||d.kind==='spiral');
  let turn=$derived(d.kind==='L'||d.kind==='U');
  onMount(()=>{
    try{view=stairPreview(canvas);}catch{failed=true;flat=true;}
    return ()=>view?.dispose();
  });
  $effect(()=>{if(view&&result)view.update(result.plan);});
  async function copy(){
    if(!result)return;
    const value=result.json;
    try{await navigator.clipboard.writeText(value);copied=value;}
    catch{json?.focus();json?.select();}
  }
</script>

<LabHeader active="stairs" onLanguage={value=>en=value}/>
<main>
  <div class="top">
    <h1>{t('Lépcsőlabor','Stair Lab')}</h1>
    <nav aria-label={t('Lépcsőminták','Stair presets')}>
      {#each presets as kind,i}
        <button aria-pressed={!lift&&d.kind===kind} onclick={()=>{lift=false;d=preset(kind);view?.reset();}}>{labels[i][en?1:0]}</button>
      {/each}
    <button aria-pressed={lift} onclick={()=>lift=true}>{t('Lift','Elevator')}</button>
    </nav>
  </div>
  {#if lift}<LiftLab {en}/>{/if}
  <div class="workspace" style:display={lift?'none':undefined}>
    <section>
      <div class="toolbar">
        <button aria-pressed={!flat} disabled={failed} onclick={()=>flat=false}>3D</button>
        <button aria-pressed={flat} onclick={()=>flat=true}>2D</button>
        <button disabled={flat} onclick={()=>view?.reset()}>{t('Nézet visszaállítása','Reset view')}</button>
      </div>
      <div class="stage">
        <canvas aria-label={t('Forgatható lépcső','Orbit stair preview')} bind:this={canvas} hidden={flat||!result}></canvas>
        {#if !result}
          <p role="alert">{t('Ellenőrizd a méreteket és a fokszámot.','Check dimensions and step count.')}
          {turn?t('A pihenő legalább olyan hosszú legyen, mint a kar szélessége.','Landing length must cover flight width.'):''}
          {curved?t('A sugár legalább a szélesség fele és még 50 mm.','Radius must exceed half the width by at least 50 mm.'):''}</p>
        {:else if flat}
          <svg viewBox={result.viewBox} aria-label={t('Lépcső alaprajza','Stair plan')}>
            {#each result.plan.treads as step}
              <polygon points={step.outline.map(p=>p.x+','+p.y).join(' ')} fill={result.plan.spec.finish.color} stroke="#25382e" stroke-width="14" opacity=".87"/>
            {/each}
            <polyline points={result.plan.path.map(p=>p.x+','+p.y).join(' ')} stroke="#214735" stroke-width="30" fill="none" stroke-dasharray="75 35"/>
            <text x="0" y="0" font-size="145" stroke="white" stroke-width="32" paint-order="stroke">{t('Fel →','Up →')}</text>
          </svg>
        {/if}
      </div>
      <small>{failed?t('A 3D nem elérhető.','3D unavailable.'):flat?t('Szaggatott vonal · járóvonal','Dashed line · walking path'):t('Forgatás húzással · Nagyítás görgővel','Drag to orbit · Scroll to zoom')}</small>
      {#if result}
        <div class="stats">
          {#if d.ramp}<strong>{t('Rámpa','Ramp')} · {(result.plan.slope*100).toFixed(2)}%</strong>{:else}
          <strong>{result.plan.count} {t('fok','steps')}</strong>
          <span>{t('Fellépés','Rise')} <b>{Number(result.plan.rise.toFixed(1))} mm</b></span>{/if}
          <span>{t('Szintkülönbség','Total rise')} <b>{d.height} mm</b></span>
        </div>
        {#if !result.clear}<p role="alert">{t('A felső fordulat alatt nincs hely 170 cm magas alaknak.','Insufficient clearance under the next turn for a 170 cm walker.')}</p>{/if}
      {/if}
    </section>
    <aside>
      <div class="toolbar"><strong>{t('Méretek · mm','Dimensions · mm')}</strong>
        <button onclick={()=>d=preset(d.kind)}>{t('Alaphelyzet','Reset')}</button></div>
      <label><input type="checkbox" checked={d.ramp} onchange={e=>{
        d.ramp=e.currentTarget.checked;
        if(d.ramp&&d.height===preset(d.kind).height)d.height=d.kind==='entry'?100:260;
      }}/>{t('Rámpa','Ramp')}</label>
      {#if !d.ramp&&d.kind!=='entry'}
        <label class="row"><input type="checkbox" bind:checked={d.platform}/>{t('Emelőplatform','Platform lift')}</label>
        {#if d.platform}
          <label class="row"><input type="checkbox" bind:checked={d.folded}/>{t('Felhajtva','Folded')}</label>
          <div class="fields">
            <label>{t('Platform szélessége','Platform width')}<input type="number" bind:value={d.platformWidth}/></label>
            <label>{t('Platform hossza','Platform length')}<input type="number" bind:value={d.platformLength}/></label>
            <label>{t('Terhelés · kg','Capacity · kg')}<input type="number" bind:value={d.capacityKg}/></label>
          </div>
          <p>{t('Becsült szabad szélesség','Estimated clear width')} · {d.width-(d.folded?100:d.platformWidth+50)} mm</p>
        {/if}
      {/if}
      {#if d.ramp&&result}
        <label>{t('Lejtés · %','Slope · %')}<input type="number" step=".1" min=".1" value={Number((result.plan.slope*100).toFixed(2))}
          onchange={e=>{if(result&&e.currentTarget.valueAsNumber>0)d.height=Math.round(d.height*e.currentTarget.valueAsNumber/(100*result.plan.slope));}}/></label>
      {/if}
      <div class="fields">
        <label>{t('Szélesség','Width')}<input type="number" min="450" max="6000" bind:value={d.width}/></label>
        <label>{t('Magasság','Height')}<input type="number" min="20" max="50000" bind:value={d.height}/></label>
        <label>{d.ramp?t('Szakaszok','Sections'):t('Fokszám','Steps')}<input type="number" min="1" max="100" bind:value={d.count}/></label>
        {#if d.kind!=='spiral'}<label>{t('Belépés','Going')}<input type="number" min="100" max="2000" bind:value={d.going}/></label>{/if}
        {#if curved}
          <label>{t('Sugár','Radius')}<input type="number" min="1" max="30000" bind:value={d.radius}/></label>
          <label>{t('Fordulat · °','Sweep · °')}<input type="number" min="1" max="1080" bind:value={d.angle}/></label>
        {/if}
        {#if turn||d.kind==='entry'}<label>{t('Pihenő hossza','Landing length')}<input type="number" min={turn?d.width:250} max="10000" bind:value={d.landing}/></label>{/if}
        {#if turn||curved}<label>{t('Fordulás','Turn')}<select bind:value={d.left}><option value={false}>{t('Jobbra','Right')}</option><option value={true}>{t('Balra','Left')}</option></select></label>{/if}
      </div>
      <label>{t('Tartószerkezet','Structure')}
        <select bind:value={d.structure}>
          <option value="solid">{t('Tömör','Solid')}</option><option value="central">{t('Középtartós','Central stringer')}</option>
          <option value="side">{t('Oldaltartós','Side stringers')}</option><option value="floating">{t('Lebegő','Floating')}</option>
        </select>
      </label>
      <label>{t('Burkolat','Finish')}
        <select bind:value={d.finish}>
          <option value="oak">{t('Tölgy','Oak')}</option><option value="concrete">{t('Beton','Concrete')}</option>
          <option value="steel">{t('Acél','Steel')}</option><option value="stone">{t('Kőlap','Stone tile')}</option>
        </select>
      </label>
      <label>{t('Korlát','Railing')}
        <select bind:value={d.rail}>
          <option value="glass">{t('Üveg','Glass')}</option><option value="metal">{t('Fém','Metal')}</option><option value="none">{t('Nincs','None')}</option>
        </select>
      </label>
      {#if d.structure!=='solid'}<label class="row"><input type="checkbox" bind:checked={d.closed}/>{t('Zárt fellépők','Closed risers')}</label>{/if}
      <p>{t('Önálló becsült minta. A tervet nem módosítja. Statikai és előírás szerinti megfelelés nincs igazolva.','Standalone estimated sample. Does not edit a project. No structural or code certification.')}</p>
      {#if result}
        <details>
          <summary>MCP · upsertStaircase</summary>
          <p>{t('A minta kezdőpontja (0, 0). Használat előtt ellenőrizd az azonosítót és a helyzetet. Belső szintváltáshoz a célmagasság helyére adj meg levelId-t.','Origin is (0, 0). Check ID and placement before use. For indoor floor transitions replace the target elevation with a levelId.')}</p>
          <textarea aria-label="MCP JSON" readonly bind:this={json} value={result.json}></textarea>
          <button onclick={copy}>{copied===result.json?t('Másolva','Copied'):t('JSON másolása','Copy JSON')}</button>
        </details>
      {/if}
    </aside>
  </div>
</main>
<style>
  main{max-width:1520px;margin:auto;padding:20px 3vw}
  .top,.toolbar,.stats,nav,.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .top{justify-content:space-between;margin-bottom:16px}
  main nav{padding:5px;gap:4px}
  .workspace{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:18px;align-items:start}
  section,aside{min-width:0}
  .toolbar>:last-child{margin-left:auto}
  .stage{margin:14px 0 8px;height:clamp(340px,58vh,760px);display:grid;place-items:center;background:radial-gradient(ellipse at 50% 30%,var(--paper),var(--soft));border:1px solid var(--line);border-radius:10px}
  canvas,svg{width:100%;height:100%;min-height:0;min-width:0}
  canvas{cursor:grab;touch-action:none}canvas:active{cursor:grabbing}
  svg{padding:20px}
  .stats{justify-content:space-between;padding:14px;margin-top:12px;border-radius:8px;background:var(--active);color:var(--accent)}
  .fields{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}
  label{display:grid;gap:5px;margin-top:14px;font-weight:550;min-width:0}
  button,select,summary{cursor:pointer}summary{font-weight:600;color:var(--accent)}
  textarea{width:100%;height:200px;background:var(--soft);color:var(--ink);border:1px solid var(--line);margin:8px 0}
  [role=alert]{padding:12px;color:light-dark(#963b24,#ffb597)}
  @media(max-width:820px){.workspace{grid-template-columns:1fr}.stage{height:40vh}main{padding:10px}h1{margin:4px}main nav{width:100%}}
</style>
