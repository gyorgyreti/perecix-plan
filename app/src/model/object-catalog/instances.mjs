import { catalog, check, record, resolve } from './catalog.mjs';
import { validateData, validateDocuments } from './technical.mjs';
const key = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(v);
function exact(value, allowed) {
  check(record(value) && Object.keys(value).every((k) => allowed.includes(k)), 'keys');
}
// Pure reducer for the host's revision-checked MCP transaction. No storage.
export function applyObject(items, command, { levels, services = [], definitions = catalog }) {
  exact(command, ['type', 'id', 'object']);
  const { type: op, id, object } = command;
  check(key(id) && ['addObject', 'replaceObject', 'removeObject'].includes(op), 'command');
  const index = items.findIndex((i) => i.id === id);
  check(index < 0 === (op === 'addObject'), 'id');
  if (op === 'removeObject') {
    check(!Object.hasOwn(command, 'object'), 'object');
    return items.filter((i) => i.id !== id);
  }
  exact(object, ['type', 'position', 'rotation', 'parameters', 'technical', 'link','documents']);
  const { type, position, rotation, parameters, technical, link, documents } = object;
  const def = definitions.find((o) => o.id === type);
  check(def, 'type');
  check(Number.isFinite(rotation) && rotation >= 0 && rotation < 360, 'rotation');
  if (link !== undefined) {
    check(position === undefined, 'linked position');
    exact(link, ['systemId', 'deviceId']);
    const device = services.find((s) => s.id === link.systemId)?.devices.find((d) => d.id === link.deviceId);
    check(
      device &&
        device.kind === type &&
        !items.some(
          (i) => i.id !== id && i.link?.systemId === link.systemId && i.link.deviceId === link.deviceId,
        ),
      'link',
    );
  } else {
    exact(position, ['levelId', 'x', 'y', 'z']);
    check(
      levels.some((l) => l.id === position.levelId) &&
        [position.x, position.y, position.z].every(Number.isSafeInteger),
      'position',
    );
  }
  const values = resolve(def.fields, parameters);
  const refs=validateDocuments(def,documents);
  const item = {
    id,
    type,
    rotation,
    parameters: values,
    technical: validateData(def, values, technical),
    ...(refs.length?{documents:refs}:{}),
    ...structuredClone(link ? { link } : { position }),
  };
  return index < 0 ? [...items, item] : items.map((i) => (i.id === id ? item : i));
}
