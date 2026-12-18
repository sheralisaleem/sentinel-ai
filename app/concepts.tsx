'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Brain,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  CONCEPT_TABS,
  COURSE_AGENT_OPTIONS,
  COURSE_SEEDS,
  type ConceptTabId,
} from './concepts-data';
import {
  LiveCotLab,
  LiveGuardrailsLab,
  LiveMcpPlayground,
  LiveMemoryInspector,
} from './concepts-interactive';
import {
  AgentAutonomyExplorer,
  FipaProtocolAnimator,
  GuardrailShieldVisual,
  ReasoningLandscapePlot,
} from './concepts-visuals';
import { api, type Role } from './model';
import './concepts.css';

interface BenchmarkSide {
  evacuated: number;
  total_civilians: number;
  exposure: number;
  peak_hazard: number;
  fires_extinguished: number;
  messages_sent: number;
  ticks: number;
}

interface ReasoningBenchmarkResponse {
  seed: number;
  full_roster: BenchmarkSide;
  baseline: BenchmarkSide;
  deltas: {
    exposure_reduction_pct: number;
    evacuation_gain: number;
    peak_hazard_delta: number;
  };
}

const VALID_TABS = new Set<ConceptTabId>(CONCEPT_TABS.map(t => t.id));
const VALID_ROLES = new Set<Role>(COURSE_AGENT_OPTIONS.map(o => o.id));
const VALID_SEEDS = new Set<number>(COURSE_SEEDS);

function parseTab(raw: string | null): ConceptTabId {
  if (raw && VALID_TABS.has(raw as ConceptTabId)) return raw as ConceptTabId;
  return 'types';
}

function parseRole(raw: string | null): Role | undefined {
  if (raw && VALID_ROLES.has(raw as Role)) return raw as Role;
  return undefined;
}

function parseSeed(raw: string | null): number {
  if (!raw) return 47;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && VALID_SEEDS.has(parsed) ? parsed : 47;
}

function parseTick(raw: string | null): number | undefined {
  if (raw === null || raw === '') return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(0, Math.min(25, Math.round(parsed)));
}

