import type { DistrictMap, MapLand, Pos, StreetKind } from './model';

export function sequence(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function contains(outline: Pos[], x: number, y: number) {
  let inside = false;
  for (let index = 0, previous = outline.length - 1; index < outline.length; previous = index++) {
    const [ax, ay] = outline[index];
    const [bx, by] = outline[previous];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

export function extent(outline: Pos[]) {
  return {
    left: Math.min(...outline.map(([x]) => x)), right: Math.max(...outline.map(([x]) => x)),
    top: Math.min(...outline.map(([, y]) => y)), bottom: Math.max(...outline.map(([, y]) => y)),
  };
}

const day = {
  base: ['#c3bc9b', '#b3ae8f'], pavement: '#c6bda9', road: ['#82867e', '#737c78', '#566669'],
  path: '#c9c3ac', lane: '#ded3aa', fieldLine: '#dee2bd',
  land: { residential: '#b9b19a', campus: '#bfb7a2', university: '#b3cebc', hospital: '#c2b6c9', green: '#9aaf80', field: '#a0b58a', water: '#7eabb5', parking: '#a8aaa1', tree: '#74864d' },
};
const night: typeof day = {
  base: ['#343f36', '#293530'], pavement: '#4b4e45', road: ['#47585f', '#516974', '#627f8d'],
  path: '#51533f', lane: '#b1a379', fieldLine: '#748064',
  land: { residential: '#393e36', campus: '#3c473f', university: '#426258', hospital: '#51495f', green: '#344d36', field: '#435c41', water: '#294c58', parking: '#384743', tree: '#354c31' },
};
const streetWidths: Record<StreetKind, number> = { path: .75, service: 1.25, local: 2.45, arterial: 5.1 };

function trace(ctx: CanvasRenderingContext2D, line: Pos[]) {
  ctx.moveTo(...line[0]);
  for (const point of line.slice(1)) ctx.lineTo(...point);
}

function sportsField(ctx: CanvasRenderingContext2D, area: MapLand, line: string) {
  const { left, right, top, bottom } = extent(area.outline);
  const width = right - left;
  const height = bottom - top;
  if (width < 9 || height < 9) return;
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = line;
  ctx.lineWidth = .35;
  ctx.strokeRect(left + width * .14, top + height * .14, width * .72, height * .72);
  ctx.beginPath();
  ctx.ellipse(left + width * .5, top + height * .5, Math.min(width, height) * .13, Math.min(width, height) * .13, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function paintSurface(map: DistrictMap, dark: boolean) {
  const scale = 2;
  const { width, height } = map;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  const colors = dark ? night : day;
  const base = ctx.createLinearGradient(0, 0, width, height);
  colors.base.forEach((color, index) => base.addColorStop(index, color));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  // Underlay parcels and parks with the same boundaries used by the map labels.
  for (const kind of ['residential', 'campus', 'parking', 'university', 'hospital', 'green', 'field', 'water'] as const) {
    for (const area of map.land.filter(area => area.kind === kind)) {
      ctx.beginPath();
      trace(ctx, area.outline);
      ctx.closePath();
      ctx.fillStyle = colors.land[kind];
      ctx.fill();
      if (kind === 'field') sportsField(ctx, area, colors.fieldLine);
    }
  }
  const random = sequence(473);
  for (let index = 0; index < 47000; index++) {
    ctx.fillStyle = index % 2 ? 'rgba(23,32,21,.10)' : 'rgba(255,245,213,.11)';
    ctx.fillRect(random() * width, random() * height, .35 + random(), .4 + random() * .45);
  }
  ctx.lineJoin = ctx.lineCap = 'round';
  const road = (kind: StreetKind, color: string, width: number, dash: number[] = []) => {
    ctx.beginPath();
    for (const street of map.streets) if (street.kind === kind) trace(ctx, street.path);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
  };
  road('path', colors.path, streetWidths.path);
  const kinds = ['service', 'local', 'arterial'] as const;
  for (const kind of kinds) road(kind, colors.pavement, streetWidths[kind] + (kind === 'arterial' ? 2 : 1.25));
  kinds.forEach((kind, index) => road(kind, colors.road[index], streetWidths[kind]));
  road('arterial', colors.lane, .33, [3.1, 2.8]);
  if (dark) {
    ctx.setLineDash([]);
    for (const street of map.streets.filter(street => street.kind === 'arterial')) {
      for (const [x, y] of street.path.filter((_, index) => index % 6 === 1)) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 7.5);
        glow.addColorStop(0, 'rgba(255,205,117,.40)');
        glow.addColorStop(1, 'rgba(255,205,117,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 7.5, y - 7.5, 15, 15);
      }
    }
  }
  return canvas;
}
