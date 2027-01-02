import {mount} from 'svelte';
import LabHeader from './src/LabHeader.svelte';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { household, dispose } from './src/model/object-catalog/preview.mjs';
import { resolve, search, variants } from './src/model/object-catalog/catalog.mjs';
import { schema, match, validDocument, validateData } from './src/model/object-catalog/technical.mjs';
import {gardenItems} from './src/model/garden-catalog.mjs';
import {gardenModel,gardenPlan} from './src/model/garden.ts';
const garden={categories:{garden:'Kert|Garden'},items:gardenItems,preview(item,params){
  const o={kind:item.id,...params},symbol=gardenPlan(o);
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',symbol.path);path.setAttribute('fill',symbol.fill);
  path.setAttribute('transform','rotate('+o.angle+')');
  return {group:gardenModel(o),plan:[path]};
}};
import {vehicles} from './src/model/vehicle-catalog.mjs';
const vehiclePage=new URLSearchParams(location.search).get('catalog')==='vehicles';
const providers = vehiclePage?[vehicles,garden]:[household];
const items = providers.flatMap((p) => p.items);
const $ = (s) => document.querySelector(s);
const draftDocuments=new Map();
let en = localStorage.getItem('lab-language')==='en',
  current = vehiclePage?items[0]:items.find((i) => i.id === 'wardrobe'),
  params,
  data,
  group;
