'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Braces,
  Check,
  Clipboard,
  Clock,
  Code2,
  Database,
  FileJson,
  Maximize2,
  Play,
  Plug,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import './concepts.css';
import './mcp-studio.css';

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

interface McpCallEnvelope {
  ok: boolean;
  status: number;
  data?: {
    jsonrpc?: string;
    method?: string;
    target?: string;
    latency_ms?: number;
    guardrails_checked?: string[];
    result?: unknown;
  };
  error?: {
    error?: string;
    guardrail?: string;
    message?: string;
    detail?: unknown;
  };
}

async function callMcpApi(payload: {
  method: string;
  name?: string;
  arguments?: Record<string, unknown>;
  uri?: string;
}): Promise<McpCallEnvelope> {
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
    return { ok: true, status: response.status, data: body as McpCallEnvelope['data'] };
  }
  const errObj =
    body && typeof body === 'object'
      ? ('detail' in body && body.detail && typeof body.detail === 'object'
          ? (body.detail as McpCallEnvelope['error'])
          : (body as McpCallEnvelope['error']))
      : { message: `HTTP ${response.status}` };
  return { ok: false, status: response.status, error: errObj };
}

const INTEGRATION_SNIPPETS = {
  mcpJson: `{
  "mcpServers": {
    "sentinel-abm-mcp": {
      "transport": "http",
      "manifestUrl": "http://localhost:3001/api/mcp/manifest",
      "rpcEndpoint": "http://localhost:3001/api/mcp/call",
      "protocolVersion": "2025-03-26"
    }
  }
}`,
  curl: `curl -X POST http://localhost:3001/api/mcp/call \\
  -H "Content-Type: application/json" \\
  -d '{
    "method": "tools/call",
    "name": "evaluate_guardrails",
    "arguments": { "seed": 47 }
  }'`,
  python: `import httpx

resp = httpx.post(
    "http://localhost:3001/api/mcp/call",
    json={
        "method": "tools/call",
        "name": "inspect_agent_cot",
        "arguments": {"seed": 47, "agent": "fire", "tick": 8},
    },
)
print(resp.status_code, resp.json()["guardrails_checked"])`,
} as const;

const LIFECYCLE_STEPS = [
  '01 · Client Request',
  '02 · Pydantic Schema',
  '03 · 422 Guardrail Gate',
  '04 · Python ABM Engine',
  '05 · JSON-RPC 2.0 Reply',
];

