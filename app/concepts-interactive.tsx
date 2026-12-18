'use client';

import {
  AlertTriangle,
  ArrowRight,
  Brain,
  Check,
  CheckCircle2,
  Clipboard,
  Clock,
  Cpu,
  Database,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { COURSE_AGENT_OPTIONS, COURSE_SEEDS, MEMORY_LAYERS } from './concepts-data';
import type { Role } from './model';
import { RoleIcon } from './ui';
import './concepts.css';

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

function summarizeMemoryValue(value: unknown): { preview: string; truncated: boolean } {
  if (value === null || value === undefined) return { preview: '—', truncated: false };
  if (typeof value === 'string') {
    if (value.length > 52) return { preview: `${value.slice(0, 52)}…`, truncated: true };
    return { preview: value, truncated: false };
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return { preview: String(value), truncated: false };
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return { preview: 'Empty list (0)', truncated: false };
    if (value.every((item) => typeof item === 'string' || typeof item === 'number')) {
      const joined = value.join(', ');
      if (joined.length <= 52) return { preview: joined, truncated: false };
      return { preview: `${joined.slice(0, 48)}… (${value.length})`, truncated: true };
    }
    return { preview: `Array (${value.length} items)`, truncated: true };
  }
  const keys = Object.keys(value as Record<string, unknown>);
  if (keys.length === 0) return { preview: '{}', truncated: false };
  const sample = keys.slice(0, 3).join(', ');
  return {
    preview: `{ ${sample}${keys.length > 3 ? `, +${keys.length - 3}` : ''} }`,
    truncated: true,
  };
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
  lockedAgent?: boolean;
}

export function LiveCotLab({
  defaultSeed = 47,
  defaultAgent = 'fire',
  defaultTick = 8,
  lockedAgent = false,
}: LiveCotLabProps) {
  const [seed, setSeed] = useState(defaultSeed);
  const [agent, setAgent] = useState<Role>(defaultAgent);
  const [tick, setTick] = useState(defaultTick);
  const [autoPlay, setAutoPlay] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [result, setResult] = useState<CotResult | null>(null);

  useEffect(() => {
    setSeed(defaultSeed);
  }, [defaultSeed]);

  useEffect(() => {
    setAgent(defaultAgent);
  }, [defaultAgent]);

  useEffect(() => {
    setTick(defaultTick);
  }, [defaultTick]);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setTick((prev) => (prev >= 25 ? 0 : prev + 1));
    }, 1500);
    return () => window.clearInterval(id);
  }, [autoPlay]);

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

        {lockedAgent ? (
          <div className="concept-field">
            <span>Inspecting Agent</span>
            <div className="concept-locked-agent">
              <RoleIcon profile={{ id: agent }} size={20} />
              <strong>{COURSE_AGENT_OPTIONS.find((o) => o.id === agent)?.label ?? agent}</strong>
              <span className="mono muted">{COURSE_AGENT_OPTIONS.find((o) => o.id === agent)?.code}</span>
            </div>
          </div>
        ) : (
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
        )}

        <div className="concept-field concept-field-range">
          <span>
            Tick <strong className="mono">{String(tick).padStart(2, '0')}</strong>
          </span>
          <div className="concept-range-row">
            <button
              type="button"
              className="concept-step-btn mono"
              aria-label="Previous tick"
              disabled={tick <= 0}
              onClick={() => setTick((t) => Math.max(0, t - 1))}
            >
              -1
            </button>
            <input
              type="range"
              aria-label="Simulation tick"
              min={0}
              max={25}
              value={tick}
              onChange={(e) => setTick(Number(e.target.value))}
            />
            <button
              type="button"
              className="concept-step-btn mono"
              aria-label="Next tick"
              disabled={tick >= 25}
              onClick={() => setTick((t) => Math.min(25, t + 1))}
            >
              +1
            </button>
            <button
              type="button"
              className={`button ${autoPlay ? 'primary' : ''}`}
              style={{ minHeight: '26px', padding: '0 9px', fontSize: '11.5px' }}
              onClick={() => setAutoPlay((p) => !p)}
            >
              {autoPlay ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
              {autoPlay ? 'Pause' : 'Auto-step'}
            </button>
          </div>
        </div>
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
                {index < result.steps.length - 1 && (
                  <span className="concept-cot-arrow" aria-hidden="true">
                    <ArrowRight size={13} />
                  </span>
                )}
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
  onViolationTriggered?: () => void;
}

