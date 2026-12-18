'use client';

import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { COURSE_AGENT_OPTIONS, COURSE_SEEDS } from './concepts-data';
import type { Role } from './model';

/* ============================================================================
 * Shared MCP HTTP Client Helper (preserves structured HTTP 422 guardrail payloads)
 * ============================================================================ */

interface McpCallEnvelope<T = unknown> {
  ok: boolean;
  status: number;
  data?: {
    jsonrpc?: string;
    method?: string;
    target?: string;
    latency_ms?: number;
    guardrails_checked?: string[];
    result?: T;
  };
  error?: {
    error?: string;
    guardrail?: string;
    message?: string;
    detail?: unknown;
  };
}

async function postMcpCall<T = unknown>(payload: {
  method: string;
  name?: string;
  arguments?: Record<string, unknown>;
  uri?: string;
}): Promise<McpCallEnvelope<T>> {
  const response = await fetch('/api/mcp/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = { message: `HTTP ${response.status}` };
  }
  if (response.ok) {
    return {
      ok: true,
      status: response.status,
      data: body as McpCallEnvelope<T>['data'],
    };
  }
  const errObj =
    body && typeof body === 'object'
      ? ('detail' in body && body.detail && typeof body.detail === 'object'
          ? (body.detail as McpCallEnvelope['error'])
          : (body as McpCallEnvelope['error']))
      : { message: `Request failed with HTTP ${response.status}` };
  return {
    ok: false,
    status: response.status,
    error: errObj,
  };
}

function formatMemoryValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return 'None';
    if (value.every((item) => typeof item === 'string' || typeof item === 'number')) {
      return value.join(', ');
    }
    return JSON.stringify(value, null, 2);
  }
  return JSON.stringify(value, null, 2);
}

/* ============================================================================
 * 1. LiveCotLab — 6-Stage Chain of Thought Inspector
 * ============================================================================ */

interface CotStep {
  stage: string;
  title: string;
  detail: string;
  status: string;
}

interface CotResult {
  seed: number;
  agent: string;
  role: string;
  tick: number;
  action: string;
  rationale: string;
  steps: CotStep[];
}

export interface LiveCotLabProps {
  defaultSeed?: number;
  defaultAgent?: Role;
  defaultTick?: number;
}

