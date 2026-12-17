import type { SequenceEntry } from './message-sequence';
import {
  coordinate,
  type Frame,
  type Message,
  type Performative,
  type Pos,
  type Trace,
  type UnitId,
  type UnitProfile,
} from './model';

export const VIEW_WIDTH = 1000;
export const VIEW_HEIGHT = 620;

export interface Point2D {
  x: number;
  y: number;
}

export interface NetworkNode {
  id: UnitId;
  actor: UnitProfile;
  x: number;
  y: number;
  wing: 'hub' | 'left' | 'right';
  isHub: boolean;
}

export interface NetworkEdge {
  id: string;
  fromId: UnitId;
  toId: UnitId;
  p0: Point2D;
  cp: Point2D;
  p1: Point2D;
  pathD: string;
  mid: Point2D;
  angleDeg: number;
  totalCount: number;
  sentSoFarCount: number;
  heat: number;
  lastPerformative?: Performative;
  activeEntries: SequenceEntry[];
  recentEntries: SequenceEntry[];
  isGuideOnly: boolean;
}

export interface NodeTelemetry {
  id: UnitId;
  status: string;
  coord: string;
  targetCoord?: string;
  isCriticalActive: boolean;
  resourceLabel: string;
  resourceRatio?: number;
  sentCount: number;
  receivedCount: number;
  latestTrace?: Trace;
  tickTrace?: Trace;
  activeOutgoing: SequenceEntry[];
  activeIncoming: SequenceEntry[];
  bubbleText?: string;
}

export interface TickBurst {
  tick: number;
  count: number;
  dominantType?: Performative;
  firstEntryId?: string;
}

export interface ThreadHop {
  entry: SequenceEntry;
  step: number;
  total: number;
}

const FIXED_COORDS: Partial<Record<UnitProfile['role'], { x: number; y: number; wing: NetworkNode['wing'] }>> = {
  command: { x: 500, y: 310, wing: 'hub' },
  scout: { x: 185, y: 130, wing: 'left' },
  fire: { x: 155, y: 330, wing: 'left' },
  logistics: { x: 225, y: 515, wing: 'left' },
  shelter: { x: 735, y: 530, wing: 'right' },
};

const RESCUE_FANS: Record<number, Point2D[]> = {
  1: [{ x: 815, y: 140 }],
  2: [
    { x: 795, y: 105 },
    { x: 850, y: 195 },
  ],
  3: [
    { x: 770, y: 95 },
    { x: 845, y: 165 },
    { x: 795, y: 240 },
  ],
};

const MEDICAL_FANS: Record<number, Point2D[]> = {
  1: [{ x: 845, y: 345 }],
  2: [
    { x: 855, y: 305 },
    { x: 815, y: 405 },
  ],
  3: [
    { x: 855, y: 295 },
    { x: 865, y: 375 },
    { x: 800, y: 445 },
  ],
};

function fanPosition(
  index: number,
  total: number,
  presets: Record<number, Point2D[]>,
  fallbackRange: { x0: number; x1: number; y0: number; y1: number },
): Point2D {
  const exact = presets[total];
  if (exact && exact[index]) return exact[index];
  const t = total <= 1 ? 0.5 : index / (total - 1);
  const arc = Math.sin(t * Math.PI);
  return {
    x: fallbackRange.x0 + (fallbackRange.x1 - fallbackRange.x0) * arc,
    y: fallbackRange.y0 + (fallbackRange.y1 - fallbackRange.y0) * t,
  };
}

