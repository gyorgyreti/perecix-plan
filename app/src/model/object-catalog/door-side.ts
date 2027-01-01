import { displayRoomOutline, pointAlong, type Building, type Wall } from '../building.ts';
import type { PlacedObject } from '../placed-objects.ts';

// Only resolve a room-relative annotation when all relevant doors agree.
// The stored technical fields stay unchanged.
export function radiatorDoorSide(building: Building, walls: Wall[], object: PlacedObject) {
  const { item, position } = object;
  if (
    item.type !== 'radiator' ||
    ![item.technical.supplySide, item.technical.returnSide].some((v) => v?.value === 'door-side')
  )
    return;
  const t = (item.rotation * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  const w = Number(item.parameters.width),
    d = Number(item.parameters.depth);
  const x = position.x + (w * c - d * s) / 2,
    y = position.y + (w * s + d * c) / 2;
  const rooms = building.rooms.filter((room) => {
    const points = displayRoomOutline(building, room);
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i],
        b = points[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  });
  if (rooms.length !== 1) return;
  const sides = new Set<'left' | 'right'>();
  for (const opening of building.openings) {
    if (opening.kind !== 'door') continue;
    const wall = walls.find((wall) => wall.id === opening.wallId);
    if (!wall?.roomIds.includes(rooms[0].id)) continue;
    for (const offset of [opening.offset, opening.offset + opening.width]) {
      const point = pointAlong(wall, offset);
      const projection = (point.x - x) * c + (point.y - y) * s;
      if (Math.abs(projection) <= w / 2) return;
      sides.add(projection < 0 ? 'left' : 'right');
    }
  }
  return sides.size === 1 ? [...sides][0] : undefined;
}
