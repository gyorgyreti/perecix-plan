<script lang="ts">
  import {total,validateCatalog,type Construction} from './model/materials/composites';
  let {en}:{en:boolean}=$props();
  const t=(hu:string,eng:string)=>en?eng:hu;
  const sample:Construction={version:1,materials:[
    {id:'plaster',name:'Vakolat',color:'#e3d8bf',hatch:'dots'},
    {id:'brick',name:'Tégla',color:'#c08161',hatch:'diagonal'},
    {id:'insulation',name:'Szigetelés',color:'#e8be62',hatch:'cross'}
  ],types:[{id:'sample',name:'Sample',uses:['wall'],skins:[
    {materialId:'plaster',function:'Lining',thickness:15,status:'estimated',role:'finish'},
    {materialId:'brick',function:'Structure',thickness:200,status:'estimated',role:'core'},
    {materialId:'insulation',function:'Insulation',thickness:100,status:'estimated',role:'other'},
    {materialId:'plaster',function:'Render',thickness:10,status:'estimated',role:'finish'}]}],assignments:[]};
  let catalog=$state.raw(sample),index=$state(0),text=$state(''),error=$state(false);
  let entries=$derived([...catalog.types.map(item=>({label:catalog===sample?t('Mintafal','Sample wall'):item.name,skins:item.skins})),
    ...catalog.assignments.filter(a=>a.override).map(a=>({label:a.target.owner+' · '+a.target.kind+' · '+a.target.id,skins:a.override!}))]);
  let skins=$derived(entries[index].skins),sum=$derived(total(skins));
  function load(){
    try{
      if(text.length>1000000)throw Error();
      const c=text.trim()?JSON.parse(text):sample;
      validateCatalog(c);if(!c.types.length)throw Error();
      index=0;catalog=c;error=false;
    }catch{error=true;}
  }
  const names:Record<string,string>={plaster:'Plaster',brick:'Brick',insulation:'Insulation'};
</script>
<div class="assembly">
  <strong>{t('Rétegrend','Composite')} · {sum.known} mm{sum.complete?'':' + ?'}</strong>
  <select aria-label={t('Rétegrend','Composite')} bind:value={index}>
    {#each entries as entry,i}<option value={i}>{entry.label}</option>{/each}
  </select>
  {#if sum.complete}
    <div class="cut" aria-hidden="true">
      {#each skins as s}
        {const m=$derived(catalog.materials.find(v=>v.id===s.materialId)!)}
        <div class={m.hatch} style:background-color={m.color} style:flex={s.thickness}></div>
      {/each}
    </div>
  {:else}
    <p>{t('A metszethez hiányzik vastagság.','Missing thickness. Section unavailable.')}</p>
  {/if}
  {#each skins as s}
    {const m=$derived(catalog.materials.find(v=>v.id===s.materialId)!)}
    <div class="layer"><i style:background-color={m.color}></i>
      {catalog===sample&&en?names[m.id]:m.name} · {s.role==='core'?t('mag','core'):s.role==='finish'?t('felület','finish'):t('egyéb','other')}
      <span>{s.status==='estimated'?'≈ ':''}{s.thickness??'?'} mm</span>
    </div>
  {/each}
  <details>
    <summary>{t('Katalógus előnézete JSON-ból','Preview catalog JSON')}</summary>
    <textarea aria-label="get_construction_catalog" placeholder="get_construction_catalog" bind:value={text} maxlength="1000000"></textarea>
    <button onclick={load}>{text.trim()?t('Megnézem','Preview'):t('Mintafal','Sample wall')}</button>
    {#if error}<p role="alert">{t('Hibás vagy üres katalógus.','Invalid or empty catalog.')}</p>{/if}
  </details>
</div>
<style>
  .assembly{display:grid;gap:9px;padding:14px 0;border-top:1px solid #879a9070}
  .layer{display:flex;align-items:center;gap:8px;font-size:14px}
  i{width:12px;height:12px;border:1px solid #2234}
  span{margin-left:auto;font-variant-numeric:tabular-nums}
  .cut{display:flex;height:70px;border:1px solid #28352c}
  .cut div+div{border-left:1px solid #28352c}
  .diagonal,.cross{background-image:repeating-linear-gradient(45deg,#263a3566 0 1px,transparent 1px 9px)}
  .cross{background-image:repeating-linear-gradient(45deg,#263a3566 0 1px,transparent 1px 9px),repeating-linear-gradient(-45deg,#263a3566 0 1px,transparent 1px 9px)}
  .dots{background-image:radial-gradient(#263a3577 1px,transparent 1px);background-size:6px 6px}
  summary{cursor:pointer}select,textarea{width:100%;min-width:0;box-sizing:border-box;padding:7px;border-radius:6px}
  textarea{height:6em;margin-top:8px}button{padding:7px 12px}
</style>
