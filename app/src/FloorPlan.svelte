<script lang="ts">
  import { outerBoundsOf, wallsOf, pointAlong, netRoomArea, netRoomDimensions, roomOutline, roomLabelPoint, type Building } from './model/building';
  let { building, selected, roomLabel, select, locale }: {building:Building; selected:string; roomLabel:(id:string)=>string;select:(id:string)=>void;locale:string}=$props();
  let bounds=$derived(outerBoundsOf(building));
  let walls=$derived(wallsOf(building));
  let font=$derived(Math.max(100,Math.max(bounds.width,bounds.height)/65));
  const units=(mm:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(mm/1000)+' m';
  const area=(m2:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(m2)+' m²';
</script>
<svg class="plan" viewBox={`${bounds.x-650} ${bounds.y-650} ${bounds.width+1300} ${bounds.height+1300}`} aria-label={locale==='hu'?'Méretezett alaprajz':'Dimensioned floor plan'}>
  <defs><pattern id="grid" width="500" height="500" patternUnits="userSpaceOnUse"><path d="M500 0H0V500" fill="none" stroke="var(--border)" stroke-width="8"/></pattern></defs>
  <rect x={bounds.x-650} y={bounds.y-650} width={bounds.width+1300} height={bounds.height+1300} fill="url(#grid)"/>
  {#each building.rooms as r(r.id)}
    {const center=$derived(roomLabelPoint(r))}
    {const net=$derived(netRoomDimensions(r,building.wallThickness,walls))}
    <g role="button" tabindex="0" aria-label={roomLabel(r.id)} aria-pressed={selected===r.id} onclick={()=>select(r.id)} onkeydown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(r.id);}}}>
      <polygon points={roomOutline(r).map(p=>`${p.x},${p.y}`).join(' ')} class={["room",{chosen:selected===r.id}]}/>
      <text x={center.x} y={center.y-font/2} font-size={font*1.35} font-weight="600" text-anchor="middle">{roomLabel(r.id)}</text>
      <text x={center.x} y={center.y+font*1.2} font-size={font} text-anchor="middle">{area(netRoomArea(r,building.wallThickness,walls))}</text>
    </g>
    {#if net}
    <text class="dimension" x={r.x+r.width/2} y={r.y+font*2.7} font-size={font} text-anchor="middle">↔ {units(net.width)}</text>
    <text class="dimension" x={r.x+font*2.9} y={r.y+r.depth/2} font-size={font} text-anchor="middle" transform={`rotate(-90 ${r.x+font*2.9} ${r.y+r.depth/2})`}>↔ {units(net.depth)}</text>
    {/if}
  {/each}
  {#each walls as w(w.id)}
    <line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="var(--text)" stroke-width={w.thickness} stroke-linecap="square" pointer-events="none"/>
    {#each building.openings.filter(o=>o.wallId===w.id) as o(o.id)}
      {const a=$derived(pointAlong(w,o.offset))}
      {const b=$derived(pointAlong(w,o.offset+o.width))}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--surface)" stroke-width={w.thickness+15} pointer-events="none"/>
      {#if o.kind==='window'}
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#5d9bb4" stroke-width={Math.min(90,w.thickness*.38)} pointer-events="none"/>
      {:else}
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#719181" stroke-width="28" stroke-dasharray="80 50" pointer-events="none"/>
      {/if}
    {/each}
  {/each}
</svg>
<style>
  .plan{width:100%;height:100%;min-height:320px;display:block;}
  .room{fill:var(--surface);stroke:transparent;cursor:pointer}
  .room.chosen{fill:#8caf9c36;}
  text{fill:var(--text);pointer-events:none}
  .dimension{fill:var(--muted)}
  g:focus-visible .room{stroke:#6f9884;stroke-width:35}
</style>
