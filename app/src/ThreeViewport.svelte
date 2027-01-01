<script lang="ts">
  import {onMount} from 'svelte';
  import type {ThreePlanView} from './model/three-view';
  import type {Building,AtticAccess} from './model/building';
  import type {Language} from './i18n';
  import type {ServiceView} from './model/services';
  let {building,accesses,attic,language,services={routes:[],devices:[]},schematic=false}:{building:Building;accesses:AtticAccess[];attic:boolean;language:Language;services?:ServiceView;schematic?:boolean}=$props();
  let host:HTMLDivElement;
  let controller=$state.raw<ThreePlanView|null>(null);
  let mode=$state<'orbit'|'walk'>('orbit'),message=$state(''),failed=$state(false);
  const words=$derived(language==='hu'?{
    orbit:'Körbejárás',walk:'Belső séta',reset:'Kamera visszaállítása',intro:'Forgatás: húzás · nagyítás: görgetés · nyílászáró: kattintás',
    walkHint:'WASD / nyilak: járás · húzás: körülnézés · kattintás / E: nyitás-zárás · T: bukó állás · Shift+kattintás: passzív ajtószárny',
    note:'Bemutató mód: a nyitás és a kamera nem módosítja a tervet.',attic:'A padlás egyelőre csak kontúr, belső séta nem érhető el.',
    unavailable:'A valódi 3D nem tudott elindulni. A vázlatnézet továbbra is használható.',opened:'Nyitva',closed:'Zárva',tilted:'Bukó állás',noTarget:'Nincs elérhető nyílászáró a célpontban.'
  }:{
    orbit:'Orbit',walk:'Walk inside',reset:'Reset camera',intro:'Drag to orbit · scroll to zoom · click openings',
    walkHint:'WASD / arrows: walk · drag: look · click / E: open-close · T: tilt · Shift+click: passive leaf',
    note:'Presentation mode: interactions and camera do not change the plan.',attic:'Attic footprint only; walking is not yet available.',
    unavailable:'True 3D could not start. The sketch view is still available.',opened:'Open',closed:'Closed',tilted:'Tilted',noTarget:'No reachable opening at the target.'
  });
  function select(next:'orbit'|'walk'){if((attic||schematic)&&next==='walk')return;mode=next;controller?.setMode(next);controller?.renderer.domElement.focus();}
  onMount(()=>{
    let cancelled=false;
    void import('./model/three-view').then(({ThreePlanView})=>{if(!cancelled)controller=new ThreePlanView(host,s=>message=s);}).catch(()=>{if(!cancelled)failed=true;});
    return()=>{cancelled=true;controller?.dispose();controller=null;};
  });
  $effect(()=>{const c=controller;if(c){c.setModel(building,accesses,attic,services,schematic);if((attic||schematic)&&mode==='walk'){mode='orbit';c.setMode('orbit');}}});
  let status=$derived(message==='opened'?words.opened:message==='closed'?words.closed:message==='tilted'?words.tilted:message==='no-target'?words.noTarget:'');
</script>
<div class="three-tools">
  <button class={{active:mode==='orbit'}} aria-pressed={mode==='orbit'} onclick={()=>select('orbit')}>{words.orbit}</button>
  <button class={{active:mode==='walk'}} aria-pressed={mode==='walk'} disabled={attic||schematic} onclick={()=>select('walk')}>{words.walk}</button>
  <button onclick={()=>controller?.resetCamera()}>{words.reset}</button>
  <span aria-live="polite">{status}</span>
</div>
{#if failed}<p class="hint">{words.unavailable}</p>{/if}
<div class="three-host" bind:this={host} hidden={failed}></div>
<p class="hint">{attic?words.attic:mode==='walk'?words.walkHint:words.intro} · {words.note}</p>
<style>
  .three-host{height:clamp(340px,calc(100vh - 340px),800px);width:100%;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:#e4e9e9}
  .three-host :global(canvas){width:100%;height:100%;display:block;touch-action:none;outline-offset:-3px}
  .three-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
  button{font:inherit;font-size:12px;border:1px solid var(--border);border-radius:8px;color:var(--text);background:var(--surface);padding:8px;cursor:pointer}
  button.active{background:var(--surface-2);font-weight:600}button:disabled{opacity:.5;cursor:default}
  .hint,.three-tools span{font-size:12px;color:var(--muted)}
</style>
