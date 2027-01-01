<script lang="ts">
  import { outerBoundsOf, wallsOf, pointAlong, wallPath, wallStrokePaths, roomNetArea, netRoomDimensions, displayRoomOutline, roomLabelPoint, openingFrame, openingLeaves, type AtticAccess, type Building } from './model/building';
  let { building, selected, roomLabel, select, locale, accesses=[] }: {building:Building; selected:string; roomLabel:(id:string)=>string;select:(id:string)=>void;locale:string;accesses?:AtticAccess[]}=$props();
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
      <polygon points={displayRoomOutline(building,r).map(p=>`${p.x},${p.y}`).join(' ')} class={["room",{chosen:selected===r.id}]}/>
      <text x={center.x} y={center.y-font/2} font-size={font*1.35} font-weight="600" text-anchor="middle">{roomLabel(r.id)}</text>
      <text x={center.x} y={center.y+font*1.2} font-size={font} text-anchor="middle">{area(roomNetArea(building,r,walls))}</text>
    </g>
    {#if net}
    <text class="dimension" x={r.x+r.width/2} y={r.y+font*2.7} font-size={font} text-anchor="middle">↔ {units(net.width)}</text>
    <text class="dimension" x={r.x+font*2.9} y={r.y+r.depth/2} font-size={font} text-anchor="middle" transform={`rotate(-90 ${r.x+font*2.9} ${r.y+r.depth/2})`}>↔ {units(net.depth)}</text>
    {/if}
  {/each}
  {#each wallStrokePaths(building,walls) as stroke(stroke.id)}
    <path d={stroke.path} fill="none" stroke="var(--text)" stroke-width={stroke.thickness} stroke-linecap="square" stroke-linejoin="round" pointer-events="none"/>
  {/each}
  {#each walls as w(w.id)}
    {#each building.openings.filter(o=>o.wallId===w.id) as o(o.id)}
      {const a=$derived(pointAlong(w,o.offset))}
      {const b=$derived(pointAlong(w,o.offset+o.width))}
      <path d={wallPath(w,o.offset,o.offset+o.width)} fill="none" stroke="var(--surface)" stroke-width={w.thickness+15} stroke-linejoin="round" pointer-events="none"/>
      {#if o.kind==='window'}
        {const frame=$derived(openingFrame(building,w,o,80))}
        <line x1={frame.a.x} y1={frame.a.y} x2={frame.b.x} y2={frame.b.y} stroke="#5d9bb4" stroke-width={Math.min(80,w.thickness*.38)} pointer-events="none"/>
        {#if o.framePosition==='exterior-face'}
          <line x1={a.x} y1={a.y} x2={frame.a.x} y2={frame.a.y} stroke="var(--text)" stroke-width="24" pointer-events="none"/>
          <line x1={b.x} y1={b.y} x2={frame.b.x} y2={frame.b.y} stroke="var(--text)" stroke-width="24" pointer-events="none"/>
        {/if}
      {:else if o.kind==='door'}
        {const frame=$derived(openingFrame(building,w,o,80))}
        <line x1={frame.a.x} y1={frame.a.y} x2={frame.b.x} y2={frame.b.y} stroke="#719181" stroke-width="28" stroke-dasharray="80 50" pointer-events="none"/>
      {/if}
      {#each openingLeaves(building,w,o,80) as leaf}
        {const radius=$derived(Math.hypot(leaf.latch.x-leaf.hinge.x,leaf.latch.y-leaf.hinge.y))}
        <path d={`M${leaf.hinge.x} ${leaf.hinge.y}L${leaf.tip.x} ${leaf.tip.y} M${leaf.latch.x} ${leaf.latch.y}A${radius} ${radius} 0 0 ${leaf.sweep} ${leaf.tip.x} ${leaf.tip.y}`} fill="none" stroke={o.kind==='window'?'#5d9bb4':'#719181'} stroke-width="24" stroke-dasharray={leaf.passive||o.kind==='window'?'70 40':undefined} pointer-events="none"/>
      {/each}
    {/each}
  {/each}
  {#each accesses as access(access.id)}
    <g>
      <title>{locale==='hu'?'Padlásfeljáró · méret és lenyitási hely ellenőrizendő':'Attic access · verify size and deployment clearance'}</title>
      <rect x={access.x} y={access.y} width={access.width} height={access.depth} fill="#b8cdbb44" stroke="#719181" stroke-width="28" stroke-dasharray="75 40"/>
      {#each [0.2,0.4,0.6,0.8] as fraction}
        <line x1={access.x+access.width*.15} y1={access.y+access.depth*fraction} x2={access.x+access.width*.85} y2={access.y+access.depth*fraction} stroke="#719181" stroke-width="20"/>
      {/each}
    </g>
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
