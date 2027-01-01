<script lang="ts">
  import {applyCommand, boundsOf, decode, emptyBuilding, encode, roomArea, sampleBuilding, wallsOf, type Building, type Command} from './model/building';
  import { copy, type Language } from './i18n';
  import FloorPlan from './FloorPlan.svelte';
  import SpatialPreview from './SpatialPreview.svelte';
  let {language,view}: {language:Language;view:'2d'|'3d'}=$props();
  let t=$derived(copy[language]);
  let building=$state<Building>(sampleBuilding());
  let history=$state<Building[]>([]);
  let selected=$state('room-1');
  let error=$state<'geometry'|'import'|null>(null);
  let sample=$state(true);
  let fileInput:HTMLInputElement;
  let active=$derived(building.rooms.find(r=>r.id===selected));
  let walls=$derived(wallsOf(building));
  let openingWall=$state('');
  let openingKind=$state<'door'|'window'>('door');
  const label=(id:string)=>{const i=building.rooms.findIndex(r=>r.id===id);return building.rooms[i]?.name||`${t.room} ${i+1}`;};
  const number=(form:FormData,key:string)=>form.get(key)===''?NaN:Math.round(Number(form.get(key))*1000);
  const fmt=(n:number)=>new Intl.NumberFormat(language,{maximumFractionDigits:2}).format(n);
  function wallLabel(id:string):string {
    const w=walls.find(w=>w.id===id);if(!w)return id;
    const directions={north:language==='hu'?'É':'N',east:language==='hu'?'K':'E',south:language==='hu'?'D':'S',west:language==='hu'?'Ny':'W'};
    return `${w.roomIds.map(label).join(' / ')} · ${directions[id.split(':')[1] as keyof typeof directions]} · ${fmt(w.length/1000)} m`;
  }
  function change(command:Command):boolean {
    try {
      const next=applyCommand(building,command);
      history=[...history.slice(-49),building];building=next;error=null;return true;
    } catch {error='geometry';return false;}
  }
  function undo(){
    if(!history.length)return;
    building=history[history.length-1];history=history.slice(0,-1);error=null;
    if(!building.rooms.some(r=>r.id===selected))selected=building.rooms[0]?.id??'';
  }
  function replace(next:Building,isSample=false){
    history=[...history.slice(-49),building];building=next;selected=building.rooms[0]?.id??'';error=null;sample=isSample;openingWall='';
  }
  function addRoom(){
    const b=boundsOf(building), last=building.rooms.reduce((right,r)=>r.x+r.width>right.x+right.width?r:right,building.rooms[0]??{x:0,y:0,width:0,depth:4000});
    const id=crypto.randomUUID();
    if(change({type:'addRoom',room:{id,name:'',x:building.rooms.length?b.x+b.width:0,y:building.rooms.length?last.y:0,width:3000,depth:last.depth}}))selected=id;
  }
  function updateRoom(e:SubmitEvent){
    e.preventDefault();if(!active)return;
    const f=new FormData(e.currentTarget as HTMLFormElement);
    change({type:'updateRoom',id:active.id,patch:{name:String(f.get('name')),width:number(f,'width'),depth:number(f,'depth')}});
  }
  function updateWalls(e:SubmitEvent){e.preventDefault();const f=new FormData(e.currentTarget as HTMLFormElement);change({type:'wallDimensions',thickness:number(f,'thickness'),height:number(f,'height')});}
  function addOpening(e:SubmitEvent){
    e.preventDefault();const f=new FormData(e.currentTarget as HTMLFormElement);
    change({type:'addOpening',opening:{id:crypto.randomUUID(),wallId:String(f.get('wall')),kind:openingKind,offset:number(f,'offset'),width:number(f,'width'),sill:openingKind==='door'?0:number(f,'sill'),height:number(f,'height')}});
  }
  function save(){
    const url=URL.createObjectURL(new Blob([encode(building)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='perecix-plan.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function load(e:Event){
    const input=e.currentTarget as HTMLInputElement;const file=input.files?.[0];if(!file)return;
    try{if(file.size>1_000_000)throw new Error();const next=decode(await file.text());replace(next);}catch{error='import';}finally{input.value='';}
  }
</script>

<div class="tools">
  <span class="project">{sample?t.sample:t.newProject} · {building.rooms.length} {t.room.toLowerCase()} · {t.area}: {fmt(building.rooms.reduce((sum,r)=>sum+roomArea(r),0))} m²</span>
  <div class="actions">
    <button onclick={()=>replace(sampleBuilding(),true)}>{t.sample}</button>
    <button onclick={()=>replace(emptyBuilding())}>{t.newProject}</button>
    <button onclick={()=>fileInput.click()}>{t.open}</button>
    <input type="file" accept=".json,application/json" bind:this={fileInput} onchange={load} hidden />
    <button onclick={save}>{t.save}</button>
    <button onclick={undo} disabled={!history.length}>{t.undo}</button>
  </div>
</div>
{#if error}<p class="error" role="alert">{error==='import'?t.importError:t.geometryError}</p>{/if}
<div class="workspace">
  <section class="canvas" aria-label={view==='2d'?t.view2d:t.view3d}>
    {#if building.rooms.length}
      {#if view==='2d'}<FloorPlan {building} {selected} roomLabel={label} select={id=>selected=id} locale={language}/>
      {:else}<SpatialPreview {building} roomLabel={label}/>{/if}
    {:else}<p>{t.empty}</p>{/if}
    <div class="hint">{view==='2d'?t.planHint:t.spatialHint}</div>
  </section>
  <aside class="inspector">
    <div class="section">
      <h2>{t.room}</h2>
      <button class="primary" onclick={addRoom}>{t.addRoom}</button>
      {#if building.rooms.length}
        <label>{t.selectRoom}<select bind:value={selected}>{#each building.rooms as r(r.id)}<option value={r.id}>{label(r.id)}</option>{/each}</select></label>
      {/if}
      {#if active}
        {#key active}
          <form onsubmit={updateRoom}>
            <label>{t.name}<input name="name" value={active.name} placeholder={label(active.id)} maxlength="120"/></label>
            <div class="pair"><label>{t.width}<input name="width" type="number" min="1" max="100" step=".001" value={active.width/1000} required/></label><label>{t.depth}<input name="depth" type="number" min="1" max="100" step=".001" value={active.depth/1000} required/></label></div>
            <button type="submit">{t.apply}</button>
          </form>
        {/key}
      {/if}
    </div>
    <div class="section">
      <h2>{t.dimensions}</h2>
      {#key building.wallThickness+':'+building.wallHeight}
        <form onsubmit={updateWalls}>
          <div class="pair"><label>{t.thickness}<input name="thickness" type="number" min=".05" max="1" step=".001" value={building.wallThickness/1000} required/></label><label>{t.wallHeight}<input name="height" type="number" min="1.8" max="6" step=".001" value={building.wallHeight/1000} required/></label></div>
          <button type="submit">{t.apply}</button>
        </form>
      {/key}
    </div>
    <div class="section">
      <h2>{t.opening}</h2>
      {#if walls.length}
        <form onsubmit={addOpening}>
          <label>{t.wall}<select name="wall" bind:value={openingWall} required><option value="" disabled>{t.wall}…</option>{#each walls as w(w.id)}<option value={w.id}>{wallLabel(w.id)}</option>{/each}</select></label>
          <label>{t.kind}<select bind:value={openingKind}><option value="door">{t.door}</option><option value="window">{t.window}</option></select></label>
          <label>{t.offset}<input name="offset" type="number" min="0" step=".001" value="0.5" required/></label>
          <div class="pair"><label>{t.width}<input name="width" type="number" min=".2" step=".001" value=".9" required/></label><label>{t.height}<input name="height" type="number" min=".2" step=".001" value={openingKind==='door'?2.1:1.2} required/></label></div>
          {#if openingKind==='window'}<label>{t.sill}<input name="sill" type="number" min="0" step=".001" value=".9" required/></label>{/if}
          <button type="submit">{t.addOpening}</button>
        </form>
      {:else}<p>{t.noWalls}</p>{/if}
      {#each building.openings as o(o.id)}
       <div class="opening"><span>{o.kind==='door'?t.door:t.window} · {fmt(o.width/1000)} m<br/><small>{wallLabel(o.wallId)}</small></span><button aria-label={t.remove+' '+o.id} onclick={()=>change({type:'removeOpening',id:o.id})}>×</button></div>
      {/each}
    </div>
  </aside>
</div>
<p class="hint">{t.mcpPending}</p>
<style>
  .tools{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px;}
  .project{font-weight:600;font-size:13px;}
  .actions{display:flex;flex-wrap:wrap;gap:6px;}
  button,select,input{font:inherit;font-size:12px;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:8px;min-width:0;}
  button{cursor:pointer;white-space:nowrap;}button:disabled{opacity:.45;cursor:default}
  .primary{background:#dce9e1;color:#264c39;border-color:#a8c3b4;}
  .workspace{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:12px;align-items:start;}
  .canvas{height:clamp(380px,calc(100vh - 220px),800px);background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);display:flex;flex-direction:column;justify-content:center;overflow:hidden;padding:8px;min-width:0;}
  .canvas p{text-align:center;}
  .hint{font-size:12px;color:var(--muted);padding:4px;}
  .inspector{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);max-height:calc(100vh - 210px);overflow:auto;}
  .section{padding:14px;display:grid;gap:10px;}
  .section+.section{border-top:1px solid var(--border);}
  h2{font-size:14px;margin:0;}form{display:grid;gap:8px;}
  label{display:grid;gap:4px;font-size:11px;color:var(--muted);}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:6px;}.pair input{width:100%;box-sizing:border-box;}
  .opening{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;}.opening small{color:var(--muted);font-size:10px}
  .error{font-size:13px;color:#a34848;background:#f8e6e5;border-radius:8px;padding:10px;}
  @media(max-width:850px){.workspace{grid-template-columns:1fr;}.inspector{max-height:none;}}
</style>
