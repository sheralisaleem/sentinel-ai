'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  Eye,
  Layers,
  Maximize2,
  Pause,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AGENT_TAXONOMY,
  COURSE_AGENT_OPTIONS,
  FIPA_PERFORMATIVES_SPEC,
  FIPA_PROTOCOL_PATTERNS,
  GUARDRAIL_LAYERS,
  MEMORY_LAYERS,
  REASONING_METHODS,
} from './concepts-data';
import { agentLink, msgColors, type Performative, type Role } from './model';
import { MessageBadge, RoleIcon } from './ui';

const ROLE_META = new Map<Role, { code: string; label: string }>(
  COURSE_AGENT_OPTIONS.map((o) => [o.id, { code: o.code, label: o.label }]),
);

/* ============================================================================
 * Shared Editorial Illustration Frame (Click-to-Expand Lightbox)
 * ============================================================================ */

function ConceptArtwork({
  src,
  alt,
  badge,
  caption,
}: {
  src: string;
  alt: string;
  badge: string;
  caption: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) {
      if (!dialogRef.current?.open) dialogRef.current?.showModal();
    } else if (dialogRef.current?.open) {
      dialogRef.current?.close();
    }
  }, [open]);

  return (
    <>
      <figure className="concept-artwork-card glass">
        <div className="concept-artwork-media">
          <img src={src} alt={alt} className="concept-artwork-img" loading="eager" />
          <span className="concept-artwork-badge mono">{badge}</span>
          <button
            type="button"
            className="concept-artwork-zoom"
            aria-label={`Expand ${badge} illustration`}
            onClick={() => setOpen(true)}
          >
            <Maximize2 size={13} aria-hidden="true" /> Expand
          </button>
        </div>
        <figcaption className="concept-artwork-caption">{caption}</figcaption>
      </figure>

      <dialog
        ref={dialogRef}
        className="glass concept-lightbox"
        aria-label={alt}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
      >
        {open && (
          <div className="concept-lightbox-inner">
            <header className="concept-lightbox-head">
              <div>
                <span className="concept-lab-kicker mono">{badge}</span>
                <h3>{caption}</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close full-screen illustration"
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <img src={src} alt={alt} className="concept-lightbox-img" />
          </div>
        )}
      </dialog>
    </>
  );
}

/* ============================================================================
 * 1. AgentAutonomyExplorer — Architecture Art + 6-Tier Ladder + Clean Blueprint
 * ============================================================================ */

interface TierBlueprint {
  addedModule: string;
  hasState: boolean;
  hasPlanner: boolean;
  hasUtility: boolean;
  hasCoordinator: boolean;
  sensors: string;
  stateDetail: string;
  policyDetail: string;
  guardrailDetail: string;
  actionDetail: string;
}

