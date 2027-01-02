<script lang="ts">
  import {onMount} from 'svelte';
  import LabHeader from './LabHeader.svelte';
  import AssemblyTable from './AssemblyTable.svelte';
  import {systems} from './model/assembly/host';
  import {sample,assemblyPreview} from './model/assembly/preview';
  import {takeoff,sheetPlan} from './model/assembly/takeoff';
  import {initialVisibility,drawAssembly,visible,color,type Visibility} from './model/assembly/draw';
  import type {Layout} from './model/assembly/layout';
  import {orbitPreview} from './model/orbit-preview';
  let en=$state(localStorage.getItem('lab-language')==='en');
  const t=(hu:string,eng:string)=>en?eng:hu;
  const labels=[['Szárazvakolat','Bonded lining'],['CD / UD előtétfal','Direct lining'],['CW / UW előtétfal','Independent lining'],['Válaszfal','Partition'],['Álmennyezet','Suspended ceiling']];
  let d=$state(sample('direct')),width=$state(4200),height=$state(2700),opening=$state(true);
  let flags=$state(initialVisibility()),flat=$state(false),failed=$state(false),copied=$state('');
  let canvas:HTMLCanvasElement,json=$state<HTMLTextAreaElement>();
  type Input={l:Layout;flags:Visibility};
  let view=$state.raw<ReturnType<typeof orbitPreview<Input>>>();
  const ceiling=$derived(d.kind==='ceiling'),bonded=$derived(d.kind==='bonded');
  const result=$derived.by(()=>{
    try{return assemblyPreview($state.snapshot(d),width,height,opening);}catch{return null;}
  });
  const command=$derived(result?JSON.stringify({type:'upsertAssembly',levelId:'ground',assembly:result.spec},null,2):'');
  onMount(()=>{
    try{view=orbitPreview<Input>(canvas,(root,input)=>drawAssembly(root,input.l,input.flags));}
    catch{failed=true;flat=true;}
    return ()=>view?.dispose();
  });
  $effect(()=>{if(view&&result)view.update({l:result,flags:$state.snapshot(flags)});});
  async function copy(){
    const text=command;
    try{await navigator.clipboard.writeText(text);copied=text;}catch{json?.focus();json?.select();}
  }
