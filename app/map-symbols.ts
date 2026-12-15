import { tilt } from './map-viewport';
import { junction } from './district-art';
import type { DistrictMap, Frame, Pos, UnitId, UnitProfile } from './model';

const markerSpacing = 28;
const shifts: Pos[] = [[0, 0]];
for (const radius of [markerSpacing, 42, 56]) {
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4 - Math.PI / 2;
    shifts.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
}

export function visibleCivilians(frame: Frame) {
  return frame.groups.filter(group => group.seen && (group.status === 'trapped' || group.status === 'extracted'));
}

export function civilianMarker(map: DistrictMap, pos: Pos, scale: number): Pos {
  const [x, y] = junction(map, pos);
  return [x + 15 * scale, y - 16 * scale];
}

export function agentOffsets(map: DistrictMap, frame: Frame, roles: UnitProfile[], scale: number, environment: boolean, angle?: number, pitch=tilt) {
  // Resolve collisions in screen space, then unproject the offsets for SVG placement.
  const a = (angle ?? 0) * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a), k = angle === undefined ? 1 : pitch;
  const project = ([x,y]: Pos): Pos => [c*x - s*y, k*(s*x + c*y)];
  const anchors = roles.flatMap(({ id }) => {
    const agent = frame.agents[id];
    return agent ? [{ id, point: project(junction(map, agent.pos)) }] : [];
  });
  const occupied = environment ? [
    ...frame.shelters.map(site => project(junction(map, site.pos))),
    ...visibleCivilians(frame).map(group => project(civilianMarker(map, group.pos, scale))),
  ] : [];
  const hospitalName = map.labels.find(label => label.kind === 'hospital')?.name;
  const hospital = environment && frame.shelters.find(site => site.id === hospitalName);
  const hospitalPoint = hospital && project(junction(map, hospital.pos));
  const offsets: Partial<Record<UnitId, Pos>> = {};
  const clearance = markerSpacing * scale - .01;
  for (const [index, { id, point: [x, y] }] of anchors.entries()) {
    const reserved = anchors.slice(index + 1).map(agent => agent.point);
    const blocked = [...occupied, ...reserved];
    const offset = shifts.find(([dx, dy]) => {
      const nextX = x + dx * scale, nextY = y + dy * scale;
      if (hospitalPoint && nextX > hospitalPoint[0] + 2 * scale && nextX < hospitalPoint[0] + 154 * scale &&
        Math.abs(nextY - hospitalPoint[1]) < 22 * scale) return false;
      return blocked.every(([px, py]) => Math.hypot(nextX - px, nextY - py) >= clearance);
    }) ?? shifts[0];
    offsets[id] = [c*offset[0]+s*offset[1]/k, -s*offset[0]+c*offset[1]/k];
    occupied.push([x + offset[0] * scale, y + offset[1] * scale]);
  }
  return offsets;
}
