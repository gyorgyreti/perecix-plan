<script lang="ts">
  import { wallsOf, outerBoundsOf, pointAlong, roomOutline, roomLabelPoint, type Building, type Point, type Level } from './model/building';
  let { building, roomLabel, yaw, pitch, outlineOnly=false, overlayLevels=[] }: {building:Building;roomLabel:(id:string)=>string;yaw:number;pitch:number;outlineOnly?:boolean;overlayLevels?:Level[]}=$props();
  const depth=(x:number,y:number)=>x*Math.sin(yaw)+y*Math.cos(yaw);
  const project=(x:number,y:number,z=0)=>({x:x*Math.cos(yaw)-y*Math.sin(yaw),y:depth(x,y)*Math.sin(pitch)-z*Math.cos(pitch)});
  const p=(pt:Point,z=0)=>{const a=project(pt.x,pt.y,z);return `${a.x},${a.y}`;};
  const face=(a:Point,b:Point,low:number,high:number)=>[p(a,low),p(b,low),p(b,high),p(a,high)].join(' ');
  let bounds=$derived(outerBoundsOf(building));
  let maxZ=$derived(outlineOnly?0:Math.max(building.wallHeight,...overlayLevels.map(l=>l.elevation)));
  let corners=$derived([bounds.x,bounds.x+bounds.width].flatMap(x=>[bounds.y,bounds.y+bounds.height].flatMap(y=>[0,maxZ].map(z=>project(x,y,z)))));
  let vb=$derived(`${Math.min(...corners.map(p=>p.x))-500} ${Math.min(...corners.map(p=>p.y))-500} ${Math.max(...corners.map(p=>p.x))-Math.min(...corners.map(p=>p.x))+1000} ${Math.max(...corners.map(p=>p.y))-Math.min(...corners.map(p=>p.y))+1000}`);
  let walls=$derived(wallsOf(building).sort((a,b)=>depth(a.a.x+a.b.x,a.a.y+a.b.y)-depth(b.a.x+b.b.x,b.a.y+b.b.y)));
</script>
<svg viewBox={vb} class="spatial" aria-hidden="true">
 {#each building.rooms as room(room.id)}
   <polygon points={roomOutline(room).map(pt=>p(pt)).join(' ')} class="floor"/>
 {/each}
 {#if !outlineOnly}
 {#each walls as wall(wall.id)}
   {const openings=$derived(building.openings.filter(o=>o.wallId===wall.id).sort((a,b)=>a.offset-b.offset))}
   {const cuts=$derived([0,...openings.flatMap(o=>[o.offset,o.offset+o.width]),wall.length])}
   {#each cuts.slice(0,-1) as start,i}
     {const end=$derived(cuts[i+1])}
     {const opening=$derived(openings.find(o=>o.offset===start&&o.offset+o.width===end))}
     {#if end>start}
       {const a=$derived(pointAlong(wall,start))}
       {const b=$derived(pointAlong(wall,end))}
       {#if opening}
         {#if opening.sill>0}<polygon points={face(a,b,0,opening.sill)} class="wall"/>{/if}
         <polygon points={face(a,b,opening.sill+opening.height,building.wallHeight)} class="wall"/>
         {#if opening.kind==='window'}<polygon points={face(a,b,opening.sill,opening.sill+opening.height)} class="glass"/>{/if}
       {:else}
         <polygon points={face(a,b,0,building.wallHeight)} class="wall"/>
       {/if}
     {/if}
   {/each}
 {/each}
 {/if}
 {#each overlayLevels as level(level.id)}
   {#each level.floor.rooms as room(room.id)}
     <polygon points={roomOutline(room).map(pt=>p(pt,level.elevation)).join(' ')} class="attic-floor"/>
   {/each}
 {/each}
 {#each building.rooms as r(r.id)}
   {const center=$derived(project(roomLabelPoint(r).x,roomLabelPoint(r).y))}
   <text x={center.x} y={center.y} font-size={Math.max(100,Math.max(bounds.width,bounds.height)/60)} text-anchor="middle">{roomLabel(r.id)}</text>
 {/each}
</svg>
<style>
  .spatial{width:100%;height:100%;min-height:320px;}
  .floor{fill:#b8cdbb;stroke:#718f7e;stroke-width:14;}
  .attic-floor{fill:#b8cdbb;fill-opacity:.38;stroke:#718f7e;stroke-width:35;stroke-dasharray:100 60;}
  .wall{fill:#a6b8ad;fill-opacity:.52;stroke:#6c8578;stroke-width:16;}
  .glass{fill:#98cbe0;fill-opacity:.54;stroke:#5f9db5;stroke-width:12;}
  text{fill:var(--text);paint-order:stroke;stroke:var(--surface);stroke-width:12;}
</style>