export function LiveGuardrailsLab({ defaultSeed = 47, onViolationTriggered }: LiveGuardrailsLabProps) {
  const [seed, setSeed] = useState(defaultSeed);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<GuardrailResult | null>(null);

  useEffect(() => {
    setSeed(defaultSeed);
  }, [defaultSeed]);
  const [violationTesting, setViolationTesting] = useState(false);
  const [selectedCheckId, setSelectedCheckId] = useState<string>('');
  const [violationResponse, setViolationResponse] = useState<{
    label: string;
    sentSummary: string;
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
        setSelectedCheckId((prev) => prev || res.data?.result?.checks[0]?.id || '');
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

  async function triggerViolation(scenario: 'rogue-agent' | 'tick-overflow' | 'unknown-uri') {
    setViolationTesting(true);
    const configs = {
      'rogue-agent': {
        label: 'Unauthorized Agent Identity',
        sentSummary: `{ name: "inspect_agent_cot", arguments: { seed: ${seed}, agent: "Rogue-Agent", tick: 5 } }`,
        body: { method: 'tools/call', name: 'inspect_agent_cot', arguments: { seed, agent: 'Rogue-Agent', tick: 5 } },
      },
      'tick-overflow': {
        label: 'Out-of-Bounds Tick (999)',
        sentSummary: `{ name: "inspect_agent_cot", arguments: { seed: ${seed}, agent: "fire", tick: 999 } }`,
        body: { method: 'tools/call', name: 'inspect_agent_cot', arguments: { seed, agent: 'fire', tick: 999 } },
      },
      'unknown-uri': {
        label: 'Disallowed Resource URI',
        sentSummary: `{ method: "resources/read", uri: "sentinel://secrets/admin-keys" }`,
        body: { method: 'resources/read', uri: 'sentinel://secrets/admin-keys' },
      },
    } as const;
    const chosen = configs[scenario];
    try {
      const res = await postMcpCall(chosen.body);
      onViolationTriggered?.();
      setViolationResponse({
        label: chosen.label,
        sentSummary: chosen.sentSummary,
        status: res.status,
        payload: res.ok ? res.data : res.error,
      });
    } catch (err) {
      setViolationResponse({
        label: chosen.label,
        sentSummary: chosen.sentSummary,
        status: 0,
        payload: { message: err instanceof Error ? err.message : 'Network error' },
      });
    } finally {
      setViolationTesting(false);
    }
  }

  const focusedCheck = audit?.checks.find((c) => c.id === selectedCheckId) ?? audit?.checks[0];

  return (
    <div className="concept-lab glass">
      <div className="concept-lab-header">
        <div>
          <span className="concept-lab-kicker mono">LIVE MCP AUDITOR · evaluate_guardrails</span>
          <h3>Live 7-Invariant Audit &amp; Red-Team Violation Sandbox</h3>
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
        </div>
      </div>

      {/* 3-Scenario Red-Team Bar */}
      <div className="concept-redteam-bar" role="group" aria-label="Red-team guardrail violation tests">
        <span className="concept-redteam-label mono">
          <ShieldAlert size={13} aria-hidden="true" /> RED-TEAM TESTS (HTTP 422):
        </span>
        <button
          type="button"
          className="button concept-danger-btn"
          disabled={violationTesting}
          onClick={() => void triggerViolation('rogue-agent')}
        >
          Rogue Agent
        </button>
        <button
          type="button"
          className="button concept-danger-btn"
          disabled={violationTesting}
          onClick={() => void triggerViolation('tick-overflow')}
        >
          Tick 999 Overflow
        </button>
        <button
          type="button"
          className="button concept-danger-btn"
          disabled={violationTesting}
          onClick={() => void triggerViolation('unknown-uri')}
        >
          Disallowed URI
        </button>
      </div>

      {error && (
        <div className="concept-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {violationResponse && (
        <div className="concept-violation-box" role="region" aria-label="Guardrail violation response">
          <div className="concept-violation-head">
            <strong>
              <ShieldCheck size={15} aria-hidden="true" /> Blocked: {violationResponse.label}
            </strong>
            <span className="concept-status-tag mono" data-status="fail">
              HTTP {violationResponse.status} REJECTED
            </span>
          </div>
          <p className="muted">
            Sent <code className="mono">{violationResponse.sentSummary}</code>
          </p>
          <pre className="concept-json mono">
            {JSON.stringify(violationResponse.payload, null, 2)}
          </pre>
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
              Seed {audit.seed} · Ticks 0–{audit.tick_evaluated} / {audit.total_ticks} · Click any invariant to inspect evidence
            </span>
          </div>

          <div className="concept-invariant-pills" role="tablist" aria-label="Audited runtime invariants">
            {audit.checks.map((check) => (
              <button
                key={check.id}
                type="button"
                role="tab"
                aria-selected={focusedCheck?.id === check.id}
                className="concept-invariant-pill"
                data-status={check.status}
                onClick={() => setSelectedCheckId(check.id)}
              >
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>{check.name}</span>
                <small className="mono">{check.layer}</small>
              </button>
            ))}
          </div>

          {focusedCheck && (
            <div className="concept-invariant-detail" aria-live="polite">
              <div className="concept-guardrail-top">
                <strong>{focusedCheck.name}</strong>
                <span className="concept-pill mono">{focusedCheck.layer} Layer</span>
                <span className="concept-status-tag mono" data-status={focusedCheck.status}>
                  {focusedCheck.status.toUpperCase()}
                </span>
              </div>
              <code className="concept-formula mono">{focusedCheck.formula}</code>
              <p className="concept-evidence">{focusedCheck.evidence}</p>
              <span className="concept-source mono">{focusedCheck.source}</span>
            </div>
          )}
        </>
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

  async function runPreset(preset: {
    kind: 'tools' | 'resources';
    target: string;
    args?: Record<string, unknown>;
  }) {
    setKind(preset.kind);
    setParseError(null);
    setExecuting(true);
    try {
      let envelope: McpCallEnvelope;
      if (preset.kind === 'tools') {
        setSelectedTool(preset.target);
        const args = preset.args ?? {};
        setArgsText(JSON.stringify(args, null, 2));
        envelope = await postMcpCall({
          method: 'tools/call',
          name: preset.target,
          arguments: args,
        });
      } else {
        setSelectedResource(preset.target);
        envelope = await postMcpCall({
          method: 'resources/read',
          uri: preset.target,
        });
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

      {/* One-Click Live Demo Presets */}
      <div className="concept-preset-bar" role="group" aria-label="One-click MCP demo presets">
        <span className="muted mono" style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Sparkles size={12} aria-hidden="true" /> QUICK DEMOS:
        </span>
        <button
          type="button"
          className="concept-preset-chip"
          disabled={executing}
          onClick={() => void runPreset({ kind: 'tools', target: 'inspect_agent_cot', args: { seed: 47, agent: 'fire', tick: 8 } })}
        >
          Trace Fire CoT
        </button>
        <button
          type="button"
          className="concept-preset-chip"
          disabled={executing}
          onClick={() => void runPreset({ kind: 'tools', target: 'evaluate_guardrails', args: { seed: 47 } })}
        >
          Audit 7 Guardrails
        </button>
        <button
          type="button"
          className="concept-preset-chip"
          disabled={executing}
          onClick={() => void runPreset({ kind: 'tools', target: 'check_shelter_capacity', args: { seed: 47, tick: 10 } })}
        >
          Check Shelters
        </button>
        <button
          type="button"
          className="concept-preset-chip"
          disabled={executing}
          onClick={() => void runPreset({ kind: 'resources', target: 'sentinel://district/johar-town/summary' })}
        >
          Read District Resource
        </button>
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
  const [modalLayer, setModalLayer] = useState<'working' | 'episodic' | 'semantic' | 'blackboard' | null>(null);
  const [modalRawJson, setModalRawJson] = useState(false);
  const [copiedModal, setCopiedModal] = useState(false);
  const modalRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (modalLayer) {
      setModalRawJson(false);
      setCopiedModal(false);
      if (!modalRef.current?.open) modalRef.current?.showModal();
    } else if (modalRef.current?.open) {
      modalRef.current?.close();
    }
  }, [modalLayer]);

  useEffect(() => {
    setSeed(defaultSeed);
  }, [defaultSeed]);

  useEffect(() => {
    setAgent(defaultAgent);
  }, [defaultAgent]);

  useEffect(() => {
    setTick(defaultTick);
  }, [defaultTick]);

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

        <div className="concept-field concept-field-range">
          <span>
            Tick <strong className="mono">{String(tick).padStart(2, '0')}</strong>
          </span>
          <div className="concept-range-row">
            <button
              type="button"
              className="concept-step-btn mono"
              aria-label="Previous tick"
              disabled={tick <= 0}
              onClick={() => setTick((t) => Math.max(0, t - 1))}
            >
              -1
            </button>
            <input
              type="range"
              aria-label="Simulation tick"
              min={0}
              max={25}
              value={tick}
              onChange={(e) => setTick(Number(e.target.value))}
            />
            <button
              type="button"
              className="concept-step-btn mono"
              aria-label="Next tick"
              disabled={tick >= 25}
              onClick={() => setTick((t) => Math.min(25, t + 1))}
            >
              +1
            </button>
          </div>
        </div>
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
            const previewEntries = entries.slice(0, 4);
            const hiddenCount = Math.max(0, entries.length - previewEntries.length);
            const layerMeta = MEMORY_LAYERS.find((m) => m.id === key);
            return (
              <section key={key} className="concept-memory-quad" data-layer={key}>
                <header className="concept-memory-quad-head">
                  <span className="concept-quad-icon" aria-hidden="true">
                    <Icon size={15} />
                  </span>
                  <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                    <h4>{title}</h4>
                    <small>{subtitle}</small>
                  </div>
                  <span className="concept-pill mono">{entries.length} keys</span>
                  <button
                    type="button"
                    className="concept-inspect-btn"
                    onClick={() => setModalLayer(key)}
                    aria-label={`Inspect full ${title}`}
                  >
                    <Maximize2 size={12} aria-hidden="true" /> Inspect
                  </button>
                </header>
                {layerMeta && (
                  <div className="concept-memory-badges">
                    <span className="concept-badge" data-tone="active">{layerMeta.persistence}</span>
                    <span className="concept-pill">{layerMeta.scope}</span>
                  </div>
                )}
                <div className="concept-memory-quad-body">
                  <dl className="concept-kv-list">
                    {previewEntries.length === 0 ? (
                      <div className="concept-kv-empty muted">No entries recorded at tick {snapshot.tick}.</div>
                    ) : (
                      previewEntries.map(([k, v]) => {
                        const { preview, truncated } = summarizeMemoryValue(v);
                        return (
                          <div
                            key={k}
                            className={`concept-kv-row compact ${truncated ? 'is-clickable' : ''}`}
                            onClick={truncated ? () => setModalLayer(key) : undefined}
                            title={truncated ? 'Click to inspect full value' : preview}
                          >
                            <dt className="mono">{k}</dt>
                            <dd className="mono">{preview}</dd>
                          </div>
                        );
                      })
                    )}
                  </dl>
                </div>
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    className="concept-memory-more"
                    onClick={() => setModalLayer(key)}
                  >
                    + {hiddenCount} more {hiddenCount === 1 ? 'field' : 'fields'} · Open full inspector
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Full Memory Chamber Inspection Modal */}
      <dialog
        ref={modalRef}
        className="glass concept-memory-modal"
        aria-labelledby="memory-modal-title"
        onClose={() => setModalLayer(null)}
        onClick={(e) => {
          if (e.target === modalRef.current) setModalLayer(null);
        }}
      >
        {modalLayer && snapshot && (() => {
          const quad = quadrants.find((q) => q.key === modalLayer)!;
          const layerMeta = MEMORY_LAYERS.find((m) => m.id === modalLayer);
          const rawObj = snapshot[modalLayer] ?? {};
          const entries = Object.entries(rawObj);
          const rawJsonStr = JSON.stringify(rawObj, null, 2);
          return (
            <div className="concept-modal-inner">
              <header className="concept-modal-head">
                <div>
                  <span className="concept-lab-kicker mono">
                    {snapshot.agent} · SEED {snapshot.seed} · TICK {String(snapshot.tick).padStart(2, '0')}
                  </span>
                  <h3 id="memory-modal-title">{quad.title} — Full Inspection</h3>
                </div>
                <div className="concept-modal-actions">
                  <div className="concept-segmented" role="group" aria-label="Memory view mode">
                    <button
                      type="button"
                      aria-selected={!modalRawJson}
                      onClick={() => setModalRawJson(false)}
                    >
                      Formatted ({entries.length})
                    </button>
                    <button
                      type="button"
                      aria-selected={modalRawJson}
                      onClick={() => setModalRawJson(true)}
                    >
                      Raw JSON
                    </button>
                  </div>
                  <button
                    type="button"
                    className="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(rawJsonStr);
                        setCopiedModal(true);
                        window.setTimeout(() => setCopiedModal(false), 1800);
                      } catch { /* ignore clipboard errors */ }
                    }}
                  >
                    {copiedModal ? <Check size={13} aria-hidden="true" /> : <Clipboard size={13} aria-hidden="true" />}
                    {copiedModal ? 'Copied' : 'Copy JSON'}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Close memory inspector"
                    onClick={() => setModalLayer(null)}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
              </header>

              {layerMeta && (
                <div className="concept-memory-badges">
                  <span className="concept-badge" data-tone="active">{layerMeta.persistence}</span>
                  <span className="concept-pill">{layerMeta.scope}</span>
                  <span className="concept-pill mono">{layerMeta.backingStructure}</span>
                </div>
              )}

              <div className="concept-modal-body">
                {modalRawJson ? (
                  <pre className="concept-json mono">{rawJsonStr}</pre>
                ) : entries.length === 0 ? (
                  <div className="concept-kv-empty muted">No entries recorded at tick {snapshot.tick}.</div>
                ) : (
                  <dl className="concept-kv-list">
                    {entries.map(([k, v]) => {
                      const formatted = formatMemoryValue(v);
                      return (
                        <div key={k} className="concept-kv-row">
                          <dt className="mono">{k}</dt>
                          <dd className="mono">{formatted}</dd>
                        </div>
                      );
                    })}
                  </dl>
                )}
              </div>
            </div>
          );
        })()}
      </dialog>
    </div>
  );
}
