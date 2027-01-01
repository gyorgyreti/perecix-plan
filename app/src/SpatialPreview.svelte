<script lang="ts">
  import { wallsOf, outerBoundsOf, pointAlong, displayRoomOutline, wallPolyline, roomLabelPoint, openingFrame, type AtticAccess, type Building, type Point, type Level } from './model/building';
  let { building, roomLabel, yaw, pitch, outlineOnly=false, overlayLevels=[], accesses=[] }: {building:Building;roomLabel:(id:string)=>string;yaw:number;pitch:number;outlineOnly?:boolean;overlayLevels?:Level[];accesses?:AtticAccess[]}=$props();
  const depth=(x:number,y:number)=>x*Math.sin(yaw)+y*Math.cos(yaw);
  const project=(x:number,y:number,z=0)=>({x:x*Math.cos(yaw)-y*Math.sin(yaw),y:depth(x,y)*Math.sin(pitch)-z*Math.cos(pitch)});
  const p=(pt:Point,z=0)=>{const a=project(pt.x,pt.y,z);return `${a.x},${a.y}`;};
  const face=(a:Point,b:Point,low:number,high:number)=>[p(a,low),p(b,low),p(b,high),p(a,high)].join(' ');
  const prism=(a:Point,b:Point,low:number,high:number,t:number)=>{
    if(high<=low)return [];
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    const n={x:-(b.y-a.y)/len*t/2,y:(b.x-a.x)/len*t/2};
    const c={x:a.x-n.x,y:a.y-n.y},d={x:b.x-n.x,y:b.y-n.y},e={x:b.x+n.x,y:b.y+n.y},f={x:a.x+n.x,y:a.y+n.y};
    return [face(c,d,low,high),face(d,e,low,high),face(e,f,low,high),face(f,c,low,high),[c,d,e,f].map(pt=>p(pt,high)).join(' ')];
  };
  const curvedPrism=(w:import('./model/building').Wall,start:number,end:number,low:number,high:number)=>{const pts=wallPolyline(w,start,end);return pts.slice(0,-1).flatMap((a,i)=>prism(a,pts[i+1],low,high,w.thickness));};
  let bounds=$derived(outerBoundsOf(building));
  let maxZ=$derived(outlineOnly?0:Math.max(building.wallHeight,...overlayLevels.map(l=>l.elevation)));
  let corners=$derived([bounds.x,bounds.x+bounds.width].flatMap(x=>[bounds.y,bounds.y+bounds.height].flatMap(y=>[0,maxZ].map(z=>project(x,y,z)))));
  let vb=$derived(`${Math.min(...corners.map(p=>p.x))-500} ${Math.min(...corners.map(p=>p.y))-500} ${Math.max(...corners.map(p=>p.x))-Math.min(...corners.map(p=>p.x))+1000} ${Math.max(...corners.map(p=>p.y))-Math.min(...corners.map(p=>p.y))+1000}`);
  let walls=$derived(wallsOf(building).sort((a,b)=>depth(a.a.x+a.b.x,a.a.y+a.b.y)-depth(b.a.x+b.b.x,b.a.y+b.b.y)));
</script>
<svg viewBox={vb} class="spatial" aria-hidden="true">
 {#each building.rooms as room(room.id)}
   <polygon points={displayRoomOutline(building,room).map(pt=>p(pt)).join(' ')} class="floor"/>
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
         {#each curvedPrism(wall,start,end,0,opening.sill) as shape}<polygon points={shape} class="wall"/>{/each}
         {#each curvedPrism(wall,start,end,opening.sill+opening.height,building.wallHeight) as shape}<polygon points={shape} class="wall"/>{/each}
         {#if opening.kind==='window'}
          {const frame=$derived(openingFrame(building,wall,opening))}
          <polygon points={face(frame.a,frame.b,opening.sill,opening.sill+opening.height)} class="glass"/>
         {/if}
       {:else}
         {#each curvedPrism(wall,start,end,0,building.wallHeight) as shape}<polygon points={shape} class="wall"/>{/each}
       {/if}
     {/if}
   {/each}
 {/each}
 {/if}
 {#each overlayLevels as level(level.id)}
   {#each level.floor.rooms as room(room.id)}
     <polygon points={displayRoomOutline(level.floor,room).map(pt=>p(pt,level.elevation)).join(' ')} class="attic-floor"/>
   {/each}
 {/each}
 {#each accesses as access(access.id)}
   <polygon points={[{x:access.x,y:access.y},{x:access.x+access.width,y:access.y},{x:access.x+access.width,y:access.y+access.depth},{x:access.x,y:access.y+access.depth}].map(pt=>p(pt,outlineOnly?0:building.wallHeight)).join(' ')} class="access"/>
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
  .access{fill:#fff6;stroke:#719181;stroke-dasharray:75 40;stroke-width:35;}
  .wall{fill:#a6b8ad;fill-opacity:.52;stroke:#6c8578;stroke-width:16;}
  .glass{fill:#98cbe0;fill-opacity:.54;stroke:#5f9db5;stroke-width:12;}
  text{fill:var(--text);paint-order:stroke;stroke:var(--surface);stroke-width:12;}
</style>