export function computeNetworkLayout(actors: UnitProfile[]): NetworkNode[] {
  const rescueUnits = actors.filter(a => a.role === 'rescue');
  const medicalUnits = actors.filter(a => a.role === 'medical');
  const rescueIdx = new Map(rescueUnits.map((a, i) => [a.id, i]));
  const medicalIdx = new Map(medicalUnits.map((a, i) => [a.id, i]));

  const usedFixed = new Set<string>();
  let extraCount = 0;

  return actors.map(actor => {
    if (actor.role === 'rescue') {
      const pos = fanPosition(rescueIdx.get(actor.id) ?? 0, rescueUnits.length, RESCUE_FANS, {
        x0: 770,
        x1: 850,
        y0: 95,
        y1: 240,
      });
      return { id: actor.id, actor, x: pos.x, y: pos.y, wing: 'right', isHub: false };
    }

    if (actor.role === 'medical') {
      const pos = fanPosition(medicalIdx.get(actor.id) ?? 0, medicalUnits.length, MEDICAL_FANS, {
        x0: 800,
        x1: 865,
        y0: 295,
        y1: 445,
      });
      return { id: actor.id, actor, x: pos.x, y: pos.y, wing: 'right', isHub: false };
    }

    const fixed = FIXED_COORDS[actor.role];
    if (fixed && !usedFixed.has(actor.role)) {
      usedFixed.add(actor.role);
      return {
        id: actor.id,
        actor,
        x: fixed.x,
        y: fixed.y,
        wing: fixed.wing,
        isHub: actor.role === 'command',
      };
    }

    // Fallback placement for extra/unexpected units along top/bottom periphery
    const slot = extraCount++;
    const angle = -Math.PI * 0.5 + (slot % 2 === 0 ? 1 : -1) * (Math.floor(slot / 2) + 1) * 0.42;
    const x = Math.round(Math.max(110, Math.min(VIEW_WIDTH - 110, 500 + Math.cos(angle) * 320)));
    const y = Math.round(Math.max(85, Math.min(VIEW_HEIGHT - 85, 310 + Math.sin(angle) * 235)));
    return {
      id: actor.id,
      actor,
      x,
      y,
      wing: x < 460 ? 'left' : x > 540 ? 'right' : 'hub',
      isHub: false,
    };
  });
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

const NODE_TRIM_RX = 74;
const NODE_TRIM_RY = 44;

function trimEndpointFromEllipse(
  center: Point2D,
  toward: Point2D,
  maxTrim: number,
): Point2D {
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return { x: center.x, y: center.y };
  const ux = dx / len;
  const uy = dy / len;
  const ellipseDist = 1 / Math.hypot(ux / NODE_TRIM_RX, uy / NODE_TRIM_RY);
  const trim = Math.min(ellipseDist, maxTrim);
  return {
    x: center.x + ux * trim,
    y: center.y + uy * trim,
  };
}

export function sampleQuadraticBezier(
  p0: Point2D,
  cp: Point2D,
  p1: Point2D,
  t: number,
): { x: number; y: number; angleDeg: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const inv = 1 - clamped;
  const x = inv * inv * p0.x + 2 * inv * clamped * cp.x + clamped * clamped * p1.x;
  const y = inv * inv * p0.y + 2 * inv * clamped * cp.y + clamped * clamped * p1.y;
  const dxdt = 2 * inv * (cp.x - p0.x) + 2 * clamped * (p1.x - cp.x);
  const dydt = 2 * inv * (cp.y - p0.y) + 2 * clamped * (p1.y - cp.y);
  const angleDeg = (Math.atan2(dydt, dxdt) * 180) / Math.PI;
  return { x, y, angleDeg };
}

function edgeKey(fromId: UnitId, toId: UnitId): string {
  return `${fromId}->${toId}`;
}

export function computeNetworkEdges(
  nodes: NetworkNode[],
  entries: SequenceEntry[],
  tick: number,
): NetworkEdge[] {
  const nodeMap = new Map<UnitId, NetworkNode>(nodes.map(n => [n.id, n]));
  const grouped = new Map<string, { fromId: UnitId; toId: UnitId; list: SequenceEntry[] }>();

  const ensurePair = (fromId: UnitId, toId: UnitId) => {
    if (fromId === toId || !nodeMap.has(fromId) || !nodeMap.has(toId)) return;
    const key = edgeKey(fromId, toId);
    if (!grouped.has(key)) grouped.set(key, { fromId, toId, list: [] });
  };

  // 1. Canonical architecture guide paths (present whenever both endpoints exist)
  const rescueIds = nodes.filter(n => n.actor.role === 'rescue').map(n => n.id);
  const medicalIds = nodes.filter(n => n.actor.role === 'medical').map(n => n.id);
  const commandId = nodes.find(n => n.actor.role === 'command')?.id;
  const scoutId = nodes.find(n => n.actor.role === 'scout')?.id;
  const fireId = nodes.find(n => n.actor.role === 'fire')?.id;
  const logisticsId = nodes.find(n => n.actor.role === 'logistics')?.id;
  const shelterId = nodes.find(n => n.actor.role === 'shelter')?.id;

  if (scoutId && commandId) ensurePair(scoutId, commandId);
  if (commandId && fireId) ensurePair(commandId, fireId);
  if (fireId && logisticsId) {
    ensurePair(fireId, logisticsId);
    ensurePair(logisticsId, fireId);
  }
  if (commandId) {
    for (const rid of rescueIds) ensurePair(commandId, rid);
    if (!rescueIds.length) {
      // Baseline runs dispatch Medical directly from Command
      for (const mid of medicalIds) ensurePair(commandId, mid);
    }
  }
  for (const rid of rescueIds) {
    for (const mid of medicalIds) ensurePair(rid, mid);
  }
  if (shelterId) {
    for (const mid of medicalIds) {
      ensurePair(mid, shelterId);
      ensurePair(shelterId, mid);
    }
  }

  // 2. All actual directed communication pairs from the simulation run
  for (const entry of entries) {
    const fromId = entry.from.id;
    const toId = entry.to.id;
    if (fromId === toId || !nodeMap.has(fromId) || !nodeMap.has(toId)) continue;
    const key = edgeKey(fromId, toId);
    let bucket = grouped.get(key);
    if (!bucket) {
      bucket = { fromId, toId, list: [] };
      grouped.set(key, bucket);
    }
    bucket.list.push(entry);
  }

  let maxSentSoFar = 1;
  for (const { list } of grouped.values()) {
    let sent = 0;
    for (const e of list) if (e.message.tick <= tick) sent++;
    if (sent > maxSentSoFar) maxSentSoFar = sent;
  }

  const edges: NetworkEdge[] = [];

  for (const [id, { fromId, toId, list }] of grouped.entries()) {
    const fromNode = nodeMap.get(fromId)!;
    const toNode = nodeMap.get(toId)!;
    const hasReverse = grouped.has(edgeKey(toId, fromId));

    const dx = toNode.x - fromNode.x;
    const dy = toNode.y - fromNode.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Right-hand normal of (from -> to): cleanly separates reverse edges symmetrically
    const nx = -dy / dist;
    const ny = dx / dist;
    const curveOffset = hasReverse ? 38 : 18;

    const cp: Point2D = {
      x: (fromNode.x + toNode.x) * 0.5 + nx * curveOffset,
      y: (fromNode.y + toNode.y) * 0.5 + ny * curveOffset,
    };

    const maxTrim = Math.max(16, dist * 0.36);
    const p0 = trimEndpointFromEllipse(fromNode, cp, maxTrim);
    const p1 = trimEndpointFromEllipse(toNode, cp, maxTrim);

    const pathD = `M ${round1(p0.x)} ${round1(p0.y)} Q ${round1(cp.x)} ${round1(cp.y)} ${round1(p1.x)} ${round1(p1.y)}`;
    const midSample = sampleQuadraticBezier(p0, cp, p1, 0.5);

    const activeEntries: SequenceEntry[] = [];
    const recentEntries: SequenceEntry[] = [];
    let sentSoFarCount = 0;
    let lastPerformative: Performative | undefined;
    let minRecentAge = Infinity;

    for (const entry of list) {
      const t = entry.message.tick;
      if (t <= tick) {
        sentSoFarCount++;
        lastPerformative = entry.message.type;
        if (t === tick) {
          activeEntries.push(entry);
        } else if (t >= tick - 3) {
          recentEntries.push(entry);
          const age = tick - t;
          if (age < minRecentAge) minRecentAge = age;
        }
      }
    }

    let heat = 0;
    if (activeEntries.length > 0) {
      heat = 1;
    } else if (recentEntries.length > 0) {
      heat = Math.max(0.35, 0.82 - (minRecentAge - 1) * 0.2);
    } else if (sentSoFarCount > 0) {
      heat = 0.12 + 0.24 * Math.min(1, sentSoFarCount / maxSentSoFar);
    }

    edges.push({
      id,
      fromId,
      toId,
      p0,
      cp,
      p1,
      pathD,
      mid: { x: midSample.x, y: midSample.y },
      angleDeg: midSample.angleDeg,
      totalCount: list.length,
      sentSoFarCount,
      heat,
      lastPerformative,
      activeEntries,
      recentEntries,
      isGuideOnly: list.length === 0,
    });
  }

  return edges;
}

function posLabel(location: unknown): string {
  if (
    Array.isArray(location) &&
    location.length === 2 &&
    typeof location[0] === 'number' &&
    typeof location[1] === 'number'
  ) {
    return coordinate(location as Pos);
  }
  return '';
}

export function shortTopicLabel(message: Message): string {
  const { topic, group_id, people, amount, location, reason } = message.payload;
  const grp = typeof group_id === 'string' ? group_id : '';
  const cell = posLabel(location);
  const ppl = typeof people === 'number' ? people : undefined;
  const amt = typeof amount === 'number' ? amount : undefined;

  switch (topic) {
    case 'admission_confirmed':
      return grp ? `Admitted ${grp}` : 'Shelter arrival';
    case 'civilian_sighting':
      return ppl !== undefined ? `Spotted ${ppl} ppl` : grp ? `Found ${grp}` : 'Civilians found';
    case 'pickup_offer':
      return grp ? `Pickup ${grp}` : 'Pickup ready';
    case 'pickup_accepted':
      return grp ? `Boarded ${grp}` : 'Pickup accepted';
    case 'road_reopened':
      return cell ? `Open ${cell}` : 'Road reopened';
    case 'road_blocked':
      return cell ? `Blocked ${cell}` : 'Road blocked';
    case 'fire_sighting':
      return cell ? `Fire ${cell}` : 'Fire sighted';
    case 'suppress_fire':
      return cell ? `Suppress ${cell}` : 'Suppress fire';
    case 'extract_group':
      return grp ? `Extract ${grp}` : 'Extract group';
    case 'capacity_check':
      if (reason === 'Reserved route blocked') {
        return grp ? `Reroute ${grp}` : 'New shelter';
      }
      return ppl !== undefined ? `Need ${ppl} beds` : 'Check beds';
    case 'capacity_reserved':
      return ppl !== undefined ? `${ppl} beds held` : 'Beds reserved';
    case 'capacity_denied':
      return 'No beds free';
    case 'refill_water':
      return amt !== undefined ? `Need ${amt} water` : 'Need water';
    case 'refill_accepted':
      return 'Refill ok';
    case 'water_delivered':
      return amt !== undefined ? `+${amt} water` : 'Water delivered';
    case 'water_unavailable':
      return 'No water left';
    default: {
      if (topic) {
        const clean = topic.replace(/_/g, ' ').trim();
        return clean.slice(0, 1).toUpperCase() + clean.slice(1, 20);
      }
      return message.summary.split(/\s+/).slice(0, 3).join(' ');
    }
  }
}

const CRITICAL_STATUSES = new Set([
  'Suppressing',
  'Extracting',
  'Transporting',
  'Resupplying',
  'Investigating fire',
  'Investigating civilian',
  'Investigating road closure',
  'Awaiting refill',
  'Awaiting capacity',
  'Out of stock',
  'Replanning',
]);

function summarizeTraceAction(action: string): string | undefined {
  const trimmed = action.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('wait') ||
    lower.startsWith('hold') ||
    lower.startsWith('stay') ||
    lower.startsWith('remain') ||
    lower === 'no action' ||
    lower === 'standby'
  ) {
    return undefined;
  }
  const words = trimmed.split(/\s+/).slice(0, 4).join(' ');
  return words.length > 26 ? `${words.slice(0, 25)}…` : words;
}

