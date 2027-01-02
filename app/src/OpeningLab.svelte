<script lang="ts">
  import LabHeader from "./LabHeader.svelte";
  import {onMount} from 'svelte';
  import {openingExamples,openingPreview,type PreviewInput} from './model/opening-preview';
  import type {OpeningOperation} from './model/building';
  import {defaultAnnotations} from './model/annotations';
  import FloorPlan from './FloorPlan.svelte';
  import {ThreePlanView} from './model/three-view';
  const names=['Falnyílás|Passage','Egyszárnyú ajtó|Single door','Aszimmetrikus kétszárnyú ajtó|Asymmetric double door','Fix ablak|Fixed window','Osztott fix ablak|Divided fixed window','Oldalnyíló ablak|Side-hung window','Bukó ablak|Tilt window','Bukó-nyíló ablak|Tilt-turn window','Kétszárnyú ablak|Double casement','Kétszárnyú ajtó|Double door','Garázskapu|Garage shutter','Üvegezett teraszajtó|Glazed patio door','Tolóajtó|Sliding door','Beltéri fa tolóajtó|Interior wood slider'];
  let en=$state(localStorage.getItem("lab-language")==="en"),index=$state(1),input=$state<PreviewInput>(openingExamples()[1]),thickness=$state(300),maxPane=$state(0),host:HTMLDivElement,controller:ThreePlanView|null=null;
  let message=$state(''),query=$state(''),docTitle=$state(''),docUrl=$state(''),product=$state(''),version=$state(''),variant=$state('');
  const t=(s:string)=>s.split('|')[en?1:0]??s;
  const optionLabel=(value:string)=>t(({positive:'Pozitív (+)|Positive (+)',negative:'Negatív (−)|Negative (−)',left:'Bal|Left',right:'Jobb|Right',inward:'Befelé|Inward',outward:'Kifelé|Outward',
    wood:'Fa|Wood',aluminium:'Alumínium|Aluminium',pvc:'PVC'} as Record<string,string>)[value]??value);
  let op=$derived(input.operation);
  let result=$derived.by(()=>{try{return {preview:openingPreview($state.snapshot(input),thickness,maxPane>0&&op?.type==='fixed'?maxPane:undefined),error:''}}catch(e){return {preview:null,error:String((e as Error).message)}}});
  const annotations={...defaultAnnotations,names:false,areas:false,dimensions:false,walls:false,openings:true,objects:false,accesses:false};
  function choose(i:number){index=i;input=openingExamples()[i];maxPane=0;message='';}
  function operation(key:string,value:string|number|boolean){if(input.operation)input.operation={...input.operation,[key]:value} as OpeningOperation;}
  function setOpening(next:'closed'|'open'|'tilted',passive=false){if(controller?.setOpeningState('preview',next,passive))message=next;else message='unsupported';}
  function attachDocument(){
    if(!docTitle||!docUrl||!product||!version||!variant)return;
    const doc={title:docTitle,officialUrl:docUrl,productId:product,productVersion:version,variantId:variant,version,kind:'data-sheet' as const,range:{minWidth:input.width,maxWidth:input.width,minHeight:input.height,maxHeight:input.height}};
    try{openingPreview({...$state.snapshot(input),documents:[doc]},thickness);input.documents=[doc];message='';}catch{message='invalid-document';}
  }
  function renderOpening(){
    if(!controller||!result.preview)return;
    const o=result.preview.opening,center=(o.width+1000)/2000,y=(o.sill+o.height/2)/1000,d=Math.max(2.4,o.width/400,o.height/500);
    controller.setModel(result.preview.building,[],false);
    if(o.operation?.type==='wood-slider'){
      const side=o.operation.mountSide==='positive'?1:-1;
      const x=(o.offset+(o.operation.slideSide==='right'?o.width:0))/1000;
      controller.orbit.target.set(x,y,0);
      controller.camera.position.set(x,y+.13,side*2.7);
    }else{
      controller.orbit.target.set(center,y,0);
      controller.camera.position.set(center+d*.45,y+d*.24,-d);
    }
    controller.orbit.update();
  }
  onMount(()=>{controller=new ThreePlanView(host,s=>message=s);renderOpening();return()=>controller?.dispose();});
  $effect(()=>{if(result.preview)renderOpening();});
