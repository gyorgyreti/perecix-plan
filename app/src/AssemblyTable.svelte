<script lang="ts">
  import type {Line} from './model/assembly/takeoff';
  let {lines,en}:{lines:Line[];en:boolean}=$props();
  const names:Record<string,string[]>={board:['Tábla','Board'],hanger:['Függesztő / konzol','Hanger / bracket'],connector:['Keresztösszekötő','Cross connector'],
    anchor:['Rögzítőelem','Anchor'],insulation:['Szigetelés','Insulation'],adhesive:['Ragasztó','Adhesive'],screw:['Csavar','Screw'],tape:['Hézagerősítő szalag','Joint tape'],filler:['Hézagoló','Joint filler']};
  function label(key:string){
    const [item,...rest]=key.split(' · ');
    return [names[item]?.[en?1:0]??item,...rest].join(' · ');
  }
  const fmt=(n:number)=>n.toLocaleString(en?'en':'hu',{maximumFractionDigits:2});
  const unit=(s:string)=>s==='pcs'&&!en?'db':s;
</script>
<div class="takeoff">
  <table>
    <thead><tr>
      <th>{en?'Material':'Anyag'}</th><th>{en?'Net':'Nettó'}</th><th>{en?'Pieces':'Darab'}</th>
      <th>{en?'Stock':'Tábla / szál'}</th><th>{en?'Waste':'Veszteség'}</th><th>{en?'Purchase':'Beszerzés'}</th>
    </tr></thead>
    <tbody>
      {#each lines as line}
        <tr><td>{label(line.item)}</td><td>{line.estimated?'≈ ':''}{fmt(line.net)} {unit(line.unit)}</td>
          <td>{line.pieces??'–'}</td><td>{line.stock??'–'}</td>
          <td>{line.loss===undefined?'–':fmt(line.loss)+' '+unit(line.unit)}</td>
          <td><strong>{line.purchase} {unit(line.purchaseUnit)}</strong></td></tr>
      {/each}
    </tbody>
  </table>
</div>
<small>{en?'Estimated per assembly, rounded up after allowance. Offcuts stay within each assembly. Screws 16/m² (ceiling 20), filler 0.3 kg/m², track anchors every 0.6 m are assumptions.':'Becslés szerkezetenként, ráhagyás után felfelé kerekítve. Maradék csak szerkezeten belül. Feltételezés a 16 csavar/m² (mennyezeten 20), 0,3 kg/m² hézagoló és a 0,6 méterenkénti sínrögzítés.'}</small>
<style>
  .takeoff{overflow:auto;max-height:42vh;margin:12px 0}
  table{width:100%;border-collapse:collapse;font:13px/1.45 system-ui;font-variant-numeric:tabular-nums}
  th,td{padding:9px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--border)}
  th{position:sticky;top:0;background:var(--surface);color:var(--muted)}
  th:first-child,td:first-child{text-align:left}
  small{display:block;color:var(--muted);max-width:95ch}
</style>
