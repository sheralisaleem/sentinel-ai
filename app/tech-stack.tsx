'use client';

import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Code2,
  Cpu,
  Database,
  FileCode2,
  Globe2,
  GraduationCap,
  Layers,
  Map as MapIcon,
  Network,
  Plug,
  Radio,
  Server,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { agentLink, msgColors, type Performative, type Role } from './model';
import { RoleIcon } from './ui';
import './tech-stack.css';

interface PipelineStage {
  id: string;
  step: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  icon: LucideIcon;
  summary: string;
  files: string[];
  responsibilities: string[];
  contracts: string[];
}

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 'geospatial',
    step: 1,
    title: 'Geospatial Data Pipeline',
    shortTitle: 'Geospatial ETL',
    subtitle: 'OSM + Microsoft Footprints',
    icon: Globe2,
    summary:
      'Transforms real Johar Town, Lahore road networks and Microsoft Global ML Building Footprints into a compact, projected simulation graph and 3D renderable geometry bundle.',
    files: [
      'scripts/import_johar_town.py',
      'scripts/import_johar_buildings.py',
      'public/maps/johar-town.json',
      'public/maps/johar-town-buildings.json',
    ],
    responsibilities: [
      'Projects 3,751 road junctions, 5,097 navigable road edges, and 2,038 categorized street polylines.',
      'Combines 540 traced OSM buildings with 14,468 detected footprints (15,008 total structures).',
      'Encodes 50 land-use parcels (UCP campus, Shaukat Khanum hospital, parks, water) and meters-per-unit scale.',
    ],
    contracts: ['DistrictMap', 'Road', 'MapBuilding', 'MapLand', 'MapLabel'],
  },
  {
    id: 'simulation',
    step: 2,
    title: 'Multi-Agent Simulation Core',
    shortTitle: 'Python ABM Core',
    subtitle: '7 Autonomous Roles + FIPA',
    icon: Cpu,
    summary:
      'Runs deterministic, seeded discrete-tick urban emergency simulations where seven specialized Python agents perceive local state, exchange FIPA-ACL messages, and execute road-graph actions.',
    files: [
      'server/world.py',
      'server/districts.py',
      'server/catalog.py',
      'server/agents/*.py',
    ],
    responsibilities: [
      'Advances fire spread along spatial spread links while tracking blocked junctions (intensity >= 0.68).',
      'Executes fixed-order agent scheduling with fire-aware weighted Dijkstra pathfinding (ROAD_COSTS / AIR_COSTS) on live open roads.',
      'Records full per-tick frames, FIPA messages with correlation_id threading, and explainable decision traces.',
    ],
    contracts: ['World', 'Frame', 'Message', 'Trace', 'DispatchCall'],
  },
  {
    id: 'api',
    step: 3,
    title: 'FastAPI Live Session & MCP Server Engine',
    shortTitle: 'FastAPI + MCP',
    subtitle: 'HTTP + JSON-RPC 2.0 MCP',
    icon: Server,
    summary:
      'Serves catalog metadata, live tick-by-tick simulation sessions, paired Full-vs-Baseline benchmarks, live Python excerpts, and a real JSON-RPC 2.0 Model Context Protocol (MCP) server protected by runtime guardrails.',
    files: [
      'server/api.py',
      'server/mcp_server.py',
      'server/course_concepts.py',
      'server/agent_directory.py',
      'scripts/serve.mjs',
    ],
    responsibilities: [
      'Manages stateful live sessions (/api/sessions, /api/sessions/{id}/tick) with custom fire origins and crew staffing.',
      'Exposes /api/mcp/manifest and /api/mcp/call (5 tools, 4 sentinel:// resources, 3 prompts) with HTTP 422 guardrail enforcement.',
      'Computes /api/course/reasoning-benchmark and validates all Pydantic v2 payloads over Uvicorn ASGI.',
    ],
    contracts: ['Catalog', 'LiveStart', 'TickUpdate', 'McpManifest', 'McpCallResponse'],
  },
  {
    id: 'client',
    step: 4,
    title: 'Next.js 16 + React 19 Client',
    shortTitle: 'Next.js Client',
    subtitle: 'App Router + Simulation Context',
    icon: Layers,
    summary:
      'Provides a fast, strictly typed React 19 command workspace that pre-fetches upcoming ticks during motion windows so playback stays smooth without blocking UI interaction.',
    files: [
      'app/simulation.tsx',
      'app/model.ts',
      'app/operations.tsx',
      'app/messages.tsx',
    ],
    responsibilities: [
      'Coordinates play/pause, stepping, timeline scrubbing, custom origin placement, and seed/staffing configuration.',
      'Exposes deterministic client-side mission indexing, outcome step tracing, and per-agent belief reconstruction.',
      'Supports instant route switching across Operations, Agent Lab, Message Flow, Evaluation, ABM Concepts, and Tech Stack.',
    ],
    contracts: ['SimulationProvider', 'MotionWindow', 'Run', 'MissionEvent', 'AgentKnowledge'],
  },
  {
    id: 'visualizer',
    step: 5,
    title: 'Three.js WebGL & Living SVG Visualizer',
    shortTitle: '3D + Live SVG',
    subtitle: '60fps Spatial & Comms Rendering',
    icon: Box,
    summary:
      'Combines hardware-accelerated Three.js 3D urban rendering with 60fps imperative Canvas/SVG pipelines for animated fire fronts, vehicle motion, and live FIPA message packet flights.',
    files: [
      'app/city-map.tsx',
      'app/fire-layer.tsx',
      'app/agent-network-stage.tsx',
      'app/agent-network-model.ts',
    ],
    responsibilities: [
      'Renders 3D Johar Town buildings, foliage, and terrain alongside dynamic fire plumes and emergency responders.',
      'Animates 60fps flying FIPA packets, comet trails, and conversation thread hops via imperative DOM refs.',
      'Respects prefers-reduced-motion and adapts cleanly across Light and Dark themes.',
    ],
    contracts: ['NetworkNode', 'NetworkEdge', 'NodeTelemetry', 'ThreadHop', 'TickBurst'],
  },
];

