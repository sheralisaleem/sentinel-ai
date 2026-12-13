import { memo } from 'react';
import type { DistrictMap, Pos, Road, ScenarioId } from './model';

export const mapWidth = 940;
export const mapHeight = 500;
export const junction = (map: DistrictMap, [x, y]: Pos): Pos => map.points[y * map.columns + x];
const pointText = ([x, y]: Pos) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
export const roadKey = (a: Pos, b: Pos) => [a.join(','), b.join(',')].sort().join('/');
export const roadPath = (map: DistrictMap, road: Road) => `M${pointText(junction(map, road.a))} L${pointText(junction(map, road.b))}`;

export function between(from: Pos, to: Pos, t: number): Pos {
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
}

type Lot = [number, number, number, number];
type Parcel = { id: string; corners: [Pos, Pos, Pos, Pos]; park: boolean; mode: number; lots: Lot[] };

const lots: Lot[][] = [
  [[.13, .17, .2, .52], [.44, .12, .18, .31], [.7, .24, .18, .49], [.43, .6, .23, .25]],
  [[.18, .21, .57, .22], [.16, .58, .29, .23], [.58, .6, .26, .22]],
  [[.16, .15, .42, .7], [.71, .2, .16, .55]],
  [[.15, .22, .72, .55]],
  [[.16, .15, .25, .25], [.56, .15, .23, .23], [.21, .56, .21, .25], [.58, .56, .27, .26]],
];

const diagonalLots: Lot[][] = [
  [[.58, .13, .27, .25], [.13, .61, .25, .25]],
  [[.15, .15, .27, .23], [.61, .61, .24, .24]],
];

function parcels(map: DistrictMap, district: ScenarioId) {
  const parks = new Set(map.parks.map(pos => pos.join(',')));
  const roadKeys = new Set(map.roads.map(road => roadKey(road.a, road.b)));
  return map.points.flatMap((_, index): Parcel[] => {
    const x = index % map.columns;
    const y = Math.floor(index / map.columns);
    if (x === map.columns - 1 || (y + 1) * map.columns >= map.points.length || (district === 'harbor' && x === 6)) return [];
    const id = `${x},${y}`;
    const mode = (x * 13 + y * 17 + x * y * 5) % 29;
    const type = district === 'harbor' && x >= 7 ? 2 + mode % 2 : district === 'crosswind' ? (mode + 2) % lots.length : mode % lots.length;
    const cells: [Pos, Pos, Pos, Pos] = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
    const corners: Parcel['corners'] = [junction(map, cells[0]), junction(map, cells[1]), junction(map, cells[2]), junction(map, cells[3])];
    const footprints = roadKeys.has(roadKey(cells[0], cells[2])) ? diagonalLots[0] : roadKeys.has(roadKey(cells[1], cells[3])) ? diagonalLots[1] : lots[type];
    return [{ id, corners, park: parks.has(id), mode, lots: footprints }];
  });
}

function cornerAt(corners: Parcel['corners'], x: number, y: number): Pos {
  return between(between(corners[0], corners[1], x), between(corners[3], corners[2], x), y);
}

function footprint(corners: Parcel['corners'], [x, y, w, h]: Lot, inset = 0) {
  return [[x, y], [x + w, y], [x + w - inset, y + h], [x, y + h]].map(([u, v]) => pointText(cornerAt(corners, u, v))).join(' ');
}

