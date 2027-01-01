export const categories = {
  bath: 'Fürdőszoba|Bathroom',
  kitchen: 'Konyha|Kitchen',
  living: 'Lakótér|Living',
  storage: 'Tárolás|Storage',
  hvac: 'Gépészet|HVAC',
  power: 'Villamosság|Electrical',
  garage: 'Garázs|Garage',
};
export const source = {
  author: 'Perecix',
  version: 1,
  license: 'MIT',
  kind: 'procedural',
  path: 'geometry.mjs',
};
export const externalAssets = [];
export const number = (label, min, max, value, unit = 'db|pcs') => ({
  label,
  min,
  max,
  value,
  unit,
  type: 'integer',
});
export function choice(label, ...entries) {
  const options = Object.fromEntries(
    entries.map((e) => {
      const [key, hu, en = key] = e.split(':');
      return [key, hu + '|' + en];
    }),
  );
  return { label, type: 'choice', options, value: Object.keys(options)[0] };
}
const count = (label, n, max = 8, min = 1) => number(label, min, max, n);
const side = choice('Oldal|Side', 'left:Bal', 'right:Jobb');
const shape = choice('Alak|Shape', 'rectangle:Téglalap', 'oval:Ovális');
const open = number('Kihúzás|Extension', 0, 100, 0, '%');
const layouts = {
  rug: { shape, borders:count('Szegélyek|Borders',2,4,0) },
  curtain: { panels:count('Szárnyak|Panels',2,4), folds:count('Redők szárnyanként|Folds per panel',7,16,3), open:number('Széthúzás|Opening',0,90,25,'%') },
  plant: { leaves:count('Levelek|Leaves',16,36,8), pot:choice('Cserép|Pot','cone:Kúpos','straight:Egyenes') },
  pool: { shape, water:number('Vízszint|Water level',0,95,82,'%') },
  fireplace: { hearth:choice('Tűztér|Firebox','open:Nyitott','glass:Üveges'), logs:count('Hasábok|Logs',4,7) },
  sauna: { tiers:count('Padszintek|Bench levels',2,3), side },
  case: {
    doors: count('Ajtók modulonként|Doors per module', 2, 4, 0),
    drawers: count('Fiókok modulonként|Drawers per module', 1, 6, 0),
    open,
  },
  shelf: { rows: count('Polcok|Shelves', 4, 12), columns: count('Oszlopok|Columns', 2) },
  table: { shape, legs: choice('Lábazat|Base', 'four:Négy láb', 'central:Központi') },
  seat: {
    seats: count('Ülőhelyek|Seats', 3, 8, 3),
    layout: choice('Forma|Layout', 'straight:Egyenes', 'L:L', 'U:U', 'C:C'),
    side,
  },
  chair: { back: choice('Háttámla|Back', 'solid:Tömör', 'slats:Léces', 'none:Nincs') },
  bed: { size: choice('Típus|Type', 'single:Egyszemélyes', 'double:Kétszemélyes', 'bunk:Emeletes') },
  basin: {
    shape,
    bowls: count('Medencék|Bowls', 1, 3),
    tap: choice('Csap|Tap', 'high:Magas', 'low:Alacsony', 'none:Nincs'),
  },
  tap: { controls: count('Karok|Levers', 1, 2), side },
  wc: { mount: choice('Kivitel|Mount', 'floor:Álló', 'wall:Fali', 'tank:Tartályos') },
  shower: { screens: count('Üvegfalak|Screens', 2, 3) },
  rail: { bars: count('Rudak|Bars', 8, 22) },
  hob: { zones: count('Főzőzónák|Zones', 4, 6) },
  laundry: { load: choice('Betöltés|Load', 'front:Elöl', 'top:Felül') },
  appliance: { sections: count('Rekeszek|Sections', 2, 4) },
  fan: { fans: count('Ventilátorok|Fans', 1, 3) },
  panel: { panels: count('Panelek|Panels', 2, 4), fins: count('Bordák|Fins', 14, 40), mount: choice('Rögzítés|Mount', 'wall:Fali', 'floor:Álló') },
  pipe: { ports: count('Csonkok|Branches', 3, 12) },
  socket: { gangs: count('Egységek|Gangs', 1, 6) },
  light: { shape, lamps: count('Fényforrások|Lamps', 2, 6) },
  screen: { stand: choice('Rögzítés|Mount', 'desk:Talpas', 'wall:Fali') },
  rack: { slots: count('Helyek|Spaces', 4, 10) },
};
export const catalog = [];
function modelSource(id) {
  const module = ['bath','corner-bath','basin','bath-vanity','tap','wc','sink'].includes(id) ? 'sanitary'
    : ['washer','dryer','radiator','fan-coil'].includes(id) ? 'appliances'
    : ['rug','curtain','plant','pool','fireplace','sauna'].includes(id) ? 'interior' : null;
  return module ? {...source, path:'models/'+module+'.mjs', version:module==='interior'?1:2} : source;
}
function add(category, rows) {
  for (const [id, label, dimensions, kind, services = '', overrides = {}] of rows) {
    const [width, depth, height] = dimensions;
    const dimension = (label, v) => number(label, Math.max(5, Math.round(v / 4)), v * 4, v, 'mm');
    catalog.push({
      id,
      label,
      category,
      kind,
      source: modelSource(id),
      services: services.split(' ').filter(Boolean),
      documents: [],
      estimated: true,
      fields: {
        width: dimension('Szélesség|Width', width),
        depth: dimension('Mélység|Depth', depth),
        height: dimension('Magasság|Height', height),
        color: {
          label: 'Szín|Colour',
          type: 'color',
          value: { bath: '#e2ebe6', living: '#98b5aa', storage: '#dcb78f' }[category] ?? '#adc2cd',
        },
        material: choice('Anyag|Material', 'matte:Matt', 'metal:Fém', 'wood:Fa', 'gloss:Fényes'),
        ...layouts[kind],
        ...overrides,
      },
    });
  }
}
add('bath', [
  ['wc', 'WC|Toilet', [380, 650, 450], 'wc', 'cold drain'],
  ['bath', 'Fürdőkád|Bathtub', [1700, 750, 600], 'basin', 'cold hot drain', { bowls: undefined }],
  ['shower', 'Zuhany|Shower', [900, 900, 2100], 'shower', 'cold hot drain'],
  ['basin', 'Mosdó|Washbasin', [600, 460, 240], 'basin', 'cold hot drain'],
  ['bath-vanity', 'Mosdószekrény|Bathroom vanity', [800, 450, 900], 'vanity', 'cold hot drain', { doors: count('Ajtók|Doors', 2, 4) }],
  ['mirror', 'Fali tükör|Wall mirror', [600, 35, 700], 'mirror'],
  ['corner-bath', 'Sarokkád|Corner bathtub', [1400, 1400, 600], 'corner-bath', 'cold hot drain'],
  ['shower-niche', 'Beépített zuhanyfülke|Recessed shower', [950, 900, 2000], 'shower-niche', 'cold hot drain'],
  ['shower-fixture', 'Fali zuhanyszett|Wall shower set', [250, 350, 1100], 'shower-fixture', 'cold hot', {color:{label:'Szín|Colour',type:'color',value:'#b9c3c6'},material:choice('Anyag|Material','metal:Fém','matte:Matt','gloss:Fényes')}],
  ['tap', 'Csaptelep|Faucet', [160, 220, 300], 'tap', 'cold hot'],
  ['washer', 'Mosógép|Washing machine', [600, 600, 850], 'laundry', 'electric cold drain'],
  ['dryer', 'Szárítógép|Dryer', [600, 620, 850], 'laundry', 'electric drain'],
  ['towel-rail', 'Törölközőszárító|Towel warmer', [500, 90, 1200], 'rail', 'heating'],
]);
add('kitchen', [
  ['base', 'Alsószekrény|Base cabinet', [600, 600, 880], 'case'],
  [
    'wall-unit',
    'Faliszekrény|Wall cabinet',
    [800, 350, 720],
    'case',
    '',
    { drawers: count('Fiókok modulonként|Drawers per module', 0, 4, 0) },
  ],
  ['tall', 'Magasszekrény|Tall unit', [600, 600, 2100], 'case'],
  ['worktop', 'Munkalap|Worktop', [2000, 620, 40], 'table', '', { legs: undefined }],
  ['sink', 'Mosogató|Kitchen sink', [800, 500, 250], 'basin', 'cold hot drain'],
  ['fridge', 'Hűtő|Refrigerator', [650, 650, 1850], 'appliance', 'electric'],
  ['hob', 'Főzőlap|Cooktop', [600, 520, 55], 'hob', 'electric'],
  ['oven', 'Sütő|Oven', [600, 570, 600], 'appliance', 'electric'],
  ['dishwasher', 'Mosogatógép|Dishwasher', [600, 570, 820], 'appliance', 'electric cold drain'],
  ['hood', 'Elszívó|Extractor hood', [900, 500, 400], 'fan', 'electric duct'],
  ['microwave', 'Mikrohullámú sütő|Microwave', [500, 400, 300], 'appliance', 'electric'],
  ['coffee', 'Kávéfőző|Coffee maker', [280, 380, 360], 'appliance', 'electric'],
]);
add('living', [
  ['bed', 'Ágy|Bed', [1000, 2050, 950], 'bed'],
  ['sofa', 'Kanapé|Sofa', [2400, 1500, 850], 'seat'],
  ['armchair', 'Fotel|Armchair', [840, 850, 860], 'chair'],
  ['chair', 'Szék|Chair', [450, 480, 900], 'chair'],
  ['bench', 'Pad|Bench', [1500, 480, 850], 'chair'],
  ['table', 'Étkezőasztal|Dining table', [1600, 900, 750], 'table'],
  ['desk', 'Íróasztal|Desk', [1300, 700, 750], 'table'],
  ['tv', 'Televízió|TV', [1300, 200, 800], 'screen', 'electric data'],
  ['computer', 'Számítógép|Computer', [240, 480, 470], 'fan', 'electric data'],
]);
add('storage', [
  ['wardrobe', 'Gardrób|Wardrobe', [2100, 600, 2200], 'case'],
  ['cabinet', 'Szekrény|Cabinet', [950, 450, 1500], 'case'],
  [
    'dresser',
    'Komód|Dresser',
    [1100, 480, 850],
    'case',
    '',
    {
      doors: count('Ajtók modulonként|Doors per module', 0, 4, 0),
      drawers: count('Fiókok modulonként|Drawers per module', 4, 6, 0),
    },
  ],
  ['bookcase', 'Könyvespolc|Bookcase', [900, 300, 1900], 'shelf'],
  ['shelf', 'Polc|Shelving', [1200, 400, 1600], 'shelf'],
]);
add('hvac', [
  ['radiator', 'Radiátor|Radiator', [1000, 120, 600], 'panel', 'heating'],
  ['fan-coil', 'Fan-coil|Fan coil', [900, 220, 600], 'fan', 'electric heating drain', {mount:choice('Rögzítés|Mount','floor:Álló','wall:Fali')}],
  ['heat-pump', 'Hőszivattyú|Heat pump', [1100, 460, 1050], 'fan', 'electric heating refrigerant'],
  ['pump', 'Szivattyú|Pump', [200, 160, 230], 'pipe', 'electric heating'],
  ['gas-boiler', 'Gázkazán|Gas boiler', [500, 400, 850], 'appliance', 'electric heating gas'],
  ['manifold', 'Osztó|Manifold', [600, 150, 400], 'pipe', 'heating'],
  ['buffer-tank', 'Puffertartály|Buffer tank', [700, 700, 1750], 'pipe', 'heating'],
  ['valve', 'Szelep|Valve', [120, 70, 120], 'pipe', 'heating'],
  ['air-conditioner', 'Klíma|Air conditioner', [900, 250, 300], 'fan', 'electric refrigerant drain'],
]);
add('power', [
  ['outlet', 'Dugalj|Socket', [86, 45, 86], 'socket', 'electric'],
  ['switch', 'Kapcsoló|Switch', [86, 35, 86], 'socket', 'electric'],
  ['light', 'Lámpatest|Light', [450, 450, 110], 'light', 'electric'],
  ['distribution-board', 'Elosztó|Distribution board', [400, 120, 600], 'socket', 'electric'],
  ['junction-box', 'Kötődoboz|Junction box', [100, 55, 100], 'socket', 'electric'],
  ['data-outlet', 'Adatcsatlakozó|Data outlet', [86, 35, 86], 'socket', 'data'],
]);
add('garage', [
  ['bike-rack', 'Kerékpártároló|Bike rack', [1800, 500, 350], 'rack'],
  ['workbench', 'Munkapad|Workbench', [1800, 800, 900], 'table'],
]);
add('living',[
  ['rug','Szőnyeg|Rug',[2200,1500,16],'rug'],
  ['curtain','Függöny|Curtain',[2400,170,2500],'curtain'],
  ['plant','Cserepes növény|Potted plant',[720,720,1050],'plant'],
  ['fireplace','Kandalló|Fireplace',[1300,590,1150],'fireplace'],
]);
add('bath',[
  ['pool','Medence|Pool',[5800,3400,1450],'pool','cold drain'],
  ['sauna','Szauna|Sauna',[1900,1650,2150],'sauna','electric'],
]);
for (const item of catalog) for (const key in item.fields) if (!item.fields[key]) delete item.fields[key];
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function search(query = '', category = '', items = catalog) {
  return items.filter(
    (o) =>
      (!category || o.category === category) &&
      fold(query)
        .trim()
        .split(/\s+/)
        .every((word) =>
          fold(
            [
              o.id,
              o.label,
              categories[o.category],
              ...Object.values(o.fields).flatMap((f) => Object.values(f.options ?? {})),
            ].join(' '),
          ).includes(word),
        ),
  );
}
export function check(ok, key) {
  if (!ok) throw new Error(key);
}
export const record = (v) =>
  v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
