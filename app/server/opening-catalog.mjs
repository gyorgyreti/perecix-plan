import {templates} from '../src/model/opening-templates.ts';
import {limits,colorPattern,materials} from '../src/model/catalog.ts';

const range=key=>({type:'integer',minimum:limits[key][0],maximum:limits[key][1]});
const frame={material:{enum:materials},frameWidth:range('frameWidth'),frameDepth:range('frameDepth'),color:{type:'string',pattern:colorPattern}};
const sash={...frame,sashWidth:range('sashWidth'),view:{const:'inside'}};
export const operations=[
  {...frame,material:{const:'wood'},type:{const:'wood-slider'},slideSide:{enum:['left','right']},mountSide:{enum:['positive','negative']}},
  {...frame,type:{const:'garage'},slats:range('slats')},
  {...frame,type:{const:'sliding'},slideSide:{enum:['left','right']}},
  {...frame,type:{const:'fixed'},columns:range('columns'),rows:range('rows')},
  {...sash,type:{const:'tilt'},direction:{const:'inward'}},
  {...sash,type:{const:'side-hung'},glazed:{type:'boolean'},hingeSide:{enum:['left','right']},direction:{enum:['inward','outward']},handleHeight:range('handleHeight')}
];

export const catalog={
  units:'mm',
  usage:'Copy a template into addOpening and supply id, wallId, offset, width, height and sill. Replace the whole operation in updateOpening. Example values only. For equal door leaves set passiveWidth to half the cut width. Document links and size ranges never certify a product. Width and height describe the wall cut. Frame fits the cut. Handle height starts at the lower sash edge. Left/right are seen from view facing the wall. For wood-slider use wood on a shared wall without opensInto. Positive mounts below horizontal or right of upward walls (normal -dy,dx). Reserve one cut width for travel. Interior side-hung doors require inward and opensInto. Garage slats roll up, slideSide follows the local wall axis from A to B. Fixed, tilt and side-hung require a straight wall. Frame depth must fit wall thickness. Use center or exterior-face for framePosition. Passage has no frame or operation.',
  usageHu:'Másold a mintát az addOpening parancsba az id, wallId, offset, width, height és sill mezőkkel. Az updateOpening a teljes operation mezőt cseréli. A méretek példák, a szélesség és magasság a falnyílásé. Azonos ajtószárnyakhoz a passiveWidth a szélesség fele. A kilincsmagasság a szárny aljától értendő. A bal és jobb oldal a view nézőpontból értendő. A wood-slider közös falra kerül, fa anyaggal, opensInto nélkül. A positive oldal normálisa (-dy,dx), a toláshoz egy nyílásszélesség kell. Nyíló belső ajtónál side-hung, inward és opensInto szükséges. A kapu felfelé gördül, a tolóajtó iránya a fal helyi A–B tengelyére vonatkozik. Az új profilok egyenes falon használhatók. A tok férjen el a falban. Átjáróhoz nincs tok vagy működés. A dokumentumhivatkozás nem igazol megfelelőséget.',
  templates
};
