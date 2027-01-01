<script lang="ts">
  import {onMount} from 'svelte';
  import {patterns,type Finish} from './model/materials/model';
  import {defaultGrout,defaultRelief,defaultRoughness} from './model/materials/pattern';
  import {preview} from './model/materials/lab';

  const presets={
    brick:['Tégla|Brick','#bd674c',250,75],stone:['Terméskő|Fieldstone','#bea888',960,960],
    plaster:['Vakolat|Plaster','#eee3ce',500,500],wood:['Fa|Wood','#c88f56',1000,150],
    subway:['Metrócsempe|Subway tile','#76b4a9',200,100],tile:['Járólap|Tile','#90a5ab',400,400],
    laminate:['Laminált|Laminate','#d1aa79',1200,180],parquet:['Parketta|Parquet','#c29161',560,560],
    solid:['Egyszínű|Solid','#91a796',500,500]
  } as const;
  function preset(pattern:Finish['pattern']){
    const [,color,width,height]=presets[pattern];
    return {pattern,material:pattern,color,width,height,angle:0,scale:1,grout:defaultGrout(pattern),
      relief:defaultRelief(pattern),roughness:defaultRoughness(pattern)} as Required<Finish>;
  }
  let en=$state(false),base=$state(false),gloss=$state(true),night=$state(false);
  let projection=$state<'perspective'|'orthographic'>('perspective');
  const t=(s:string)=>s.split('|')[en?1:0];
  let pair=$state({wall:preset('brick'),floor:preset('laminate')});
  let target:'wall'|'floor'=$derived(base?'floor':'wall');
  let f=$derived(pair[target]);
  let stage:HTMLCanvasElement,flat:HTMLCanvasElement;
  let view=$state.raw<ReturnType<typeof preview>>();
  onMount(()=>{
    view=preview(stage,flat);
    return ()=>view?.dispose();
  });
  $effect(()=>{
    document.documentElement.lang=en?'en':'hu';
    document.title=t('Anyaglabor|Material Lab')+' · Perecix Plan';
    view?.update(pair.wall,pair.floor,base);
    view?.setProjection(projection);view?.showGloss(gloss);view?.setNight(night);
  });
  const controls=[
    ['scale','Mintalépték|Pattern scale',.1,5,.1,'×'],
    ['width','Szélesség|Width',50,2000,5,'mm'],
    ['height','Magasság|Height',20,2000,5,'mm'],
    ['grout','Fuga|Joint',0,18,.5,'mm'],
    ['angle','Lerakási irány|Direction',0,359,1,'°'],
    ['relief','Domborhatás|Relief',0,10,.1,''],
    ['roughness','Érdesség|Roughness',0,1,.01,'']
  ] as const;
</script>
<header>
  <a href="/lab.html">Perecix · {t('Objektumlabor|Object Lab')}</a>
  <a href="/opening-lab.html">{t('Nyílászárók|Openings')}</a>
  <strong>{t('Anyaglabor|Material Lab')}</strong>
  <button onclick={()=>en=!en}>{en?'HU':'EN'}</button>