export function resolve(fields, input = {}) {
  check(record(input), 'parameters');
  const values = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value]));
  for (const [k, v] of Object.entries(input)) {
    check(Object.hasOwn(fields, k), k);
    const f = fields[k];
    check(
      f.type === 'integer'
        ? Number.isInteger(v) && v >= f.min && v <= f.max
        : typeof v === 'string' &&
            (f.type === 'color' ? /^#[a-f0-9]{6}$/i.test(v) : Object.hasOwn(f.options, v)),
      k,
    );
    values[k] = v;
  }
  return values;
}

// Named starting points, independent of the continuous dimensions and finishes.
export function variants(o) {
  const presets = [];
  for (const [key, f] of Object.entries(o.fields)) {
    if (presets.length) break;
    if (o.id === 'sofa' && key === 'seats') continue;
    if (['width', 'depth', 'height', 'material', 'color', 'open'].includes(key)) continue;
    if (f.options) {
      for (const [value, label] of Object.entries(f.options)) {
        if (o.id === 'sofa' && (key === 'side' || value === 'L')) continue;
        if (o.id === 'tap' && key === 'side') continue;
        const overrides = { [key]: value };
        if (o.id === 'bed')
          Object.assign(overrides, {
            width: value === 'double' ? 1800 : 1000,
            height: value === 'bunk' ? 1800 : 950,
          });
        presets.push({ id: key + '-' + value, label, overrides });
      }
      if (o.id === 'sofa' && key === 'layout')
        for (const side of ['left', 'right'])
          presets.push({
            id: 'L-' + side,
            label: side === 'left' ? 'L bal|L left' : 'L jobb|L right',
            overrides: { layout: 'L', side },
          });
    } else if (!presets.length) {
      for (const value of new Set([f.min, f.value, f.max])) {
        const [hu, en] = f.label.split('|');
        presets.push({
          id: key + '-' + value,
          label: hu + ' × ' + value + '|' + en + ' × ' + value,
          overrides: { [key]: value },
        });
      }
    }
  }
  return presets;
}

// Asset metadata only. External files require separate review before bundling.
/**
 * @typedef {{kind:"glb"|"gltf",path:string,sourceUrl:string,author:string,
 * version:string,license:"MIT"|"CC0-1.0",attribution:string,
 * sha256:string,mmPerUnit:number,scope:Record<string,string|number>}} AssetSource
 */
