import { applyObject } from './instances.mjs';
import { catalog, check } from './catalog.mjs';
const string = { type: 'string' },
  integer = { type: 'integer' };
const obj = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const placement = obj(
  {
    type: { enum: catalog.map((o) => o.id) },
    rotation: { type: 'number', minimum: 0, exclusiveMaximum: 360 },
    position: obj({ levelId: string, x: integer, y: integer, z: integer }),
    link: obj({ systemId: string, deviceId: string }),
    parameters: { type: 'object', additionalProperties: { type: ['string', 'integer'] } },
    technical: {
      type: 'object',
      additionalProperties: obj(
        {
          value: { type: ['string', 'number'] },
          origin: { enum: ['provided', 'estimated', 'document'] },
          documentId: string,
        },
        ['value', 'origin'],
      ),
    },
  },
  ['type', 'rotation'],
);
placement.oneOf = [{ required: ['position'] }, { required: ['link'] }];
export const objectOperations = [
  obj({ type: { enum: ['addObject', 'replaceObject'] }, id: string, object: placement }),
  obj({ type: { const: 'removeObject' }, id: string }),
];
export function applyObjects(items, commands, context) {
  check(Array.isArray(commands) && commands.length > 0 && commands.length <= 50, 'commands');
  return commands.reduce((acc, c) => applyObject(acc, c, context), items);
}
