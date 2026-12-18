'use client';

import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  AGENT_TAXONOMY,
  COURSE_AGENT_OPTIONS,
  FIPA_PERFORMATIVES_SPEC,
  FIPA_PROTOCOL_PATTERNS,
  GUARDRAIL_LAYERS,
  REASONING_METHODS,
} from './concepts-data';
import { agentLink, msgColors, type Performative, type Role } from './model';
import { MessageBadge, RoleIcon } from './ui';

const ROLE_META = new Map<Role, { code: string; label: string }>(
  COURSE_AGENT_OPTIONS.map((o) => [o.id, { code: o.code, label: o.label }]),
);

/* ============================================================================
 * 1. AgentAutonomyExplorer — Interactive 6-Node Spectrum + 2D Capability Matrix
 * ============================================================================ */

const AGENT_MATRIX_POINTS: Array<{
  role: Role;
  code: string;
  label: string;
  archetypeId: string;
  x: number; // 0..100 Autonomy / Planning Horizon
  y: number; // 0..100 Multi-Agent Coordination
}> = [
  { role: 'scout', code: 'UAV-01', label: 'Scout', archetypeId: 'simple-reflex', x: 20, y: 34 },
  { role: 'logistics', code: 'LOG-01', label: 'Logistics', archetypeId: 'model-based-reflex', x: 34, y: 54 },
  { role: 'shelter', code: 'SHL-01', label: 'Shelter', archetypeId: 'model-based-reflex', x: 46, y: 68 },
  { role: 'rescue', code: 'SAR-01', label: 'Rescue', archetypeId: 'goal-based', x: 58, y: 46 },
  { role: 'medical', code: 'MED-01', label: 'Medical', archetypeId: 'goal-based', x: 68, y: 62 },
  { role: 'fire', code: 'FIR-01', label: 'Fire', archetypeId: 'utility-based', x: 82, y: 48 },
  { role: 'command', code: 'CMD-01', label: 'Command', archetypeId: 'hierarchical-coordinator', x: 86, y: 84 },
];