function ReasoningBenchmarkCard() {
  const [seed, setSeed] = useState<number>(47);
  const [data, setData] = useState<ReasoningBenchmarkResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const load = useCallback(async (targetSeed: number, signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const res = await api<ReasoningBenchmarkResponse>(
        `course/reasoning-benchmark?seed=${targetSeed}`,
        signal,
      );
      if (!signal?.aborted) setData(res);
    } catch (err) {
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : 'Could not load benchmark.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(seed, controller.signal);
    return () => controller.abort();
  }, [seed, load]);

  return (
    <section className="concept-benchmark" aria-label="Live Full Roster vs Baseline reasoning benchmark">
      <div className="concept-benchmark-head">
        <div>
          <h3>
            <BarChart3 size={17} aria-hidden="true" /> Live Reasoning Benchmark — Full Roster vs Baseline
          </h3>
          <p className="muted" style={{ fontSize: '12.5px', marginTop: '3px' }}>
            Real-time server computation comparing 7-role coordinated reasoning against the 3-role baseline on identical ignition seeds.
          </p>
        </div>
        <div className="concept-lab-controls">
          <label className="concept-field">
            <span>Seed</span>
            <select
              className="concept-inline-select"
              value={seed}
              onChange={e => setSeed(Number(e.target.value))}
            >
              {COURSE_SEEDS.map(s => (
                <option key={s} value={s}>
                  Seed {s}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button"
            disabled={loading}
            onClick={() => void load(seed)}
          >
            <RefreshCw size={13} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="concept-error" role="alert">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="concept-loading" role="status">
          Running matched Full-vs-Baseline benchmark for seed {seed}…
        </div>
      )}

      {data && (
        <div className="concept-benchmark-body" aria-busy={loading}>
          <div className="concept-benchmark-kpis">
            <div className="concept-kpi-box">
              <span>Exposure reduction</span>
              <strong data-tone={data.deltas.exposure_reduction_pct >= 0 ? 'gain' : undefined}>
                {data.deltas.exposure_reduction_pct > 0 ? '-' : ''}
                {Math.abs(data.deltas.exposure_reduction_pct).toFixed(1)}%
              </strong>
              <small>
                {data.full_roster.exposure.toLocaleString()} vs {data.baseline.exposure.toLocaleString()} cell-ticks
              </small>
            </div>
            <div className="concept-kpi-box">
              <span>Civilians evacuated</span>
              <strong data-tone={data.deltas.evacuation_gain > 0 ? 'gain' : undefined}>
                {data.full_roster.evacuated}/{data.full_roster.total_civilians}
              </strong>
              <small>
                {data.deltas.evacuation_gain >= 0 ? `+${data.deltas.evacuation_gain}` : data.deltas.evacuation_gain} vs Baseline ({data.baseline.evacuated}/{data.baseline.total_civilians})
              </small>
            </div>
            <div className="concept-kpi-box">
              <span>Peak active hazards</span>
              <strong data-tone={data.deltas.peak_hazard_delta < 0 ? 'gain' : undefined}>
                {data.full_roster.peak_hazard}
              </strong>
              <small>
                Baseline peaked at {data.baseline.peak_hazard} ({data.deltas.peak_hazard_delta})
              </small>
            </div>
            <div className="concept-kpi-box">
              <span>FIPA messages exchanged</span>
              <strong>{data.full_roster.messages_sent}</strong>
              <small>
                vs {data.baseline.messages_sent} baseline · {data.full_roster.ticks} ticks
              </small>
            </div>
          </div>

          <div className="concept-bench-bars" aria-label="Visual Full Roster vs Baseline comparison">
            {(() => {
              const maxExposure = Math.max(1, data.full_roster.exposure, data.baseline.exposure);
              const maxCiv = Math.max(1, data.full_roster.total_civilians, data.baseline.total_civilians);
              return (
                <>
                  <div className="concept-bench-metric">
                    <div className="concept-bench-metric-head">
                      <span>Hazard exposure (lower is better)</span>
                      <span className="mono muted">
                        {data.full_roster.exposure.toLocaleString()} vs {data.baseline.exposure.toLocaleString()}
                      </span>
                    </div>
                    <div className="concept-bench-row">
                      <span>Full Roster</span>
                      <div className="concept-bench-track">
                        <i
                          className="concept-bench-fill full"
                          style={{ width: `${Math.max(2, (data.full_roster.exposure / maxExposure) * 100)}%` }}
                        />
                      </div>
                      <strong className="mono">{data.full_roster.exposure.toLocaleString()}</strong>
                    </div>
                    <div className="concept-bench-row">
                      <span>Baseline</span>
                      <div className="concept-bench-track">
                        <i
                          className="concept-bench-fill baseline"
                          style={{ width: `${Math.max(2, (data.baseline.exposure / maxExposure) * 100)}%` }}
                        />
                      </div>
                      <strong className="mono">{data.baseline.exposure.toLocaleString()}</strong>
                    </div>
                  </div>

                  <div className="concept-bench-metric">
                    <div className="concept-bench-metric-head">
                      <span>Civilians evacuated (higher is better)</span>
                      <span className="mono muted">
                        {data.full_roster.evacuated}/{maxCiv} vs {data.baseline.evacuated}/{maxCiv}
                      </span>
                    </div>
                    <div className="concept-bench-row">
                      <span>Full Roster</span>
                      <div className="concept-bench-track">
                        <i
                          className="concept-bench-fill full"
                          style={{ width: `${Math.max(2, (data.full_roster.evacuated / maxCiv) * 100)}%` }}
                        />
                      </div>
                      <strong className="mono">{data.full_roster.evacuated}</strong>
                    </div>
                    <div className="concept-bench-row">
                      <span>Baseline</span>
                      <div className="concept-bench-track">
                        <i
                          className="concept-bench-fill baseline"
                          style={{ width: `${Math.max(2, (data.baseline.evacuated / maxCiv) * 100)}%` }}
                        />
                      </div>
                      <strong className="mono">{data.baseline.evacuated}</strong>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Concepts() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeTab = parseTab(searchParams.get('tab'));
  const querySeed = parseSeed(searchParams.get('seed'));
  const queryAgent = parseRole(searchParams.get('agent'));
  const queryTick = parseTick(searchParams.get('tick'));

  function selectTab(next: ConceptTabId) {
    router.replace(`/concepts?tab=${next}`, { scroll: false });
  }

  const activeIndex = Math.max(0, CONCEPT_TABS.findIndex(t => t.id === activeTab));
  const currentTabMeta = CONCEPT_TABS[activeIndex] ?? CONCEPT_TABS[0];
  const prevTab = activeIndex > 0 ? CONCEPT_TABS[activeIndex - 1] : undefined;
  const nextTab = activeIndex < CONCEPT_TABS.length - 1 ? CONCEPT_TABS[activeIndex + 1] : undefined;

  return (
    <div className="concepts-page">
      <header className="page-header">
        <div className="page-header-copy">
          <h1>ABM Concepts &amp; Live Course Labs</h1>
          <p>
            Interactive reference mapping core Agent-Based Modelling paradigms — Agent Types, Reasoning, Chain of Thought, FIPA-ACL Communication, Guardrails, MCPs, and Cognitive Memory — directly onto Sentinel AI’s live Python simulation engine.
          </p>
        </div>
        <div className="page-header-actions">
          <Link href="/" className="button">
            Operations 3D <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <Link href="/agents" className="button">
            Agent Lab <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <Link href="/messages" className="button primary">
            Message Flow <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* 7-Tab Course Navigator */}
      <nav
        className="concept-tabs"
        role="tablist"
        aria-label="ABM Course Concept Modules"
        onKeyDown={e => {
          if (e.key === 'ArrowRight' && nextTab) {
            e.preventDefault();
            selectTab(nextTab.id);
          } else if (e.key === 'ArrowLeft' && prevTab) {
            e.preventDefault();
            selectTab(prevTab.id);
          }
        }}
      >
        {CONCEPT_TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="concept-tab"
            aria-selected={activeTab === tab.id}
            onClick={() => selectTab(tab.id)}
          >
            <span className="concept-tab-num">{tab.number}</span>
            <strong>{tab.label}</strong>
            <small>{tab.shortLabel}</small>
          </button>
        ))}
      </nav>

      {/* Active Module Content */}
      <div className="concept-panel" role="tabpanel" aria-label={currentTabMeta.label}>
        {activeTab === 'types' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Layers size={19} aria-hidden="true" /> 01 · Agent Autonomy Spectrum &amp; Capability Matrix
                </h2>
                <p>Click any archetype on the spectrum or any Sentinel role on the 2D matrix to inspect its live perception-to-action loop.</p>
              </div>
              <Link href="/agents" className="button">
                Inspect Python policies <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <AgentAutonomyExplorer />
          </>
        )}

        {activeTab === 'reasoning' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Cpu size={19} aria-hidden="true" /> 02 · Reasoning Trade-Off Landscape &amp; Live Benchmark
                </h2>
                <p>Explore Speed vs Determinism across 6 reasoning paradigms and compare Sentinel’s 7-role engine against the baseline live.</p>
              </div>
              <Link href="/evaluation" className="button">
                Full Evaluation suite <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <ReasoningLandscapePlot />
            <ReasoningBenchmarkCard />
          </>
        )}

        {activeTab === 'cot' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Brain size={19} aria-hidden="true" /> 03 · Live 6-Stage Chain of Thought Pipeline
                </h2>
                <p>Step or auto-play any agent’s deterministic cognitive flow: Perceive → Memory → Guardrail → Reasoning → Action → FIPA.</p>
              </div>
              <Link href="/" className="button">
                Watch live in Operations <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <LiveCotLab defaultSeed={querySeed} defaultAgent={queryAgent ?? 'fire'} defaultTick={queryTick ?? 8} />
          </>
        )}

        {activeTab === 'communication' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Radio size={19} aria-hidden="true" /> 04 · Interactive FIPA-ACL Protocol Animator
                </h2>
                <p>Watch multi-agent speech acts flow across 3 coordination protocols and inspect all 7 typed FIPA performatives.</p>
              </div>
              <Link href="/messages" className="button primary">
                Open Live Message Flow <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <FipaProtocolAnimator />
          </>
        )}

        {activeTab === 'guardrails' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <ShieldCheck size={19} aria-hidden="true" /> 05 · 4-Ring Safety Shield &amp; Red-Team Sandbox
                </h2>
                <p>Inspect each defense ring, audit all 7 live simulation invariants, or fire live HTTP 422 red-team probes below.</p>
              </div>
            </div>

            <GuardrailShieldVisual />
            <LiveGuardrailsLab defaultSeed={querySeed} />
          </>
        )}

        {activeTab === 'mcp' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Terminal size={19} aria-hidden="true" /> 06 · Live Model Context Protocol (MCP) Server
                </h2>
                <p>Run one-click demos or custom JSON-RPC 2.0 tool &amp; resource calls against Sentinel’s guarded MCP server.</p>
              </div>
            </div>

            <div className="concept-mcp-arch" aria-label="MCP protocol architecture diagram">
              <div className="concept-mcp-node">
                <strong>
                  <Workflow size={14} aria-hidden="true" /> MCP Client / Inspector
                </strong>
                <span>Playground or external LLM agent</span>
              </div>
              <div className="concept-mcp-arrow" aria-hidden="true">
                <ArrowLeftRight size={18} />
              </div>
              <div className="concept-mcp-node">
                <strong>
                  <ShieldCheck size={14} aria-hidden="true" /> JSON-RPC 2.0 + Guardrails
                </strong>
                <span>
                  <code className="mono">POST /api/mcp/call</code> · HTTP 422 on violation
                </span>
              </div>
              <div className="concept-mcp-arrow" aria-hidden="true">
                <ArrowLeftRight size={18} />
              </div>
              <div className="concept-mcp-node">
                <strong>
                  <Server size={14} aria-hidden="true" /> Sentinel MCP Server
                </strong>
                <span>5 Tools · 4 Resources · 3 Prompts · Weighted Dijkstra</span>
              </div>
            </div>

            <LiveMcpPlayground />
          </>
        )}

        {activeTab === 'memory' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Database size={19} aria-hidden="true" /> 07 · Unified 4-Chamber Cognitive Memory Hub
                </h2>
                <p>Inspect live Working, Episodic, Semantic, and Shared Blackboard memory state for any agent at any tick.</p>
              </div>
              <Link href="/agents" className="button">
                View agent specs <GitBranch size={14} aria-hidden="true" />
              </Link>
            </div>

            <LiveMemoryInspector defaultSeed={querySeed} defaultAgent={queryAgent ?? 'medical'} defaultTick={queryTick ?? 12} />
          </>
        )}

        <nav className="concept-pager" aria-label="Sequential concept navigation">
          {prevTab ? (
            <button type="button" className="button" onClick={() => selectTab(prevTab.id)}>
              <ArrowLeft size={14} aria-hidden="true" /> {prevTab.number} · {prevTab.label}
            </button>
          ) : (
            <span />
          )}
          <span className="muted mono" style={{ fontSize: '11.5px' }}>
            Concept {activeIndex + 1} of {CONCEPT_TABS.length}
          </span>
          {nextTab ? (
            <button type="button" className="button primary" onClick={() => selectTab(nextTab.id)}>
              {nextTab.number} · {nextTab.label} <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : (
            <Link href="/messages" className="button primary">
              Live Message Flow <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </nav>
      </div>
    </div>
  );
}