export function McpStudio() {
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
  const [snippetTab, setSnippetTab] = useState<keyof typeof INTEGRATION_SNIPPETS>('mcpJson');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<'manifest' | 'response' | null>(null);
  const [lastTarget, setLastTarget] = useState<string>('Waiting for call');

  const modalRef = useRef<HTMLDialogElement>(null);
  const workbenchRef = useRef<HTMLElement>(null);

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

  useEffect(() => {
    if (modalMode) {
      if (!modalRef.current?.open) modalRef.current?.showModal();
    } else if (modalRef.current?.open) {
      modalRef.current?.close();
    }
  }, [modalMode]);

  const currentTool = manifest?.tools.find((t) => t.name === selectedTool);
  const currentResource = manifest?.resources.find((r) => r.uri === selectedResource);
  const currentPrompt = manifest?.prompts.find((p) => p.name === selectedPrompt);

  function chooseTool(tool: McpToolDef) {
    setSelectedTool(tool.name);
    setArgsText(JSON.stringify(tool.exampleArgs ?? {}, null, 2));
    setParseError(null);
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      /* ignore clipboard errors */
    }
  }

  async function dispatchRpc(payload: {
    method: string;
    name?: string;
    arguments?: Record<string, unknown>;
    uri?: string;
  }) {
    setExecuting(true);
    setParseError(null);
    try {
      const envelope = await callMcpApi(payload);
      setCallStatus(envelope.status);
      setCallLatency(envelope.data?.latency_ms ?? null);
      setGuardrailsChecked(envelope.data?.guardrails_checked ?? []);
      setResponseJson(JSON.stringify(envelope.ok ? envelope.data : envelope.error, null, 2));
      setLastTarget(payload.name ?? payload.uri ?? payload.method);
    } catch (err) {
      setCallStatus(0);
      setCallLatency(null);
      setGuardrailsChecked([]);
      setResponseJson(JSON.stringify({ error: err instanceof Error ? err.message : 'Network error' }, null, 2));
      setLastTarget('Network error');
    } finally {
      setExecuting(false);
    }
  }

  async function executeCurrent() {
    if (kind === 'tools' && currentTool) {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(argsText || '{}') as Record<string, unknown>;
      } catch {
        setParseError('Invalid JSON in arguments editor.');
        return;
      }
      await dispatchRpc({ method: 'tools/call', name: currentTool.name, arguments: parsed });
    } else if (kind === 'resources' && currentResource) {
      await dispatchRpc({ method: 'resources/read', uri: currentResource.uri });
    } else if (kind === 'prompts' && currentPrompt) {
      await dispatchRpc({ method: 'prompts/get', name: currentPrompt.name });
    }
  }

  async function runScenario(scenario: {
    kind: 'tools' | 'resources';
    target: string;
    args?: Record<string, unknown>;
    scroll?: boolean;
  }) {
    setKind(scenario.kind);
    if (scenario.scroll) {
      workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (scenario.kind === 'tools') {
      setSelectedTool(scenario.target);
      const args = scenario.args ?? {};
      setArgsText(JSON.stringify(args, null, 2));
      await dispatchRpc({ method: 'tools/call', name: scenario.target, arguments: args });
    } else {
      setSelectedResource(scenario.target);
      await dispatchRpc({ method: 'resources/read', uri: scenario.target });
    }
  }

  const requestPreview =
    kind === 'tools' && currentTool
      ? `POST /api/mcp/call · tools/call → ${currentTool.name}`
      : kind === 'resources' && currentResource
      ? `POST /api/mcp/call · resources/read → ${currentResource.uri}`
      : kind === 'prompts' && currentPrompt
      ? `POST /api/mcp/call · prompts/get → ${currentPrompt.name}`
      : 'POST /api/mcp/call';

  return (
    <div className="mcp-page">
      {/* 1. Cinematic 3D Hero Stage */}
      <section className="mcp-hero" aria-labelledby="mcp-hero-title">
        <div className="mcp-hero-copy">
          <span className="mcp-status-pill mono">
            <i aria-hidden="true" />
            ONLINE · {manifest ? `${manifest.serverInfo.name} v${manifest.serverInfo.version}` : 'sentinel-abm-mcp'} · MCP {manifest?.protocolVersion ?? '2025-03-26'}
          </span>
          <h1 id="mcp-hero-title">Model Context Protocol Studio</h1>
          <p>
            A live JSON-RPC 2.0 MCP server bridging external AI agents directly into Sentinel AI’s Python simulation engine, Weighted Dijkstra router, and 4-layer safety guardrails.
          </p>

          <dl className="mcp-hero-stats" aria-label="Live MCP server capabilities">
            <div>
              <dd className="mono">{manifest?.tools.length ?? 5}</dd>
              <dt>Live Tools</dt>
            </div>
            <div>
              <dd className="mono">{manifest?.resources.length ?? 4}</dd>
              <dt>Resources</dt>
            </div>
            <div>
              <dd className="mono">{manifest?.prompts.length ?? 3}</dd>
              <dt>Prompts</dt>
            </div>
            <div>
              <dd className="mono">422</dd>
              <dt>Guardrail Gate</dt>
            </div>
          </dl>

          <div className="mcp-hero-actions">
            <button
              type="button"
              className="button primary"
              onClick={() =>
                void runScenario({
                  kind: 'tools',
                  target: 'evaluate_guardrails',
                  args: { seed: 47 },
                  scroll: true,
                })
              }
            >
              <Play size={14} fill="currentColor" aria-hidden="true" /> Run Live Demo
            </button>
            <button
              type="button"
              className="button mcp-dark-btn"
              disabled={!manifest}
              onClick={() => setModalMode('manifest')}
            >
              <FileJson size={14} aria-hidden="true" /> Inspect Raw Manifest
            </button>
            <Link href="/concepts" className="button mcp-dark-btn">
              ABM Concepts <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Flagship Keynote Visual + Live Telemetry Overlay */}
        <div className="mcp-hero-media">
          <img
            src="/images/mcp/mcp-hero.jpg"
            alt="Model Context Protocol bridge connecting an AI reasoning core to a holographic smart-city digital twin"
            className="mcp-hero-img"
          />
          <div
            className="mcp-hero-telemetry mono"
            data-state={
              callStatus === null
                ? 'idle'
                : callStatus >= 200 && callStatus < 300
                ? 'ok'
                : 'blocked'
            }
          >
            <span className="mcp-hero-telemetry-dot" aria-hidden="true" />
            {callStatus === null
              ? 'POST /api/mcp/call · READY · HTTP 422 ON VIOLATION'
              : callStatus >= 200 && callStatus < 300
              ? `✓ HTTP 200 OK · ${lastTarget}${callLatency !== null ? ` (${callLatency.toFixed(1)} ms)` : ''}`
              : `✕ HTTP ${callStatus} BLOCKED · ${lastTarget}`}
          </div>
        </div>
      </section>

      {/* 2. 3-Pillar Architecture + Interactive Capability Map */}
      <section className="mcp-pillars-section" aria-label="MCP three-pillar capability map">
        <div className="mcp-pillars-showcase">
          <figure className="concept-artwork-card glass" style={{ margin: 0 }}>
            <div className="concept-artwork-media">
              <img
                src="/images/mcp/mcp-pillars.jpg"
                alt="Three frosted-glass MCP capability pedestals for Tools, Resources, and Prompts linked by an emerald guardrail rail"
                className="concept-artwork-img"
              />
              <span className="concept-artwork-badge mono">TOOLS · RESOURCES · PROMPTS</span>
            </div>
            <figcaption className="concept-artwork-caption">
              Sentinel’s MCP server separates executable Tools, read-only <code className="mono">sentinel://</code> Resources, and structured Prompts behind one guarded JSON-RPC 2.0 rail.
            </figcaption>
          </figure>

          <div className="mcp-cap-stack">
            <article className="mcp-cap-card" data-selected={kind === 'tools'} data-accent="tools">
              <header>
                <span className="mcp-pillar-icon"><Wrench size={16} aria-hidden="true" /></span>
                <div>
                  <strong>Tools · Execute ({manifest?.tools.length ?? 5})</strong>
                  <small>Live simulation queries &amp; invariant audits</small>
                </div>
              </header>
              <div className="mcp-cap-chips">
                {(manifest?.tools ?? []).map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    className="mcp-cap-chip mono"
                    onClick={() => {
                      setKind('tools');
                      chooseTool(t);
                      workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </article>

            <article className="mcp-cap-card" data-selected={kind === 'resources'} data-accent="resources">
              <header>
                <span className="mcp-pillar-icon"><Database size={16} aria-hidden="true" /></span>
                <div>
                  <strong>Resources · Read ({manifest?.resources.length ?? 4})</strong>
                  <small>Read-only <code className="mono">sentinel://</code> context URIs</small>
                </div>
              </header>
              <div className="mcp-cap-chips">
                {(manifest?.resources ?? []).map((r) => (
                  <button
                    key={r.uri}
                    type="button"
                    className="mcp-cap-chip mono"
                    onClick={() => {
                      setKind('resources');
                      setSelectedResource(r.uri);
                      workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    {r.uri.replace('sentinel://', '')}
                  </button>
                ))}
              </div>
            </article>

            <article className="mcp-cap-card" data-selected={kind === 'prompts'} data-accent="prompts">
              <header>
                <span className="mcp-pillar-icon"><Sparkles size={16} aria-hidden="true" /></span>
                <div>
                  <strong>Prompts · Guide ({manifest?.prompts.length ?? 3})</strong>
                  <small>Reusable LLM briefing &amp; audit templates</small>
                </div>
              </header>
              <div className="mcp-cap-chips">
                {(manifest?.prompts ?? []).map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    className="mcp-cap-chip mono"
                    onClick={() => {
                      setKind('prompts');
                      setSelectedPrompt(p.name);
                      workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </article>
          </div>
        </div>

        <ol className="mcp-lifecycle-strip" aria-label="JSON-RPC 2.0 request lifecycle">
          {LIFECYCLE_STEPS.map((step, i) => (
            <li key={step} className="mono">
              <span>{step}</span>
              {i < LIFECYCLE_STEPS.length - 1 && <ArrowRight size={12} aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </section>

      {/* 3. Dark IDE-Grade MCP Studio Workbench */}
      <section ref={workbenchRef} className="mcp-workbench glass" aria-label="Live MCP Studio Workbench">
        <header className="mcp-workbench-head">
          <div>
            <span className="concept-lab-kicker mono">LIVE JSON-RPC 2.0 CONSOLE · /api/mcp/call</span>
            <h2>Interactive MCP Studio Workbench</h2>
          </div>
          <div className="concept-segmented" role="tablist" aria-label="Workbench capability filter">
            <button type="button" role="tab" aria-selected={kind === 'tools'} onClick={() => setKind('tools')}>
              Tools ({manifest?.tools.length ?? 5})
            </button>
            <button type="button" role="tab" aria-selected={kind === 'resources'} onClick={() => setKind('resources')}>
              Resources ({manifest?.resources.length ?? 4})
            </button>
            <button type="button" role="tab" aria-selected={kind === 'prompts'} onClick={() => setKind('prompts')}>
              Prompts ({manifest?.prompts.length ?? 3})
            </button>
          </div>
        </header>

        {/* 6 One-Click Live Demo Scenarios */}
        <div className="mcp-scenario-bar" role="group" aria-label="One-click live MCP scenarios">
          <span className="muted mono" style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Plug size={12} aria-hidden="true" /> ONE-CLICK SCENARIOS:
          </span>
          <button
            type="button"
            className="concept-preset-chip"
            disabled={executing}
            onClick={() => void runScenario({ kind: 'tools', target: 'inspect_agent_cot', args: { seed: 47, agent: 'fire', tick: 8 } })}
          >
            Trace Fire CoT
          </button>
          <button
            type="button"
            className="concept-preset-chip"
            disabled={executing}
            onClick={() => void runScenario({ kind: 'tools', target: 'evaluate_guardrails', args: { seed: 47 } })}
          >
            Audit 7 Guardrails
          </button>
          <button
            type="button"
            className="concept-preset-chip"
            disabled={executing}
            onClick={() =>
              void runScenario({
                kind: 'tools',
                target: 'query_shortest_route',
                args: { start: '0,0', target: '8,8', airborne: false },
              })
            }
          >
            Dijkstra Route
          </button>
          <button
            type="button"
            className="concept-preset-chip"
            disabled={executing}
            onClick={() => void runScenario({ kind: 'tools', target: 'check_shelter_capacity', args: { seed: 47, tick: 10 } })}
          >
            Check Shelters
          </button>
          <button
            type="button"
            className="concept-preset-chip"
            disabled={executing}
            onClick={() => void runScenario({ kind: 'resources', target: 'sentinel://district/johar-town/summary' })}
          >
            District URI
          </button>
          <button
            type="button"
            className="button concept-danger-btn"
            style={{ minHeight: '28px', padding: '0 10px', fontSize: '11.5px' }}
            disabled={executing}
            onClick={() =>
              void runScenario({
                kind: 'tools',
                target: 'inspect_agent_cot',
                args: { seed: 47, agent: 'Rogue-Agent', tick: 999 },
              })
            }
          >
            <ShieldAlert size={13} aria-hidden="true" /> Red-Team 422 Probe
          </button>
        </div>

        {manifestError && (
          <div className="concept-error" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{manifestError}</span>
          </div>
        )}

        {manifest && (
          <div className="mcp-ide-grid">
            {/* Left Explorer Pane */}
            <aside className="mcp-explorer" aria-label="MCP capability explorer">
              {kind === 'tools' &&
                manifest.tools.map((tool) => (
                  <button
                    key={tool.name}
                    type="button"
                    className="mcp-explorer-item"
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
                    className="mcp-explorer-item"
                    data-selected={res.uri === selectedResource}
                    onClick={() => setSelectedResource(res.uri)}
                  >
                    <strong className="mono">{res.uri}</strong>
                    <span>{res.name}</span>
                  </button>
                ))}

              {kind === 'prompts' &&
                manifest.prompts.map((prompt) => (
                  <button
                    key={prompt.name}
                    type="button"
                    className="mcp-explorer-item"
                    data-selected={prompt.name === selectedPrompt}
                    onClick={() => setSelectedPrompt(prompt.name)}
                  >
                    <strong className="mono">{prompt.name}</strong>
                    <span>{prompt.description}</span>
                  </button>
                ))}
            </aside>

            {/* Right Split Request + Telemetry Console */}
            <div className="mcp-console-pane">
              <div className="mcp-request-card">
                <div className="mcp-request-head">
                  <span className="mono mcp-endpoint-pill">{requestPreview}</span>
                  <button
                    type="button"
                    className="button primary"
                    disabled={executing}
                    onClick={() => void executeCurrent()}
                  >
                    <Play size={13} fill="currentColor" aria-hidden="true" />
                    {executing ? 'Executing…' : 'Execute MCP Call'}
                  </button>
                </div>

                {kind === 'tools' && currentTool && (
                  <>
                    <p className="mcp-item-desc">{currentTool.description}</p>
                    <details className="concept-schema-details">
                      <summary className="mono">
                        <Braces size={12} aria-hidden="true" style={{ display: 'inline', marginRight: 5 }} />
                        Inspect JSON inputSchema
                      </summary>
                      <pre className="concept-json mono">
                        {JSON.stringify(currentTool.inputSchema, null, 2)}
                      </pre>
                    </details>
                    <label className="concept-field">
                      <span>JSON Arguments</span>
                      <textarea
                        className="mcp-args-editor mono"
                        rows={4}
                        value={argsText}
                        onChange={(e) => setArgsText(e.target.value)}
                      />
                    </label>
                    {parseError && (
                      <div className="concept-error" role="alert">
                        <AlertTriangle size={14} aria-hidden="true" /> {parseError}
                      </div>
                    )}
                  </>
                )}

                {kind === 'resources' && currentResource && (
                  <p className="mcp-item-desc">
                    <span className="concept-pill mono" style={{ marginRight: 8 }}>{currentResource.mimeType}</span>
                    {currentResource.description}
                  </p>
                )}

                {kind === 'prompts' && currentPrompt && (
                  <>
                    <p className="mcp-item-desc">{currentPrompt.description}</p>
                    <pre className="concept-json mono">{currentPrompt.template}</pre>
                  </>
                )}
              </div>

              {/* Dark Telemetry Response Terminal */}
              <div className="mcp-terminal">
                <header className="mcp-terminal-head">
                  <div className="mcp-terminal-meta">
                    <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Terminal size={13} aria-hidden="true" /> Response Telemetry
                    </span>
                    {callStatus !== null && (
                      <span
                        className="concept-status-tag mono"
                        data-status={callStatus >= 200 && callStatus < 300 ? 'pass' : 'fail'}
                      >
                        HTTP {callStatus} {callStatus >= 200 && callStatus < 300 ? 'OK' : 'GUARDRAIL BLOCKED'}
                      </span>
                    )}
                    {callLatency !== null && (
                      <span className="concept-pill mono">
                        <Clock size={11} aria-hidden="true" /> {callLatency.toFixed(1)} ms
                      </span>
                    )}
                  </div>
                  {responseJson && (
                    <div className="mcp-terminal-actions">
                      <button
                        type="button"
                        className="mcp-term-btn"
                        onClick={() => void copyText('response', responseJson)}
                      >
                        {copiedId === 'response' ? <Check size={12} aria-hidden="true" /> : <Clipboard size={12} aria-hidden="true" />}
                        {copiedId === 'response' ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        className="mcp-term-btn"
                        onClick={() => setModalMode('response')}
                      >
                        <Maximize2 size={12} aria-hidden="true" /> Expand
                      </button>
                    </div>
                  )}
                </header>

                {guardrailsChecked.length > 0 && (
                  <div className="mcp-guardrail-bar">
                    <span className="mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>VERIFIED:</span>
                    {guardrailsChecked.map((g) => (
                      <span key={g} className="mcp-guardrail-chip mono">
                        <ShieldCheck size={11} aria-hidden="true" /> {g}
                      </span>
                    ))}
                  </div>
                )}

                <pre className="mcp-terminal-body mono">
                  {responseJson || '// Select a tool, resource, or one-click scenario above and press Execute MCP Call.'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4. External Client Integration Snippets */}
      <section className="mcp-integrate glass" aria-label="Connect external MCP clients">
        <header className="mcp-workbench-head">
          <div>
            <span className="concept-lab-kicker mono">EXTERNAL AGENT INTEGRATION</span>
            <h2>Connect Any MCP Client</h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div className="concept-segmented" role="tablist" aria-label="Client snippet language">
              <button type="button" role="tab" aria-selected={snippetTab === 'mcpJson'} onClick={() => setSnippetTab('mcpJson')}>
                mcp.json
              </button>
              <button type="button" role="tab" aria-selected={snippetTab === 'curl'} onClick={() => setSnippetTab('curl')}>
                cURL
              </button>
              <button type="button" role="tab" aria-selected={snippetTab === 'python'} onClick={() => setSnippetTab('python')}>
                Python
              </button>
            </div>
            <button
              type="button"
              className="button"
              onClick={() => void copyText('snippet', INTEGRATION_SNIPPETS[snippetTab])}
            >
              {copiedId === 'snippet' ? <Check size={13} aria-hidden="true" /> : <Code2 size={13} aria-hidden="true" />}
              {copiedId === 'snippet' ? 'Copied' : 'Copy snippet'}
            </button>
          </div>
        </header>
        <pre className="mcp-snippet-code mono">{INTEGRATION_SNIPPETS[snippetTab]}</pre>
      </section>

      {/* Full Manifest / Response Inspection Popup Modal */}
      <dialog
        ref={modalRef}
        className="glass concept-memory-modal"
        aria-labelledby="mcp-modal-title"
        onClose={() => setModalMode(null)}
        onClick={(e) => {
          if (e.target === modalRef.current) setModalMode(null);
        }}
      >
        {modalMode && (
          <div className="concept-modal-inner">
            <header className="concept-modal-head">
              <div>
                <span className="concept-lab-kicker mono">
                  {modalMode === 'manifest' ? 'GET /api/mcp/manifest' : 'POST /api/mcp/call · FULL PAYLOAD'}
                </span>
                <h3 id="mcp-modal-title">
                  {modalMode === 'manifest' ? 'Sentinel MCP Server Manifest' : 'Full JSON-RPC 2.0 Response'}
                </h3>
              </div>
              <div className="concept-modal-actions">
                <button
                  type="button"
                  className="button"
                  onClick={() =>
                    void copyText(
                      'modal',
                      modalMode === 'manifest' ? JSON.stringify(manifest, null, 2) : responseJson,
                    )
                  }
                >
                  {copiedId === 'modal' ? <Check size={13} aria-hidden="true" /> : <Clipboard size={13} aria-hidden="true" />}
                  {copiedId === 'modal' ? 'Copied' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close modal"
                  onClick={() => setModalMode(null)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </header>
            <div className="concept-modal-body">
              <pre className="concept-json mono">
                {modalMode === 'manifest' ? JSON.stringify(manifest, null, 2) : responseJson}
              </pre>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