interface StackItem {
  name: string;
  version: string;
  note: string;
}

interface StackCategory {
  id: string;
  title: string;
  icon: LucideIcon;
  accent: string;
  items: StackItem[];
}

const STACK_CATEGORIES: StackCategory[] = [
  {
    id: 'frontend',
    title: 'Frontend & Visualization',
    icon: Box,
    accent: 'var(--role-medical)',
    items: [
      { name: 'Next.js', version: '16.5', note: 'App Router & client-first interactive workspace' },
      { name: 'React', version: '19.2', note: 'Concurrent UI state & memoized telemetry views' },
      { name: 'TypeScript', version: '5.9', note: 'Strict end-to-end simulation & UI contracts' },
      { name: 'Three.js', version: '0.187.0', note: 'WebGL 3D urban geometry, lighting & orbit view' },
      { name: 'Lucide React', version: '0.577', note: 'Crisp tactical iconography across all panels' },
      { name: 'Space Grotesk & Inter', version: '@fontsource', note: 'Self-hosted display & tabular UI typography' },
      { name: '60fps Imperative SVG/Canvas', version: 'rAF', note: 'Zero-re-render packet flights & fire animation' },
    ],
  },
  {
    id: 'backend',
    title: 'Backend & Agentic AI',
    icon: Cpu,
    accent: 'var(--role-command)',
    items: [
      { name: 'Python', version: '3.11+', note: 'Modular agent behaviors & deterministic world engine' },
      { name: 'FastAPI', version: '>=0.115', note: 'Typed REST endpoints for live sessions & replays' },
      { name: 'Uvicorn', version: '>=0.34', note: 'High-throughput ASGI server for local & demo runs' },
      { name: 'LangGraph', version: '>=1', note: 'Structured agent orchestration runtime dependency' },
      { name: 'Pydantic v2', version: 'v2', note: 'Strict Message, Payload & Trace schema serialization' },
      { name: 'Fire-Aware Weighted Dijkstra', version: 'World.path', note: 'Live obstacle- and fire-cost-aware road/air routing & containment AI' },
    ],
  },
  {
    id: 'geospatial',
    title: 'Geospatial & Map Data',
    icon: Database,
    accent: 'var(--role-scout)',
    items: [
      { name: 'OpenStreetMap Network', version: 'Johar Town', note: '2,038 streets, 3,751 junctions & 5,097 road links' },
      { name: 'Microsoft ML Footprints', version: '14,468 + 540', note: '15,008 combined residential, commercial & civic buildings' },
      { name: 'Land-Use & Landmarks', version: '50 parcels', note: 'UCP campus, Shaukat Khanum hospital, parks & arterials' },
      { name: 'Custom Python ETL', version: 'scripts/', note: 'import_johar_town.py & import_johar_buildings.py' },
    ],
  },
  {
    id: 'protocol',
    title: 'Protocol & Quality Assurance',
    icon: ShieldCheck,
    accent: 'var(--role-shelter)',
    items: [
      { name: 'Model Context Protocol (MCP)', version: '2025-03-26', note: '5 executable tools, 4 sentinel:// resources & 3 prompts over JSON-RPC 2.0' },
      { name: '4-Layer Safety Guardrails', version: '7 invariants', note: 'Input, policy, protocol & termination checks with HTTP 422 enforcement' },
      { name: 'FIPA-ACL Messaging', version: '7 acts', note: 'Typed performatives with correlation_id thread tracing' },
      { name: 'Full vs Baseline Eval', version: 'Seeded', note: 'Paired policy comparison across deterministic random seeds' },
      { name: 'Explainable Traces', version: 'Per-tick', note: '6-stage CoT, observations, rule, decision & message evidence' },
      { name: 'Python unittest + TestClient', version: '19 tests', note: 'FastAPI, MCP, guardrail & simulation regression suite in server/tests/' },
    ],
  },
];