</header>
<main>
  <section>
    <div class="row"><h1>{t(presets[f.pattern][0])}</h1>
      <button onclick={()=>view?.reset()}>{t('Nézet visszaállítása|Reset view')}</button></div>
    <div class="tabs projection" aria-label={t('Kamera|Camera')}>
      <button aria-pressed={projection==='perspective'} onclick={()=>projection='perspective'}>{t('Perspektíva|Perspective')}</button>
      <button aria-pressed={projection==='orthographic'} onclick={()=>projection='orthographic'}>{t('Ortografikus|Orthographic')}</button>
    </div>
    <div class="tabs lighting" aria-label={t('Világítás|Lighting')}>
      <button aria-pressed={!night} onclick={()=>night=false}>{t('Nappal|Day')}</button>
      <button aria-pressed={night} onclick={()=>night=true}>{t('Éjszaka|Night')}</button>
    </div>
    <div class={["scene",{night}]}><canvas bind:this={stage} aria-label={t('3D mintasarok|3D sample corner')}></canvas></div>
    <label class="gloss"><input type="checkbox" bind:checked={gloss}/>{t('Fényességminta (gömb)|Gloss sample (sphere)')}</label>
    <p>{t('Húzd a mintát a forgatáshoz · Görgővel nagyíthatsz · Rögzített világítás|Drag to rotate · Scroll to zoom · Fixed lighting')}</p>
  </section>
  <aside>
    <div class="tabs">
      <button aria-pressed={!base} onclick={()=>base=false}>{t('Fal|Wall')}</button>
      <button aria-pressed={base} onclick={()=>base=true}>{t('Padló|Floor')}</button>
    </div>
    <label>{t('Minta|Pattern')}
      <select value={f.pattern} onchange={e=>pair[target]=preset(e.currentTarget.value as Finish['pattern'])}>
        {#each patterns as p}<option value={p}>{t(presets[p][0])}</option>{/each}
      </select>
    </label>
    <canvas class="flat" width="900" height="315" bind:this={flat} aria-label={t('2D anyagminta|2D sample')}></canvas>
    <small>2D · 1000 × 350 mm</small>
    <label>{t('Szín|Color')} <span>{f.color.toUpperCase()} <input type="color" bind:value={f.color}/></span></label>
    {#each controls as [key,title,min,max,step,unit]}
      {#if key==='roughness'||(f.pattern!=='solid'&&(key!=='grout'||f.pattern!=='plaster'))}
        <label class="control"><span>{t(title)}</span><output>{Number(f[key].toFixed(2))} {unit}</output>
          <input type="range" {min} {max} {step} bind:value={f[key]} aria-label={t(title)}/>
        </label>
      {/if}
    {/each}
    <button onclick={()=>pair[target]=preset(f.pattern)}>{t('Minta alaphelyzetbe|Reset sample')}</button>
    <p>{t('Önálló előnézet. A tervet nem olvassa és nem módosítja.|Standalone preview. Does not read or edit the project.')}</p>
  </aside>
</main>
<style>
  :global(body){background:#f4f6f3;color:#233f37;font:15px system-ui,sans-serif}
  header,.row,label,.tabs,span{display:flex;align-items:center;gap:12px}
  header{padding:14px 3vw;background:white;border-bottom:1px solid #dfe5df;gap:24px;flex-wrap:wrap}
  header button{margin-left:auto}
  a{color:#496d61;text-decoration:none}
  a:first-child{font-weight:700}
  a:hover{text-decoration:underline}
  main{display:grid;grid-template-columns:1fr 350px;gap:24px;padding:24px 3vw;max-width:1550px;margin:auto}
  section,aside{min-width:0;background:white;border:1px solid #dfe5df;border-radius:20px;padding:22px}
  section{display:flex;flex-direction:column;align-self:start;position:sticky;top:15px}
  h1{margin:0;font-size:26px}
  .row,label{justify-content:space-between}
  .scene{margin-top:18px;border-radius:14px;overflow:hidden;height:clamp(340px,66vh,810px);background:radial-gradient(ellipse at 50% 25%,#fafbf8,#dee6df)}
  canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
  canvas:active{cursor:grabbing}
  canvas.flat{height:auto;cursor:default;border-radius:8px;margin:12px 0 4px}
  input,button,select{font:inherit;accent-color:#41755f;cursor:pointer}
  button,select{padding:8px 13px;background:#fff;color:inherit;border:1px solid #ccd9d0;border-radius:9px}
  button:hover{background:#edf4ee}
  .tabs button{flex:1}
  .projection,.lighting{margin-top:14px;max-width:380px}
  .scene.night{background:radial-gradient(ellipse at 50% 30%,#424650,#151820)}
  .gloss{justify-content:flex-start;margin:12px 0 0;font-size:13px}
  button[aria-pressed=true]{color:white;background:#346651}
  label{margin:14px 0 8px}
  .control{display:grid;grid-template-columns:1fr auto;gap:4px;font-size:14px}
  input[type=range]{grid-column:span 2;width:100%;margin:1px 0}
  input[type=color]{border:0;width:54px;height:32px;background:transparent}
  output,small,p{color:#536e62;font-size:13px;font-variant-numeric:tabular-nums}
  p{margin:14px 0 0}
  @media(max-width:850px){main{grid-template-columns:1fr;padding:12px}section{position:static}.scene{height:42vh}header{gap:12px}.row{flex-wrap:wrap}}
</style>
