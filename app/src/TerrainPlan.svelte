<script lang="ts">
  import {terrainColor,type Terrain} from './model/terrain';
  import {vehicleGeometry} from './model/vehicle-plan';
  import type {Point} from './model/building';
  let {terrain:t,locale,objects}:{terrain:Terrain;locale:string;objects:boolean}=$props();
  const points=(ps:Point[])=>ps.map(p=>p.x+','+p.y).join(' ');
  const names={terrace:'Terasz',step:'Lépcsőfok',asphalt:'Aszfalt',road:'Úttest',car:'Személyautó',van:'Furgon',grass:'Fű',soil:'Talaj',gravel:'Kavics',concrete:'Beton',pavers:'Térkő',walkway:'Járda',driveway:'Bejáró',area:'Terület',tree:'Fa',hedge:'Sövény',gate:'Kapu',fence:'Kerítés',bench:'Pad'};
  const label=(k:keyof typeof names)=>locale==='hu'?names[k]:k;
</script>
<g class="terrain">
  <polygon points={points(t.boundary)} fill={terrainColor(t.finish)} stroke="#395341" stroke-width="32">
    <title>{label(t.finish)}</title>
  </polygon>
  {#each t.surfaces as s}
    <polygon points={points(s.outline)} fill={terrainColor(s.finish)} stroke="#655d54" stroke-width="16" stroke-dasharray={s.estimated?'80 45':undefined}>
      <title>{s.estimated?'≈ ':''}{label(s.kind)} · {label(s.finish)} · {s.id}</title>
    </polygon>
  {/each}
  {#if objects}
    {#each t.objects as o}
      <g transform={`translate(${o.x} ${o.y}) rotate(${o.angle})`} stroke="#384c36" stroke-width="20">
        <title>{o.estimated?'≈ ':''}{label(o.kind)} · {o.id}</title>
        {#if o.kind==='car'||o.kind==='van'}
          {#each vehicleGeometry(o).plan as part}<path d={part.d} fill={part.fill}/>{/each}
        {:else if o.kind==='tree'}
          <ellipse rx={o.width/2} ry={o.depth/2} fill="#56854e"/><circle r={Math.min(o.width,o.depth)*.08} fill="#71472e"/>
        {:else}
          <rect x={-o.width/2} y={-o.depth/2} width={o.width} height={o.depth} fill={o.kind==='hedge'?'#557643':o.kind==='gate'?'#555e63':'#966844'}/>
          {#if o.kind==='bench'||o.kind==='gate'}<path d={`M${-o.width/2} 0h${o.width}`} stroke="white"/>{/if}
        {/if}
      </g>
    {/each}
  {/if}
  {#each [...t.boundary,...t.points] as p}
    <circle cx={p.x} cy={p.y} r="53" fill={p.estimated?'#fff':'#203d30'} stroke="#203d30" stroke-width="15"/>
    <text x={p.x+82} y={p.y-60} font-size="175" fill="#203d30" stroke="#fff" stroke-width="32" paint-order="stroke">{p.estimated?'≈ ':''}{p.z} mm</text>
  {/each}
</g>
