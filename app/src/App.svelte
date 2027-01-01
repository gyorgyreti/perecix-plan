<script lang="ts">
  import AppWindow from 'perecix-common/AppWindow.svelte';
  import NavItem from 'perecix-common/NavItem.svelte';
  import EmptyState from 'perecix-common/EmptyState.svelte';
  import { copy, type Language } from './i18n';

  type View = '2d' | '3d' | 'settings';
  type Theme = 'light' | 'dark';
  let language = $state<Language>('hu');
  let theme = $state<Theme>('light');
  let view = $state<View>('2d');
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
{#snippet iconSettings()}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6" /></svg>{/snippet}
{#snippet nav()}
  <div class="nav-title">{t.workspace}</div>
  <NavItem text={t.view2d} icon={icon2d} active={view === '2d'} onclick={() => (view = '2d')} />
  <NavItem text={t.view3d} icon={icon3d} active={view === '3d'} onclick={() => (view = '3d')} />
{/snippet}
{#snippet foot()}
  <NavItem text={t.settings} icon={iconSettings} active={view === 'settings'} onclick={() => (view = 'settings')} />
  <small class="local">{t.local}</small>
{/snippet}
<AppWindow {logo} navLabel={t.nav} {nav} {foot}>
  <header class="header"><div><div class="eyebrow">{t.preview}</div><h1>{view === '2d' ? t.view2d : view === '3d' ? t.view3d : t.settings}</h1></div><span class="status">{t.noProject}</span></header>
  {#if view === 'settings'}
    <section class="panel settings" aria-label={t.settings}>
      <div class="row"><b>{t.language}</b><div class="choices"><button class={["btn", { on: language === 'hu' }]} aria-pressed={language === 'hu'} onclick={() => (language = 'hu')}>Magyar</button><button class={["btn", { on: language === 'en' }]} aria-pressed={language === 'en'} onclick={() => (language = 'en')}>English</button></div></div>
      <div class="row"><b>{t.theme}</b><div class="choices"><button class={["btn", { on: theme === 'light' }]} aria-pressed={theme === 'light'} onclick={() => (theme = 'light')}>{t.light}</button><button class={["btn", { on: theme === 'dark' }]} aria-pressed={theme === 'dark'} onclick={() => (theme = 'dark')}>{t.dark}</button></div></div>
    </section>
  {:else}
    <section class={["panel canvas", { floor: view === '2d' }]} aria-label={view === '2d' ? t.view2d : t.view3d}>
      <div class="empty"><EmptyState text={view === '2d' ? t.start2d : t.start3d} hint={view === '2d' ? t.hint2d : t.hint3d} /></div>
    </section>
    <p class="note">{t.unimplemented}</p>
  {/if}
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
  .canvas { min-height:400px; height:calc(100vh - 154px); display:grid; place-items:center; overflow:hidden; position:relative; }
  .floor { background-image:linear-gradient(to right,var(--border) 1px,transparent 1px),linear-gradient(to bottom,var(--border) 1px,transparent 1px); background-size:24px 24px; }
  .empty { background:var(--surface); border:1px solid var(--border); border-radius:12px; max-width:440px; padding:0 12px; }
  .note { font-size:12px; color:var(--muted); }
  .settings { padding:0 18px; }
  .row { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:16px 0; }
  .row + .row { border-top:1px solid var(--border); }
  .choices { display:flex; gap:8px; }
</style>
