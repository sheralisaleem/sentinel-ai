'use client';

import { useLayoutEffect, useRef } from 'react';
import { between, junction, roadKey } from './district-art';
import { tilt } from './map-viewport';
import { cellKey } from './mission-events';
import type { DistrictMap, Frame, Pos } from './model';
import { motionProgress, type MotionWindow } from './simulation';

type FireCell = Frame['fire'][number];
type Burn = { point: Pos; source?: Pos; before: number; after: number; phase: number };
type Patch = { x: number; y: number; heat: number; size: number; phase: number };
type FireFront = { burns: Burn[]; edges: Pos[] };

const firePalette = {
  glow: 'rgba(230, 78, 25, 0.28)', edge: '#ae3f1d', middle: '#f37929', tip: '#fca844', core: '#ffe5a0',
};
const spreadIndices = new WeakMap<DistrictMap, Set<string>>();

function fireFront(map: DistrictMap, current: FireCell[], previous: FireCell[], animate: boolean): FireFront {
  const before = new Map(previous.map(cell => [cellKey(cell.pos), cell.intensity]));
  const after = new Map(current.map(cell => [cellKey(cell.pos), cell.intensity]));
  const cells = animate ? [...current, ...previous.filter(cell => !after.has(cellKey(cell.pos)))] : current;
  const indices = new Map(cells.map((cell, index) => [cellKey(cell.pos), index]));
  const edges: Pos[] = [];
  const burns = cells.map(({ pos, intensity, source }, index): Burn => {
    const key = cellKey(pos);
    const point = junction(map, pos);
    const [column, row] = pos;
    const litThisTick = animate && !before.has(key);
    if (source === undefined && litThisTick) {
      // Older recordings lack source data. Infer the link only for their new patches.
      let spread = spreadIndices.get(map);
      if (!spread) {
        spread = new Set(map.spreadLinks.map(([a, b]) => roadKey(a, b)));
        spreadIndices.set(map, spread);
      }
      source = previous.reduce<FireCell | undefined>((strongest, cell) =>
        spread.has(roadKey(pos, cell.pos)) && cell.intensity >= .55 && cell.intensity > (strongest?.intensity ?? 0) ? cell : strongest,
      undefined)?.pos;
    }
    const parent = source ? indices.get(cellKey(source)) : undefined;
    if (parent !== undefined) edges.push([parent, index]);
    return {
      point, source: litThisTick && source ? junction(map, source) : undefined, before: animate ? before.get(key) ?? 0 : intensity,
      after: after.get(key) ?? 0, phase: (column * 32.17 + row * 21.31) % (Math.PI * 2),
    };
  });
  return { burns, edges };
}

function bridge(ctx: CanvasRenderingContext2D, source: Patch, front: Patch) {
  const strength = Math.min(source.size, front.size);
  const width = (12 + Math.min(source.heat, front.heat) * 20) * strength;
  ctx.beginPath();
  ctx.moveTo(source.x, source.y);
  ctx.lineTo(front.x, front.y);
  ctx.lineCap = 'round';
  ctx.lineWidth = width * 1.6;
  ctx.strokeStyle = `rgba(241, 96, 27, ${.23 * strength})`;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = `rgba(197, 60, 19, ${.34 * strength})`;
  ctx.stroke();
}

function ground(ctx: CanvasRenderingContext2D, { x, y, heat, size, phase }: Patch) {
  const radius = (20 + heat * 18) * size;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, firePalette.glow);
  glow.addColorStop(.57, 'rgba(237, 95, 30, 0.17)');
  glow.addColorStop(1, 'rgba(237, 95, 30, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  // A broken silhouette lets the fire cover streets and lots with different edges at each junction.
  const points = Array.from({ length: 12 }, (_, index): Pos => {
    const angle = index * Math.PI / 6;
    const edge = (.73 + .22 * Math.sin(index * 5.4 + phase)) * radius;
    return [x + Math.cos(angle) * edge, y + Math.sin(angle) * edge * .71];
  });
  ctx.beginPath();
  ctx.moveTo(...between(points[11], points[0], .5));
  points.forEach(([px, py], index) => {
    const next = between(points[index], points[(index + 1) % points.length], .5);
    ctx.quadraticCurveTo(px, py, ...next);
  });
  ctx.closePath();
  ctx.fillStyle = `rgba(175, 56, 21, ${heat * .46})`;
  ctx.fill();
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, lean: number, fill: CanvasGradient | string) {
  ctx.beginPath();
  ctx.moveTo(x - width, y);
  ctx.bezierCurveTo(x - width * 1.2, y - height * .26, x + lean * .12, y - height * .5, x + lean - width * .21, y - height);
  ctx.bezierCurveTo(x + lean + width * .53, y - height * .75, x + width * .15, y - height * .48, x + width * .61, y - height * .35);
  ctx.quadraticCurveTo(x + width * 1.45, y - height * .09, x + width * .66, y + width * .21);
  ctx.quadraticCurveTo(x - width * .3, y + width * .39, x - width, y);
  ctx.fillStyle = fill;
  ctx.fill();
}