function LandAndWater({ map, district }: { map: DistrictMap; district: ScenarioId }) {
  if (district === 'harbor') {
    const bank = (column: number, offset: number) => [[0, -5], ...Array.from({ length: map.points.length / map.columns }, (_, row) => junction(map, [column, row])), [0, mapHeight + 5]]
      .map(([x, y], index) => [(x || junction(map, [column, 0])[0]) + offset + ([0, 0, 0, 9, 9, -5, -5, 7, 7, 7][index] ?? 0), y] as Pos);
    const west = bank(6, 25);
    const east = bank(7, -27);
    return <g><polygon points={[...west, ...east.slice().reverse()].map(pointText).join(' ')} className="district-water"/>
      <polyline points={west.map(pointText).join(' ')} className="district-bank"/><polyline points={east.map(pointText).join(' ')} className="district-bank"/>
      {[2, 3, 5, 7].map((row, i) => {
        const [x, y] = east[row];
        return <path key={row} d={`M${x + 5},${y - 9} h${-34 - i * 3} v6 h${34 + i * 3}`} className="district-pier"/>;
      })}
      <text x="490" y="216" className="district-water-label" textAnchor="middle" transform="rotate(-88 490 216)">Kestrel River</text>
    </g>;
  }
  if (district === 'crosswind') return <g>
    <path d="M0,417 L145,466 H691 L938,411" className="district-greenway"/>
    <path d="M0,417 L145,466 H691 L938,411" className="district-rail"/>
    <ellipse cx="497" cy="221" rx="40" ry="29" className="district-plaza"/>
    <path d="M480,219 l17,-14 19,15 -18,13Z" className="district-monument"/>
    <text x="438" y="474" textAnchor="middle" className="district-water-label">Southern rail corridor</text>
  </g>;
  return <g>
    <path d="M869,-10 L843,81 V136 L870,185 V245 L840,289 V367 L859,413 V510 H950 V-10Z" className="district-water"/>
    <path d="M869,-10 L843,81 V136 L870,185 V245 L840,289 V367 L859,413 V510" className="district-bank"/>
    <path d="M850,-10 L827,81 V141 L853,188 V239 L824,284 V371 L841,416 V510" className="district-greenway"/>
    <path d="M32,17 C112,11 143,37 178,67 S162,126 107,139 56,124 12,153" className="district-contour"/>
    <path d="M16,41 C118,21 156,69 149,93 S48,117 -4,142" className="district-contour"/>
    <text x="900" y="220" textAnchor="middle" transform="rotate(-82 900 220)" className="district-water-label">Alder River</text>
  </g>;
}

export const DistrictArtwork = memo(function DistrictArtwork({ map, district }: { map: DistrictMap; district: ScenarioId }) {
  const blocks = parcels(map, district);
  return <g className={`district-art district-${district}`} aria-hidden="true" data-district={district}>
    <rect width={mapWidth} height={mapHeight} className="district-ground"/>
    <rect width={mapWidth} height={mapHeight} fill="url(#map-paper)"/>
    <LandAndWater map={map} district={district}/>
    {blocks.map(({ id, corners, park, mode, lots: buildings }) => <g key={id}>
      <polygon points={footprint(corners, [.075, .075, .85, .85], mode % 3 * .03)} className={park ? 'district-park' : 'district-parcel'}/>
      {park ? <>
        <polyline points={[[.1, .68], [.32, .58], [.52, .22], [.86, .43]].map(([x, y]) => pointText(cornerAt(corners, x, y))).join(' ')} className="district-footpath"/>
        {Array.from({ length: 7 }, (_, i) => {
          const [x, y] = cornerAt(corners, .18 + i % 4 * .19, .27 + (i * 7 % 5) * .12);
          return <circle key={i} cx={x} cy={y} r={2.1 + (i + mode) % 3 * .65} className="district-tree"/>;
        })}
      </> : buildings.map(([x, y, w, h], index) => <g key={index}>
        <polygon points={footprint(corners, [x + .017, y + .028, w, h])} className="district-roof-shadow"/>
        <polygon points={footprint(corners, [x, y, w, h], mode % 5 === 1 ? .06 : 0)} className={`district-roof roof-${(index + mode) % 3}`}/>
        {w > .35 && <polyline points={[cornerAt(corners, x + .05, y + h * .46), cornerAt(corners, x + w - .05, y + h * .46)].map(pointText).join(' ')} className="district-roofline"/>}
      </g>)}
    </g>)}
    <g className="district-roads">
      {map.roads.map(road => <path key={roadKey(road.a, road.b)} d={roadPath(map, road)} className={`street-edge road-${road.kind}`}/>)}
      {map.roads.map(road => <path key={roadKey(road.a, road.b)} d={roadPath(map, road)} className={`street-bed road-${road.kind}`}/>)}
      {map.roads.filter(road => road.kind !== 'local').map(road => <path key={roadKey(road.a, road.b)} d={roadPath(map, road)} className="street-lane"/>)}
    </g>
    {map.labels.map(([name, pos]) => {
      const [x, y] = junction(map, pos);
      return <text key={name} x={x + 8} y={y - 13} className="district-neighborhood" textAnchor="middle">{name}</text>;
    })}
  </g>;
});
