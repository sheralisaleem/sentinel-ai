'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import {
  sampleQuadraticBezier,
  shortTopicLabel,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  type NetworkEdge,
  type NetworkNode,
  type NodeTelemetry,
  type ThreadHop,
} from './agent-network-model';
import type { SequenceEntry } from './message-sequence';
import { msgColors, type Performative, type UnitId } from './model';
import { RoleIcon } from './ui';

export type AgentNetworkStageProps = {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  telemetry: Map<UnitId, NodeTelemetry>;
  tick: number;
  playing: boolean;
  speed: number;
  replayNonce: number;
  selectedMessageId?: string;
  selectedAgentId?: UnitId;
  activeThread: ThreadHop[];
  performativeFilter: Performative | 'all';
  onSelectAgent: (id: UnitId | undefined) => void;
  onSelectMessage: (entry: SequenceEntry) => void;
  onPerformativeFilter: (type: Performative | 'all') => void;
};

const PERFORMATIVES: Performative[] = [
  'inform',
  'request',
  'query',
  'propose',
  'agree',
  'confirm',
  'refuse',
];

const MAX_PACKET_SLOTS = 18;
const TRAIL_STEPS = [0.04, 0.08, 0.12] as const;

interface FlightSpec {
  entry: SequenceEntry;
  edge: NetworkEdge;
  fromNode: NetworkNode;
  toNode: NetworkNode;
  color: string;
  label: string;
  pillWidth: number;
  delayMs: number;
  durationMs: number;
  emphasized: boolean;
}

interface PacketSlotRefs {
  group: SVGGElement | null;
  orb: SVGCircleElement | null;
  halo: SVGCircleElement | null;
  trails: Array<SVGCircleElement | null>;
  pillGroup: SVGGElement | null;
  pillRect: SVGRectElement | null;
  pillText: SVGTextElement | null;
  senderRing: SVGCircleElement | null;
  receiverRing: SVGCircleElement | null;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function estimatePillWidth(label: string): number {
  return clamp(label.length * 6.5 + 22, 74, 168);
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const listener = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);
  return reduced;
}

