import type {Command} from './building';

const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-command');
  return value as Record<string, unknown>;
};
function exact(value: unknown, required: string[], optional: string[] = []) {
  const x = object(value);
  if (required.some(key => !Object.hasOwn(x,key)) ||
      Object.keys(x).some(key => !required.includes(key) && !optional.includes(key))) throw new Error('invalid-command');
  return x;
}
const integer = (v: unknown) => {if (!Number.isSafeInteger(v)) throw new Error('invalid-command');};
const string = (v: unknown) => {if (typeof v !== 'string') throw new Error('invalid-command');};
const roomFields=['id','name','x','y','width','depth'];
const patchFields=roomFields.slice(1);
const openingFields=['id','wallId','kind','offset','width','sill','height'];

// External clients must not silently submit unknown fields or coerce values.
export function parseCommand(value: unknown): Command {
  const x=object(value);
  switch(x.type) {
    case 'addRoom': {
      exact(x,['type','room']);
      const r=exact(x.room,roomFields);
      string(r.id);string(r.name);
      for(const field of roomFields.slice(2)) integer(r[field]);
      break;
    }
    case 'updateRoom': {
      exact(x,['type','id','patch']);string(x.id);
      const p=exact(x.patch,[],patchFields);
      if(!Object.keys(p).length) throw new Error('invalid-command');
      for(const [key,val] of Object.entries(p)) (key==='name'?string:integer)(val);
      break;
    }
    case 'addOpening': {
      exact(x,['type','opening']);
      const o=exact(x.opening,openingFields);
      string(o.id);string(o.wallId);
      if(o.kind!=='door' && o.kind!=='window') throw new Error('invalid-command');
      for(const field of openingFields.slice(3)) integer(o[field]);
      break;
    }
    case 'updateOpening': {
      exact(x,['type','id','patch']);string(x.id);
      const p=exact(x.patch,[],openingFields.slice(1));
      if(!Object.keys(p).length) throw new Error('invalid-command');
      for(const [key,val] of Object.entries(p)){
        if(key==='wallId')string(val);
        else if(key==='kind'){if(val!=='door'&&val!=='window')throw new Error('invalid-command');}
        else integer(val);
      }
      break;
    }
    case 'setRoomOutline': {
      exact(x,['type','id','outline']);string(x.id);
      if(!Array.isArray(x.outline)||x.outline.length<4||x.outline.length>32)throw new Error('invalid-command');
      for(const v of x.outline){const p=exact(v,['x','y']);integer(p.x);integer(p.y);}
      break;
    }
    case 'splitRoom': {
      exact(x,['type','id','newId','axis','offset']);string(x.id);string(x.newId);
      if(x.axis!=='x'&&x.axis!=='y')throw new Error('invalid-command');
      integer(x.offset);break;
    }
    case 'removeRoom':
    case 'removeOpening': exact(x,['type','id']);string(x.id);break;
    case 'addLevel': {
      exact(x,['type','id','name','kind','elevation','room']);string(x.id);string(x.name);integer(x.elevation);
      if(x.kind!=='attic')throw new Error('invalid-command');
      const r=exact(x.room,roomFields);string(r.id);string(r.name);
      for(const field of roomFields.slice(2))integer(r[field]);
      break;
    }
    case 'removeLevel': exact(x,['type','id']);string(x.id);break;
    case 'exteriorWallThickness': exact(x,['type','thickness']);integer(x.thickness);break;
    case 'wallDimensions': exact(x,['type','thickness','height']);integer(x.thickness);integer(x.height);break;
    default: throw new Error('invalid-command');
  }
  return value as Command;
}
