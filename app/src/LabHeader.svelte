<script lang="ts">
  let {active,onLanguage}:{active:'objects'|'openings'|'materials'|'stairs'|'assembly';onLanguage:(english:boolean)=>void}=$props();
  const tabs=[
    ['objects','/lab.html','Objektumok','Objects'],
    ['openings','/opening-lab.html','Nyílászárók','Openings'],
    ['materials','/material-lab.html','Anyagok','Materials'],
    ['stairs','/stair-lab.html','Lépcsők','Stairs'],
    ['assembly','/assembly-lab.html','Szerkezetlabor','Assembly Lab']
  ];
  let english=$state(localStorage.getItem('lab-language')==='en');
  let dark=$state((localStorage.getItem('lab-theme')??(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark');
  $effect(()=>{
    document.documentElement.lang=english?'en':'hu';
    document.documentElement.dataset.labTheme=dark?'dark':'light';
    document.title=tabs.find(([id])=>id===active)?.[english?3:2]+' · Perecix Plan';
    localStorage.setItem('lab-language',document.documentElement.lang);
    localStorage.setItem('lab-theme',document.documentElement.dataset.labTheme);
  });
  function toggleLanguage(){english=!english;onLanguage(english);}
</script>
<header class="lab-header">
  <strong>◈ Perecix Plan <span>{english?'Lab':'Labor'}</span></strong>
  <div role="navigation" aria-label={english?'Lab sections':'Labor részei'}>
    {#each tabs as tab}
      <a href={tab[1]} aria-current={tab[0]===active?'page':undefined}>{tab[english?3:2]}</a>
    {/each}
  </div>
  <button onclick={()=>dark=!dark}>{dark?(english?'Light':'Világos'):(english?'Dark':'Sötét')}</button>
  <button onclick={toggleLanguage}>{english?'HU':'EN'}</button>
</header>
<style>
  :global(html[data-lab-theme=light]){color-scheme:light}
  :global(html[data-lab-theme=dark]){color-scheme:dark}
  :global(html[data-lab-theme] body){
    --paper:light-dark(#fff,#212926);--ink:light-dark(#20352e,#e0ebe5);--soft:light-dark(#f2f6f3,#151d1a);
    --line:light-dark(#dce5df,#384a42);--accent:light-dark(#235b48,#ace2c9);--active:light-dark(#ddede4,#334e43);
    --surface:var(--paper);--text:var(--ink);--border:var(--line);--muted:light-dark(#516c60,#a5bdb1);
    color:var(--ink);background:var(--soft);font:14px/1.45 system-ui;margin:0;
  }
  :global(html[data-lab-theme] body :is(main,header) *){box-sizing:border-box}
  :global(body main :is(aside,nav,section)){color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:16px}
  :global(body main :is(button,input,select)){font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:8px;min-width:0;padding:7px;accent-color:#41755f}
  :global(body main button:hover),:global(body main button[aria-pressed=true]){color:var(--accent);background:var(--active)}
  :global(body main a){color:var(--accent)}
  :global(body main :is(small,output,aside p)){color:var(--muted)}
  :global(body main h1){font-size:20px}
  .lab-header{display:flex;align-items:center;gap:10px;height:auto;min-height:60px;padding:8px 20px;flex-wrap:wrap;background:var(--paper);border-bottom:1px solid var(--line);font-size:14px}
  strong{font-size:17px;color:var(--accent);margin-right:16px}
  span{font-weight:400;margin-left:5px;color:var(--muted)}
  div{display:flex;flex-wrap:wrap;gap:3px;margin-right:auto}
  a,button{color:var(--ink);background:transparent;padding:8px 12px;text-decoration:none;border-radius:8px;font:inherit;cursor:pointer;margin:0}
  button{border:1px solid var(--line)}
  a[aria-current],a:hover,button:hover{background:var(--active);color:var(--accent)}
  a[aria-current]{font-weight:650}
  @media(max-width:720px){.lab-header{padding:9px;gap:5px}strong{margin-right:auto}div{order:5;flex-wrap:wrap;width:100%;justify-content:center}a,button{padding:6px 8px}}
</style>