export function AgentNetworkStage({
  nodes,
  edges,
  telemetry,
  tick,
  playing,
  speed,
  replayNonce,
  selectedMessageId,
  selectedAgentId,
  activeThread,
  performativeFilter,
  onSelectAgent,
  onSelectMessage,
  onPerformativeFilter,
}: AgentNetworkStageProps) {
  const uid = useId().replace(/:/g, '');
  const glowFilterId = `packet-glow-${uid}`;
  const dotPatternId = `network-dots-${uid}`;
  const hubGradientId = `hub-radial-${uid}`;
  const markerId = (key: string) => `arrow-${key}-${uid}`;

  const [hoveredAgentId, setHoveredAgentId] = useState<UnitId | undefined>();
  const reducedMotion = useReducedMotion();

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const hubNode = useMemo(() => nodes.find((n) => n.isHub), [nodes]);
  const hubPos = hubNode ? { x: hubNode.x, y: hubNode.y } : { x: 500, y: 310 };
  const hubTelemetry = hubNode ? telemetry.get(hubNode.id) : undefined;
  const hubHasTraffic = Boolean(
    hubTelemetry && (hubTelemetry.activeOutgoing.length > 0 || hubTelemetry.activeIncoming.length > 0),
  );

  // Focus node for dimming non-adjacent edges/nodes (hover previews, selection locks)
  const focusAgentId = hoveredAgentId ?? selectedAgentId;

  const adjacentAgentIds = useMemo(() => {
    if (!focusAgentId) return undefined;
    const set = new Set<UnitId>([focusAgentId]);
    for (const edge of edges) {
      if (edge.isGuideOnly && edge.sentSoFarCount === 0) continue;
      if (edge.fromId === focusAgentId) set.add(edge.toId);
      if (edge.toId === focusAgentId) set.add(edge.fromId);
    }
    return set;
  }, [focusAgentId, edges]);

  // Index conversation thread hops by edge key (`fromId->toId`)
  const threadHopsByEdge = useMemo(() => {
    const map = new Map<string, ThreadHop[]>();
    for (const hop of activeThread) {
      const key = `${hop.entry.from.id}->${hop.entry.to.id}`;
      const list = map.get(key);
      if (list) list.push(hop);
      else map.set(key, [hop]);
    }
    return map;
  }, [activeThread]);

  // Active messages firing on the current tick (respecting performativeFilter)
  const activeFlights = useMemo<FlightSpec[]>(() => {
    const list: FlightSpec[] = [];
    const durationMs = Math.max(420, 920 / Math.max(0.5, speed));

    for (const edge of edges) {
      if (!edge.activeEntries.length) continue;
      const fromNode = nodeById.get(edge.fromId);
      const toNode = nodeById.get(edge.toId);
      if (!fromNode || !toNode) continue;

      for (const entry of edge.activeEntries) {
        if (performativeFilter !== 'all' && entry.message.type !== performativeFilter) continue;
        const label = shortTopicLabel(entry.message);
        list.push({
          entry,
          edge,
          fromNode,
          toNode,
          color: msgColors[entry.message.type],
          label,
          pillWidth: estimatePillWidth(label),
          delayMs: 0,
          durationMs,
          emphasized: entry.message.id === selectedMessageId,
        });
      }
    }

    // Prioritize emphasized (selected) message first, then stagger simultaneous flights cleanly
    list.sort((a, b) => Number(b.emphasized) - Number(a.emphasized));
    const capped = list.slice(0, MAX_PACKET_SLOTS);
    capped.forEach((flight, idx) => {
      flight.delayMs = idx * 95;
    });
    return capped;
  }, [edges, nodeById, performativeFilter, speed, selectedMessageId]);

  // Imperative SVG DOM slot refs for 0-re-render 60fps packet animation
  const slotRefs = useRef<PacketSlotRefs[]>(
    Array.from({ length: MAX_PACKET_SLOTS }, () => ({
      group: null,
      orb: null,
      halo: null,
      trails: [null, null, null],
      pillGroup: null,
      pillRect: null,
      pillText: null,
      senderRing: null,
      receiverRing: null,
    })),
  );
  const activeEntriesRef = useRef<Array<SequenceEntry | null>>(
    Array.from({ length: MAX_PACKET_SLOTS }, () => null),
  );

  // Imperative 60fps packet flight loop triggered ONLY on tick / replayNonce / filter changes
  useEffect(() => {
    const slots = slotRefs.current;
    const hideSlot = (i: number) => {
      const s = slots[i];
      if (!s) return;
      if (s.group) s.group.setAttribute('opacity', '0');
      if (s.group) s.group.style.pointerEvents = 'none';
      if (s.senderRing) s.senderRing.setAttribute('opacity', '0');
      if (s.receiverRing) s.receiverRing.setAttribute('opacity', '0');
      activeEntriesRef.current[i] = null;
    };

    if (reducedMotion || activeFlights.length === 0) {
      for (let i = 0; i < MAX_PACKET_SLOTS; i++) hideSlot(i);
      return;
    }

    // Initialize static visual properties of active slots
    for (let i = 0; i < MAX_PACKET_SLOTS; i++) {
      const flight = activeFlights[i];
      const s = slots[i];
      if (!flight || !s) {
        hideSlot(i);
        continue;
      }
      activeEntriesRef.current[i] = flight.entry;
      const orbR = flight.emphasized ? 8 : 6.5;
      if (s.orb) {
        s.orb.setAttribute('fill', flight.color);
        s.orb.setAttribute('r', String(orbR));
      }
      if (s.halo) {
        s.halo.setAttribute('fill', flight.color);
        s.halo.setAttribute('r', String(orbR + 5));
      }
      for (let k = 0; k < TRAIL_STEPS.length; k++) {
        const trail = s.trails[k];
        if (trail) {
          trail.setAttribute('fill', flight.color);
          trail.setAttribute('r', String(Math.max(2.2, orbR - (k + 1) * 1.45)));
        }
      }
      if (s.pillRect) {
        s.pillRect.setAttribute('width', String(flight.pillWidth));
        s.pillRect.setAttribute('x', String(-flight.pillWidth / 2));
        s.pillRect.setAttribute('stroke', flight.color);
      }
      if (s.pillText) {
        s.pillText.textContent = flight.label;
      }
      if (s.senderRing) {
        s.senderRing.setAttribute('cx', String(flight.fromNode.x));
        s.senderRing.setAttribute('cy', String(flight.fromNode.y));
        s.senderRing.setAttribute('stroke', flight.color);
      }
      if (s.receiverRing) {
        s.receiverRing.setAttribute('cx', String(flight.toNode.x));
        s.receiverRing.setAttribute('cy', String(flight.toNode.y));
        s.receiverRing.setAttribute('stroke', flight.color);
      }
    }

    const startTime = performance.now();
    const ringTailMs = 300;
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      let anyAlive = false;

      for (let i = 0; i < activeFlights.length; i++) {
        const flight = activeFlights[i];
        const s = slots[i];
        if (!s) continue;

        const localMs = elapsed - flight.delayMs;
        if (localMs < 0) {
          anyAlive = true;
          if (s.group) s.group.setAttribute('opacity', '0');
          if (s.senderRing) s.senderRing.setAttribute('opacity', '0');
          if (s.receiverRing) s.receiverRing.setAttribute('opacity', '0');
          continue;
        }

        const rawT = localMs / flight.durationMs;
        const postArrival = localMs - flight.durationMs;

        // 1. Sender departure sonar ring (0..42% of flight)
        if (s.senderRing) {
          const sonarT = localMs / (flight.durationMs * 0.42);
          if (sonarT >= 0 && sonarT < 1) {
            const r = 24 + sonarT * 42;
            s.senderRing.setAttribute('r', r.toFixed(1));
            s.senderRing.setAttribute('opacity', ((1 - sonarT) * 0.78).toFixed(3));
          } else {
            s.senderRing.setAttribute('opacity', '0');
          }
        }

        // 2. Packet orb + 3-point comet trail + floating protocol pill
        if (rawT <= 1) {
          anyAlive = true;
          const eased = easeInOutCubic(rawT);
          const pos = sampleQuadraticBezier(flight.edge.p0, flight.edge.cp, flight.edge.p1, eased);
          const fadeIn = clamp(rawT * 7, 0, 1);
          const fadeOut = clamp((1 - rawT) * 6, 0, 1);
          const groupAlpha = Math.min(fadeIn, fadeOut);

          if (s.group) {
            s.group.setAttribute('opacity', groupAlpha.toFixed(3));
            s.group.style.pointerEvents = groupAlpha > 0.15 ? 'auto' : 'none';
          }
          if (s.orb) {
            s.orb.setAttribute('cx', pos.x.toFixed(1));
            s.orb.setAttribute('cy', pos.y.toFixed(1));
          }
          if (s.halo) {
            s.halo.setAttribute('cx', pos.x.toFixed(1));
            s.halo.setAttribute('cy', pos.y.toFixed(1));
          }

          for (let k = 0; k < TRAIL_STEPS.length; k++) {
            const trail = s.trails[k];
            if (!trail) continue;
            const trailT = eased - TRAIL_STEPS[k];
            if (trailT <= 0.005) {
              trail.setAttribute('opacity', '0');
            } else {
              const tp = sampleQuadraticBezier(flight.edge.p0, flight.edge.cp, flight.edge.p1, trailT);
              trail.setAttribute('cx', tp.x.toFixed(1));
              trail.setAttribute('cy', tp.y.toFixed(1));
              trail.setAttribute('opacity', ((0.55 - k * 0.15) * groupAlpha).toFixed(3));
            }
          }

          if (s.pillGroup) {
            const halfW = flight.pillWidth / 2;
            const px = clamp(pos.x, Math.max(60, halfW + 10), Math.min(VIEW_WIDTH - 60, VIEW_WIDTH - halfW - 10));
            const py = clamp(pos.y - 20, 28, VIEW_HEIGHT - 28);
            s.pillGroup.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
          }
        } else {
          // Hold subtle resting midpoint badge if paused right after a replay/step
          if (s.group) s.group.setAttribute('opacity', '0');
          if (s.group) s.group.style.pointerEvents = 'none';
        }

        // 3. Receiver impact ring (starts at 86% flight, lingers 300ms after arrival)
        if (s.receiverRing) {
          const impactStart = flight.durationMs * 0.86;
          const impactDur = flight.durationMs * 0.14 + ringTailMs;
          const impactT = (localMs - impactStart) / impactDur;
          if (impactT >= 0 && impactT < 1) {
            anyAlive = true;
            const r = 20 + impactT * 44;
            s.receiverRing.setAttribute('r', r.toFixed(1));
            s.receiverRing.setAttribute('opacity', ((1 - impactT) * 0.85).toFixed(3));
          } else {
            s.receiverRing.setAttribute('opacity', '0');
          }
        }

        if (postArrival < ringTailMs) anyAlive = true;
      }

      if (anyAlive) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [tick, replayNonce, activeFlights, reducedMotion]);

  function handleStageClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget || (event.target as Element).classList.contains('network-svg-bg')) {
      onSelectAgent(undefined);
    }
  }

  return (
    <div
      className="network-stage"
      data-playing={playing}
      data-reduced-motion={reducedMotion}
      onClick={handleStageClick}
      role="region"
      aria-label="Live Python multi-agent communication network"
    >
      <div className="network-canvas-wrap" onClick={handleStageClick}>
        {/* Tactical wing captions */}
        <span className="network-zone-label network-zone-left" aria-hidden="true">
          RECON &amp; SUPPRESSION
        </span>
        <span className="network-zone-label network-zone-right" aria-hidden="true">
          RESCUE &amp; EVACUATION
        </span>

        {/* SVG curved Bezier channels, hub radar, thread hops & 60fps flying packets */}
        <svg
          className="network-svg"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <defs>
            <filter id={glowFilterId} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <pattern id={dotPatternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="1.15" className="network-dot" />
            </pattern>

            <radialGradient id={hubGradientId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--role-command)" stopOpacity="0.22" />
              <stop offset="55%" stopColor="var(--role-command)" stopOpacity="0.06" />
              <stop offset="100%" stopColor="var(--role-command)" stopOpacity="0" />
            </radialGradient>

            {/* Directional arrowheads per FIPA performative */}
            <marker
              id={markerId('dormant')}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" className="network-arrow-dormant" />
            </marker>

            {PERFORMATIVES.map((type) => (
              <marker
                key={type}
                id={markerId(type)}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill={msgColors[type]} />
              </marker>
            ))}
          </defs>

          {/* Clickable blueprint backdrop */}
          <rect
            className="network-svg-bg"
            width={VIEW_WIDTH}
            height={VIEW_HEIGHT}
            fill={`url(#${dotPatternId})`}
          />

          {/* Subtle luminous glow & concentric radar rings behind central Command hub */}
          <circle cx={hubPos.x} cy={hubPos.y} r="215" fill={`url(#${hubGradientId})`} pointerEvents="none" />
          <g className="network-hub-rings" data-active={hubHasTraffic} pointerEvents="none">
            <circle cx={hubPos.x} cy={hubPos.y} r="76" className="network-hub-ring ring-1" />
            <circle cx={hubPos.x} cy={hubPos.y} r="132" className="network-hub-ring ring-2" />
            <circle cx={hubPos.x} cy={hubPos.y} r="190" className="network-hub-ring ring-3" />
          </g>

          {/* Curved Bezier Communication Channels */}
          <g className="network-edges">
            {edges.map((edge) => {
              const dormant = edge.isGuideOnly || edge.sentSoFarCount === 0;
              const threadHops = threadHopsByEdge.get(edge.id);
              const inThread = Boolean(threadHops && threadHops.length > 0);
              const matchesFocus =
                !focusAgentId || edge.fromId === focusAgentId || edge.toId === focusAgentId;

              const matchingActive =
                performativeFilter === 'all'
                  ? edge.activeEntries
                  : edge.activeEntries.filter((e) => e.message.type === performativeFilter);

              const matchesFilter =
                performativeFilter === 'all' ||
                matchingActive.length > 0 ||
                edge.recentEntries.some((e) => e.message.type === performativeFilter) ||
                edge.lastPerformative === performativeFilter;

              const isLive = matchingActive.length > 0;
              const dimmed =
                (!matchesFocus && !inThread) ||
                (performativeFilter !== 'all' && !matchesFilter && !inThread);

              const activePerformative =
                matchingActive[0]?.message.type ?? edge.lastPerformative;
              const strokeColor =
                !dormant && activePerformative ? msgColors[activePerformative] : undefined;
              const strokeWidth = dormant
                ? 1.25
                : inThread
                  ? 3.1
                  : 1.6 + edge.heat * 2.6;
              const opacity = dimmed
                ? 0.14
                : dormant
                  ? 0.22
                  : inThread
                    ? 0.95
                    : 0.34 + edge.heat * 0.62;

              const markerEnd =
                !dormant && activePerformative
                  ? `url(#${markerId(activePerformative)})`
                  : `url(#${markerId('dormant')})`;

              return (
                <g
                  key={edge.id}
                  className={dormant ? 'network-edge-guide' : 'network-edge'}
                  data-live={isLive}
                  data-thread={inThread}
                  data-dimmed={dimmed}
                >
                  <path
                    d={edge.pathD}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeDasharray={dormant ? '5 6' : undefined}
                    opacity={opacity}
                    markerEnd={markerEnd}
                    className={dormant ? 'network-edge-path dormant' : 'network-edge-path'}
                  />

                  {/* Subtle animated flow dash overlay on currently active channels */}
                  {(isLive || inThread) && !dimmed && !reducedMotion && (
                    <path
                      d={edge.pathD}
                      fill="none"
                      stroke={strokeColor ?? 'var(--role-command)'}
                      strokeWidth={inThread ? 3.4 : 2.6}
                      strokeDasharray="8 12"
                      className="network-edge-flow"
                      filter={`url(#${glowFilterId})`}
                    />
                  )}

                  {/* Cumulative count pill on adjacent edges when hovering/selecting a node */}
                  {focusAgentId && matchesFocus && edge.sentSoFarCount > 0 && !inThread && (
                    <g
                      className="network-edge-count"
                      transform={`translate(${edge.mid.x.toFixed(1)} ${edge.mid.y.toFixed(1)})`}
                    >
                      <rect x="-15" y="-10" width="30" height="20" rx="10" />
                      <text y="3.5" textAnchor="middle">
                        ×{edge.sentSoFarCount}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Clickable Conversation Thread Numbered Hop Badges */}
          {activeThread.length > 0 && (
            <g className="network-thread-hops">
              {Array.from(threadHopsByEdge.entries()).map(([edgeKey, hops]) => {
                const edge = edges.find((e) => e.id === edgeKey);
                if (!edge) return null;
                return hops.map((hop, idx) => {
                  // Spread multiple hops along the same edge smoothly around t=0.5
                  const t =
                    hops.length === 1
                      ? 0.5
                      : clamp(0.32 + (idx / (hops.length - 1)) * 0.36, 0.24, 0.76);
                  const pt = sampleQuadraticBezier(edge.p0, edge.cp, edge.p1, t);
                  const isSelected = hop.entry.message.id === selectedMessageId;
                  const color = msgColors[hop.entry.message.type];
                  return (
                    <g
                      key={hop.entry.message.id}
                      className="network-thread-hop"
                      data-selected={isSelected}
                      transform={`translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}
                      style={{ '--hop-color': color } as CSSProperties}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectMessage(hop.entry);
                      }}
                    >
                      <title>
                        Hop {hop.step}/{hop.total}: {hop.entry.message.type} ·{' '}
                        {shortTopicLabel(hop.entry.message)}
                      </title>
                      <circle r={isSelected ? 12.5 : 10.5} fill={color} />
                      <text y="3.8" textAnchor="middle">
                        {hop.step}
                      </text>
                    </g>
                  );
                });
              })}
            </g>
          )}

          {/* Static Midpoint Protocol Pills for prefers-reduced-motion */}
          {reducedMotion && activeFlights.length > 0 && (
            <g className="network-static-packets">
              {activeFlights.map((flight, idx) => {
                const t = activeFlights.length > 1 ? 0.42 + ((idx % 3) - 1) * 0.1 : 0.5;
                const pt = sampleQuadraticBezier(flight.edge.p0, flight.edge.cp, flight.edge.p1, t);
                const halfW = flight.pillWidth / 2;
                const px = clamp(pt.x, Math.max(60, halfW + 10), VIEW_WIDTH - halfW - 10);
                const py = clamp(pt.y, 28, VIEW_HEIGHT - 28);
                return (
                  <g
                    key={flight.entry.message.id}
                    className="network-static-pill"
                    transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMessage(flight.entry);
                    }}
                  >
                    <rect
                      x={-halfW}
                      y="-11"
                      width={flight.pillWidth}
                      height="22"
                      rx="11"
                      stroke={flight.color}
                      strokeWidth="1.5"
                    />
                    <text y="3.8" textAnchor="middle">
                      {flight.label}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* 60fps Imperative Flying FIPA Packets & Sonar/Impact Rings Pool */}
          <g className="network-packets-layer">
            {Array.from({ length: MAX_PACKET_SLOTS }, (_, i) => (
              <g key={i}>
                <circle
                  ref={(el) => {
                    slotRefs.current[i].senderRing = el;
                  }}
                  className="network-sonar-ring"
                  fill="none"
                  strokeWidth="2"
                  opacity="0"
                  pointerEvents="none"
                />
                <circle
                  ref={(el) => {
                    slotRefs.current[i].receiverRing = el;
                  }}
                  className="network-impact-ring"
                  fill="none"
                  strokeWidth="2.4"
                  opacity="0"
                  pointerEvents="none"
                />
                <g
                  ref={(el) => {
                    slotRefs.current[i].group = el;
                  }}
                  className="network-packet"
                  opacity="0"
                  onClick={(e) => {
                    const entry = activeEntriesRef.current[i];
                    if (entry) {
                      e.stopPropagation();
                      onSelectMessage(entry);
                    }
                  }}
                >
                  {TRAIL_STEPS.map((_, k) => (
                    <circle
                      key={k}
                      ref={(el) => {
                        slotRefs.current[i].trails[k] = el;
                      }}
                      opacity="0"
                      pointerEvents="none"
                    />
                  ))}
                  <circle
                    ref={(el) => {
                      slotRefs.current[i].halo = el;
                    }}
                    opacity="0.28"
                    filter={`url(#${glowFilterId})`}
                    pointerEvents="none"
                  />
                  <circle
                    ref={(el) => {
                      slotRefs.current[i].orb = el;
                    }}
                    r="6.5"
                    filter={`url(#${glowFilterId})`}
                    stroke="#ffffff"
                    strokeWidth="1.2"
                  />
                  <g
                    ref={(el) => {
                      slotRefs.current[i].pillGroup = el;
                    }}
                    className="network-packet-pill"
                  >
                    <rect
                      ref={(el) => {
                        slotRefs.current[i].pillRect = el;
                      }}
                      y="-10.5"
                      height="21"
                      rx="10.5"
                      strokeWidth="1.4"
                    />
                    <text
                      ref={(el) => {
                        slotRefs.current[i].pillText = el;
                      }}
                      y="3.5"
                      textAnchor="middle"
                    />
                  </g>
                </g>
              </g>
            ))}
          </g>
        </svg>

        {/* Interactive Living Python Agent Node Cards */}
        <div className="network-nodes" role="group" aria-label="Python simulation agents">
          {nodes.map((node) => {
            const info = telemetry.get(node.id);
            const isSelected = selectedAgentId === node.id;
            const isHovered = hoveredAgentId === node.id;
            const sending = Boolean(info && info.activeOutgoing.length > 0);
            const receiving = Boolean(info && info.activeIncoming.length > 0);
            const critical = Boolean(info?.isCriticalActive);
            const dimmed = Boolean(
              adjacentAgentIds && !adjacentAgentIds.has(node.id) && !isSelected,
            );
            const bubblePlace = node.y < 165 ? 'bottom' : 'top';

            const nodeStyle = {
              left: `${(node.x / VIEW_WIDTH) * 100}%`,
              top: `${(node.y / VIEW_HEIGHT) * 100}%`,
              '--node-color': `var(--role-${node.actor.role})`,
            } as CSSProperties;

            return (
              <div
                key={node.id}
                className="network-node-anchor"
                style={nodeStyle}
                data-hub={node.isHub}
                data-dimmed={dimmed}
              >
                {info?.bubbleText && !dimmed && (
                  <span
                    className="network-node-bubble"
                    data-place={bubblePlace}
                    data-sending={sending}
                    aria-hidden="true"
                  >
                    {info.bubbleText}
                  </span>
                )}

                <button
                  type="button"
                  className="network-node"
                  data-hub={node.isHub}
                  data-role={node.actor.role}
                  data-selected={isSelected}
                  data-hovered={isHovered}
                  data-sending={sending}
                  data-receiving={receiving}
                  data-critical={critical}
                  data-dimmed={dimmed}
                  aria-pressed={isSelected}
                  aria-label={`${node.actor.name} (${node.actor.code}), ${info?.status ?? 'Ready'}, ${info?.resourceLabel ?? ''}, ${info?.sentCount ?? 0} sent, ${info?.receivedCount ?? 0} received`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAgent(isSelected ? undefined : node.id);
                  }}
                  onMouseEnter={() => setHoveredAgentId(node.id)}
                  onMouseLeave={() => setHoveredAgentId((prev) => (prev === node.id ? undefined : prev))}
                  onFocus={() => setHoveredAgentId(node.id)}
                  onBlur={() => setHoveredAgentId((prev) => (prev === node.id ? undefined : prev))}
                >
                  <div className="network-node-head">
                    <RoleIcon profile={node.actor} size={node.isHub ? 30 : 26} />
                    <div className="network-node-title">
                      <strong>{node.actor.short}</strong>
                      <span className="network-node-code">{node.actor.code}</span>
                    </div>
                    <span
                      className="network-node-dot"
                      data-active={critical || sending || receiving}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="network-node-body">
                    <span className="network-node-status">{info?.status ?? 'Ready'}</span>
                    {info?.resourceLabel && (
                      <div className="network-node-resource">
                        <span>{info.resourceLabel}</span>
                        {info.resourceRatio !== undefined && (
                          <span className="network-node-bar" aria-hidden="true">
                            <span
                              className="network-node-bar-fill"
                              style={{ width: `${Math.round(info.resourceRatio * 100)}%` }}
                            />
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="network-node-foot tabular">
                    <span>
                      ↑{info?.sentCount ?? 0} ↓{info?.receivedCount ?? 0}
                    </span>
                    <span className="network-node-coord">{info?.coord ?? '—'}</span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom FIPA Performative Filter Legend Bar */}
      <div
        className="network-legend"
        role="toolbar"
        aria-label="Filter FIPA communication by performative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="network-legend-pill"
          aria-pressed={performativeFilter === 'all'}
          onClick={() => onPerformativeFilter('all')}
        >
          <span className="network-legend-dot all" aria-hidden="true" />
          All
        </button>
        {PERFORMATIVES.map((type) => (
          <button
            key={type}
            type="button"
            className="network-legend-pill"
            aria-pressed={performativeFilter === type}
            style={{ '--pill-color': msgColors[type] } as CSSProperties}
            onClick={() => onPerformativeFilter(performativeFilter === type ? 'all' : type)}
          >
            <span
              className="network-legend-dot"
              style={{ background: msgColors[type] }}
              aria-hidden="true"
            />
            {type}
          </button>
        ))}
      </div>
    </div>
  );
}
