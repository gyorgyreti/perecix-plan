<script lang="ts">
  import AppWindow from 'perecix-common/AppWindow.svelte';
  import NavItem from 'perecix-common/NavItem.svelte';
  import BuildingViewer from './BuildingViewer.svelte';
  import type {Discipline} from './model/services';
  import { copy, type Language } from './i18n';

  type View = '2d' | '3d' | 'real3d' | 'mechanical' | 'electrical' | 'settings';
  type Theme = 'light' | 'dark';
  let language = $state<Language>('hu');
  let theme = $state<Theme>('light');
  let view = $state<View>('2d');
  let serviceMode=$state<'2d'|'real3d'>('2d');
  const discipline=$derived<Discipline>(view==='mechanical'||view==='electrical'?view:'architecture');
  const t = $derived(copy[language]);
  $effect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
  });
</script>

{#snippet logo()}
  <div class="brand"><img alt="" src={theme === 'dark' ? '/perecix-mark-dark.svg' : '/perecix-mark.svg'} /><strong>Perecix</strong> Plan</div>
{/snippet}
{#snippet icon2d()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 12h8V4m0 16v-8h8" /></svg>{/snippet}
{#snippet icon3d()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m12 3 9 5v8l-9 5-9-5V8zm0 10 9-5M12 13 3 8m9 5v8" /></svg>{/snippet}
{#snippet iconMechanical()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 20V8h4v12m4 0V4h4v16m4 0V8M2 20h20M2 8h6m4-4h4" /></svg>{/snippet}
{#snippet iconElectrical()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m13 2-9 12h7l-1 8 10-13h-7z" /></svg>{/snippet}
{#snippet iconSettings()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6" /></svg>{/snippet}
{#snippet nav()}
  <div class="nav-title">{t.workspace}</div>
  <NavItem text={t.view2d} icon={icon2d} active={view === '2d'} onclick={() => (view = '2d')} />
  <NavItem text={t.view3d} icon={icon3d} active={view === '3d'} onclick={() => (view = '3d')} />
  <NavItem text={t.real3d} icon={icon3d} active={view === 'real3d'} onclick={() => (view = 'real3d')} />
  <NavItem text={language==='hu'?'Épületgépészet':'Mechanical'} icon={iconMechanical} active={view==='mechanical'} onclick={()=>{view='mechanical';serviceMode='2d';}} />
  <NavItem text={language==='hu'?'Villamosság':'Electrical'} icon={iconElectrical} active={view==='electrical'} onclick={()=>{view='electrical';serviceMode='2d';}} />
{/snippet}
{#snippet foot()}
  <NavItem text={t.settings} icon={iconSettings} active={view === 'settings'} onclick={() => (view = 'settings')} />
  <small class="local">{t.local}</small>
{/snippet}
<AppWindow {logo} navLabel={t.nav} {nav} {foot}>
  <header class="header"><div><div class="eyebrow">{t.preview}</div><h1>{view === '2d' ? t.view2d : view === '3d' ? t.view3d : view==='real3d'?t.real3d:view==='mechanical'?(language==='hu'?'Épületgépészet':'Mechanical'):view==='electrical'?(language==='hu'?'Villamosság':'Electrical'):t.settings}</h1></div><span class="status">{t.local}</span></header>
  {#if view === 'settings'}
    <section class="panel settings" aria-label={t.settings}>
      <div class="row"><b>{t.language}</b><div class="choices"><button class={["btn", { on: language === 'hu' }]} aria-pressed={language === 'hu'} onclick={() => (language = 'hu')}>Magyar</button><button class={["btn", { on: language === 'en' }]} aria-pressed={language === 'en'} onclick={() => (language = 'en')}>English</button></div></div>
      <div class="row"><b>{t.theme}</b><div class="choices"><button class={["btn", { on: theme === 'light' }]} aria-pressed={theme === 'light'} onclick={() => (theme = 'light')}>{t.light}</button><button class={["btn", { on: theme === 'dark' }]} aria-pressed={theme === 'dark'} onclick={() => (theme = 'dark')}>{t.dark}</button></div></div>
      <div class="row"><b>{t.licenseTitle}</b><a href="/third-party/three-LICENSE.txt" target="_blank" rel="noopener noreferrer">Three.js · MIT</a></div>
    </section>
  {/if}
  {#if discipline!=='architecture'}<div class="choices" style="margin-bottom:12px"><button class="btn" aria-pressed={serviceMode==='2d'} onclick={()=>serviceMode='2d'}>2D</button><button class="btn" aria-pressed={serviceMode==='real3d'} onclick={()=>serviceMode='real3d'}>3D</button></div>{/if}
  <div hidden={view==='settings'}><BuildingViewer {language} {discipline} view={view==='mechanical'||view==='electrical'?serviceMode:view==='settings'?'2d':view}/></div>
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
  .choices { display:flex; gap:8px; }
</style>
