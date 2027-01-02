<script lang="ts">
  import AppWindow from 'perecix-common/AppWindow.svelte';
  import NavItem from 'perecix-common/NavItem.svelte';
  import BuildingViewer from './BuildingViewer.svelte';
  import type {Discipline} from './model/services';
  import { copy, type Language } from './i18n';

  type Workspace = Discipline|'drywall'|'settings';
  type Theme = 'light' | 'dark';
  let language = $state<Language>('hu');
  let theme = $state<Theme>('light');
  let workspace=$state<Workspace>('architecture');
  let dimension=$state<'2d'|'3d'>('2d');
  let style3d=$state<'sketch'|'real'>('real');
  let mechanicalOverlay=$state(false),electricalOverlay=$state(false);
  const discipline=$derived<Discipline>(workspace==='settings'||workspace==='drywall'?'architecture':workspace);
  const view=$derived<'2d'|'3d'|'real3d'>(dimension==='2d'?'2d':workspace==='architecture'&&style3d==='sketch'?'3d':'real3d');
  const t = $derived(copy[language]);
  const title=$derived(workspace==='settings'?t.settings:workspace==='drywall'?(language==='hu'?'Szárazépítés':'Drywall'):workspace==='architecture'?(language==='hu'?'Tervezés':'Design'):workspace==='mechanical'?(language==='hu'?'Épületgépészet':'Mechanical'):(language==='hu'?'Villamosság':'Electrical'));
  $effect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
  });
</script>

{#snippet logo()}
  <div class="brand"><img alt="" src={theme === 'dark' ? '/perecix-mark-dark.svg' : '/perecix-mark.svg'} /><strong>Perecix</strong> Plan</div>
{/snippet}
{#snippet icon2d()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 12h8V4m0 16v-8h8" /></svg>{/snippet}
{#snippet iconMechanical()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 20V8h4v12m4 0V4h4v16m4 0V8M2 20h20M2 8h6m4-4h4" /></svg>{/snippet}
{#snippet iconElectrical()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m13 2-9 12h7l-1 8 10-13h-7z" /></svg>{/snippet}
{#snippet iconSettings()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6" /></svg>{/snippet}
{#snippet iconDrywall()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4H21V20H3ZM9 4V20M15 4V20M9 12H15"/></svg>{/snippet}
{#snippet nav()}
  <div class="nav-title">{t.workspace}</div>
  <NavItem text={language==='hu'?'Tervezés':'Design'} icon={icon2d} active={workspace==='architecture'} onclick={()=>workspace='architecture'} />
  <NavItem text={language==='hu'?'Szárazépítés':'Drywall'} icon={iconDrywall} active={workspace==='drywall'} onclick={()=>workspace='drywall'} />
  <NavItem text={language==='hu'?'Épületgépészet':'Mechanical'} icon={iconMechanical} active={workspace==='mechanical'} onclick={()=>workspace='mechanical'} />
  <NavItem text={language==='hu'?'Villamosság':'Electrical'} icon={iconElectrical} active={workspace==='electrical'} onclick={()=>workspace='electrical'} />
{/snippet}
{#snippet foot()}
  <NavItem text={t.settings} icon={iconSettings} active={workspace === 'settings'} onclick={() => (workspace = 'settings')} />
  <small class="local">{t.local}</small>
{/snippet}
<AppWindow {logo} navLabel={t.nav} {nav} {foot}>
  <header class="header"><div><div class="eyebrow">{t.preview}</div><h1>{title}</h1></div><span class="status">{t.local}</span></header>
  {#if workspace === 'settings'}
    <section class="panel settings" aria-label={t.settings}>
      <div class="row"><b>{t.language}</b><div class="choices"><button class={["btn", { on: language === 'hu' }]} aria-pressed={language === 'hu'} onclick={() => (language = 'hu')}>Magyar</button><button class={["btn", { on: language === 'en' }]} aria-pressed={language === 'en'} onclick={() => (language = 'en')}>English</button></div></div>
      <div class="row"><b>{t.theme}</b><div class="choices"><button class={["btn", { on: theme === 'light' }]} aria-pressed={theme === 'light'} onclick={() => (theme = 'light')}>{t.light}</button><button class={["btn", { on: theme === 'dark' }]} aria-pressed={theme === 'dark'} onclick={() => (theme = 'dark')}>{t.dark}</button></div></div>
      <div class="row"><b>{t.licenseTitle}</b><a href="/third-party/three-LICENSE.txt" target="_blank" rel="noopener noreferrer">Three.js · MIT</a></div>
    </section>
  {/if}
  {#if workspace!=='settings'}
    <div class="view-options" aria-label={language==='hu'?'Megjelenítés':'Display'}>
      <div class="choices"><button class={["btn",{on:dimension==='2d'}]} aria-pressed={dimension==='2d'} onclick={()=>dimension='2d'}>2D</button><button class={["btn",{on:dimension==='3d'}]} aria-pressed={dimension==='3d'} onclick={()=>dimension='3d'}>3D</button></div>
      {#if dimension==='3d'&&workspace==='architecture'}
        <div class="choices split"><button class={["btn",{on:style3d==='sketch'}]} aria-pressed={style3d==='sketch'} onclick={()=>style3d='sketch'}>{language==='hu'?'Vázlat':'Sketch'}</button><button class={["btn",{on:style3d==='real'}]} aria-pressed={style3d==='real'} onclick={()=>style3d='real'}>{language==='hu'?'Térnézet':'Spatial'}</button></div>
        {#if style3d==='real'}<div class="choices split"><button class={["btn",{on:mechanicalOverlay}]} aria-pressed={mechanicalOverlay} onclick={()=>mechanicalOverlay=!mechanicalOverlay}>{language==='hu'?'Gépészeti réteg':'Mechanical layer'}</button><button class={["btn",{on:electricalOverlay}]} aria-pressed={electricalOverlay} onclick={()=>electricalOverlay=!electricalOverlay}>{language==='hu'?'Villamos réteg':'Electrical layer'}</button></div>{/if}
      {/if}
    </div>
  {/if}
  <div hidden={workspace==='settings'}><BuildingViewer bind:dimension bind:style3d drywall={workspace==='drywall'} {language} {discipline} {view} mechanicalOverlay={workspace==='architecture'&&view==='real3d'&&mechanicalOverlay} electricalOverlay={workspace==='architecture'&&view==='real3d'&&electricalOverlay}/></div>
</AppWindow>

<style>
  .brand { display:flex; align-items:center; gap:5px; font-size:19px; white-space:nowrap; }
  .brand img { width:27px; height:27px; margin-right:3px; }
  .nav-title { font-size:11px; font-weight:600; color:var(--nav-muted); letter-spacing:.06em; text-transform:uppercase; margin:4px 10px 6px; }
  svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:1.75; stroke-linecap:round; stroke-linejoin:round; }
  .local { margin:8px 10px; color:var(--nav-muted); }
  .header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:18px; }
  .eyebrow { color:var(--muted); font-size:12px; }
  h1 { margin:4px 0 0; font-size:24px; letter-spacing:-.03em; }
  .status { color:var(--muted); font-size:12px; background:var(--surface-2); padding:7px 10px; border-radius:999px; }
  .panel { border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); }
  .settings { padding:0 18px; }
  .row { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:16px 0; }
  .row + .row { border-top:1px solid var(--border); }
  .choices { display:flex; gap:8px; flex-wrap:wrap; }
  .view-options{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}.split{border-left:1px solid var(--border);padding-left:12px;}
</style>