interface AgentCardSpec {
  role: Role;
  order: number;
  code: string;
  name: string;
  paradigm: string;
  file: string;
  summary: string;
}

const AGENT_MATRIX: AgentCardSpec[] = [
  {
    role: 'scout',
    order: 1,
    code: 'UAV-01',
    name: 'Scout Drone',
    paradigm: 'Reactive airborne responder',
    file: 'server/agents/scout.py',
    summary: 'Flies across air links (320m civilian / 220m hazard scan) to verify emergency calls and report sightings to Command.',
  },
  {
    role: 'command',
    order: 2,
    code: 'CMD-01',
    name: 'Ground Commander',
    paradigm: 'Goal-based coordinator',
    file: 'server/agents/command.py',
    summary: 'Turns verified field sightings into severity-ordered rescue dispatches and hazard suppression assignments.',
  },
  {
    role: 'fire',
    order: 3,
    code: 'FIR-01',
    name: 'Fire Suppression Unit',
    paradigm: 'Resource-bounded responder',
    file: 'server/agents/fire.py',
    summary: 'Contains spreading fires on priority evacuation corridors, reopens blocked roads, and coordinates water refills.',
  },
  {
    role: 'logistics',
    order: 4,
    code: 'LOG-01',
    name: 'Logistics Unit',
    paradigm: 'Resource allocation',
    file: 'server/agents/logistics.py',
    summary: 'Shadows Suppression with finite reserve stock (18 units) and fulfills water transfer requests on open roads.',
  },
  {
    role: 'rescue',
    order: 5,
    code: 'SAR-01',
    name: 'Search & Rescue Crew',
    paradigm: 'Task-oriented explorer',
    file: 'server/agents/rescue.py',
    summary: 'Navigates open road approaches to trapped civilian groups, extracts them, and proposes pickup handoffs to Medical.',
  },
  {
    role: 'medical',
    order: 6,
    code: 'MED-01',
    name: 'Medical Unit',
    paradigm: 'Knowledge-guided executor',
    file: 'server/agents/medical.py',
    summary: 'Prioritizes extracted groups by triage severity, queries Shelter for beds, rebooks around closures, and delivers patients.',
  },
  {
    role: 'shelter',
    order: 7,
    code: 'SHL-01',
    name: 'Shelter Coordinator',
    paradigm: 'Capacity & reservations',
    file: 'server/agents/shelter.py',
    summary: 'Evaluates reachable intake capacity across 3 Johar Town relief sites, reserves beds, and confirms final admissions.',
  },
];

const FIPA_PERFORMATIVES: Performative[] = [
  'inform',
  'request',
  'query',
  'propose',
  'agree',
  'confirm',
  'refuse',
];

const HERO_METRICS = [
  { value: '7', label: 'Autonomous Roles', detail: 'Scheduled Python ABM agents' },
  { value: '15,008', label: 'Building Footprints', detail: '540 OSM + 14,468 ML detected' },
  { value: '3,751', label: 'Road Junctions', detail: '5,097 navigable Johar Town links' },
  { value: '7', label: 'FIPA Performatives', detail: 'Threaded multi-agent speech acts' },
  { value: '5 · 7', label: 'MCP Tools & Guardrails', detail: 'JSON-RPC 2.0 + 422 invariant checks' },
];

