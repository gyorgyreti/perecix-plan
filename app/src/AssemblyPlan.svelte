<script lang="ts">
  import type {Layout} from './model/assembly/layout';
  import {subtract} from './model/assembly/geometry';
  import {visible,color,type Visibility} from './model/assembly/draw';
  let {items,flags}:{items:Layout[];flags:Visibility}=$props();
  function polygon(l:Layout,x:number,width:number,y:number,height:number,d:number,depth:number){
    const ceiling=l.spec.kind==='ceiling',n=l.plane.curve?Math.ceil(width/80):1;
    const edge=(side:number)=>Array.from({length:n+1},(_,i)=>{
      const p=l.plane.point(x+width*i/n,y+(ceiling?side*height:0),d+side*depth);
      return p.x+','+p.y;
    });
    return [...edge(0),...edge(1).reverse()].join(' ');
  }
</script>
<g pointer-events="none">
  {#each items as l}
    {#if flags.finish}
      {#each subtract({x:0,y:0,w:l.plane.width,h:l.plane.height},l.plane.holes) as r}
        {#if l.spec.kind==='ceiling'||r.y<=1000&&r.y+r.h>1000}
          <polygon points={polygon(l,r.x,r.w,r.y,r.h,0,l.spec.depth)} fill="#649684" fill-opacity=".72"/>
        {/if}
      {/each}
    {:else}
      {#each visible(l,flags) as p}
        {#if l.spec.kind==='ceiling'||p.y<=1000&&p.y+p.h>1000||p.kind==='dab'}
          <polygon points={polygon(l,p.x,p.w,p.y,p.h,p.d,p.depth)} fill={color(p)} fill-opacity=".78" stroke="#38715c" stroke-width="8"><title>{p.id}</title></polygon>
        {/if}
      {/each}
    {/if}
  {/each}
</g>
