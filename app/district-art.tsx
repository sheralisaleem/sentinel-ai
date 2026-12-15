import { memo } from 'react';
import type { DistrictMap, Pos, Road } from './model';

export const junction = (map: DistrictMap, [x, y]: Pos): Pos => map.points[y * map.columns + x];
const pointText = ([x, y]: Pos) => `${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`;
export const roadKey = (a: Pos, b: Pos) => [a.join(','), b.join(',')].sort().join('/');
export const polylinePath = (points: Pos[]) => `M${points.map(pointText).join(' L')}`;
export const roadPath = (_map: DistrictMap, road: Road) => polylinePath(road.path);

export function nearestJunction(map: DistrictMap, [x, y]: Pos): Pos {
  let nearest = 0;
  let minimum = Infinity;
  for (const [index, [px, py]] of map.points.entries()) {
    const distance = (px - x) ** 2 + (py - y) ** 2;
    if (distance < minimum) { nearest = index; minimum = distance; }
  }
  return [nearest % map.columns, Math.floor(nearest / map.columns)];
}

export function between(from: Pos, to: Pos, t: number): Pos {
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
}

const roadIndices = new WeakMap<DistrictMap, Map<string, Road>>();

export function routePoints(map: DistrictMap, stops: Pos[], airborne = false): Pos[] {
  if (!stops.length) return [];
  if (airborne) return stops.map(stop => junction(map, stop));
  let index = roadIndices.get(map);
  if (!index) {
    index = new Map(map.roads.map(road => [roadKey(road.a, road.b), road]));
    roadIndices.set(map, index);
  }
  const result = [junction(map, stops[0])];
  for (let position = 1; position < stops.length; position++) {
    const prior = stops[position - 1];
    const next = stops[position];
    const road = index.get(roadKey(prior, next));
    if (!road) { result.push(junction(map, next)); continue; }
    const forward = prior[0] === road.a[0] && prior[1] === road.a[1];
    result.push(...(forward ? road.path.slice(1) : road.path.slice(0, -1).reverse()));
  }
  return result;
}

export function traveledRoute(points: Pos[], progress: number): Pos[] {
  if (progress >= 1 || points.length < 2) return points;
  const lengths = points.slice(1).map(([x, y], index) => Math.hypot(x - points[index][0], y - points[index][1]));
  let remaining = lengths.reduce((sum, length) => sum + length, 0) * progress;
  for (const [index, length] of lengths.entries()) {
    if (remaining <= length) return [...points.slice(0, index + 1), between(points[index], points[index + 1], length ? remaining / length : 0)];
    remaining -= length;
  }
  return points;
}

export const DistrictArtwork = memo(function DistrictArtwork({ map }: { map: DistrictMap }) {
  return <g className="district-art" aria-hidden="true">
      <rect width={map.width} height={map.height} className="district-ground"/>
      <g>{map.land.filter(area => area.outline.length > 2).map((area, index) => <polygon key={index}
        points={area.outline.map(pointText).join(' ')} className={area.kind === 'water' ? 'district-water' : ['green', 'field'].includes(area.kind) ? 'district-park' : 'district-parcel'}/>)}</g>
      <g className="district-roads">
        {map.streets.map((street, index) => <path key={index} d={polylinePath(street.path)} className={`street-edge road-${street.kind}`}/>)}
        {map.streets.map((street, index) => <path key={index} d={polylinePath(street.path)} className={`street-bed road-${street.kind}`}/>)}
        {map.streets.filter(street => street.kind === 'arterial').map((street, index) => <path key={index} d={polylinePath(street.path)} className="street-lane"/>)}
      </g>
      <g>{map.buildings.map((building, index) => <polygon key={index} points={building.outline.map(pointText).join(' ')}
        className={`district-roof roof-${building.kind === 'mall' ? 2 : building.kind === 'expo' ? 1 : index % 3}`}/>)}</g>
  </g>;
});

export const DistrictLabels = memo(function DistrictLabels({ map, scale, top, detailed }: { map: DistrictMap; scale: number; top: number; detailed: boolean }) {
  const campus = map.labels.find(label => label.kind === 'university');
  const labels = map.labels.filter(({ kind, point: [x, y] }) => (kind === 'landmark' && y - top > 48 * scale) || (detailed && (kind === 'road' ||
    (kind === 'park' && (!campus || Math.hypot(campus.point[0] - x, campus.point[1] - y) > 45)))));
  return <>
    <g className="hospital-boundary" aria-hidden="true">
      {map.land.filter(area => area.kind === 'hospital').map((area, index) => <polygon key={index} points={area.outline.map(pointText).join(' ')}/>)}
    </g>
    <g aria-hidden="true" className="city-labels">
      {labels.map(({ name, point: [x, y], kind, angle }) => <text key={`${name}-${x}-${y}`} y={kind === 'landmark' ? y - top < 30 * scale ? 19 : -12 : 0}
        className={`city-label city-label-${kind}`} transform={`translate(${x} ${y}) rotate(${angle ?? 0}) scale(${scale})`} textAnchor="middle">{name}</text>)}
    </g>
    {campus && <g className="ucp-landmark" role="img" aria-label={`${campus.name} (UCP)`}>
      <title>{campus.name}</title>
      {map.land.filter(area => area.kind === 'university').map((area, index) => <polygon key={index} className="ucp-campus-outline" points={area.outline.map(pointText).join(' ')}/>)}
      <g transform={`translate(${campus.point[0]} ${campus.point[1]}) scale(${scale})`}>
        <svg className="ucp-logo" x="-17" y="-25" width="34" height="50" viewBox="355 270 294 447" aria-hidden="true">
          <image href="/maps/ucp-logo.png" width="1000" height="1000"/>
        </svg>
      </g>
    </g>}
  </>;
});
