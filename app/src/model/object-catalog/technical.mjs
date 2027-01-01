import { check, record, resolve, choice } from './catalog.mjs';
const text = (label) => ({ type: 'text', label });
const measure = (label, unit) => ({ type: 'number', label, unit });
const yesNo = (label) => choice(label, 'yes:Igen', 'no:Nem');
const electric = {
  ratedInput: measure('Névleges felvétel|Rated input', 'W'),
  maxInput: measure('Maximális felvétel|Maximum input', 'W'),
  voltage: measure('Névleges feszültség|Rated voltage', 'V'),
  phases: choice('Fázisszám|Phases', '1:1', '2:2', '3:3'),
  maxCurrent: measure('Gyártói max. áram|Manufacturer max current', 'A'),
  startingCurrent: measure('Indítási áram|Starting current', 'A'),
  connection: choice('Bekötés|Connection', 'plug:Dugvilla', 'fixed:Fix', 'other:Egyéb'),
  mode: text('Üzemállapot|Operating mode'),
  energy: measure('Energiafogyasztás|Energy use', 'kWh'),
  period: text('Fogyasztási időszak|Energy period'),
};
const ports = {
  cold: 'Hidegvíz|Cold water',
  hot: 'Melegvíz|Hot water',
  drain: 'Lefolyó|Drain',
  heating: 'Fűtés|Heating',
  gas: 'Gáz|Gas',
  duct: 'Légcsatorna|Duct',
  refrigerant: 'Hűtőközeg|Refrigerant',
};
export function schema(o) {
  const fields = {
    manufacturer: text('Gyártó|Manufacturer'),
    model: text('Modell|Model'),
    variant: text('Változat|Variant'),
  };
  if (o.services.includes('electric')) Object.assign(fields, electric);
  for (const service of o.services) {
    if (ports[service]) {
      fields[service + 'Diameter'] = measure(ports[service], 'mm');
      const [hu, en] = ports[service].split('|');
      fields[service + 'Port'] = text(hu + ' csatlakozás|' + en + ' connection');
    }
    if (service === 'data') fields.dataPort = text('Adatport|Data port');
  }
  if (o.services.includes('heating') || o.id === 'air-conditioner')
    Object.assign(fields, {
      thermalOutput: measure('Hőteljesítmény|Thermal output', 'W'),
      conditions: text('Mérési feltétel|Test conditions'),
    });
  if(o.id==='radiator'||o.id==='towel-rail')Object.assign(fields,{
    connectionArrangement:choice('Csatlakozók elrendezése|Connection arrangement','same-side:Azonos oldal','opposite-sides:Ellentétes oldalak','unknown:Ismeretlen'),
    supplySide:choice('Előremenő oldal|Supply side','left:Bal (elölnézet)','right:Jobb (elölnézet)','door-side:Ajtó felőli','unknown:Ismeretlen'),
    returnSide:choice('Visszatérő oldal|Return side','left:Bal (elölnézet)','right:Jobb (elölnézet)','door-side:Ajtó felőli','unknown:Ismeretlen'),
  });
  if (o.id === 'heat-pump')
    Object.assign(fields, {
      heats: yesNo('Fűtés|Heating'),
      cools: yesNo('Hűtés|Cooling'),
      dhw: yesNo('HMV|Domestic hot water'),
      auxiliaryInput: measure('Fűtőbetét felvétele|Auxiliary heater input', 'W'),
    });
  return fields;
}
export function validDocument(doc) {
  try {
    return (
      record(doc) &&
      ['id', 'title', 'version', 'manufacturer', 'model', 'variant'].every(
        (k) => typeof doc[k] === 'string' && doc[k].trim(),
      ) &&
      ['datasheet', 'installation', 'dimensions', 'declaration'].includes(doc.kind) &&
      typeof doc.url === 'string' &&
      new URL(doc.url).protocol === 'https:' && !new URL(doc.url).username && !new URL(doc.url).password && doc.url.length<=1024 &&
      (doc.sha256 === undefined || (typeof doc.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(doc.sha256)))
    );
  } catch {
    return false;
  }
}
function validValue(f, v) {
  return f.type === 'number'
    ? Number.isFinite(v) && v >= 0
    : typeof v === 'string' &&
        v.trim().length > 0 &&
        v.length <= 200 &&
        (f.type === 'text' || Object.hasOwn(f.options, v));
}
// Applicability must explicitly cover every persisted geometry parameter.
export function match(o, params, data, doc) {
  if (!validDocument(doc) || doc.family !== o.id || !record(doc.scope)) return 'unknown';
  const values = resolve(o.fields, params);
  let missing = false;
  for (const k of ['manufacturer', 'model', 'variant']) {
    if (!data[k]) missing = true;
    else if (data[k].value !== doc[k]) return 'mismatch';
  }
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(doc.scope, key)) {
      missing = true;
      continue;
    }
    const rule = doc.scope[key];
    if (Array.isArray(rule)) {
      if (rule.length !== 2 || !rule.every(Number.isFinite) || typeof value !== 'number' || rule[0] > rule[1])
        return 'unknown';
      if (value < rule[0] || value > rule[1]) return 'mismatch';
    } else if (value !== rule) return 'mismatch';
  }
  const fields = schema(o);
  for (const [k, v] of Object.entries(doc.scope)) {
    if (Object.hasOwn(values, k)) continue;
    if (!Object.hasOwn(fields, k) || !validValue(fields[k], v) || !data[k]) missing = true;
    else if (data[k].value !== v) return 'mismatch';
  }
  return missing ? 'unknown' : 'match';
}
export function validateDocuments(def,documents=[]){
  check(Array.isArray(documents)&&documents.length<=8,'documents');
  const ids=new Set();
  for(const doc of documents){
    check(validDocument(doc)&&doc.family===def.id&&record(doc.scope)&&!ids.has(doc.id)&&Object.keys(doc).every(k=>['id','title','version','manufacturer','model','variant','kind','url','sha256','family','scope'].includes(k)),'documents');
    for(const [k,v] of Object.entries(doc.scope)){
      check(Object.hasOwn(def.fields,k)||Object.hasOwn(schema(def),k),'scope');
      check(typeof v==='string'||Number.isFinite(v)||Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&v[0]<=v[1],'scope');
    }
    ids.add(doc.id);
  }
  return structuredClone(documents);
}
export function validateData(o, params, data = {}) {
  const fields = schema(o);
  check(record(data), 'technical');
  for (const [k, entry] of Object.entries(data)) {
    check(
      Object.hasOwn(fields, k) &&
        record(entry) &&
        Object.keys(entry).every((x) => ['value', 'origin', 'documentId'].includes(x)) &&
        validValue(fields[k], entry.value),
      k,
    );
    check(['provided', 'estimated', 'document'].includes(entry.origin), k);
    if (entry.origin === 'document') {
      const doc = o.documents.find((d) => d.id === entry.documentId);
      check(
        match(o, params, data, doc) === 'match' &&
          Object.hasOwn(doc.scope, k) &&
          doc.scope[k] === entry.value,
        k,
      );
    } else check(!Object.hasOwn(entry, 'documentId'), k);
  }
  check(!data.energy || data.period, 'period');
  if (o.id === 'heat-pump' && data.thermalOutput?.origin === 'document') {
    check(
      data.conditions?.origin === 'document' && data.conditions.documentId === data.thermalOutput.documentId,
      'conditions',
    );
  }
  check(!data.maxInput || !data.ratedInput || data.maxInput.value >= data.ratedInput.value, 'maxInput');
  return structuredClone(data);
}