const TIER_BLUEPRINTS: Record<string, TierBlueprint> = {
  'simple-reflex': {
    addedModule: 'Condition → Action Rules',
    hasState: false,
    hasPlanner: false,
    hasUtility: false,
    hasCoordinator: false,
    sensors: 'Local alert call + 320m / 220m scan radius',
    stateDetail: 'Stateless condition match (Scout adds sighting cache)',
    policyDetail: 'if open_call: investigate(highest_urgency)',
    guardrailDetail: 'Airborne radius & FIPA schema check',
    actionDetail: 'Fly air edge → INFORM Command',
  },
  'model-based-reflex': {
    addedModule: '+ Internal Belief & Resource State',
    hasState: true,
    hasPlanner: false,
    hasUtility: false,
    hasCoordinator: false,
    sensors: 'Refill requests, bed queries & road status',
    stateDetail: 'water_stock (0..18) · occupancy + reserved ≤ cap',
    policyDetail: 'Match pending request against live ledger',
    guardrailDetail: 'stock ≥ 0 · occupancy + reserved ≤ capacity',
    actionDetail: 'AGREE / REFUSE → deliver water or lock beds',
  },
  'goal-based': {
    addedModule: '+ Explicit Goal + Weighted Dijkstra',
    hasState: true,
    hasPlanner: true,
    hasUtility: false,
    hasCoordinator: false,
    sensors: 'Trapped group coordinates + blocked_edges',
    stateDetail: 'Active target group, patient load, reservation',
    policyDetail: 'World.path(pos, goal) via Fire-Aware Dijkstra',
    guardrailDetail: 'Open edges only · confirmed reservation before transit',
    actionDetail: 'Advance route → extract / transport → PROPOSE',
  },
  'utility-based': {
    addedModule: '+ U(target) Multi-Factor Cost Function',
    hasState: true,
    hasPlanner: true,
    hasUtility: true,
    hasCoordinator: false,
    sensors: 'All fire sites, intensity & SPREAD_LINKS',
    stateDetail: 'water_tank (0..3), blocked corridors, civ proximity',
    policyDetail: 'argmin U = path_cost − priority_road − spread_risk',
    guardrailDetail: '0 ≤ water ≤ 3 · request refill when tank ≤ 1',
    actionDetail: 'Suppress thermal front → INFORM road_reopened',
  },
  'hierarchical-coordinator': {
    addedModule: '+ FIPA-ACL Task Delegation Bus',
    hasState: true,
    hasPlanner: true,
    hasUtility: true,
    hasCoordinator: true,
    sensors: 'Scout sightings, Fire road reports, group status',
    stateDetail: 'Global dispatch registry & unique group claims',
    policyDetail: 'Rank by triage severity → delegate to specialized crews',
    guardrailDetail: 'Unique group claims · 7-act FIPA allowlist',
    actionDetail: 'REQUEST Rescue / Fire · monitor correlation_id',
  },
  'learning-adaptive': {
    addedModule: '+ Offline Seeded Benchmark Critic',
    hasState: true,
    hasPlanner: true,
    hasUtility: true,
    hasCoordinator: true,
    sensors: 'Multi-seed KPIs (evacuated, exposure, peak hazard)',
    stateDetail: 'Paired Full-vs-Baseline runs across seeds 47–51',
    policyDetail: 'Compare exposure delta (−95.8%) & tune weights safely',
    guardrailDetail: 'All 7 runtime invariants verified before deployment',
    actionDetail: 'Deploy verified deterministic policy update',
  },
};