export function LiveCotLab({
  defaultSeed = 47,
  defaultAgent = 'fire',
  defaultTick = 8,
}: LiveCotLabProps) {
  const [seed, setSeed] = useState(defaultSeed);
  const [agent, setAgent] = useState<Role>(defaultAgent);
  const [tick, setTick] = useState(defaultTick);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [result, setResult] = useState<CotResult | null>(null);

  const inspect = useCallback(async (s: number, a: Role, t: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await postMcpCall<CotResult>({
        method: 'tools/call',
        name: 'inspect_agent_cot',
        arguments: { seed: s, agent: a, tick: t },
      });
      if (!res.ok || !res.data?.result) {
        setError(res.error?.message ?? `MCP call returned HTTP ${res.status}`);
        setResult(null);
      } else {
        setResult(res.data.result);
        setLatencyMs(res.data.latency_ms ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach MCP server.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void inspect(seed, agent, tick);
  }, [inspect, seed, agent, tick]);

  return (
    <div className="concept-lab glass">
      <div className="concept-lab-header">
        <div>
          <span className="concept-lab-kicker mono">LIVE MCP TOOL · inspect_agent_cot</span>
          <h3>Live 6-Stage Chain of Thought Inspector</h3>
        </div>
        <div className="concept-lab-meta">
          {latencyMs !== null && (
            <span className="concept-pill mono">
              <Clock size={12} aria-hidden="true" /> {latencyMs.toFixed(1)} ms
            </span>
          )}
          <button
            type="button"
            className="button"
            disabled={loading}
            onClick={() => void inspect(seed, agent, tick)}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      <div className="concept-lab-controls">
        <label className="concept-field">
          <span>Seed</span>
          <select value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
            {COURSE_SEEDS.map((s) => (
              <option key={s} value={s}>
                Seed {s}
              </option>
            ))}
          </select>
        </label>

        <label className="concept-field">
          <span>Python Agent</span>
          <select value={agent} onChange={(e) => setAgent(e.target.value as Role)}>
            {COURSE_AGENT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.code} · {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="concept-field concept-field-range">
          <span>
            Tick <strong className="mono">{String(tick).padStart(2, '0')}</strong>
          </span>
          <input
            type="range"
            min={0}
            max={25}
            value={tick}
            onChange={(e) => setTick(Number(e.target.value))}
          />
        </label>
      </div>

      {error && (
        <div className="concept-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && !result && (
        <div className="concept-loading" role="status">
          Tracing live agent reasoning…
        </div>
      )}

      {result && (
        <div className="concept-cot-output" aria-busy={loading}>
          <div className="concept-cot-summary">
            <div className="concept-cot-action">
              <span className="concept-pill accent mono">
                <Brain size={12} aria-hidden="true" /> {result.action}
              </span>
              <span className="concept-pill mono">
                {result.agent} · Tick {String(result.tick).padStart(2, '0')}
              </span>
            </div>
            <p className="concept-cot-rationale">{result.rationale}</p>
          </div>

          <ol className="concept-cot-timeline">
            {result.steps.map((step, index) => (
              <li key={`${step.stage}-${index}`} className="concept-cot-step" data-status={step.status}>
                <div className="concept-cot-step-head">
                  <span className="concept-cot-badge mono">
                    0{index + 1} · {step.stage}
                  </span>
                  <span className="concept-status-tag mono" data-status={step.status}>
                    {step.status}
                  </span>
                </div>
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. LiveGuardrailsLab — 7-Invariant Audit + Live HTTP 422 Violation Tester
 * ============================================================================ */

interface GuardrailCheck {
  id: string;
  name: string;
  layer: string;
  status: string;
  formula: string;
  evidence: string;
  source: string;
}

interface GuardrailResult {
  seed: number;
  tick_evaluated: number;
  total_ticks: number;
  passed: number;
  total: number;
  all_passed: boolean;
  checks: GuardrailCheck[];
}

export interface LiveGuardrailsLabProps {
  defaultSeed?: number;
}

export function LiveGuardrailsLab({ defaultSeed = 47 }: LiveGuardrailsLabProps) {
  const [seed, setSeed] = useState(defaultSeed);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<GuardrailResult | null>(null);
  const [violationTesting, setViolationTesting] = useState(false);
  const [violationResponse, setViolationResponse] = useState<{
    status: number;
    payload: unknown;
  } | null>(null);

  const runAudit = useCallback(async (s: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await postMcpCall<GuardrailResult>({
        method: 'tools/call',
        name: 'evaluate_guardrails',
        arguments: { seed: s },
      });
      if (!res.ok || !res.data?.result) {
        setError(res.error?.message ?? `Guardrail audit returned HTTP ${res.status}`);
        setAudit(null);
      } else {
        setAudit(res.data.result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run guardrail audit.');
      setAudit(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runAudit(seed);
  }, [runAudit, seed]);

  async function triggerViolation() {
    setViolationTesting(true);
    try {
      const res = await postMcpCall({
        method: 'tools/call',
        name: 'inspect_agent_cot',
        arguments: { seed, agent: 'Rogue-Agent', tick: 999 },
      });
      setViolationResponse({
        status: res.status,
        payload: res.ok ? res.data : res.error,
      });
    } catch (err) {
      setViolationResponse({
        status: 0,
        payload: { message: err instanceof Error ? err.message : 'Network error' },
      });
    } finally {
      setViolationTesting(false);
    }
  }

  return (
    <div className="concept-lab glass">
      <div className="concept-lab-header">
        <div>
          <span className="concept-lab-kicker mono">LIVE MCP TOOL · evaluate_guardrails</span>
          <h3>Runtime Invariant Auditor &amp; Rejection Sandbox</h3>
        </div>
        <div className="concept-lab-meta">
          <label className="concept-inline-select">
            <span>Seed</span>
            <select value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
              {COURSE_SEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button"
            disabled={loading}
            onClick={() => void runAudit(seed)}
          >
            <RefreshCw size={14} aria-hidden="true" /> Re-Audit
          </button>
          <button
            type="button"
            className="button concept-danger-btn"
            disabled={violationTesting}
            onClick={() => void triggerViolation()}
          >
            <ShieldAlert size={14} aria-hidden="true" /> Test Guardrail Violation
          </button>
        </div>
      </div>

      {error && (
        <div className="concept-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {audit && (
        <>
          <div className="concept-audit-banner" data-pass={audit.all_passed}>
            <span className="concept-audit-score mono">
              {audit.all_passed ? (
                <CheckCircle2 size={16} aria-hidden="true" />
              ) : (
                <XCircle size={16} aria-hidden="true" />
              )}
              {audit.passed}/{audit.total} INVARIANTS PASSED
            </span>
            <span className="muted mono">
              Seed {audit.seed} · Audited ticks 0–{audit.tick_evaluated} / {audit.total_ticks}
            </span>
          </div>

          <div className="concept-guardrail-grid">
            {audit.checks.map((check) => (
              <article key={check.id} className="concept-guardrail-card" data-status={check.status}>
                <div className="concept-guardrail-top">
                  <span className="concept-pill mono">{check.layer}</span>
                  <span className="concept-status-tag mono" data-status={check.status}>
                    {check.status.toUpperCase()}
                  </span>
                </div>
                <h4>{check.name}</h4>
                <code className="concept-formula mono">{check.formula}</code>
                <p className="concept-evidence">{check.evidence}</p>
                <span className="concept-source mono">{check.source}</span>
              </article>
            ))}
          </div>
        </>
      )}

      {violationResponse && (
        <div className="concept-violation-box" role="region" aria-label="Guardrail violation response">
          <div className="concept-violation-head">
            <strong>
              <ShieldCheck size={15} aria-hidden="true" /> Guardrail Intercepted Invalid MCP Call
            </strong>
            <span className="concept-status-tag mono" data-status="fail">
              HTTP {violationResponse.status}
            </span>
          </div>
          <p className="muted">
            Sent <code className="mono">{`{ name: "inspect_agent_cot", arguments: { seed: ${seed}, agent: "Rogue-Agent", tick: 999 } }`}</code>
          </p>
          <pre className="concept-json mono">
            {JSON.stringify(violationResponse.payload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. LiveMcpPlayground — Interactive JSON-RPC 2.0 MCP Explorer
 * ============================================================================ */

interface McpToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  exampleArgs?: Record<string, unknown>;
}

interface McpResourceDef {
  uri: string;
  name: string;
  mimeType: string;
  description: string;
}

interface McpPromptDef {
  name: string;
  description: string;
  arguments?: Array<{ name: string; description?: string; required?: boolean }>;
  template: string;
}

interface McpManifest {
  protocolVersion: string;
  serverInfo: { name: string; version: string; description: string };
  capabilities: Record<string, unknown>;
  tools: McpToolDef[];
  resources: McpResourceDef[];
  prompts: McpPromptDef[];
}

export function LiveMcpPlayground() {
  const [manifest, setManifest] = useState<McpManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [kind, setKind] = useState<'tools' | 'resources' | 'prompts'>('tools');
  const [selectedTool, setSelectedTool] = useState<string>('');
  const [selectedResource, setSelectedResource] = useState<string>('');
  const [selectedPrompt, setSelectedPrompt] = useState<string>('');
  const [argsText, setArgsText] = useState<string>('{}');
  const [executing, setExecuting] = useState(false);
  const [callStatus, setCallStatus] = useState<number | null>(null);
  const [callLatency, setCallLatency] = useState<number | null>(null);
  const [guardrailsChecked, setGuardrailsChecked] = useState<string[]>([]);
  const [responseJson, setResponseJson] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/mcp/manifest')
      .then(async (res) => {
        if (!res.ok) throw new Error(`Manifest returned HTTP ${res.status}`);
        return (await res.json()) as McpManifest;
      })
      .then((data) => {
        if (!active) return;
        setManifest(data);
        if (data.tools.length > 0) {
          setSelectedTool(data.tools[0].name);
          setArgsText(JSON.stringify(data.tools[0].exampleArgs ?? {}, null, 2));
        }
        if (data.resources.length > 0) setSelectedResource(data.resources[0].uri);
        if (data.prompts.length > 0) setSelectedPrompt(data.prompts[0].name);
      })
      .catch((err) => {
        if (active) setManifestError(err instanceof Error ? err.message : 'Failed to load MCP manifest.');
      });
    return () => {
      active = false;
    };
  }, []);

  const currentTool = manifest?.tools.find((t) => t.name === selectedTool);
  const currentResource = manifest?.resources.find((r) => r.uri === selectedResource);
  const currentPrompt = manifest?.prompts.find((p) => p.name === selectedPrompt);

  function chooseTool(tool: McpToolDef) {
    setSelectedTool(tool.name);
    setArgsText(JSON.stringify(tool.exampleArgs ?? {}, null, 2));
    setParseError(null);
  }

  async function executeCall() {
    setParseError(null);
    setExecuting(true);
    try {
      let envelope: McpCallEnvelope;
      if (kind === 'tools' && currentTool) {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(argsText || '{}') as Record<string, unknown>;
        } catch {
          setParseError('Invalid JSON in arguments editor.');
          setExecuting(false);
          return;
        }
        envelope = await postMcpCall({
          method: 'tools/call',
          name: currentTool.name,
          arguments: parsed,
        });
      } else if (kind === 'resources' && currentResource) {
        envelope = await postMcpCall({
          method: 'resources/read',
          uri: currentResource.uri,
        });
      } else if (kind === 'prompts' && currentPrompt) {
        envelope = await postMcpCall({
          method: 'prompts/get',
          name: currentPrompt.name,
        });
      } else {
        setExecuting(false);
        return;
      }

      setCallStatus(envelope.status);
      setCallLatency(envelope.data?.latency_ms ?? null);
      setGuardrailsChecked(envelope.data?.guardrails_checked ?? []);
      setResponseJson(JSON.stringify(envelope.ok ? envelope.data : envelope.error, null, 2));
    } catch (err) {
      setCallStatus(0);
      setCallLatency(null);
      setGuardrailsChecked([]);
      setResponseJson(JSON.stringify({ error: err instanceof Error ? err.message : 'Network error' }, null, 2));
    } finally {
      setExecuting(false);
    }
  }

  return (
    <div className="concept-lab glass">
      <div className="concept-lab-header">
        <div>
          <span className="concept-lab-kicker mono">
            {manifest
              ? `${manifest.serverInfo.name} · v${manifest.serverInfo.version} · MCP ${manifest.protocolVersion}`
              : 'LIVE JSON-RPC 2.0 MCP PLAYGROUND'}
          </span>
          <h3>Interactive Sentinel MCP Server Playground</h3>
        </div>
        <div className="concept-segmented" role="tablist" aria-label="MCP capability tabs">
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'tools'}
            onClick={() => setKind('tools')}
          >
            Tools ({manifest?.tools.length ?? 5})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'resources'}
            onClick={() => setKind('resources')}
          >
            Resources ({manifest?.resources.length ?? 4})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'prompts'}
            onClick={() => setKind('prompts')}
          >
            Prompts ({manifest?.prompts.length ?? 3})
          </button>
        </div>
      </div>

      {manifestError && (
        <div className="concept-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{manifestError}</span>
        </div>
      )}

      {manifest && (
        <div className="concept-mcp-grid">
          {/* Left selector list */}
          <div className="concept-mcp-list">
            {kind === 'tools' &&
              manifest.tools.map((tool) => (
                <button
                  key={tool.name}
                  type="button"
                  className="concept-mcp-item"
                  data-selected={tool.name === selectedTool}
                  onClick={() => chooseTool(tool)}
                >
                  <strong className="mono">{tool.name}</strong>
                  <span>{tool.title}</span>
                </button>
              ))}

            {kind === 'resources' &&
              manifest.resources.map((res) => (
                <button
                  key={res.uri}
                  type="button"
                  className="concept-mcp-item"
                  data-selected={res.uri === selectedResource}
                  onClick={() => setSelectedResource(res.uri)}
                >
                  <strong className="mono">{res.name}</strong>
                  <span className="mono">{res.uri}</span>
                </button>
              ))}

            {kind === 'prompts' &&
              manifest.prompts.map((prompt) => (
                <button
                  key={prompt.name}
                  type="button"
                  className="concept-mcp-item"
                  data-selected={prompt.name === selectedPrompt}
                  onClick={() => setSelectedPrompt(prompt.name)}
                >
                  <strong className="mono">{prompt.name}</strong>
                  <span>{prompt.description}</span>
                </button>
              ))}
          </div>

          {/* Right request & response panel */}
          <div className="concept-mcp-workbench">
            {kind === 'tools' && currentTool && (
              <>
                <div className="concept-mcp-desc">
                  <h4>{currentTool.title}</h4>
                  <p>{currentTool.description}</p>
                </div>
                <details className="concept-schema-details">
                  <summary className="mono">View JSON inputSchema</summary>
                  <pre className="concept-json mono">
                    {JSON.stringify(currentTool.inputSchema, null, 2)}
                  </pre>
                </details>
                <label className="concept-field">
                  <span>Arguments (JSON)</span>
                  <textarea
                    className="concept-textarea mono"
                    rows={5}
                    value={argsText}
                    onChange={(e) => setArgsText(e.target.value)}
                  />
                </label>
              </>
            )}

            {kind === 'resources' && currentResource && (
              <div className="concept-mcp-desc">
                <div className="concept-mcp-desc-row">
                  <h4>{currentResource.name}</h4>
                  <span className="concept-pill mono">{currentResource.mimeType}</span>
                </div>
                <code className="concept-formula mono">{currentResource.uri}</code>
                <p>{currentResource.description}</p>
              </div>
            )}

            {kind === 'prompts' && currentPrompt && (
              <div className="concept-mcp-desc">
                <h4>{currentPrompt.name}</h4>
                <p>{currentPrompt.description}</p>
                <pre className="concept-json mono">{currentPrompt.template}</pre>
              </div>
            )}

            {parseError && (
              <div className="concept-error" role="alert">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>{parseError}</span>
              </div>
            )}

            <div className="concept-mcp-actions">
              <button
                type="button"
                className="button primary"
                disabled={executing}
                onClick={() => void executeCall()}
              >
                <Play size={14} aria-hidden="true" /> {executing ? 'Executing…' : 'Execute MCP Call'}
              </button>
              {callStatus !== null && (
                <span
                  className="concept-status-tag mono"
                  data-status={callStatus >= 200 && callStatus < 300 ? 'pass' : 'fail'}
                >
                  HTTP {callStatus}
                </span>
              )}
              {callLatency !== null && (
                <span className="concept-pill mono">
                  <Clock size={12} aria-hidden="true" /> {callLatency.toFixed(1)} ms
                </span>
              )}
            </div>

            {guardrailsChecked.length > 0 && (
              <div className="concept-guardrail-pills">
                <span className="muted">Guardrails checked:</span>
                {guardrailsChecked.map((g) => (
                  <span key={g} className="concept-pill mono">
                    <ShieldCheck size={11} aria-hidden="true" /> {g}
                  </span>
                ))}
              </div>
            )}

            {responseJson && (
              <div className="concept-mcp-response">
                <div className="concept-response-label mono">
                  <Terminal size={13} aria-hidden="true" /> JSON-RPC 2.0 Response
                </div>
                <pre className="concept-json mono">{responseJson}</pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. LiveMemoryInspector — 4-Quadrant Cognitive Memory Snapshot
 * ============================================================================ */

interface MemoryResult {
  seed: number;
  agent: string;
  role: string;
  tick: number;
  working: Record<string, unknown>;
  episodic: Record<string, unknown>;
  semantic: Record<string, unknown>;
  blackboard: Record<string, unknown>;
}

export interface LiveMemoryInspectorProps {
  defaultSeed?: number;
  defaultAgent?: Role;
  defaultTick?: number;
}

export function LiveMemoryInspector({
  defaultSeed = 47,
  defaultAgent = 'medical',
  defaultTick = 12,
}: LiveMemoryInspectorProps) {
  const [seed, setSeed] = useState(defaultSeed);
  const [agent, setAgent] = useState<Role>(defaultAgent);
  const [tick, setTick] = useState(defaultTick);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MemoryResult | null>(null);

  const loadMemory = useCallback(async (s: number, a: Role, t: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await postMcpCall<MemoryResult>({
        method: 'tools/call',
        name: 'inspect_agent_memory',
        arguments: { seed: s, agent: a, tick: t },
      });
      if (!res.ok || !res.data?.result) {
        setError(res.error?.message ?? `Memory inspector returned HTTP ${res.status}`);
        setSnapshot(null);
      } else {
        setSnapshot(res.data.result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agent memory snapshot.');
      setSnapshot(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMemory(seed, agent, tick);
  }, [loadMemory, seed, agent, tick]);

  const quadrants: Array<{
    key: keyof Pick<MemoryResult, 'working' | 'episodic' | 'semantic' | 'blackboard'>;
    title: string;
    subtitle: string;
    icon: typeof Cpu;
  }> = [
    { key: 'working', title: 'Working Memory', subtitle: 'Immediate tick state', icon: Cpu },
    { key: 'episodic', title: 'Episodic Memory', subtitle: 'Trace & message history', icon: Clock },
    { key: 'semantic', title: 'Semantic Memory', subtitle: 'District & triage rules', icon: Database },
    { key: 'blackboard', title: 'Shared Blackboard', subtitle: 'Live multi-agent world', icon: Brain },
  ];

  return (
    <div className="concept-lab glass">
      <div className="concept-lab-header">
        <div>
          <span className="concept-lab-kicker mono">LIVE MCP TOOL · inspect_agent_memory</span>
          <h3>Live 4-Layer Agent Memory Inspector</h3>
        </div>
        <button
          type="button"
          className="button"
          disabled={loading}
          onClick={() => void loadMemory(seed, agent, tick)}
        >
          <RefreshCw size={14} aria-hidden="true" /> Refresh
        </button>
      </div>

      <div className="concept-lab-controls">
        <label className="concept-field">
          <span>Seed</span>
          <select value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
            {COURSE_SEEDS.map((s) => (
              <option key={s} value={s}>
                Seed {s}
              </option>
            ))}
          </select>
        </label>

        <label className="concept-field">
          <span>Python Agent</span>
          <select value={agent} onChange={(e) => setAgent(e.target.value as Role)}>
            {COURSE_AGENT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.code} · {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="concept-field concept-field-range">
          <span>
            Tick <strong className="mono">{String(tick).padStart(2, '0')}</strong>
          </span>
          <input
            type="range"
            min={0}
            max={25}
            value={tick}
            onChange={(e) => setTick(Number(e.target.value))}
          />
        </label>
      </div>

      {error && (
        <div className="concept-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && !snapshot && (
        <div className="concept-loading" role="status">
          Reading 4-layer memory snapshot…
        </div>
      )}

      {snapshot && (
        <div className="concept-memory-quadrants" aria-busy={loading}>
          {quadrants.map(({ key, title, subtitle, icon: Icon }) => {
            const entries = Object.entries(snapshot[key] ?? {});
            return (
              <section key={key} className="concept-memory-quad" data-layer={key}>
                <header className="concept-memory-quad-head">
                  <span className="concept-quad-icon" aria-hidden="true">
                    <Icon size={15} />
                  </span>
                  <div>
                    <h4>{title}</h4>
                    <small>{subtitle}</small>
                  </div>
                </header>
                <dl className="concept-kv-list">
                  {entries.length === 0 ? (
                    <div className="concept-kv-empty muted">No entries recorded at tick {snapshot.tick}.</div>
                  ) : (
                    entries.map(([k, v]) => {
                      const formatted = formatMemoryValue(v);
                      const isMultiline = formatted.includes('\n');
                      return (
                        <div key={k} className="concept-kv-row">
                          <dt className="mono">{k}</dt>
                          <dd className={isMultiline ? 'mono pre' : 'mono'}>{formatted}</dd>
                        </div>
                      );
                    })
                  )}
                </dl>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