</script>
<LabHeader active="openings" onLanguage={value=>en=value}/>
<main>
  <nav><a href="/lab.html?catalog=vehicles">{t('Járművek|Vehicles')}</a><a href="/lab.html">{t('Háztartási objektumok|Household objects')}</a><input type="search" bind:value={query} placeholder={t('Keresés…|Search…')} aria-label={t('Keresés|Search')}/>
    {#each names as name,i}{#if t(name).toLocaleLowerCase().includes(query.toLocaleLowerCase())}<button aria-pressed={i===index} onclick={()=>choose(i)}>{t(name)}</button>{/if}{/each}
  </nav>
  <section>
    <h1>{t(names[index])}</h1>
    <div class="toolbar"><button onclick={()=>setOpening('closed')}>{t('Zárás|Close')}</button><button onclick={()=>setOpening('open')}>{t('Nyitás|Open')}</button><button onclick={()=>setOpening('tilted')}>{t('Bukó állás|Tilt')}</button><button onclick={()=>setOpening('open',true)}>{t('Mindkét szárny|Both leaves')}</button><span aria-live="polite">{message==='invalid-document'?t('Érvénytelen dokumentum|Invalid document'):message==='unsupported'?t('Nem támogatott állapot|Unsupported state'):({open:t('Nyitva|Open'),closed:t('Zárva|Closed'),tilted:t('Bukó állás|Tilted'),opened:t('Nyitva|Open')} as Record<string,string>)[message]??message}</span></div>
    <div class="viewport" bind:this={host}></div>
    {#if result.preview}<div class="plan"><FloorPlan building={result.preview.building} selected="" roomLabel={()=>''} select={()=>{}} locale={en?'en':'hu'} {annotations}/></div>{:else}<p role="alert">{t('A paraméterek nem illeszkednek.|Parameters do not fit.')} {result.error}</p>{/if}
    <p>{t('Becsült generikus minta. A labor nem olvassa és nem módosítja a háztervet.|Estimated generic model. This lab neither reads nor edits your project.')}</p>
  </section>
  <aside>
    <h2>{t('Paraméterek|Parameters')}</h2>
    <button onclick={()=>choose(index)}>{t('Alaphelyzet|Reset')}</button>
    <label>{t('Szélesség|Width')} (mm)<input type="number" min="200" max="6000" bind:value={input.width}/></label>
    <label>{t('Magasság|Height')} (mm)<input type="number" min="200" max="6000" bind:value={input.height}/></label>
    <label>{t('Parapet|Sill')} (mm)<input type="number" min="0" max="4000" bind:value={input.sill}/></label>
    <label>{t('Falvastagság|Wall thickness')} (mm)<input type="number" min="50" max="1000" bind:value={thickness}/></label>
    {#if op}
      {#each Object.entries(op).filter(([k])=>k!=='type'&&k!=='view') as [key,value]}
        <label>{({mountSide:t('Szerelési oldal|Mount side'),slats:t('Lamellák|Slats'),slideSide:t('Tolásirány|Slide direction'),glazed:t('Üvegezett|Glazed'),frameWidth:op.type==='wood-slider'?t('Sínmagasság|Track height'):t('Tokszélesség|Frame width'),frameDepth:op.type==='wood-slider'?t('Lapvastagság|Panel depth'):t('Tokmélység|Frame depth'),color:t('Szín|Colour'),material:t('Anyag|Material'),sashWidth:t('Szárnyprofil|Sash profile'),columns:t('Oszlopok|Columns'),rows:t('Sorok|Rows'),handleHeight:t('Kilincsmagasság|Handle height'),hingeSide:t('Pánt oldala|Hinge side'),direction:t('Nyitásirány|Swing'),passiveSide:t('Passzív oldal|Passive side'),passiveWidth:t('Passzív szárny szélessége|Passive width'),passiveOpenable:t('Passzív szárny nyitható|Passive leaf opens'),passiveHandle:t('Passzív kilincs|Passive handle'),handles:t('Kilincsek|Handles')} as Record<string,string>)[key]??key}
          {#if typeof value==='boolean'}<input type="checkbox" checked={value} onchange={e=>operation(key,e.currentTarget.checked)}/>
          {:else if typeof value==='number'}<input type="number" value={value} min="0" onchange={e=>operation(key,e.currentTarget.valueAsNumber)}/>
          {:else if key==='color'}<input type="color" value={value} oninput={e=>operation(key,e.currentTarget.value)}/>
          {:else if ['mountSide','slideSide','hingeSide','passiveSide','direction','material'].includes(key)}<select value={value} onchange={e=>operation(key,e.currentTarget.value)}>{#each key==='mountSide'?['positive','negative']:key==='direction'?(op.type==='side-hung'?['inward','outward']:['inward']):key==='material'?op.type==='wood-slider'?['wood']:['wood','aluminium','pvc']:['left','right'] as opt}<option value={opt}>{optionLabel(opt)}</option>{/each}</select>
          {:else}<span>{value}</span>{/if}
        </label>
      {/each}
      {#if 'frameWidth' in op&&!('material' in op)}<label>{t('Anyag|Material')}<select onchange={e=>operation('material',e.currentTarget.value)}><option value="">{t('Válassz|Choose')}</option>{#each ['wood','aluminium','pvc'] as opt}<option value={opt}>{optionLabel(opt)}</option>{/each}</select></label>{/if}
      {#if op.type==='fixed'}<label>{t('Max. üvegszélesség, automatikus osztás|Max pane width, automatic divisions')}<input type="number" min="0" bind:value={maxPane}/></label>{/if}
    {/if}
    {#if op?.type!=='wood-slider'}
    <label>{t('Tok elhelyezése|Frame placement')}<select value={input.framePosition??'center'} onchange={e=>input.framePosition=e.currentTarget.value as 'center'|'exterior-face'}><option value="center">{t('Közép|Centre')}</option><option value="exterior-face">{t('Külső falsík|Exterior face')}</option></select></label>
    {/if}
    <details><summary>{t('Műszaki dokumentum|Technical document')}</summary>
      <label>{t('Cím|Title')}<input bind:value={docTitle}/></label><label>HTTPS URL<input type="url" bind:value={docUrl}/></label>
      <label>{t('Termék|Product')}<input bind:value={product}/></label><label>{t('Verzió|Version')}<input bind:value={version}/></label><label>{t('Változat|Variant')}<input bind:value={variant}/></label>
      <button onclick={attachDocument}>{t('Társítás az aktuális mérethez|Attach to current size')}</button>
      {#each result.preview?.documents??[] as d}<p><a href={d.document.officialUrl} target="_blank" rel="noopener noreferrer">{d.document.title}</a> · {d.status==='mismatch'?t('Nem illeszkedik|Mismatch'):t('Nincs igazolva|Unverified')}</p>{/each}
    </details>
  </aside>
</main>
<style>
  :global(body){margin:0;background:#161d1b;font:14px system-ui;color:#dce7e2;--text:#afc6bb;--surface:#232d29;--border:#394840;--muted:#9aafa5} a{color:#b4d4c2}main{display:grid;grid-template-columns:220px minmax(0,1fr) 270px;gap:12px;padding:12px}nav,aside,section{background:#222a26;border:1px solid #394840;border-radius:12px;padding:12px;min-width:0}nav{display:grid;align-content:start;gap:7px}button,input,select{font:inherit;padding:7px;border-radius:6px;border:1px solid #394840;background:#28342e;color:#dce7e2}button{cursor:pointer}button[aria-pressed=true]{background:#3a5146;font-weight:600}label{display:flex;flex-direction:column;gap:3px;margin:9px 0;font-size:12px}label input[type=checkbox]{align-self:start}h1{font-size:20px;margin:0 0 8px}h2{font-size:16px}.toolbar{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.viewport{height:clamp(300px,44vh,500px);border:1px solid #394840;border-radius:9px;overflow:hidden}.viewport :global(canvas){width:100%;height:100%}.plan{height:240px;overflow:hidden}.plan :global(svg){min-height:0}aside{max-height:calc(100vh - 90px);overflow:auto}@media(max-width:850px){main{grid-template-columns:1fr}aside{max-height:none}}
</style>
