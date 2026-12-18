'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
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
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import {
  AGENT_TAXONOMY,
  CONCEPT_TABS,
  COURSE_AGENT_OPTIONS,
  COURSE_SEEDS,
  FIPA_PERFORMATIVES_SPEC,
  FIPA_PROTOCOL_PATTERNS,
  GUARDRAIL_LAYERS,
  MEMORY_LAYERS,
  REASONING_METHODS,
  type ConceptTabId,
} from './concepts-data';
import {
  LiveCotLab,
  LiveGuardrailsLab,
  LiveMcpPlayground,
  LiveMemoryInspector,
} from './concepts-interactive';
import { agentLink, api, type Role } from './model';
import { MessageBadge, RoleIcon } from './ui';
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
const ROLE_LABEL_MAP = new Map<Role, { code: string; label: string }>(
  COURSE_AGENT_OPTIONS.map(o => [o.id, { code: o.code, label: o.label }]),
);

function parseTab(raw: string | null): ConceptTabId {
  if (raw && VALID_TABS.has(raw as ConceptTabId)) return raw as ConceptTabId;
  return 'types';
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
        <>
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
        </>
      )}
    </section>
  );
}

export default function Concepts() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeTab = parseTab(searchParams.get('tab'));

  function selectTab(next: ConceptTabId) {
    router.replace(`/concepts?tab=${next}`, { scroll: false });
  }

  const currentTabMeta = CONCEPT_TABS.find(t => t.id === activeTab) ?? CONCEPT_TABS[0];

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
      <nav className="concept-tabs" role="tablist" aria-label="ABM Course Concept Modules">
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
                  <Layers size={19} aria-hidden="true" /> 01 · Classic ABM Agent Taxonomy
                </h2>
                <p>
                  Sentinel AI combines five implemented agent archetypes from Russell &amp; Norvig’s taxonomy into a single 7-role urban emergency response system, evaluated deterministically for adaptive tuning.
                </p>
              </div>
              <Link href="/agents" className="button">
                Inspect Python policies <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="concept-grid">
              {AGENT_TAXONOMY.map(item => (
                <article key={item.id} className="concept-card">
                  <div className="concept-card-head">
                    <div>
                      <h3>{item.name}</h3>
                      <span className="muted" style={{ fontSize: '11.5px' }}>
                        {item.classification}
                      </span>
                    </div>
                    <span
                      className="concept-badge"
                      data-tone={
                        item.sentinelStatus === 'Implemented'
                          ? 'active'
                          : item.sentinelStatus === 'Hybrid'
                          ? 'warn'
                          : undefined
                      }
                    >
                      {item.sentinelStatus}
                    </span>
                  </div>

                  <p>{item.sentinelNotes}</p>

                  <div className="concept-chip-row" aria-label="Mapped Sentinel AI roles">
                    {item.sentinelRoles.map(role => {
                      const meta = ROLE_LABEL_MAP.get(role);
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

                  <dl className="concept-meta-list">
                    <div>
                      <dt>Loop</dt>
                      <dd>{item.perceptionActionLoop}</dd>
                    </div>
                    <div>
                      <dt>Traits</dt>
                      <dd>
                        <ul className="concept-bullet-list">
                          {item.architectureTraits.map(trait => (
                            <li key={trait}>{trait}</li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </>
        )}

        {activeTab === 'reasoning' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Cpu size={19} aria-hidden="true" /> 02 · Reasoning Methods &amp; Live Benchmark
                </h2>
                <p>
                  Compare six academic agent reasoning paradigms across determinism, tick latency, and operational trade-offs — paired with a live Full-Roster vs Baseline benchmark computed on the Python server.
                </p>
              </div>
              <Link href="/evaluation" className="button">
                Open full Evaluation suite <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="concept-table-wrap">
              <table className="concept-table">
                <thead>
                  <tr>
                    <th scope="col">Reasoning Method</th>
                    <th scope="col">Category</th>
                    <th scope="col">Determinism</th>
                    <th scope="col">Latency</th>
                    <th scope="col">Strengths</th>
                    <th scope="col">Trade-offs</th>
                    <th scope="col">Sentinel AI Usage</th>
                  </tr>
                </thead>
                <tbody>
                  {REASONING_METHODS.map(row => (
                    <tr key={row.id}>
                      <th scope="row">{row.method}</th>
                      <td>{row.category}</td>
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

            <ReasoningBenchmarkCard />
          </>
        )}

        {activeTab === 'cot' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Brain size={19} aria-hidden="true" /> 03 · Structured Chain of Thought (CoT)
                </h2>
                <p>
                  Every tick, each Python agent executes a deterministic, auditable 6-stage cognitive pipeline: <strong>Perceive → Memory → Guardrail → Reasoning → Action → FIPA</strong>. Inspect any live tick below via the Sentinel MCP server.
                </p>
              </div>
              <Link href="/" className="button">
                Watch live in Operations <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <LiveCotLab defaultSeed={47} defaultAgent="fire" defaultTick={8} />
          </>
        )}

        {activeTab === 'communication' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Radio size={19} aria-hidden="true" /> 04 · FIPA-ACL Multi-Agent Communication
                </h2>
                <p>
                  Agents never mutate each other’s private state directly. Instead, they coordinate via typed FIPA-ACL speech acts linked by <code className="mono">correlation_id</code> threads across three core protocol patterns.
                </p>
              </div>
              <Link href="/messages" className="button primary">
                Open Live Multi-Agent Message Flow <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="concept-grid">
              {FIPA_PERFORMATIVES_SPEC.map(spec => (
                <article key={spec.performative} className="concept-card">
                  <div className="concept-card-head">
                    <MessageBadge type={spec.performative} />
                    <span className="concept-badge">{spec.fipaLabel}</span>
                  </div>
                  <p>{spec.semantics}</p>
                  <p style={{ color: 'var(--text)', fontWeight: 550 }}>{spec.sentinelExample}</p>
                  <div className="concept-chip-row">
                    {spec.topics.map(topic => (
                      <span key={topic} className="map-chip mono">
                        {topic}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>

            <div className="concept-grid">
              {FIPA_PROTOCOL_PATTERNS.map(flow => (
                <article key={flow.id} className="concept-card">
                  <div className="concept-card-head">
                    <h3>{flow.title}</h3>
                    <span className="concept-badge" data-tone="active">
                      {flow.pattern}
                    </span>
                  </div>
                  <p>{flow.summary}</p>
                  <ol className="concept-protocol-steps">
                    {flow.steps.map((step, idx) => (
                      <li key={`${flow.id}-${idx}`} className="concept-protocol-step">
                        <div className="concept-fipa-flow">
                          <span className="concept-fipa-step">
                            <RoleIcon profile={{ id: step.from }} size={18} />
                            {step.from}
                          </span>
                          <MessageBadge type={step.performative} />
                          <ArrowRight size={12} aria-hidden="true" />
                          <span className="concept-fipa-step">
                            <RoleIcon profile={{ id: step.to }} size={18} />
                            {step.to}
                          </span>
                        </div>
                        <small className="muted">
                          <code className="mono">{step.topic}</code> — {step.note}
                        </small>
                      </li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </>
        )}

        {activeTab === 'guardrails' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <ShieldCheck size={19} aria-hidden="true" /> 05 · 4-Layer Guardrail Architecture
                </h2>
                <p>
                  Safe autonomous systems enforce invariants at every boundary: Input validation, Physical Domain Policy, FIPA Protocol integrity, and Bounded Termination. Audit all 7 invariants live or intentionally trigger an HTTP 422 rejection below.
                </p>
              </div>
            </div>

            <div className="concept-grid-4">
              {GUARDRAIL_LAYERS.map(layer => (
                <article key={layer.layer} className="concept-card">
                  <div className="concept-card-head">
                    <h3>{layer.title}</h3>
                    <span className="concept-badge" data-tone="active">
                      {layer.layer}
                    </span>
                  </div>
                  <p>{layer.summary}</p>
                  <code className="concept-formula">{layer.formula}</code>
                  <ul className="concept-bullet-list">
                    {layer.invariants.map(inv => (
                      <li key={inv}>{inv}</li>
                    ))}
                  </ul>
                  <div className="concept-chip-row">
                    {layer.sourceFiles.map(file => (
                      <span key={file} className="map-chip mono">
                        {file}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>

            <LiveGuardrailsLab defaultSeed={47} />
          </>
        )}

        {activeTab === 'mcp' && (
          <>
            <div className="concept-section-intro">
              <div>
                <h2>
                  <Terminal size={19} aria-hidden="true" /> 06 · Model Context Protocol (MCP)
                </h2>
                <p>
                  Sentinel AI exposes a real JSON-RPC 2.0 MCP server (<code className="mono">sentinel-abm-mcp</code>) with 5 executable tools, 4 inspectable resources, and 3 structured prompt templates — protected by runtime input guardrails.
                </p>
              </div>
            </div>

            <div className="concept-mcp-arch" aria-label="MCP protocol architecture diagram">
              <div className="concept-mcp-node">
                <strong>
                  <Workflow size={14} aria-hidden="true" /> MCP Client / Inspector
                </strong>
                <span>Next.js Playground or external LLM agent sending typed requests</span>
              </div>
              <div className="concept-mcp-arrow" aria-hidden="true">
                <ArrowLeftRight size={18} />
              </div>
              <div className="concept-mcp-node">
                <strong>
                  <ShieldCheck size={14} aria-hidden="true" /> JSON-RPC 2.0 + Guardrails
                </strong>
                <span>
                  <code className="mono">POST /api/mcp/call</code> · Schema &amp; bounds check (HTTP 422 on violation)
                </span>
              </div>
              <div className="concept-mcp-arrow" aria-hidden="true">
                <ArrowLeftRight size={18} />
              </div>
              <div className="concept-mcp-node">
                <strong>
                  <Server size={14} aria-hidden="true" /> Sentinel MCP Server
                </strong>
                <span>5 Live Tools · 4 Read-Only Resources · 3 Prompt Templates backed by Python World &amp; BFS</span>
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
                  <Database size={19} aria-hidden="true" /> 07 · 4-Layer Cognitive Memory Architecture
                </h2>
                <p>
                  Sentinel AI separates transient tick state (Working), chronological decision traces (Episodic), immutable district &amp; protocol rules (Semantic), and multi-agent coordinated state (Shared Blackboard).
                </p>
              </div>
              <Link href="/agents" className="button">
                View agent memory specs <GitBranch size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="concept-grid-4">
              {MEMORY_LAYERS.map(layer => (
                <article key={layer.id} className="concept-card">
                  <div className="concept-card-head">
                    <h3>{layer.title}</h3>
                    <span className="concept-badge" data-tone="active">
                      {layer.layer}
                    </span>
                  </div>
                  <p>{layer.summary}</p>
                  <dl className="concept-meta-list">
                    <div>
                      <dt>Scope</dt>
                      <dd>{layer.scope}</dd>
                    </div>
                    <div>
                      <dt>Persistence</dt>
                      <dd>{layer.persistence}</dd>
                    </div>
                    <div>
                      <dt>Backing</dt>
                      <dd className="mono" style={{ fontSize: '11px' }}>
                        {layer.backingStructure}
                      </dd>
                    </div>
                  </dl>
                  <ul className="concept-bullet-list">
                    {layer.sentinelExamples.map(ex => (
                      <li key={ex}>{ex}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <LiveMemoryInspector defaultSeed={47} defaultAgent="fire" defaultTick={8} />
          </>
        )}
      </div>
    </div>
  );
}
