import { catalog, check, record, resolve } from './catalog.mjs';
import { validateData, validateDocuments } from './technical.mjs';
const key = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(v);
function exact(value, allowed) {
  check(record(value) && Object.keys(value).every((k) => allowed.includes(k)), 'keys');
}
// Pure reducer for the host's revision-checked MCP transaction. No storage.
export function applyObject(items, command, context) {
  const edit = objectEditor(items, context);
  edit.apply(command);
  return edit.values();
}

// A private copy preserves insertion order and leaves the caller untouched on failure.
export function objectEditor(items, { levels, services = [], definitions = catalog }) {
  const entries = new Map(items.map(item => [item.id, item]));
  const types = new Map(definitions.map(def => [def.id, def]));
  return {
    values: () => Array.from(entries.values()),
    apply(command) {
      const item = validateChange(entries, command, levels, services, types);
      if (item) entries.set(item.id, item);
      else entries.delete(command.id);
      return item;
    },
    get size() { return entries.size; },
  };
}

function validateChange(items, command, levels, services, types) {
  exact(command, ['type', 'id', 'object']);
  const { type: op, id, object } = command;
  check(key(id) && ['addObject', 'replaceObject', 'removeObject'].includes(op), 'command');

  check(!items.has(id) === (op === 'addObject'), 'id');
  if (op === 'removeObject') {
    check(!Object.hasOwn(command, 'object'), 'object');
    return;
  }
  exact(object, ['type', 'position', 'rotation', 'parameters', 'technical', 'link','documents']);
  const { type, position, rotation, parameters, technical, link, documents } = object;
  const def = types.get(type);
  check(def, 'type');
  check(Number.isFinite(rotation) && rotation >= 0 && rotation < 360, 'rotation');
  if (link !== undefined) {
    check(position === undefined, 'linked position');
    exact(link, ['systemId', 'deviceId']);
    const device = services.find((s) => s.id === link.systemId)?.devices.find((d) => d.id === link.deviceId);
    check(
      device &&
        device.kind === type &&
        !Array.from(items.values()).some(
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
  return item;
}