export function TechStack() {
  const [selectedStageId, setSelectedStageId] = useState<string>(PIPELINE_STAGES[0].id);
  const [selectedAgentRole, setSelectedAgentRole] = useState<Role>(AGENT_MATRIX[0].role);
  const activeStage = PIPELINE_STAGES.find((stage) => stage.id === selectedStageId) ?? PIPELINE_STAGES[0];
  const activeAgent = AGENT_MATRIX.find((a) => a.role === selectedAgentRole) ?? AGENT_MATRIX[0];
  const ActiveIcon = activeStage.icon;

  return (
    <div className="tech-page">
      {/* Hero Header */}
      <section className="tech-hero glass" aria-labelledby="tech-hero-title">
        <div className="tech-hero-top">
          <div className="tech-hero-copy">
            <span className="tech-eyebrow">
              <Layers size={14} aria-hidden="true" /> System Architecture &amp; Engineering Stack
            </span>
            <h1 id="tech-hero-title">Sentinel AI Technical Blueprint</h1>
            <p className="tech-lead">
              <strong>Python ABM + MCP Server</strong> paired with a <strong>Next.js 16.5 + Three.js</strong> spatial command client over real Johar Town map data.
            </p>
          </div>
          <div className="tech-hero-actions">
            <Link href="/" className="button primary">
              <MapIcon size={15} aria-hidden="true" /> Live Operations
            </Link>
            <Link href="/agents" className="button">
              <Code2 size={15} aria-hidden="true" /> Agent Lab
            </Link>
            <Link href="/concepts" className="button">
              <GraduationCap size={15} aria-hidden="true" /> ABM Concepts
            </Link>
            <Link href="/mcp" className="button">
              <Plug size={15} aria-hidden="true" /> MCP Server
            </Link>
            <Link href="/messages" className="button">
              <Radio size={15} aria-hidden="true" /> Message Flow
            </Link>
          </div>
        </div>

        <dl className="tech-kpi-grid" aria-label="Verified system scale metrics">
          {HERO_METRICS.map((metric) => (
            <div key={metric.label} className="tech-kpi-card">
              <dd className="mono">{metric.value}</dd>
              <dt>{metric.label}</dt>
              <span>{metric.detail}</span>
            </div>
          ))}
        </dl>
      </section>

      {/* Interactive 5-Stage System Architecture Pipeline */}
      <section className="tech-section" aria-labelledby="pipeline-heading">
        <header className="tech-section-head">
          <div>
            <h2 id="pipeline-heading">
              <Network size={18} aria-hidden="true" /> Interactive System Architecture Pipeline
            </h2>
            <p className="muted">
              Select any stage to inspect exact repository modules, runtime responsibilities, and typed data contracts.
            </p>
          </div>
          <span className="tech-stage-pill mono">
            Stage {activeStage.step} / {PIPELINE_STAGES.length}
          </span>
        </header>

        <div className="tech-pipeline" role="tablist" aria-label="Architecture pipeline stages">
          {PIPELINE_STAGES.map((stage, index) => {
            const Icon = stage.icon;
            const selected = stage.id === activeStage.id;
            return (
              <div key={stage.id} className="tech-pipeline-item">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="tech-stage-btn"
                  data-selected={selected}
                  onClick={() => setSelectedStageId(stage.id)}
                >
                  <span className="tech-stage-num mono">0{stage.step}</span>
                  <span className="tech-stage-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <strong>{stage.shortTitle}</strong>
                  <small>{stage.subtitle}</small>
                </button>
                {index < PIPELINE_STAGES.length - 1 && (
                  <ArrowRight className="tech-pipeline-arrow" size={16} aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>

        <article className="tech-stage-detail glass" role="tabpanel" aria-label={activeStage.title}>
          <div className="tech-stage-detail-head">
            <span className="tech-detail-badge" aria-hidden="true">
              <ActiveIcon size={20} />
            </span>
            <div>
              <span className="tech-detail-kicker mono">
                STAGE 0{activeStage.step} · {activeStage.subtitle}
              </span>
              <h3>{activeStage.title}</h3>
              <p>{activeStage.summary}</p>
            </div>
          </div>

          <div className="tech-stage-detail-grid">
            <div className="tech-detail-block">
              <h4>Core Responsibilities</h4>
              <ul>
                {activeStage.responsibilities.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="tech-detail-side">
              <div className="tech-detail-block">
                <h4>
                  <FileCode2 size={14} aria-hidden="true" /> Repository Files
                </h4>
                <div className="tech-chip-list">
                  {activeStage.files.map((file) => (
                    <code key={file} className="tech-file-chip mono">
                      {file}
                    </code>
                  ))}
                </div>
              </div>

              <div className="tech-detail-block">
                <h4>Typed Data Contracts</h4>
                <div className="tech-chip-list">
                  {activeStage.contracts.map((contract) => (
                    <span key={contract} className="tech-contract-chip mono">
                      {contract}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Categorized Tech Stack Grid */}
      <section className="tech-section" aria-labelledby="stack-grid-heading">
        <header className="tech-section-head">
          <div>
            <h2 id="stack-grid-heading">
              <Code2 size={18} aria-hidden="true" /> Categorized Technology Stack
            </h2>
            <p className="muted">
              Verified versions pinned directly in <code className="mono">package.json</code> and{' '}
              <code className="mono">pyproject.toml</code>.
            </p>
          </div>
          <div className="tech-fipa-strip" aria-label="FIPA-ACL speech act performatives">
            {FIPA_PERFORMATIVES.map((type) => (
              <span
                key={type}
                className="tech-fipa-dot-pill"
                style={{ '--fipa-color': msgColors[type] } as CSSProperties}
              >
                <i aria-hidden="true" />
                {type}
              </span>
            ))}
          </div>
        </header>

        <div className="tech-stack-grid">
          {STACK_CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <article
                key={category.id}
                className="tech-stack-card glass"
                style={{ '--cat-accent': category.accent } as CSSProperties}
              >
                <header className="tech-stack-card-head">
                  <span className="tech-cat-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <h3>{category.title}</h3>
                </header>
                <ul className="tech-bento-list">
                  {category.items.map((item) => (
                    <li key={item.name} className="tech-bento-chip" title={item.note}>
                      <div className="tech-stack-row">
                        <strong>{item.name}</strong>
                        <span className="tech-version-pill mono">{item.version}</span>
                      </div>
                      <p>{item.note}</p>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* Interactive 7-Agent Tick Scheduler Conveyor */}
      <section className="tech-section" aria-labelledby="agents-matrix-heading">
        <header className="tech-section-head">
          <div>
            <h2 id="agents-matrix-heading">
              <Radio size={18} aria-hidden="true" /> Deterministic 7-Agent Tick Scheduler
            </h2>
            <p className="muted">
              Click any agent in the fixed execution conveyor (<code className="mono">ACTIVE</code> in <code className="mono">server/world.py</code>) to inspect its module &amp; jump to live CoT.
            </p>
          </div>
          <Link href="/messages" className="button">
            Watch Live FIPA Network <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </header>

        <div className="tech-conveyor" role="tablist" aria-label="Agent tick execution order">
          {AGENT_MATRIX.map((agent, index) => {
            const isSelected = agent.role === activeAgent.role;
            return (
              <div key={agent.role} className="tech-conveyor-item">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className="tech-conveyor-node"
                  style={{ '--agent-accent': `var(--role-${agent.role})` } as CSSProperties}
                  onClick={() => setSelectedAgentRole(agent.role)}
                >
                  <span className="tech-order-pill mono">#{agent.order}</span>
                  <RoleIcon profile={{ id: agent.role }} size={28} />
                  <strong>{agent.name.split(' ')[0]}</strong>
                  <small className="mono">{agent.code}</small>
                </button>
                {index < AGENT_MATRIX.length - 1 && (
                  <ArrowRight className="tech-conveyor-arrow" size={14} aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>

        <article
          className="tech-agent-focus glass"
          role="tabpanel"
          aria-label={activeAgent.name}
          style={{ '--agent-accent': `var(--role-${activeAgent.role})` } as CSSProperties}
        >
          <div className="tech-agent-focus-left">
            <RoleIcon profile={{ id: activeAgent.role }} size={42} />
            <div>
              <div className="tech-agent-title-row">
                <h3>{activeAgent.name}</h3>
                <span className="tech-order-pill mono">Turn #{activeAgent.order} / 7</span>
                <span className="tech-version-pill mono">{activeAgent.code}</span>
              </div>
              <span className="tech-agent-meta">{activeAgent.paradigm}</span>
              <p className="tech-agent-summary" style={{ marginTop: 6 }}>{activeAgent.summary}</p>
            </div>
          </div>

          <div className="tech-agent-focus-right">
            <code className="tech-file-chip mono">{activeAgent.file}</code>
            <div className="tech-agent-links">
              <Link href={agentLink(activeAgent.role, 'implementation')} className="button">
                Python <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
              <Link href={agentLink(activeAgent.role, 'cot')} className="button primary">
                Live CoT <ArrowRight size={13} aria-hidden="true" />
              </Link>
              <Link href="/messages" className="button">
                Comms
              </Link>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