const t = (s) => s.split('|')[Number(en)] ?? s;
function element(tag, label = '') {
  const el = document.createElement(tag);
  el.textContent = t(label);
  return el;
}
const option = (key, label) => new Option(t(label), key);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(33, 1, 0.1, 100000);
const renderer = new T.WebGLRenderer({ canvas: $('canvas'), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const controls = new OrbitControls(camera, renderer.domElement);
const sun = new T.DirectionalLight(0xfff6e8, 2.1);
sun.position.set(-4, 7, 5);
scene.add(sun, new T.HemisphereLight(0xf6fcff, 0xa0aaa6, 1.9));
const render = () => renderer.render(scene, camera);
controls.addEventListener('change', render);
function frame() {
  if (!group) return;
  const sphere = new T.Box3().setFromObject(group).getBoundingSphere(new T.Sphere());
  const distance =
    (sphere.radius * 1.12) /
    Math.sin(Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.min(camera.aspect, 1)));
  controls.target.copy(sphere.center);
  controls.minDistance = distance * 0.1;
  controls.maxDistance = distance * 5;
  if(vehiclePage)camera.near=distance*.008;
  camera.far = distance * 10;
  camera.updateProjectionMatrix();
  camera.position.set(vehiclePage?1.26:0.62, vehiclePage?.48:.54, 1).normalize().multiplyScalar(distance).add(sphere.center);
  controls.update();
  render();
}
new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = $('#stage');
  if (w && h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    frame();
  }
}).observe($('#stage'));
$('#home').onclick = frame;
function documents() {
  const docs = $('#docs');
  docs.replaceChildren();
  const labels = {
    unknown: 'Nincs igazolva|Unverified',
    match: 'Megadott paraméteregyezés (nem igazolt gyártói adat)|Supplied parameters match (not manufacturer verified)',
    mismatch: 'Nem illeszkedik|Mismatch',
  };
  const allDocuments=[...current.documents,...(draftDocuments.get(current.id)??[])];
  if (!allDocuments.length)
    docs.textContent = t('Nincs gyártói dokumentum • nincs igazolva|No manufacturer document • unverified');
  for (const d of allDocuments) {
    docs.append(element('strong', labels[match(current, params, data, d)]));
    if (!validDocument(d)) continue;
    const a = element('a');
    a.textContent = d.title + ' · ' + d.url;
    a.href = d.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const info = element('p');
    info.textContent = [
      t(
        {
          datasheet: 'Adatlap|Datasheet',
          dimensions: 'Méretrajz|Dimensions',
          installation: 'Beépítés|Installation',
          declaration: 'Nyilatkozat|Declaration',
        }[d.kind],
      ),
      d.version,
      d.sha256,
    ]
      .filter(Boolean)
      .join(' · ');
    docs.append(info, a);
  }
  try {
    validateData(current, params, data);
    $('output').textContent = '';
  } catch (e) {
    $('output').textContent =
      t('Ellenőrizd a mezőt|Check field') + ' – ' + t(schema(current)[e.message]?.label ?? e.message);
  }
}
function draw(fit = true) {
  if (group) {
    scene.remove(group);
    dispose(group);
  }
  const preview = providers.find((p) => p.items.includes(current)).preview(current, params, data);
  group = preview.group;
  scene.add(group);
  const svg = $('svg');
  svg.replaceChildren(...preview.plan);
  const b = svg.getBBox(),
    m = 0.06 * Math.max(b.width, b.height);
  svg.setAttribute('viewBox', [b.x - m, b.y - m, b.width + 2 * m, b.height + 2 * m].join(' '));
  $('#summary').textContent =
    current.id + '   ·   ' + [params.width, params.depth, params.height].join(' × ') + ' mm';
  if (fit) frame();
  else render();
  documents();
}
function controlsFor(fields, technical) {
  const root = $(technical ? '#data' : '#fields');
  root.replaceChildren();
  if (!technical) {
    const presets = variants(current);
    const label = element('label', 'Kiinduló változat|Starting variant');
    const select = element('select');
    select.add(option('', 'Választás…|Choose…'));
    for (const v of presets) select.add(option(v.id, v.label));
    const selected = presets.find((v) => Object.entries(v.overrides).every(([k, val]) => params[k] === val));
    select.value = selected?.id ?? '';
    select.id = 'preset';
    select.onchange = () => {
      const preset = presets.find((v) => v.id === select.value);
      if (!preset) return;
      params = resolve(current.fields, { ...params, ...preset.overrides });
      show();
    };
    label.append(select);
    root.append(label);
  }
  for (const [key, f] of Object.entries(fields)) {
    const unit = f.unit ? ' (' + t(f.unit) + ')' : '';
    const label = element('label', t(f.label) + unit);
    const input = element(f.options ? 'select' : 'input');
    input.id = 'input-' + key;
    if (f.options) {
      if (technical) input.add(option('', '—'));
      for (const [k, v] of Object.entries(f.options)) input.add(option(k, v));
    } else {
      input.type = f.type === 'integer' ? 'number' : f.type;
      if (input.type === 'number') {
        input.min = f.min ?? 0;
        input.step = technical ? 'any' : 1;
        if (f.max) input.max = f.max;
      }
      if (technical) input.placeholder = '—';
    }
    input.value = technical ? (data[key]?.value ?? '') : params[key];
    if (!technical)
      input.title =
        t('Alapérték|Default') +
        ' ' +
        t(f.options?.[f.value] ?? String(f.value)) +
        (f.min != null ? ' · ' + f.min + '–' + f.max : '');
    input.oninput = () => {
      const value = input.type === 'number' ? input.valueAsNumber : input.value;
      if (technical) {
        if (input.value === '') delete data[key];
        else data[key] = { value, origin: 'provided' };
        if(current.id==='radiator')draw(false);else documents();
      } else if (input.value !== '' && input.validity.valid) {
        const overrides =
          key === 'size' && current.id === 'bed'
            ? variants(current).find((v) => v.overrides.size === value).overrides
            : { [key]: value };
        params = resolve(current.fields, { ...params, ...overrides });
        for (const k in overrides) if (k !== key) $('#input-' + k).value = params[k];
        $('#preset').value =
          variants(current).find((v) => Object.entries(v.overrides).every(([k, val]) => params[k] === val))
            ?.id ?? '';
        draw(['width', 'height', 'depth', 'size'].includes(key));
      }
    };
    if (!technical)
      input.onchange = () => {
        input.value = params[key];
      };
    label.append(input);
    root.append(label);
  }
}
function list() {
  const results = search($('#query').value, $('#category').value, items);
  $('#count').textContent = results.length + ' / ' + items.length + t(' család| families');
  $('#list').replaceChildren(
    ...results.map((o) => {
      const b = element('button', o.label);
      b.setAttribute('aria-pressed', String(o === current));
      b.onclick = () => {
        current = o;
        reset();
      };
      return b;
    }),
  );
}
function show() {
  list();
  $('#name').textContent = t(current.label);
  const s = current.source;
  $('#source').textContent = [s.author, s.license, s.path, 'v' + s.version].join(' · ');
  controlsFor(current.fields, false);
  controlsFor(schema(current), true);
  draw();
}
function reset() {
  params = resolve(current.fields);
  data = {};
  show();
}
function translate() {
  document.documentElement.lang = en ? 'en' : 'hu';
  for (const [id, label] of Object.entries({
    'vehicles-link':vehiclePage?'Háztartási objektumok|Household objects':'Járművek és kert|Vehicles and garden',
    'doc-form-title':'Dokumentum társítása|Attach document',
    'doc-title-label':'Cím|Title',
    'doc-version-label':'Dokumentum verziója|Document version',
    'doc-add':'Társítás az aktuális paraméterekhez|Attach to current parameters',
    reset: 'Alaphelyzet|Reset',
    params: 'Paraméterek|Parameters',
    technical: 'Műszaki adatok|Technical data',
    note: 'Üres = ismeretlen. Kézi adat, nincs igazolva.|Blank = unknown. Manual input, unverified.',
    top: 'Felülnézet|Top view',
    status: 'Becsült vázlat • nincs mentés|Estimated sketch • no saving',
    hint: 'Forgatás húzással · nagyítás görgővel|Drag to orbit · scroll to zoom',
  }))
    $('#' + id).textContent = t(label);
  $('#home').title = t('Nézet visszaállítása|Reset view');
  $('#query').placeholder = t('Keresés…|Search…');
  const c = $('#category'),
    value = c.value;
  c.replaceChildren(
    option('', 'Minden kategória|All categories'),
    ...providers.flatMap((p) => Object.entries(p.categories).map(([k, v]) => option(k, v))),
  );
  c.value = value;
}
$('#doc-add').onclick=()=>{
  const doc={id:'local-'+Date.now(),title:$('#doc-title').value,url:$('#doc-url').value,version:$('#doc-version').value,
    kind:'datasheet',family:current.id,manufacturer:data.manufacturer?.value,model:data.model?.value,variant:data.variant?.value,scope:{...params}};
  if(!validDocument(doc)){ $('#doc-error').textContent=t('Adj meg gyártót, modellt és változatot a műszaki adatoknál, címet, verziót és HTTPS URL-t.|Enter manufacturer, model and variant under technical data, plus title, version and HTTPS URL.');return;}
  const existing=draftDocuments.get(current.id)??[];
  if(existing.length>=8){$('#doc-error').textContent=t('Legfeljebb 8 dokumentum.|At most 8 documents.');return;}
  draftDocuments.set(current.id,[...existing,doc]);$('#doc-error').textContent=t('Csak átmeneti, felhasználó által megadott társítás.|Temporary, user-provided association.');documents();
};
mount(LabHeader,{target:$('#lab-header'),props:{active:'objects',onLanguage(value){
  en=value;translate();show();
}}});
$('#reset').onclick = reset;
$('#query').oninput = $('#category').onchange = list;
$('#vehicles-link').href=vehiclePage?'/lab.html':'/lab.html?catalog=vehicles';
translate();
reset();