</script>
<LabHeader active="assembly" onLanguage={value=>en=value}/>
<main>
  <div class="row">
    <h1>{t('Szerkezetlabor','Assembly Lab')}</h1>
    <nav>
      {#each systems as k,i}
        <button aria-pressed={d.kind===k} onclick={()=>{d=sample(k);width=4200;height=2700;flags=initialVisibility();view?.reset()}}>{labels[i][en?1:0]}</button>
      {/each}
    </nav>
  </div>
  <div class="layout">
    <section>
      <div class="row">
        <button disabled={failed} aria-pressed={!flat} onclick={()=>flat=false}>3D</button>
        <button aria-pressed={flat} onclick={()=>flat=true}>2D</button>
        <button aria-pressed={flags.finish} onclick={()=>flags.finish=!flags.finish}>{t('Kész felület','Finished face')}</button>
        <button onclick={()=>{flags.finish=false;flags.boards=false;flags.insulation=false;flags.frame=true;}}>{bonded?t('Pogácsák','Dabs'):t('Nyitott váz','Open frame')}</button>
        <button disabled={flat} onclick={()=>view?.reset()}>{t('Nézet visszaállítása','Reset view')}</button>
      </div>
      <div class="stage">
        <canvas aria-label={t('Szerkezet 3D','3D assembly')} bind:this={canvas} hidden={flat||!result}></canvas>
        {#if !result}
          <p role="alert">{t('Ellenőrizd a méreteket, a rétegvastagságot és a nyílás melletti illesztéseket.','Check dimensions, layer thicknesses and opening clearances.')}
            {bonded?t('A ragasztott tábla érjen végig a teljes magasságon.','Bonded boards must span the full height.'):''}</p>
        {:else if flat}
          <svg viewBox={[-50,-50,result.plane.width+100,result.plane.height+100].join(' ')} aria-label={t('Kiosztás','Layout')}>
            <g transform={ceiling?'':`translate(0 ${result.plane.height}) scale(1 -1)`}>
              <rect width={result.plane.width} height={result.plane.height} fill={flags.finish?'#e8e4da':'none'} stroke="#64756f" stroke-width="8"/>
              {#if !flags.finish}
                {#each visible(result,flags).filter(p=>!p.sheet).sort((a,b)=>a.d-b.d) as p}
                  <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={color(p)} fill-opacity={p.kind==='board'?.78:1} stroke="#354d48" stroke-width="2"><title>{p.id}</title></rect>
                {/each}
                {#if flags.boards}
                  {#each result.sheets.filter(p=>!p.side&&(!flags.layer?p.layer===d.layers-1:p.layer===flags.layer-1)) as s}
                    <rect x={s.x} y={s.y} width={s.w} height={s.h} fill={color(result.parts.find(p=>p.sheet===s.id)!)} fill-opacity=".85" stroke="#354d48" stroke-width="6"><title>{s.id}</title></rect>
                  {/each}
                {/if}
              {/if}
              {#each result.plane.holes as h}<rect x={h.x} y={h.y} width={h.w} height={h.h} stroke="#50665b" stroke-width="8" fill="var(--soft)"/>{/each}
            </g>
          </svg>
        {/if}
      </div>
      <div class="row">
        <label><input disabled={flags.finish} type="checkbox" bind:checked={flags.frame}/>{bonded?t('Pogácsák','Dabs'):t('Profilok','Profiles')}</label>
        <label><input disabled={flags.finish} type="checkbox" bind:checked={flags.boards}/>{t('Táblák','Boards')}</label>
        {#if d.insulation}<label><input disabled={flags.finish} type="checkbox" bind:checked={flags.insulation}/>{t('Szigetelés','Insulation')}</label>{/if}
        <select disabled={flags.finish||!flags.boards} aria-label={t('Réteg','Layer')} bind:value={flags.layer}>
          <option value={0}>{t('Minden réteg','All layers')}</option>
          {#each [1,2,3].slice(0,d.layers) as i}<option value={i}>{t('Réteg','Layer')} {i}</option>{/each}
        </select>
      </div>
      <p>{failed?t('A 3D nem elérhető.','3D unavailable.'):flat?t('Kiterített nézet · a szoba felőli látható táblaréteg.','Unfolded view · visible room-side layer.'):t('Húzás a forgatáshoz · görgő a nagyításhoz','Drag to orbit · scroll to zoom')}</p>
    </section>
    <aside>
      <strong>{t('Mintaszerkezet · mm','Sample assembly · mm')}</strong>
      <div class="fields">
        <label>{t('Szélesség','Width')}<input type="number" bind:value={width}/></label>
        <label>{ceiling?t('Hossz','Length'):t('Magasság','Height')}<input type="number" bind:value={height}/></label>
        <label>{ceiling?t('Leengedés','Drop'):t('Teljes vastagság','Total thickness')}<input type="number" bind:value={d.depth}/></label>
        <label>{t('Táblaszélesség','Board width')}<select bind:value={d.boardWidth}><option value={1200}>1200</option><option value={1250}>1250</option></select></label>
        <label>{t('Táblahossz','Board length')}<input type="number" list="lengths" bind:value={d.boardLength}/></label>
        <datalist id="lengths"><option value="2000"></option><option value="2600"></option><option value="3000"></option></datalist>
        <label>{t('Lapvastagság','Board thickness')}<input type="number" step=".5" bind:value={d.boardThickness}/></label>
        {#if !bonded}
          <label>{t('Réteg / oldal','Layers per face')}<select bind:value={d.layers} onchange={()=>flags.layer=0}>
            {#each [1,2,3] as n}<option value={n}>{n}</option>{/each}
          </select></label>
          <label>{t('Szigetelés','Insulation')}<input type="number" bind:value={d.insulation}/></label>
          <label>{t('Szálhossz','Stock length')}<input type="number" bind:value={d.stockLength}/></label>
        {/if}
        <label>{t('Lap anyagazonosítója','Board material ID')}<input bind:value={d.materialId}/></label>
        <label>{t('Ráhagyás %','Allowance %')}<input type="number" bind:value={d.allowance}/></label>
      </div>
      {#if !ceiling}<label><input type="checkbox" bind:checked={opening}/>{t('Mintanyílás','Sample opening')} · 1100 × 1200</label>{/if}
      {#if bonded}<label><input type="checkbox" bind:checked={d.dabs}/>{t('Sematikus ragasztópogácsák','Schematic adhesive dabs')}</label>{/if}
      <p>{t('Független minta. A méretek és a nyílás a tervben a fogadó elemből származnak. Nincs statikai, tűz- vagy hangvédelmi minősítés.','Standalone sample. Dimensions and openings come from the project host. No structural, fire or acoustic certification.')}</p>
      {#if result}
        <details><summary>MCP · upsertAssembly</summary>
          <p>{t('Állítsd be a tényleges szint, helyiség, fal és szerkezet azonosítóját. Ellenőrzés mentés előtt','Set the actual level, room, wall and assembly IDs. Preview before saving')} · validate_assembly</p>
          <textarea aria-label="MCP JSON" readonly bind:this={json} value={command}></textarea>
          <button onclick={copy}>{copied===command?t('Másolva','Copied'):t('JSON másolása','Copy JSON')}</button>
        </details>
      {/if}
    </aside>
  </div>
  {#if result}
    <section>
      <strong>{t('Anyagjegyzék','Bill of materials')} · {result.sheets.length} {t('tábladarab','board pieces')} · +{d.allowance}%</strong>
      <AssemblyTable lines={takeoff(result)} {en}/>
      <details>
        <summary>{t('Szabásterv','Cut plan')} · {d.boardWidth} × {d.boardLength} mm</summary>
        <p>{t('Azonos színű darabok egy kivágott táblához tartoznak. A pontozott terület maradék.','Matching pieces within an outline form a single blank. Dots show waste.')}</p>
        <div class="stock">
          {#each sheetPlan(result) as stock,i}
            <figure>
              <svg viewBox={`0 0 ${d.boardWidth} ${d.boardLength}`}>
                <rect width={d.boardWidth} height={d.boardLength} fill="none" stroke="currentColor" stroke-width="12"/>
                {#each stock as blank,j}
                  <g><title>{blank.id} · {blank.w} × {blank.h} mm</title>
                    {#each blank.cuts as cut}
                      <rect x={cut.x} y={cut.y} width={cut.w} height={cut.h} fill={j%2?'#8eb6cb':'#a9cdb9'}/>
                    {/each}
                    <rect x={blank.x} y={blank.y} width={blank.w} height={blank.h} fill="none" stroke="#354d48" stroke-width="10"/>
                  </g>
                {/each}
              </svg>
              <figcaption>#{i+1} · {stock.map(s=>s.w+' × '+s.h).join(' / ')}</figcaption>
            </figure>
          {/each}
        </div>
      </details>
      {#if result.warnings.includes('overlength')}<p>{t('A profil hosszabb a megadott szálnál. A darabszám becslés, a toldhatóság külön ellenőrizendő.','Some members exceed stock length. Counts are estimates. Check splice feasibility separately.')}</p>{/if}
      {#if result.warnings.includes('jamb')}<p>{t('A nyílás kiváltását és erősítését külön ellenőrizni kell.','Check opening headers and reinforcement separately.')}</p>{/if}
      {#if result.warnings.includes('adhesive-depth')}<p>{t('A ragasztóréteg kívül esik a mintarendszer 10–50 mm-es tartományán. Ellenőrizd a rendszert és a fogyást.','The adhesive layer is outside the sample system’s 10–50 mm range. Verify the system and consumption.')}</p>{/if}
      {#if bonded}<a href="https://www.rigips.hu/termekek/glettek-es-vakolatok/rifix">Rigips Rifix · 4 kg/m²</a>{/if}
    </section>
  {/if}
</main>
<style>
  main{max-width:1550px;margin:auto;padding:16px 3vw;display:grid;grid-template-columns:100%;gap:16px}
  .stock{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}
  .stock figure{width:128px;margin:0;font:12px/1.4 system-ui}
  .stock svg{width:100%;height:auto;padding:0;background:radial-gradient(var(--muted) .65px,transparent 1px) 0 0/6px 6px}
  .row,nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  nav{margin-left:auto}main nav{padding:6px}
  .layout{display:grid;grid-template-columns:minmax(0,1fr) 354px;gap:16px;align-items:start}
  .fields{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
  .fields label{display:grid;gap:4px;min-width:0}
  section,aside{min-width:0}
  button,select,summary{cursor:pointer}
  .stage{height:clamp(320px,47vh,720px);margin:14px 0;display:grid;place-items:center;background:radial-gradient(var(--paper),var(--soft));border:1px solid var(--line);border-radius:10px}
  canvas,svg{width:100%;height:100%;min-width:0;min-height:0;touch-action:none}canvas{cursor:grab}svg{padding:18px}
  p{color:var(--muted);font-size:13px}p[role=alert]{padding:16px;color:light-dark(#963b24,#ffb597)}
  textarea{width:100%;height:180px;background:var(--soft);color:var(--ink);border:1px solid var(--line)}
  @media(max-width:850px){.layout{grid-template-columns:1fr}main{padding:10px}.stage{height:38vh}}
</style>