export function computeNodeTelemetry(
  actor: UnitProfile,
  frame: Frame | undefined,
  entries: SequenceEntry[],
  traces: Trace[],
  tick: number,
): NodeTelemetry {
  const agent = frame?.agents[actor.id];
  const status = agent?.status ?? 'Ready';
  const coord = agent ? coordinate(agent.pos) : '—';
  const targetCoord = agent?.target ? coordinate(agent.target) : undefined;

  const activeOutgoing: SequenceEntry[] = [];
  const activeIncoming: SequenceEntry[] = [];
  let sentCount = 0;
  let receivedCount = 0;

  for (const entry of entries) {
    const t = entry.message.tick;
    if (t > tick) continue;
    if (entry.from.id === actor.id) {
      sentCount++;
      if (t === tick) activeOutgoing.push(entry);
    }
    if (entry.to.id === actor.id) {
      receivedCount++;
      if (t === tick) activeIncoming.push(entry);
    }
  }

  let tickTrace: Trace | undefined;
  let latestTrace: Trace | undefined;
  for (const trace of traces) {
    const unitId = (trace.unit ?? trace.agent) as UnitId;
    if (unitId !== actor.id || trace.tick > tick) continue;
    if (!latestTrace || trace.tick >= latestTrace.tick) latestTrace = trace;
    if (trace.tick === tick) tickTrace = trace;
  }

  let resourceLabel = status;
  let resourceRatio: number | undefined;

  switch (actor.role) {
    case 'fire': {
      const water = frame?.metrics.water ?? 0;
      resourceLabel = `Water ${water}/3`;
      resourceRatio = Math.max(0, Math.min(1, water / 3));
      break;
    }
    case 'logistics': {
      const stock = frame?.metrics.stock ?? 0;
      resourceLabel = `Stock ${stock}/18`;
      resourceRatio = Math.max(0, Math.min(1, stock / 18));
      break;
    }
    case 'shelter': {
      const shelters = frame?.shelters ?? [];
      const occ = shelters.reduce((sum, s) => sum + s.occupancy, 0);
      const cap = shelters.reduce((sum, s) => sum + s.capacity, 0);
      resourceLabel = `Beds ${occ}/${cap}`;
      resourceRatio = cap > 0 ? Math.max(0, Math.min(1, occ / cap)) : 0;
      break;
    }
    case 'medical': {
      const carrying =
        agent?.group_id ??
        frame?.groups.find(
          g => g.status === 'in_transit' && (actor.id === 'medical' || g.id === agent?.group_id),
        )?.id;
      resourceLabel = carrying ? `Carrying ${carrying}` : 'Available';
      resourceRatio = carrying ? 1 : 0;
      break;
    }
    case 'rescue': {
      const grp = agent?.group_id;
      resourceLabel = grp ? `Group ${grp}` : 'Ready';
      resourceRatio = grp ? 1 : 0;
      break;
    }
    case 'scout': {
      resourceLabel = status.startsWith('Investigating') ? 'Scanning' : 'Recon';
      break;
    }
    case 'command': {
      resourceLabel = 'Coordinating';
      break;
    }
  }

  const isCriticalActive =
    activeOutgoing.length > 0 || activeIncoming.length > 0 || CRITICAL_STATUSES.has(status);

  let bubbleText: string | undefined;
  if (activeOutgoing.length > 0) {
    bubbleText = shortTopicLabel(activeOutgoing[0].message);
  } else if (tickTrace) {
    bubbleText = summarizeTraceAction(tickTrace.action);
  }

  return {
    id: actor.id,
    status,
    coord,
    targetCoord,
    isCriticalActive,
    resourceLabel,
    resourceRatio,
    sentCount,
    receivedCount,
    latestTrace,
    tickTrace,
    activeOutgoing,
    activeIncoming,
    bubbleText,
  };
}