function tongues(ctx: CanvasRenderingContext2D, { x, y, heat, size, phase }: Patch, time: number) {
  const width = (8 + heat * 11) * size;
  const height = (13 + heat * 22) * size;
  for (let i=0; i<4; i++) {
    const age = ((time*.53 + i*.25 + phase)%1 + 1)%1;
    const cx = x + width*(age*.82 + Math.sin(phase + age*5)*.27);
    const cy = y - height*(.65 + age*1.35);
    const radius = width*(.45+age);
    const haze = ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
    haze.addColorStop(0,`rgba(78,74,76,${.34*(1-age)})`);
    haze.addColorStop(1,'rgba(95,89,89,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(cx-radius,cy-radius,radius*2,radius*2);
  }
  const color = ctx.createLinearGradient(x, y - height, x, y + width * .24);
  color.addColorStop(0, firePalette.tip);
  color.addColorStop(.5, firePalette.middle);
  color.addColorStop(1, firePalette.edge);
  for (let index = 0; index < 6; index++) {
    const seed = phase + index * 2.7;
    const rise = height * (.65 + .26 * Math.cos(seed) + .14 * Math.sin(time * 8 + seed));
    const lean = width * (.1 + .38 * Math.sin(time * 4.8 + seed * 3));
    const base = x + width * ((index - 2.5) * .29 + .13 * Math.cos(seed));
    const depth = y + width * (-.07 + index * .068 + .35 * Math.sin(seed));
    const spread = width * (.29 + .09 * Math.cos(seed * 2));
    flame(ctx, base, depth, spread, rise, lean, color);
    flame(ctx, base + spread * .17, depth + spread * .08, spread * .46, rise * .43, lean * .51, firePalette.core);
  }
  for (let index = 0; index < 2; index++) {
    const life = (time * (.53 + index * .14) + phase + index * .38) % 1;
    ctx.globalAlpha = (1 - life) * heat * .8;
    ctx.fillStyle = firePalette.core;
    ctx.fillRect(x + width * (index - .6) + life * width * .86, y - height * (.47 + life * .94), size * 1.7, size * 1.7);
  }
  ctx.globalAlpha = 1;
}

function paint(ctx: CanvasRenderingContext2D, map: DistrictMap, { burns, edges }: FireFront, progress: number, time: number, angle?: number, pitch=tilt) {
  const ease = progress * progress * (3 - 2 * progress);
  const patches = burns.map(({ point, source, before, after, phase }): Patch | undefined => {
    const heat = before + (after - before) * ease;
    const size = before === 0 ? ease : after === 0 ? 1 - ease : 1;
    if (size < .035) return undefined;
    const [x, y] = source ? between(source, point, ease) : point;
    return { x, y, heat, size, phase };
  });
  ctx.clearRect(0, 0, map.width, map.height);
  for (const [from, to] of edges) {
    const source = patches[from], front = patches[to];
    if (source && front) bridge(ctx, source, front);
  }
  const visible = patches.filter(patch => patch !== undefined);
  for (const patch of visible) ground(ctx, patch);
  visible.sort((a, b) => a.y - b.y);
  for (const patch of visible) {
    ctx.save();
    if (angle !== undefined) {
      ctx.translate(patch.x, patch.y);
      ctx.rotate(-angle * Math.PI / 180);
      ctx.scale(1, 1/pitch);
      ctx.translate(-patch.x, -patch.y);
    }
    tongues(ctx, patch, time);
    ctx.restore();
  }
}

export function FireLayer({ map, fire, previous, motion, playing, angle, pitch }: { pitch?:number; angle?: number; map: DistrictMap; fire: FireCell[]; previous?: FireCell[]; motion?: MotionWindow; playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const ctx = context;
    ctx.setTransform(element.width / map.width, 0, 0, element.height / map.height, 0, 0);
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const transition = previous && motion;
    const front = fireFront(map, fire, previous ?? [], !!transition);
    let shown = -Infinity;
    let request = 0;
    function draw(now: number) {
      const reduced = preference.matches;
      const progress = transition && !reduced ? motionProgress(transition, now) : 1;
      const keepMoving = !reduced && (progress < 1 || playing && fire.length > 0);
      if (now - shown >= 30 || !keepMoving) {
        paint(ctx, map, front, progress, !reduced && (playing || transition) ? now / 1000 : 0, angle, pitch);
        shown = now;
      }
      if (keepMoving) request = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(request);
      shown = -Infinity;
      draw(performance.now());
    }
    refresh();
    preference.addEventListener('change', refresh);
    return () => { cancelAnimationFrame(request); preference.removeEventListener('change', refresh); };
  }, [map, fire, previous, motion, playing, angle, pitch]);

  return <foreignObject className="fire-layer" width={map.width} height={map.height} aria-hidden="true">
    <canvas ref={canvas} width={map.width * 2} height={map.height * 2}/>
  </foreignObject>;
}