export function AgentAutonomyExplorer() {
  const [selectedId, setSelectedId] = useState<string>(AGENT_TAXONOMY[3].id); // Utility-Based default
  const active = AGENT_TAXONOMY.find((t) => t.id === selectedId) ?? AGENT_TAXONOMY[0];
  const activeRoles = new Set<Role>(active.sentinelRoles);
  const loopSteps = active.perceptionActionLoop.split('→').map((s) => s.trim()).filter(Boolean);

  return (
    <div className="concept-visual-stack">
      {/* 6-Node Autonomy Spectrum Rail */}
      <div className="concept-spectrum" role="tablist" aria-label="Agent autonomy spectrum">
        {AGENT_TAXONOMY.map((item, idx) => {
          const isSelected = item.id === active.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className="concept-spectrum-node"
              onClick={() => setSelectedId(item.id)}
            >
              <span className="concept-spectrum-step mono">0{idx + 1}</span>
              <strong>{item.name.replace(' Agent', '')}</strong>
              <small>{item.sentinelStatus}</small>
            </button>
          );
        })}
      </div>

      {/* Split: 2D SVG Capability Matrix (Left) + Single Focused Spec Card (Right) */}
      <div className="concept-split-visual">
        <div className="concept-canvas-card glass">
          <div className="concept-canvas-head">
            <span className="concept-lab-kicker mono">2D CAPABILITY SPACE · CLICK ANY AGENT</span>
            <span className="muted" style={{ fontSize: '11.5px' }}>
              7 live roles mapped by planning horizon &amp; coordination depth
            </span>
          </div>

          <svg
            className="concept-matrix-svg"
            viewBox="0 0 560 310"
            role="img"
            aria-label="2D Agent Autonomy versus Coordination Matrix"
          >
            {/* Quadrant Zones */}
            <rect x="54" y="18" width="242" height="122" rx="8" className="svg-zone-muted" />
            <rect x="302" y="18" width="242" height="122" rx="8" className="svg-zone-highlight" />
            <rect x="54" y="146" width="242" height="122" rx="8" className="svg-zone-muted" />
            <rect x="302" y="146" width="242" height="122" rx="8" className="svg-zone-muted" />

            <text x="66" y="36" className="svg-zone-label">RESOURCE &amp; STATE</text>
            <text x="314" y="36" className="svg-zone-label accent">SUPERVISORY &amp; COORDINATED</text>
            <text x="66" y="164" className="svg-zone-label">REACTIVE FIELD</text>
            <text x="314" y="164" className="svg-zone-label">DELIBERATIVE UTILITY</text>

            {/* Axes */}
            <line x1="54" y1="268" x2="544" y2="268" className="svg-axis" />
            <line x1="54" y1="18" x2="54" y2="268" className="svg-axis" />
            <text x="299" y="294" textAnchor="middle" className="svg-axis-label">
              AUTONOMY &amp; PLANNING HORIZON →
            </text>
            <text
              x="18"
              y="144"
              textAnchor="middle"
              transform="rotate(-90 18 144)"
              className="svg-axis-label"
            >
              COORDINATION DEPTH →
            </text>

            {/* Agent Nodes */}
            {AGENT_MATRIX_POINTS.map((pt) => {
              const cx = 54 + (pt.x / 100) * 490;
              const cy = 268 - (pt.y / 100) * 250;
              const isActive = activeRoles.has(pt.role);
              return (
                <g
                  key={pt.role}
                  className={`svg-node ${isActive ? 'is-active' : ''}`}
                  onClick={() => setSelectedId(pt.archetypeId)}
                  style={{ '--node-color': `var(--role-${pt.role})` } as CSSProperties}
                >
                  {isActive && <circle cx={cx} cy={cy} r="24" className="svg-node-halo" />}
                  <circle cx={cx} cy={cy} r={isActive ? 15 : 12} className="svg-node-core" />
                  <text x={cx} y={cy + 3.5} textAnchor="middle" className="svg-node-code mono">
                    {pt.code.slice(0, 3)}
                  </text>
                  <text x={cx} y={cy + 27} textAnchor="middle" className="svg-node-caption">
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Focused Archetype Spec Card */}
        <article className="concept-focus-card glass" aria-live="polite">
          <div className="concept-card-head">
            <div>
              <span className="concept-lab-kicker mono">{active.classification}</span>
              <h3>{active.name}</h3>
            </div>
            <span
              className="concept-badge"
              data-tone={
                active.sentinelStatus === 'Implemented'
                  ? 'active'
                  : active.sentinelStatus === 'Hybrid'
                  ? 'warn'
                  : undefined
              }
            >
              {active.sentinelStatus}
            </span>
          </div>

          <p className="concept-focus-note">{active.sentinelNotes}</p>

          {/* Visual Loop Pipeline */}
          <div className="concept-loop-block">
            <span className="concept-mini-label">Perception → Action Loop</span>
            <div className="concept-loop-pills">
              {loopSteps.map((step, i) => (
                <span key={step} className="concept-loop-chip">
                  <span>{step}</span>
                  {i < loopSteps.length - 1 && <ArrowRight size={11} aria-hidden="true" />}
                </span>
              ))}
            </div>
          </div>

          {/* Mapped Sentinel Roles */}
          <div className="concept-loop-block">
            <span className="concept-mini-label">Live Sentinel AI Roles</span>
            <div className="concept-chip-row">
              {active.sentinelRoles.map((role) => {
                const meta = ROLE_META.get(role);
                return (
                  <Link
                    key={role}
                    href={agentLink(role)}
                    className="concept-role-chip"
                    style={{ '--chip-color': `var(--role-${role})` } as CSSProperties}
                  >
                    <RoleIcon profile={{ id: role }} size={18} />
                    <span>{meta?.label ?? role}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Key Traits */}
          <ul className="concept-compact-traits">
            {active.architectureTraits.map((trait) => (
              <li key={trait}>
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>{trait}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. ReasoningLandscapePlot — Interactive 2D Trade-Off Scatter Plot
 * ============================================================================ */

const REASONING_COORDS: Record<string, { x: number; y: number; short: string }> = {
  'reactive-rules': { x: 92, y: 78, short: 'Reactive' },
  'symbolic-bdi': { x: 80, y: 86, short: 'Symbolic BDI' },
  'utility-cost': { x: 74, y: 74, short: 'Utility Scoring' },
  'graph-search': { x: 64, y: 92, short: 'Dijkstra' },
  'hybrid-mas': { x: 84, y: 94, short: 'Sentinel Hybrid' },
  'llm-cot': { x: 18, y: 30, short: 'LLM CoT' },
};

export function ReasoningLandscapePlot() {
  const [selectedId, setSelectedId] = useState<string>('hybrid-mas');
  const active = REASONING_METHODS.find((m) => m.id === selectedId) ?? REASONING_METHODS[0];

  return (
    <div className="concept-visual-stack">
      <div className="concept-split-visual">
        <div className="concept-canvas-card glass">
          <div className="concept-canvas-head">
            <span className="concept-lab-kicker mono">REASONING TRADE-OFF LANDSCAPE · CLICK ANY NODE</span>
            <span className="muted" style={{ fontSize: '11.5px' }}>
              Speed vs Determinism &amp; Safety
            </span>
          </div>

          <svg
            className="concept-scatter-svg"
            viewBox="0 0 560 300"
            role="img"
            aria-label="Reasoning methods trade-off scatter plot"
          >
            {/* Sweet spot */}
            <rect x="330" y="18" width="214" height="114" rx="10" className="svg-zone-highlight" />
            <text x="342" y="36" className="svg-zone-label accent">
              SENTINEL REAL-TIME SWEET SPOT
            </text>

            {/* Gridlines */}
            <line x1="54" y1="142" x2="544" y2="142" className="svg-grid-line" />
            <line x1="299" y1="18" x2="299" y2="262" className="svg-grid-line" />

            {/* Axes */}
            <line x1="54" y1="262" x2="544" y2="262" className="svg-axis" />
            <line x1="54" y1="18" x2="54" y2="262" className="svg-axis" />
            <text x="299" y="288" textAnchor="middle" className="svg-axis-label">
              TICK SPEED (LOW LATENCY) →
            </text>
            <text
              x="18"
              y="140"
              textAnchor="middle"
              transform="rotate(-90 18 140)"
              className="svg-axis-label"
            >
              DETERMINISM &amp; SAFETY →
            </text>

            {REASONING_METHODS.map((row) => {
              const coord = REASONING_COORDS[row.id] ?? { x: 50, y: 50, short: row.method };
              const cx = 54 + (coord.x / 100) * 480;
              const cy = 262 - (coord.y / 100) * 234;
              const isSelected = row.id === active.id;
              const isHybrid = row.id === 'hybrid-mas';
              return (
                <g
                  key={row.id}
                  className={`svg-node ${isSelected ? 'is-active' : ''}`}
                  onClick={() => setSelectedId(row.id)}
                  style={{
                    '--node-color': isHybrid
                      ? 'var(--mint)'
                      : row.determinism === 'Stochastic'
                      ? 'var(--warning)'
                      : 'var(--role-medical)',
                  } as CSSProperties}
                >
                  {isSelected && <circle cx={cx} cy={cy} r="22" className="svg-node-halo" />}
                  <circle cx={cx} cy={cy} r={isSelected ? 12 : 9} className="svg-node-core" />
                  <text
                    x={cx}
                    y={cy > 55 ? cy - 16 : cy + 23}
                    textAnchor="middle"
                    className="svg-node-caption"
                  >
                    {coord.short}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Focused Paradigm Card */}
        <article className="concept-focus-card glass" aria-live="polite">
          <div className="concept-card-head">
            <div>
              <span className="concept-lab-kicker mono">{active.category}</span>
              <h3>{active.method}</h3>
            </div>
            <div className="concept-chip-row">
              <span
                className="concept-badge"
                data-tone={
                  active.determinism === 'Deterministic'
                    ? 'active'
                    : active.determinism === 'Bounded'
                    ? 'warn'
                    : undefined
                }
              >
                {active.determinism}
              </span>
              <span className="concept-pill mono">{active.latency}</span>
            </div>
          </div>

          <div className="concept-callout-list">
            <div className="concept-callout">
              <Zap size={14} aria-hidden="true" />
              <div>
                <strong>Strength</strong>
                <p>{active.strengths}</p>
              </div>
            </div>
            <div className="concept-callout">
              <Cpu size={14} aria-hidden="true" />
              <div>
                <strong>Trade-off</strong>
                <p>{active.tradeoffs}</p>
              </div>
            </div>
            <div className="concept-callout accent">
              <Sparkles size={14} aria-hidden="true" />
              <div>
                <strong>In Sentinel AI</strong>
                <p>{active.sentinelUsage}</p>
              </div>
            </div>
          </div>
        </article>
      </div>

      {/* Collapsible Full 6-Method Comparison Table */}
      <details className="concept-disclosure">
        <summary>Compare all 6 reasoning paradigms in full table view</summary>
        <div className="concept-table-wrap">
          <table className="concept-table">
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col">Determinism</th>
                <th scope="col">Latency</th>
                <th scope="col">Strengths</th>
                <th scope="col">Trade-offs</th>
                <th scope="col">Sentinel AI Usage</th>
              </tr>
            </thead>
            <tbody>
              {REASONING_METHODS.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.method}</th>
                  <td>
                    <span
                      className="concept-badge"
                      data-tone={
                        row.determinism === 'Deterministic'
                          ? 'active'
                          : row.determinism === 'Bounded'
                          ? 'warn'
                          : undefined
                      }
                    >
                      {row.determinism}
                    </span>
                  </td>
                  <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                    {row.latency}
                  </td>
                  <td>{row.strengths}</td>
                  <td>{row.tradeoffs}</td>
                  <td>{row.sentinelUsage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/* ============================================================================
 * 3. FipaProtocolAnimator — Animated Agent Sequence Stage + 7-Act Color Strip
 * ============================================================================ */

export function FipaProtocolAnimator() {
  const [flowId, setFlowId] = useState<string>(FIPA_PROTOCOL_PATTERNS[0].id);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [activePerf, setActivePerf] = useState<Performative>('inform');

  const flow = FIPA_PROTOCOL_PATTERNS.find((f) => f.id === flowId) ?? FIPA_PROTOCOL_PATTERNS[0];
  const safeStepIndex = Math.min(stepIndex, Math.max(0, flow.steps.length - 1));
  const currentStep = flow.steps[safeStepIndex];

  const participants = useMemo(() => {
    const ordered: Role[] = [];
    for (const s of flow.steps) {
      if (!ordered.includes(s.from)) ordered.push(s.from);
      if (!ordered.includes(s.to)) ordered.push(s.to);
    }
    return ordered;
  }, [flow]);

  useEffect(() => {
    setStepIndex(0);
  }, [flowId]);

  useEffect(() => {
    if (!playing) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const id = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % flow.steps.length);
    }, 2000);
    return () => window.clearInterval(id);
  }, [playing, flow.steps.length]);

  const fromIdx = participants.indexOf(currentStep.from);
  const toIdx = participants.indexOf(currentStep.to);
  const count = Math.max(2, participants.length);
  const nodeX = (idx: number) => 70 + (idx / (count - 1)) * 540;
  const x1 = nodeX(fromIdx);
  const x2 = nodeX(toIdx);
  const midX = (x1 + x2) / 2;
  const arcY = fromIdx <= toIdx ? 34 : 162;
  const activeColor = msgColors[currentStep.performative];

  const perfSpec =
    FIPA_PERFORMATIVES_SPEC.find((p) => p.performative === activePerf) ?? FIPA_PERFORMATIVES_SPEC[0];

  return (
    <div className="concept-visual-stack">
      <div className="concept-fipa-stage glass">
        <div className="concept-fipa-toolbar">
          <div className="concept-segmented" role="tablist" aria-label="FIPA protocol patterns">
            {FIPA_PROTOCOL_PATTERNS.map((pattern) => (
              <button
                key={pattern.id}
                type="button"
                role="tab"
                aria-selected={pattern.id === flow.id}
                onClick={() => setFlowId(pattern.id)}
              >
                {pattern.title.split('&')[0].trim()}
              </button>
            ))}
          </div>

          <div className="concept-fipa-controls">
            <button
              type="button"
              className="concept-step-btn"
              aria-label="Previous protocol step"
              onClick={() => {
                setPlaying(false);
                setStepIndex((prev) => (prev - 1 + flow.steps.length) % flow.steps.length);
              }}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="concept-step-btn"
              aria-label="Next protocol step"
              onClick={() => {
                setPlaying(false);
                setStepIndex((prev) => (prev + 1) % flow.steps.length);
              }}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* SVG Sequence Stage */}
        <svg
          className="concept-fipa-svg"
          viewBox="0 0 680 185"
          role="img"
          aria-label={`Animated ${flow.title} message exchange`}
        >
          <defs>
            <marker
              id="fipa-arrow-head"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={activeColor} />
            </marker>
          </defs>

          {/* Base Bus */}
          <line x1="70" y1="100" x2="610" y2="100" className="svg-bus-line" />

          {/* Active Animated Message Arc */}
          <path
            key={`${flow.id}-${safeStepIndex}`}
            d={`M ${x1} 100 Q ${midX} ${arcY} ${x2} 100`}
            fill="none"
            stroke={activeColor}
            strokeWidth="3"
            strokeDasharray="7 5"
            markerEnd="url(#fipa-arrow-head)"
            className="svg-fipa-arc"
          />

          {/* Active Packet Label Pill */}
          <g transform={`translate(${midX}, ${fromIdx <= toIdx ? 54 : 148})`}>
            <rect x="-74" y="-13" width="148" height="24" rx="12" fill={activeColor} opacity="0.16" stroke={activeColor} />
            <text x="0" y="3" textAnchor="middle" fill={activeColor} className="mono" fontSize="10.5" fontWeight="700">
              {currentStep.performative.toUpperCase()} · {currentStep.topic}
            </text>
          </g>

          {/* Participant Role Nodes */}
          {participants.map((role, idx) => {
            const cx = nodeX(idx);
            const isSender = role === currentStep.from;
            const isReceiver = role === currentStep.to;
            const meta = ROLE_META.get(role);
            return (
              <g
                key={role}
                className={`svg-node ${isSender || isReceiver ? 'is-active' : ''}`}
                style={{ '--node-color': `var(--role-${role})` } as CSSProperties}
              >
                {(isSender || isReceiver) && <circle cx={cx} cy={100} r="28" className="svg-node-halo" />}
                <circle cx={cx} cy={100} r="20" className="svg-node-core" />
                <text x={cx} y={104} textAnchor="middle" className="svg-node-code mono">
                  {meta?.code.slice(0, 3) ?? role.slice(0, 3).toUpperCase()}
                </text>
                <text x={cx} y={134} textAnchor="middle" className="svg-node-caption">
                  {meta?.label.split(' ')[0] ?? role}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Active Step Caption + Clickable Step Pills */}
        <div className="concept-fipa-caption">
          <div className="concept-fipa-step-readout">
            <span className="concept-pill accent mono">
              Step {safeStepIndex + 1}/{flow.steps.length}
            </span>
            <MessageBadge type={currentStep.performative} />
            <strong>
              {currentStep.from} → {currentStep.to}
            </strong>
            <span className="muted">{currentStep.note}</span>
          </div>

          <div className="concept-step-dots" role="tablist" aria-label="Protocol steps">
            {flow.steps.map((s, idx) => (
              <button
                key={`${flow.id}-dot-${idx}`}
                type="button"
                role="tab"
                aria-selected={idx === safeStepIndex}
                className="concept-step-pill mono"
                onClick={() => {
                  setPlaying(false);
                  setStepIndex(idx);
                }}
              >
                {idx + 1}. {s.performative}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive 7-Performative Color Strip */}
      <div className="concept-perf-panel glass">
        <div className="concept-perf-strip" role="tablist" aria-label="7 FIPA-ACL speech acts">
          {FIPA_PERFORMATIVES_SPEC.map((spec) => (
            <button
              key={spec.performative}
              type="button"
              role="tab"
              aria-selected={activePerf === spec.performative}
              className="concept-perf-pill"
              style={{ '--perf-color': msgColors[spec.performative] } as CSSProperties}
              onClick={() => setActivePerf(spec.performative)}
            >
              <i aria-hidden="true" />
              <span className="mono">{spec.fipaLabel}</span>
            </button>
          ))}
        </div>

        <div className="concept-perf-detail" aria-live="polite">
          <div className="concept-perf-detail-main">
            <MessageBadge type={perfSpec.performative} />
            <strong>{perfSpec.sentinelExample}</strong>
            <span className="muted">{perfSpec.semantics}</span>
          </div>
          <div className="concept-chip-row">
            {perfSpec.topics.map((topic) => (
              <span key={topic} className="map-chip mono">
                {topic}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. GuardrailShieldVisual — 4-Layer Concentric Shield SVG + Focused Spec Card
 * ============================================================================ */

export function GuardrailShieldVisual() {
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const active = GUARDRAIL_LAYERS[selectedIdx] ?? GUARDRAIL_LAYERS[0];

  const rings = [
    { idx: 0, r: 112, label: 'L1 · INPUT', color: 'var(--role-scout)' },
    { idx: 1, r: 86, label: 'L2 · POLICY', color: 'var(--mint)' },
    { idx: 2, r: 60, label: 'L3 · PROTOCOL', color: 'var(--role-medical)' },
    { idx: 3, r: 34, label: 'L4 · TERM', color: 'var(--role-command)' },
  ];

  return (
    <div className="concept-shield-layout">
      <div className="concept-canvas-card glass">
        <div className="concept-canvas-head">
          <span className="concept-lab-kicker mono">4-RING SAFETY SHIELD · CLICK A LAYER</span>
          <span className="muted" style={{ fontSize: '11.5px' }}>
            Defense-in-depth from API edge to tick termination
          </span>
        </div>

        <svg
          className="concept-shield-svg"
          viewBox="0 0 360 250"
          role="img"
          aria-label="4-layer concentric guardrail safety shield"
        >
          {rings.map((ring) => {
            const isSelected = ring.idx === selectedIdx;
            return (
              <g
                key={ring.label}
                className={`svg-shield-ring ${isSelected ? 'is-active' : ''}`}
                onClick={() => setSelectedIdx(ring.idx)}
                style={{ '--ring-color': ring.color } as CSSProperties}
              >
                <circle cx="180" cy="126" r={ring.r} className="svg-ring-circle" />
                <text
                  x="180"
                  y={126 - ring.r + 16}
                  textAnchor="middle"
                  className="svg-ring-label mono"
                >
                  {ring.label}
                </text>
              </g>
            );
          })}
          <text x="180" y="131" textAnchor="middle" className="svg-core-label mono">
            SAFE
          </text>
        </svg>
      </div>

      <article className="concept-focus-card glass" aria-live="polite">
        <div className="concept-card-head">
          <div>
            <span className="concept-lab-kicker mono">LAYER 0{selectedIdx + 1} · {active.layer.toUpperCase()}</span>
            <h3>
              <ShieldCheck size={16} aria-hidden="true" style={{ display: 'inline', marginRight: 6, color: 'var(--mint)' }} />
              {active.title}
            </h3>
          </div>
          <span className="concept-badge" data-tone="active">Enforced</span>
        </div>

        <p className="concept-focus-note">{active.summary}</p>
        <code className="concept-formula">{active.formula}</code>

        <ul className="concept-compact-traits">
          {active.invariants.map((inv) => (
            <li key={inv}>
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>{inv}</span>
            </li>
          ))}
        </ul>

        <div className="concept-chip-row">
          {active.sourceFiles.map((file) => (
            <span key={file} className="map-chip mono">
              {file}
            </span>
          ))}
        </div>
      </article>
    </div>
  );
}