const PERFORMATIVE_PRIORITY: Performative[] = [
  'refuse',
  'confirm',
  'agree',
  'propose',
  'request',
  'query',
  'inform',
];

export function buildTickHistogram(entries: SequenceEntry[], totalTicks: number): TickBurst[] {
  let maxTick = Math.max(0, Math.floor(totalTicks));
  for (const entry of entries) {
    if (entry.message.tick > maxTick) maxTick = entry.message.tick;
  }

  const byTick = new Map<number, SequenceEntry[]>();
  for (const entry of entries) {
    const t = entry.message.tick;
    const list = byTick.get(t);
    if (list) list.push(entry);
    else byTick.set(t, [entry]);
  }

  const histogram: TickBurst[] = [];
  for (let tick = 0; tick <= maxTick; tick++) {
    const list = byTick.get(tick);
    if (!list || !list.length) {
      histogram.push({ tick, count: 0 });
      continue;
    }
    const counts = new Map<Performative, number>();
    for (const item of list) {
      const kind = item.message.type;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    let dominantType: Performative = list[0].message.type;
    let bestCount = -1;
    let bestRank = Infinity;
    for (const [kind, count] of counts.entries()) {
      const rank = PERFORMATIVE_PRIORITY.indexOf(kind);
      if (count > bestCount || (count === bestCount && rank < bestRank)) {
        dominantType = kind;
        bestCount = count;
        bestRank = rank;
      }
    }
    histogram.push({
      tick,
      count: list.length,
      dominantType,
      firstEntryId: list[0].message.id,
    });
  }

  return histogram;
}

export function getThreadHops(
  entries: SequenceEntry[],
  correlationId?: string,
): ThreadHop[] {
  if (!correlationId) return [];
  const matched = entries.filter(entry => entry.message.correlation_id === correlationId);
  const total = matched.length;
  return matched.map((entry, index) => ({
    entry,
    step: index + 1,
    total,
  }));
}