export function AgentAutonomyExplorer() {
  const [selectedIdx, setSelectedIdx] = useState<number>(3);
  const active = AGENT_TAXONOMY[selectedIdx] ?? AGENT_TAXONOMY[0];
  const bp = TIER_BLUEPRINTS[active.id] ?? TIER_BLUEPRINTS['utility-based'];

  return (
    <div className="concept-visual-stack">
      {/* 6-Tier Russell & Norvig Progression Ladder */}
      <div className="arch-ladder" role="tablist" aria-label="Agent architecture progression ladder">
        {AGENT_TAXONOMY.map((item, idx) => {
          const tierBp = TIER_BLUEPRINTS[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={idx === selectedIdx}
              className="arch-ladder-step"
              onClick={() => setSelectedIdx(idx)}
            >
              <div className="arch-ladder-top">
                <span className="mono arch-ladder-num">T0{idx + 1}</span>
                <span className="arch-ladder-status">{item.sentinelStatus}</span>
              </div>
              <strong>{item.name.replace(' Agent', '')}</strong>
              <span className="arch-ladder-delta">{tierBp?.addedModule}</span>
              <div className="arch-ladder-roles">
                {item.sentinelRoles.map((role) => (
                  <span key={role} className="mono" style={{ color: `var(--role-${role})` }}>
                    {ROLE_META.get(role)?.code}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Split: Editorial Illustration (Left) + Sentinel Mapping Card (Right) */}
      <div className="concept-split-visual">
        <ConceptArtwork
          src="/images/concepts/agent-types.jpg"
          alt="Isometric architectural progression of 6 autonomous emergency response agent tiers"
          badge="6-TIER AGENT TAXONOMY"
          caption="Ascending autonomy from reactive aerial scouting (T1) through resource state (T2), Dijkstra goal planning (T3), utility scoring (T4), command coordination (T5), and offline benchmark adaptation (T6)."
        />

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

          <div className="concept-loop-block">
            <span className="concept-mini-label">Mapped Sentinel AI Roles (click to open Agent Lab)</span>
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

      {/* Full-Width Responsive 5-Stage Internal Agent Module Pipeline (Zero Clipping) */}
      <div className="arch-blueprint glass" aria-live="polite">
        <header className="arch-blueprint-head">
          <div>
            <span className="concept-lab-kicker mono">INTERNAL AGENT ARCHITECTURE SCHEMATIC</span>
            <h3>{active.name} — Live Module Pipeline</h3>
          </div>
          <span className="concept-pill accent mono">Tier 0{selectedIdx + 1} / 06</span>
        </header>

        <div className="arch-flow-diagram">
          <div className="arch-box" data-active="true">
            <span className="arch-box-kicker mono">01 · SENSORS / PERCEPTS</span>
            <strong>World &amp; Inbox Read</strong>
            <p className="mono">{bp.sensors}</p>
          </div>
          <div className="arch-box" data-active={bp.hasState}>
            <span className="arch-box-kicker mono">02 · INTERNAL STATE</span>
            <strong>{bp.hasState ? 'Belief & Resource Model' : 'Stateless Reflex'}</strong>
            <p className="mono">{bp.stateDetail}</p>
          </div>
          <div className="arch-box is-core" data-active="true">
            <span className="arch-box-kicker mono">
              03 · {bp.hasCoordinator ? 'COORDINATION CORE' : bp.hasUtility ? 'UTILITY SCORER' : bp.hasPlanner ? 'GOAL PLANNER' : 'RULE MATCHER'}
            </span>
            <strong>Decision Policy</strong>
            <p className="mono">{bp.policyDetail}</p>
          </div>
          <div className="arch-box" data-active="true">
            <span className="arch-box-kicker mono">04 · GUARDRAIL GATE</span>
            <strong>Safety Invariants</strong>
            <p className="mono">{bp.guardrailDetail}</p>
          </div>
          <div className="arch-box" data-active="true">
            <span className="arch-box-kicker mono">05 · ACTUATORS / FIPA</span>
            <strong>World &amp; Message Output</strong>
            <p className="mono">{bp.actionDetail}</p>
          </div>
        </div>

        <div className="arch-module-flags">
          <span className="arch-flag" data-on="true"><CheckCircle2 size={12} /> Condition Rules</span>
          <span className="arch-flag" data-on={bp.hasState}><CheckCircle2 size={12} /> Internal State</span>
          <span className="arch-flag" data-on={bp.hasPlanner}><CheckCircle2 size={12} /> Dijkstra Pathfinding</span>
          <span className="arch-flag" data-on={bp.hasUtility}><CheckCircle2 size={12} /> Utility Scoring</span>
          <span className="arch-flag" data-on={bp.hasCoordinator}><CheckCircle2 size={12} /> FIPA Delegation</span>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. ReasoningLandscapePlot — Editorial Art + Quantitative Scorecard
 * ============================================================================ */

const PARADIGM_SCORES: Record<
  string,
  { latencyPct: number; determinism: number; speed: number; planning: number; explainability: number; highlight?: boolean }
> = {
  'reactive-rules': { latencyPct: 4, determinism: 5, speed: 5, planning: 1, explainability: 4 },
  'symbolic-bdi': { latencyPct: 10, determinism: 5, speed: 5, planning: 3, explainability: 5 },
  'utility-cost': { latencyPct: 16, determinism: 5, speed: 5, planning: 4, explainability: 4 },
  'graph-search': { latencyPct: 24, determinism: 5, speed: 4, planning: 5, explainability: 5 },
  'hybrid-mas': { latencyPct: 30, determinism: 5, speed: 5, planning: 5, explainability: 5, highlight: true },
  'llm-cot': { latencyPct: 100, determinism: 2, speed: 1, planning: 4, explainability: 4 },
};

function PipMeter({ value, max = 5, tone }: { value: number; max?: number; tone?: 'warn' }) {
  return (
    <span className="pip-meter" aria-label={`${value} out of ${max}`}>
      {Array.from({ length: max }, (_, idx) => (
        <i key={idx} data-filled={idx < value} data-tone={tone} />
      ))}
    </span>
  );
}

export function ReasoningLandscapePlot() {
  const [selectedId, setSelectedId] = useState<string>('hybrid-mas');
  const active = REASONING_METHODS.find((m) => m.id === selectedId) ?? REASONING_METHODS[0];

  return (
    <div className="concept-visual-stack">
      {/* Split: Editorial Illustration + Focused Paradigm Callout */}
      <div className="concept-split-visual">
        <ConceptArtwork
          src="/images/concepts/reasoning-methods.jpg"
          alt="Hybrid reasoning prism combining symbolic Dijkstra pathfinding and neural wave reasoning"
          badge="HYBRID REASONING CONVERGENCE"
          caption="Deterministic road-graph search & symbolic logic (left) converge with generative reasoning (right) into Sentinel AI’s sub-3ms hybrid architecture."
        />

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

      {/* Quantitative Scorecard Table */}
      <div className="scorecard-wrap glass">
        <header className="scorecard-head">
          <div>
            <span className="concept-lab-kicker mono">QUANTITATIVE PARADIGM COMPARISON · CLICK ANY ROW</span>
            <h3>6 Reasoning Methods — Latency Scale &amp; Capability Scorecard</h3>
          </div>
          <span className="concept-pill accent mono">Sentinel Hybrid &lt; 3 ms vs LLM 400–2500 ms</span>
        </header>

        <div className="scorecard-table-scroll">
          <table className="scorecard-table">
            <thead>
              <tr>
                <th scope="col">Reasoning Paradigm</th>
                <th scope="col">Tick Latency (Log Scale)</th>
                <th scope="col">Determinism</th>
                <th scope="col">Speed</th>
                <th scope="col">Planning</th>
                <th scope="col">Explainability</th>
              </tr>
            </thead>
            <tbody>
              {REASONING_METHODS.map((row) => {
                const sc = PARADIGM_SCORES[row.id] ?? { latencyPct: 50, determinism: 3, speed: 3, planning: 3, explainability: 3 };
                const isSelected = row.id === active.id;
                const isSlow = row.id === 'llm-cot';
                return (
                  <tr
                    key={row.id}
                    className={`scorecard-row ${isSelected ? 'is-selected' : ''} ${sc.highlight ? 'is-sentinel' : ''}`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    <th scope="row">
                      <div className="scorecard-name">
                        <strong>{row.method}</strong>
                        {sc.highlight && <span className="concept-badge" data-tone="active">Sentinel Core</span>}
                      </div>
                      <small className="muted">{row.category}</small>
                    </th>
                    <td>
                      <div className="latency-cell">
                        <div className="latency-bar-track">
                          <i
                            className={`latency-bar-fill ${isSlow ? 'is-slow' : sc.highlight ? 'is-accent' : ''}`}
                            style={{ width: `${sc.latencyPct}%` }}
                          />
                        </div>
                        <span className="mono">{row.latency}</span>
                      </div>
                    </td>
                    <td><PipMeter value={sc.determinism} tone={isSlow ? 'warn' : undefined} /></td>
                    <td><PipMeter value={sc.speed} tone={isSlow ? 'warn' : undefined} /></td>
                    <td><PipMeter value={sc.planning} /></td>
                    <td><PipMeter value={sc.explainability} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. CotConceptShowcase — 6-Chamber Pipeline Art + Agent Lab Launcher
 * ============================================================================ */

const COT_PIPELINE_STAGES = [
  { num: '01', stage: 'Perceive', icon: Eye, summary: 'Reads local sensors & inbox', artifacts: ['fire.intensity', 'blocked_edges'] },
  { num: '02', stage: 'Memory', icon: Database, summary: 'Loads state & prior traces', artifacts: ['water: 2/3', 'traces[]'] },
  { num: '03', stage: 'Guardrail', icon: ShieldCheck, summary: 'Filters unsafe candidates', artifacts: ['0 ≤ water ≤ 3', 'open_edge'] },
  { num: '04', stage: 'Reasoning', icon: Cpu, summary: 'Scores targets & routes', artifacts: ['World.path()', 'argmin U(t)'] },
  { num: '05', stage: 'Action', icon: Zap, summary: 'Commits atomic tick step', artifacts: ['suppress(pos)', 'move(hop)'] },
  { num: '06', stage: 'FIPA', icon: Radio, summary: 'Emits typed speech act', artifacts: ['INFORM', 'correlation_id'] },
];

export function CotConceptShowcase() {
  return (
    <div className="concept-visual-stack">
      <ConceptArtwork
        src="/images/concepts/chain-of-thought.jpg"
        alt="Six frosted-glass cognitive chambers illustrating Perceive, Memory, Guardrail, Reasoning, Action, and FIPA stages"
        badge="6-STAGE CHAIN OF THOUGHT PIPELINE"
        caption="Every tick, each Python agent transforms raw urban sensor telemetry through 6 auditable chambers: Perceive → Memory → Guardrail → Reasoning → Action → FIPA Broadcast."
      />

      <section className="cot-flowchart glass" aria-label="6-stage agent Chain of Thought artifacts">
        <ol className="cot-flow-grid">
          {COT_PIPELINE_STAGES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <li key={item.num} className="cot-flow-card">
                <div className="cot-flow-head">
                  <span className="concept-cot-badge mono">{item.num}</span>
                  <Icon size={14} aria-hidden="true" />
                </div>
                <strong>{item.stage}</strong>
                <p>{item.summary}</p>
                <div className="cot-artifact-pills">
                  {item.artifacts.map((art) => (
                    <code key={art} className="mono">{art}</code>
                  ))}
                </div>
                {idx < COT_PIPELINE_STAGES.length - 1 && (
                  <span className="concept-cot-arrow" aria-hidden="true">
                    <ArrowRight size={13} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="concept-lab glass" aria-label="Inspect each agent's live Chain of Thought in Agent Lab">
        <div className="concept-lab-header">
          <div>
            <span className="concept-lab-kicker mono">AGENT LAB · PER-AGENT LIVE COT INSPECTOR</span>
            <h3>Select Any Agent to Inspect Its Live Chain of Thought</h3>
          </div>
          <Link href="/agents?agent=fire&section=cot" className="button primary">
            <Brain size={14} aria-hidden="true" /> Open Agent Lab CoT <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <div className="concept-cot-launcher">
          {COURSE_AGENT_OPTIONS.map((opt) => (
            <Link
              key={opt.id}
              href={agentLink(opt.id, 'cot')}
              className="concept-cot-agent-card"
              style={{ '--chip-color': `var(--role-${opt.id})` } as CSSProperties}
            >
              <RoleIcon profile={{ id: opt.id }} size={28} />
              <div style={{ minWidth: 0 }}>
                <strong>{opt.label}</strong>
                <small className="mono">{opt.code} · Open live CoT tab</small>
              </div>
              <ArrowUpRight size={14} className="muted" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 4. FipaProtocolAnimator — Editorial Art + Interactive UML Sequence Diagram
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
    }, 2200);
    return () => window.clearInterval(id);
  }, [playing, flow.steps.length]);

  const perfSpec =
    FIPA_PERFORMATIVES_SPEC.find((p) => p.performative === activePerf) ?? FIPA_PERFORMATIVES_SPEC[0];

  return (
    <div className="concept-visual-stack">
      <div className="concept-split-visual">
        <ConceptArtwork
          src="/images/concepts/fipa-communication.jpg"
          alt="Isometric multi-agent emergency response network exchanging color-coded FIPA-ACL message packets"
          badge="MULTI-AGENT FIPA-ACL NETWORK"
          caption="All 7 autonomous units coordinate exclusively via typed FIPA-ACL speech acts linked by correlation_id threads — never mutating each other’s private state."
        />

        <div className="concept-perf-panel glass" style={{ alignContent: 'start' }}>
          <span className="concept-lab-kicker mono">7 FIPA-ACL SPEECH ACTS · CLICK ANY PERFORMATIVE</span>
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

      {/* Interactive UML / Swimlane Sequence Diagram */}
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
            <button type="button" className="button" onClick={() => setPlaying((p) => !p)}>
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

        <div className="seq-diagram" role="region" aria-label={`${flow.title} message sequence diagram`}>
          <div
            className="seq-actors"
            style={{ '--actor-count': participants.length } as CSSProperties}
          >
            {participants.map((role) => {
              const meta = ROLE_META.get(role);
              const isActive = role === currentStep.from || role === currentStep.to;
              return (
                <div
                  key={role}
                  className={`seq-actor-col ${isActive ? 'is-active' : ''}`}
                  style={{ '--actor-color': `var(--role-${role})` } as CSSProperties}
                >
                  <RoleIcon profile={{ id: role }} size={24} />
                  <div>
                    <strong>{meta?.label.split(' ')[0] ?? role}</strong>
                    <small className="mono">{meta?.code}</small>
                  </div>
                </div>
              );
            })}
          </div>

          <ol className="seq-steps">
            {flow.steps.map((step, idx) => {
              const fromIdx = participants.indexOf(step.from);
              const toIdx = participants.indexOf(step.to);
              const leftIdx = Math.min(fromIdx, toIdx);
              const rightIdx = Math.max(fromIdx, toIdx);
              const goingRight = toIdx >= fromIdx;
              const colW = 100 / Math.max(1, participants.length);
              const leftPct = (leftIdx + 0.5) * colW;
              const widthPct = Math.max(colW, (rightIdx - leftIdx) * colW);
              const isSelected = idx === safeStepIndex;
              return (
                <li key={`${flow.id}-seq-${idx}`}>
                  <button
                    type="button"
                    className={`seq-step-row ${isSelected ? 'is-active' : ''}`}
                    style={{ '--msg-color': msgColors[step.performative] } as CSSProperties}
                    onClick={() => {
                      setPlaying(false);
                      setStepIndex(idx);
                    }}
                  >
                    <span className="seq-step-num mono">0{idx + 1}</span>
                    <div className="seq-lane-track">
                      <div
                        className={`seq-vector ${goingRight ? 'dir-right' : 'dir-left'}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      >
                        <span className="seq-vector-pill">
                          <MessageBadge type={step.performative} />
                          <code className="mono">{step.topic}</code>
                        </span>
                        <span className="seq-vector-line" aria-hidden="true" />
                      </div>
                    </div>
                    <span className="seq-step-note">{step.note}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. GuardrailShieldVisual — 4-Shield Art + 4-Gate Safety Pipeline
 * ============================================================================ */

const GATE_REJECT_BRANCHES = [
  '✕ Reject HTTP 422',
  '✕ Clamp / Reroute',
  '✕ Drop Duplicate',
  '✕ Force Safe Halt',
];

export function GuardrailShieldVisual({ shieldPulse = 0 }: { shieldPulse?: number }) {
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const active = GUARDRAIL_LAYERS[selectedIdx] ?? GUARDRAIL_LAYERS[0];

  useEffect(() => {
    if (shieldPulse > 0) setSelectedIdx(0);
  }, [shieldPulse]);

  return (
    <div className="concept-visual-stack">
      <div className="concept-split-visual">
        <ConceptArtwork
          src="/images/concepts/guardrails.jpg"
          alt="Four sequential curved frosted-glass defense shields protecting a smart city core from crimson anomalies"
          badge="4-LAYER DEFENSE-IN-DEPTH"
          caption="Invalid probes deflect at the outer schema gate (HTTP 422) while verified actions pass safely through Input, Policy, Protocol, and Termination shields."
        />

        <article className="concept-focus-card glass" aria-live="polite">
          <div className="concept-card-head">
            <div>
              <span className="concept-lab-kicker mono">GATE 0{selectedIdx + 1} · {active.layer.toUpperCase()}</span>
              <h3>{active.title}</h3>
            </div>
            {shieldPulse > 0 && selectedIdx === 0 ? (
              <span className="concept-status-tag mono" data-status="fail">
                <ShieldAlert size={12} aria-hidden="true" /> 422 INTERCEPTED
              </span>
            ) : (
              <span className="concept-badge" data-tone="active">Enforced</span>
            )}
          </div>

          <p className="concept-focus-note">{active.summary}</p>
          <code className="concept-formula mono">{active.formula}</code>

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

      {/* Interactive 4-Gate Pipeline Strip */}
      <div className="gate-pipeline" role="tablist" aria-label="Guardrail verification gates">
        {GUARDRAIL_LAYERS.map((layer, idx) => {
          const isSelected = idx === selectedIdx;
          const isIntercepted = idx === 0 && shieldPulse > 0;
          return (
            <button
              key={layer.layer}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className="gate-card"
              data-active={isSelected}
              data-alert={isIntercepted}
              onClick={() => setSelectedIdx(idx)}
            >
              <div className="gate-card-head">
                <span className="concept-cot-badge mono">GATE 0{idx + 1}</span>
                <span className="concept-pill mono">{layer.layer}</span>
              </div>
              <strong>{layer.title}</strong>
              <code className="gate-formula mono">{layer.formula}</code>
              <span className="gate-reject-tag mono">
                {isIntercepted ? '✕ BLOCKED LIVE (422)' : GATE_REJECT_BRANCHES[idx]}
              </span>
              {idx < GUARDRAIL_LAYERS.length - 1 && (
                <span className="concept-cot-arrow" aria-hidden="true">
                  <ArrowRight size={13} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. MemoryArchitectureDiagram — 4-Vault Cutaway + Tier Spec Grid
 * ============================================================================ */

const MEMORY_ICONS: Record<string, typeof Cpu> = {
  working: Cpu,
  episodic: Clock,
  semantic: Layers,
  blackboard: Brain,
};

export function MemoryArchitectureDiagram() {
  return (
    <div className="concept-split-visual">
      <ConceptArtwork
        src="/images/concepts/memory-architecture.jpg"
        alt="Four crystalline AI memory vaults connected to a central sapphire processor core"
        badge="4-VAULT COGNITIVE MEMORY"
        caption="Each agent processor reads from 4 separated memory vaults: fast cyan Working buffer, amber Episodic archive rings, emerald Semantic city graph, and Shared Blackboard."
      />

      <div className="mem-arch-grid-2x2">
        {MEMORY_LAYERS.map((layer) => {
          const Icon = MEMORY_ICONS[layer.id] ?? Database;
          return (
            <article key={layer.id} className="mem-arch-card glass">
              <div className="mem-arch-head">
                <span className="concept-quad-icon" aria-hidden="true">
                  <Icon size={15} />
                </span>
                <div>
                  <strong>{layer.title}</strong>
                  <small className="mono">{layer.persistence}</small>
                </div>
              </div>
              <div className="mem-arch-tags">
                <span className="concept-pill">{layer.scope}</span>
                <span className="concept-pill mono">{layer.backingStructure}</span>
              </div>
              <ul className="mem-arch-examples">
                {layer.sentinelExamples.slice(0, 2).map((ex) => (
                  <li key={ex}>{ex}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
