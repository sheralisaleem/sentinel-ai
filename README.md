<div align="center">

# Sentinel AI

### Multi-Agent Urban Emergency Response Simulator · Johar Town, Lahore

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![LangGraph](https://img.shields.io/badge/LangGraph-1.x-10B981?style=for-the-badge)](https://langchain-ai.github.io/langgraph/)
[![MCP](https://img.shields.io/badge/MCP-2025--03--26-6366F1?style=for-the-badge)](https://modelcontextprotocol.io/)
[![FIPA-ACL](https://img.shields.io/badge/Protocol-FIPA--ACL%20(7%20Acts)-F59E0B?style=for-the-badge)](#fipa-acl-evacuation-choreography)
[![Tests](https://img.shields.io/badge/Unit%20Tests-19%2F19%20Passing-16A34A?style=for-the-badge)](#development--verification)

<br />

**A deterministic, explainable Agent-Based Modelling (ABM) platform built on real OpenStreetMap & Microsoft ML Building Footprint data for Johar Town, Lahore — featuring 7 autonomous Python responder roles, Fire-Aware Weighted Dijkstra routing, FIPA-ACL message choreography, 4-layer safety guardrails, live per-agent Chain of Thought, and a real JSON-RPC 2.0 Model Context Protocol (MCP) server.**

<br />

[Product Tour](#-product-tour) · [Views Gallery](#-interface-gallery) · [7 ABM Concepts](#-7-abm-course-concepts-implemented) · [Agent Roster](#-autonomous-7-agent-roster) · [MCP Server](#-model-context-protocol-mcp-server) · [Benchmarks](#-paired-evaluation-benchmarks) · [Architecture](#-system-architecture) · [API Reference](#-rest--mcp-api-reference) · [Quick Start](#-quick-start)

</div>

---

## 🎬 Product Tour

> Interactive walkthrough across **Command Center (3D)** → **Living Message Flow** → **Agent Lab Live CoT** → **ABM Concepts** → **4-Layer Guardrails** → **Cognitive Memory** → **MCP Server Studio** → **Paired Evaluation** → **Tech Stack**.

<div align="center">
  <img src="docs/demo.gif" alt="Sentinel AI full product tour screen recording" width="100%" />
</div>

---

## 🖼️ Interface Gallery

<table>
  <tr>
    <td width="50%">
      <img src="docs/operations.png" alt="Command Center 3D Operations" width="100%" />
      <p align="center"><strong>Command Center (<code>/</code>)</strong> — Live 2D/3D Johar Town simulation, dynamic fire fronts, weighted Dijkstra routes, emergency call queue, and 3-tab Mission Director.</p>
    </td>
    <td width="50%">
      <img src="docs/messages.png" alt="Living Multi-Agent Message Flow" width="100%" />
      <p align="center"><strong>Message Flow (<code>/messages</code>)</strong> — Real-time animated FIPA-ACL multi-agent network with flying speech-act packets, thread correlation tracing, and sequence view.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/agent-lab-cot.png" alt="Agent Lab Live Chain of Thought" width="100%" />
      <p align="center"><strong>Agent Lab CoT (<code>/agents?section=cot</code>)</strong> — Per-agent live 6-stage Chain of Thought inspector, perception/policy fork visual, example packets, and executable Python source.</p>
    </td>
    <td width="50%">
      <img src="docs/concepts.png" alt="ABM Concepts Interactive Architecture" width="100%" />
      <p align="center"><strong>ABM Concepts (<code>/concepts</code>)</strong> — 6-tab visual course suite covering Agent Types, Reasoning Methods, Chain of Thought, FIPA-ACL, Guardrails, and Memory.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/mcp-studio.png" alt="Standalone MCP Server Studio" width="100%" />
      <p align="center"><strong>MCP Server Studio (<code>/mcp</code>)</strong> — Flagship JSON-RPC 2.0 MCP workbench with 5 live tools, 4 <code>sentinel://</code> resources, 3 prompts, HTTP 422 red-team probes, and client snippets.</p>
    </td>
    <td width="50%">
      <img src="docs/evaluation.png" alt="Paired Multi-Seed Evaluation" width="100%" />
      <p align="center"><strong>Evaluation (<code>/evaluation</code>)</strong> — Matched multi-seed benchmarks comparing the 7-role coordinated roster against the 3-role baseline with side-by-side paired replay and CSV export.</p>
    </td>
  </tr>
</table>

---

## 🎓 7 ABM Course Concepts Implemented

Every core Agent-Based Modelling concept is genuinely backed by real Python simulation data, API endpoints, and interactive inspection labs:

| # | Course Concept | Where to Explore | Live Implementation & Interactive Proof |
| :---: | :--- | :--- | :--- |
| **1** | **Types of Agents** | `/concepts?tab=types` · `/agents` | 6-tier Russell & Norvig progression (*Simple Reflex → Model-Based → Goal-Based → Utility-Based → Hierarchical Coordinator → Adaptive*) mapped onto all 7 Python roles with an interactive internal module schematic. |
| **2** | **Reasoning Methods Comparison** | `/concepts?tab=reasoning` · `/evaluation` | Quantitative scorecard comparing 6 paradigms (*Reactive, Symbolic BDI, Utility Scoring, Weighted Dijkstra, LLM CoT, Hybrid Multi-Agent*) on latency, determinism, planning, and explainability + live `GET /api/course/reasoning-benchmark`. |
| **3** | **Chain of Thought (CoT)** | `/agents?section=cot` · `/concepts?tab=cot` · `/` | Per-agent live 6-stage CoT trace (`Perceive → Memory → Guardrail → Reasoning → Action → FIPA`) via `inspect_agent_cot` inside **Agent Lab**, plus a 4-step CoT strip in Operations with live deep-links. |
| **4** | **Agent Communication & Message Types** | `/messages` · `/concepts?tab=communication` | All 7 FIPA-ACL performatives (`inform`, `request`, `query`, `propose`, `agree`, `confirm`, `refuse`), `correlation_id` threading, interactive UML swimlane sequence diagram, and live 60fps packet network visualizer. |
| **5** | **Guardrails** | `/concepts?tab=guardrails` · `/mcp` | 4-layer safety architecture (`Input Schema`, `Physical Policy`, `FIPA Protocol`, `Termination Bound`), live 7-invariant auditor (`evaluate_guardrails`), and 3-scenario Red-Team Sandbox triggering real HTTP `422` rejections. |
| **6** | **Model Context Protocol (MCP)** | `/mcp` | Dedicated flagship **MCP Server Studio** backed by `server/mcp_server.py` (`protocolVersion: "2025-03-26"`), exposing 5 executable tools, 4 read-only `sentinel://` resources, and 3 prompt templates over JSON-RPC 2.0. |
| **7** | **Memory Architecture** | `/concepts?tab=memory` | 4-tier cognitive memory model (`Working`, `Episodic`, `Semantic`, `Shared Blackboard`) backed by `inspect_agent_memory`, with height-limited live quadrants and full-screen JSON inspection popups. |

### Per-Agent 6-Stage Chain of Thought & Safety Gate

```mermaid
flowchart LR
    S1["01 · Perceive<br/>Sensors, fire sites, inbox"]
    S2["02 · Memory<br/>Working · Episodic<br/>Semantic · Blackboard"]
    S3{"03 · Guardrails<br/>4 Safety Gates"}
    S4["04 · Reasoning<br/>Weighted Dijkstra<br/>+ Utility U(target)"]
    S5["05 · Action<br/>Move, suppress,<br/>extract, admit"]
    S6["06 · FIPA-ACL<br/>Typed speech act<br/>+ correlation_id"]
    BLK["Blocked / Clamped<br/>HTTP 422 or Safe Reroute"]

    S1 --> S2 --> S3
    S3 -->|"Invariants Pass"| S4 --> S5 --> S6
    S3 -.->|"Violation Detected"| BLK

    classDef stage fill:#0f172a,stroke:#38bdf8,stroke-width:1.5px,color:#f8fafc
    classDef gate fill:#064e3b,stroke:#10b981,stroke-width:2px,color:#ecfdf5
    classDef core fill:#1e3a8a,stroke:#60a5fa,stroke-width:2px,color:#eff6ff
    classDef block fill:#7f1d1d,stroke:#ef4444,stroke-width:1.5px,color:#fef2f2

    class S1,S2,S5,S6 stage
    class S3 gate
    class S4 core
    class BLK block
```

---

## 🤖 Autonomous 7-Agent Roster

The LangGraph tick scheduler advances fire spread, then executes **7 specialized Python roles** (`7–11` live units when scaling Rescue and Medical crews from `1–3`) in deterministic order:

| Turn | Role | Code | ABM Archetype | Module | Core Responsibility |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **01** | **Scout Drone** | `UAV-01` | Hybrid Reflex / Recon | `server/agents/scout.py` | Flies across air links (`320m` civilian / `220m` hazard scan) to verify emergency calls and report sightings to Command. |
| **02** | **Ground Commander** | `CMD-01` | Hierarchical Coordinator | `server/agents/command.py` | Fuses verified reports into triage-ordered rescue dispatches and corridor fire suppression assignments. |
| **03** | **Fire Suppression** | `FIR-01` | Utility-Based Responder | `server/agents/fire.py` | Scores candidate hazards by Dijkstra cost, priority roads, `SPREAD_LINKS`, and civilian proximity; reopens blocked corridors (`water 0..3`). |
| **04** | **Logistics Unit** | `LOG-01` | Model-Based Reflex | `server/agents/logistics.py` | Shadows Fire Suppression with finite reserve stock (`18` units) and fulfills water refill rendezvous on open roads. |
| **05** | **Search & Rescue** | `SAR-01` | Goal-Based Explorer | `server/agents/rescue.py` | Navigates Fire-Aware Weighted Dijkstra routes to trapped civilian groups, extracts them, and proposes pickup handoffs. |
| **06** | **Medical Unit** | `MED-01` | Goal / Utility Executor | `server/agents/medical.py` | Claims extracted groups by triage severity, queries Shelter for reachable beds, rebooks around closures, and delivers patients. |
| **07** | **Shelter Coordinator** | `SHL-01` | Model-Based Allocator | `server/agents/shelter.py` | Enforces `occupancy + reserved ≤ capacity` across 3 Johar Town relief intakes (`10 / 10 / 8` beds) and confirms final admissions. |

### FIPA-ACL Multi-Agent Choreography (All 7 Roles)

```mermaid
sequenceDiagram
    autonumber
    box rgba(37, 99, 235, 0.12) Recon & Command
        participant Scout as UAV-01 Scout
        participant Command as CMD-01 Command
    end
    box rgba(245, 158, 11, 0.12) Hazard Containment
        participant Fire as FIR-01 Fire
        participant Logistics as LOG-01 Logistics
    end
    box rgba(16, 185, 129, 0.12) Evacuation & Relief
        participant Rescue as SAR-01 Rescue
        participant Medical as MED-01 Medical
        participant Shelter as SHL-01 Shelter
    end

    Scout->>Command: INFORM · fire_sighting & civilian_sighting

    par Corridor Fire Containment & Refill Loop
        Command->>Fire: REQUEST · suppress_fire (priority corridor)
        Fire->>Logistics: REQUEST · refill_water (when tank <= 1)
        Logistics->>Fire: AGREE · refill_accepted (open-road rendezvous)
        Logistics->>Fire: CONFIRM · water_delivered (+water)
        Fire->>Command: INFORM · road_reopened (junction cleared)
    and Civilian Extraction & Shelter Admission
        Command->>Rescue: REQUEST · extract_group (highest severity)
        Rescue->>Medical: PROPOSE · pickup_offer (group extracted)
        Medical->>Rescue: AGREE · pickup_accepted
        Medical->>Shelter: QUERY · capacity_check (reachable beds)
        alt Reachable shelter has open capacity
            Shelter->>Medical: INFORM · capacity_reserved (destination)
            Shelter->>Medical: CONFIRM · admission_confirmed (evacuated)
        else Corridor blocked or site full
            Shelter->>Medical: REFUSE · capacity_denied (rebook route)
        end
    end
```

---

## 🔌 Model Context Protocol (MCP) Server

Sentinel AI ships a real JSON-RPC 2.0 MCP server (`server/mcp_server.py`, `protocolVersion: "2025-03-26"`) guarded by runtime input & domain validation (returning structured HTTP `422` errors on violations):

- **5 Executable Tools (`tools/call`)**:
  - `inspect_agent_cot(seed, agent, tick)` — Live 6-stage Chain of Thought trace
  - `evaluate_guardrails(seed, tick?)` — Audits all 7 runtime invariants (`water_bounds`, `shelter_capacity`, `road_closure_safety`, `fipa_allowlist`, `unique_group_claims`, `termination_bound`, `schema_validation`)
  - `inspect_agent_memory(seed, agent, tick)` — Live 4-layer cognitive memory snapshot
  - `query_shortest_route(start, target, airborne?)` — Real `World.path()` / `route_cost()` Dijkstra query
  - `check_shelter_capacity(seed, tick)` — Live occupancy, reservations & utilization across all 3 relief sites
- **4 Read-Only Resources (`resources/read`)**: `sentinel://district/johar-town/summary`, `sentinel://agents/directory`, `sentinel://protocol/fipa-acl`, `sentinel://guardrails/manifest`
- **3 Structured Prompts (`prompts/get`)**: `incident_briefing`, `guardrail_audit_report`, `reasoning_comparison_prompt`

```mermaid
flowchart LR
    subgraph CLIENTS["MCP Clients"]
        EXT["External AI Agents<br/>Claude · Cursor · Antigravity"]
        STUDIO["MCP Server Studio UI<br/>/mcp Workbench"]
    end

    subgraph WIRE["Guarded JSON-RPC 2.0 Transport"]
        MANIFEST["GET /api/mcp/manifest<br/>Protocol 2025-03-26"]
        RPC["POST /api/mcp/call<br/>Schema & Bounds Validator"]
        REJECT["HTTP 422 Rejected<br/>Structured Guardrail Error"]
    end

    subgraph SERVER["server/mcp_server.py"]
        TOOLS["5 Executable Tools<br/>CoT · Guardrails · Memory<br/>Dijkstra Route · Shelters"]
        RES["4 Read-Only Resources<br/>sentinel://district · agents<br/>protocol · guardrails"]
        PROMPTS["3 Prompt Templates<br/>Briefing · Audit · Benchmark"]
    end

    WORLD["Python World Engine<br/>Seeded Runs + Weighted Dijkstra"]

    EXT --> MANIFEST
    EXT --> RPC
    STUDIO --> MANIFEST
    STUDIO --> RPC
    RPC -.->|"Invalid agent, tick, URI"| REJECT
    RPC -->|"Validated"| TOOLS
    RPC -->|"Validated"| RES
    RPC -->|"Validated"| PROMPTS
    TOOLS --> WORLD
    RES --> WORLD

    classDef client fill:#1e293b,stroke:#38bdf8,stroke-width:1.5px,color:#f8fafc
    classDef wire fill:#064e3b,stroke:#10b981,stroke-width:2px,color:#ecfdf5
    classDef err fill:#7f1d1d,stroke:#ef4444,stroke-width:1.5px,color:#fef2f2
    classDef cap fill:#1e3a8a,stroke:#60a5fa,stroke-width:1.5px,color:#eff6ff
    classDef world fill:#312e81,stroke:#a78bfa,stroke-width:1.5px,color:#f5f3ff

    class EXT,STUDIO client
    class MANIFEST,RPC wire
    class REJECT err
    class TOOLS,RES,PROMPTS cap
    class WORLD world
```

<details>
<summary><strong>Example: Call the live MCP server via cURL or connect via <code>mcp.json</code></strong></summary>

```bash
curl -X POST http://localhost:3000/api/mcp/call \
  -H "Content-Type: application/json" \
  -d '{
    "method": "tools/call",
    "name": "evaluate_guardrails",
    "arguments": { "seed": 47 }
  }'
```

```json
{
  "mcpServers": {
    "sentinel-abm-mcp": {
      "transport": "http",
      "manifestUrl": "http://localhost:3000/api/mcp/manifest",
      "rpcEndpoint": "http://localhost:3000/api/mcp/call",
      "protocolVersion": "2025-03-26"
    }
  }
}
```

</details>

---

## 📊 Paired Evaluation Benchmarks

Paired multi-seed runs (`seeds 47–51`, identical Johar Town ignitions and `24` civilians) comparing the **7-Role Coordinated Full Roster** against the **3-Role Baseline**:

| Metric | Full 7-Role Roster | 3-Role Baseline | Observed Gain |
| :--- | :---: | :---: | :---: |
| **Civilians Evacuated** | **24 / 24** (100%) | 21 / 24 (87.5%) | **+3 civilians saved** |
| **Hazard Exposure (cell-ticks)** | **-95.8% reduction** | Uncontained spread | **Corridor containment** |
| **Blocked Roads Reopened** | **Active clearing** | 0 reopened | **Restores cut-off routes** |
| **Guardrail Invariants Passed** | **7 / 7 PASS** | — | **Zero invariant violations** |

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph FE["Frontend Workspace · Next.js 16.5 + React 19 + TypeScript 5.9"]
        OPS["Command Center (/)<br/>2D/3D Map · Mission Director"]
        LABS["Agent Lab & ABM Concepts<br/>Live CoT · Guardrails · Memory"]
        FLOW["Message Flow (/messages)<br/>60fps FIPA Packet Network"]
        MCPUI["MCP Studio (/mcp) & Eval<br/>Workbench · Paired Benchmarks"]
        THREE["Three.js WebGL 3D Engine<br/>Smoothed Vehicles · Fire Plumes"]
    end

    subgraph API["API & Safety Layer · FastAPI + Uvicorn ASGI"]
        REST["REST Session & Eval API<br/>/api/sessions · /api/run · /api/evaluate"]
        MCPSRV["JSON-RPC 2.0 MCP Server<br/>/api/mcp/manifest · /api/mcp/call"]
        GUARD["4-Layer Guardrail Auditor<br/>Pydantic v2 · 7 Invariants · HTTP 422"]
    end

    subgraph CORE["Multi-Agent Simulation Core · Python 3.11+"]
        LG["LangGraph Tick Scheduler<br/>Scout → Command → Fire → Logistics<br/>→ Rescue → Medical → Shelter"]
        WORLD["Seeded World & 4-Tier Memory<br/>Fire Spread · FIPA Bus · Traces"]
        ROUTE["Fire-Aware Weighted Dijkstra<br/>ROAD_COSTS · AIR_COSTS · route_cost()"]
    end

    subgraph GEO["Bundled Geospatial Assets · Johar Town, Lahore"]
        OSM["OpenStreetMap Road Graph<br/>3,751 Junctions · 5,097 Links"]
        BLDG["Building Footprints<br/>15,008 OSM + Microsoft ML"]
    end

    OPS --> THREE
    OPS <--> REST
    FLOW <--> REST
    LABS <--> MCPSRV
    MCPUI <--> MCPSRV
    MCPUI <--> REST

    REST --> GUARD
    MCPSRV --> GUARD
    GUARD --> LG
    LG --> WORLD
    WORLD <--> ROUTE
    OSM --> WORLD
    OSM --> THREE
    BLDG --> THREE

    classDef fe fill:#0f172a,stroke:#38bdf8,stroke-width:1.5px,color:#f8fafc
    classDef api fill:#064e3b,stroke:#10b981,stroke-width:1.8px,color:#ecfdf5
    classDef core fill:#1e3a8a,stroke:#60a5fa,stroke-width:1.8px,color:#eff6ff
    classDef geo fill:#451a03,stroke:#f59e0b,stroke-width:1.5px,color:#fffbeb

    class OPS,LABS,FLOW,MCPUI,THREE fe
    class REST,MCPSRV,GUARD api
    class LG,WORLD,ROUTE core
    class OSM,BLDG geo
```

### Project Structure

```text
sentinel-ai/
├── app/
│   ├── operations.tsx          # Command Center (2D/3D map, Mission Director, CoT strip)
│   ├── city-map.tsx            # Three.js WebGL city, smoothed agent vehicles & fire layer
│   ├── messages.tsx            # Living FIPA-ACL real-time agent network & sequence view
│   ├── agents.tsx              # Agent Lab (Overview, Live CoT tab, Relationships, Python code)
│   ├── concepts.tsx            # 6-tab ABM Concepts course showcase + live benchmarks
│   ├── concepts-visuals.tsx    # Editorial illustrations, 6-tier ladder, scorecard, UML sequence
│   ├── concepts-interactive.tsx# Live CoT, 7-invariant Guardrails + 422 sandbox, Memory popups
│   ├── mcp-studio.tsx          # Dedicated flagship MCP Server Studio (/mcp)
│   ├── evaluation.tsx          # Multi-seed paired benchmark & CSV exporter
│   └── tech-stack.tsx          # Interactive system pipeline & 7-agent tick conveyor
├── server/
│   ├── api.py                  # FastAPI routes (sessions, runs, evaluate, /api/mcp/*, /api/course/*)
│   ├── mcp_server.py           # JSON-RPC 2.0 MCP server (5 tools, 4 resources, 3 prompts)
│   ├── course_concepts.py      # Simulation-grounded CoT, 7-invariant auditor, memory & benchmarks
│   ├── world.py                # World state, fire spread & resumable Fire-Aware Weighted Dijkstra
│   ├── districts.py            # Johar Town topology, ROAD_COSTS / AIR_COSTS, shelter intakes
│   ├── agents/                 # 7 modular Python agent policies (scout, command, fire, ...)
│   └── tests/                  # 19 automated unittest + FastAPI TestClient regression tests
├── public/
│   ├── images/                 # Custom editorial architectural illustrations (/concepts & /mcp)
│   └── maps/                   # Bundled Johar Town OSM streets & MS ML building footprints
└── docs/                       # Product tour GIF & full-resolution screenshots
```

---

## 📡 REST & MCP API Reference

The FastAPI backend listens on `http://127.0.0.1:8000` (proxied under `/api/*` by Next.js). Interactive Swagger docs are live at `http://127.0.0.1:8000/docs`.

| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Service health check |
| `GET /api/catalog` | District map, role profiles, scheduler order, triage cards & FIPA protocol |
| `GET /api/agent-directory` | Agent Lab metadata, relationships, example packets & live Python source excerpts |
| `POST /api/sessions` | Start a new stateful live simulation session |
| `POST /api/sessions/{id}/tick` | Advance a live session by one tick (idempotent retry safe) |
| `GET /api/run` | Complete deterministic recording (`?scenario=johar-town&seed=47&baseline=false`) |
| `GET /api/evaluate` | Matched Full-vs-Baseline paired evaluation metrics across consecutive seeds |
| `GET /api/mcp/manifest` | MCP `2025-03-26` server manifest (`5` tools, `4` resources, `3` prompts) |
| `POST /api/mcp/call` | Execute guarded JSON-RPC 2.0 MCP tool/resource/prompt calls (HTTP `422` on violation) |
| `GET /api/course/reasoning-benchmark` | Cached Full-Roster vs Baseline reasoning benchmark (`?seed=47`) |

---

## 🚀 Quick Start

### Prerequisites
- **Node.js 22+** with `npm`
- **Python 3.11+** with **[uv](https://docs.astral.sh/uv/getting-started/installation/)**

### Run Locally (No API Keys Required)

```bash
git clone https://github.com/sheralisaleem/sentinel-ai.git
cd sentinel-ai
npm ci
uv sync --locked
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** (or run on an alternate port with `node scripts/serve.mjs dev -p 3001`). The launcher boots both **Next.js** and **FastAPI (`127.0.0.1:8000`)** together — press `Ctrl+C` to stop both cleanly.

For production:
```bash
npm run build
npm start
```

See [howtorun.md](howtorun.md) for alternate ports, separate-process mode, and troubleshooting.

---

## 🧪 Development & Verification

```bash
uv run python -m unittest discover -s server/tests -v   # 19/19 backend, MCP & guardrail tests
npm run typecheck                                        # Strict TypeScript 5.9 check
npm run build                                            # Next.js 16.5 Turbopack production build
```

---

## 🗺️ Map Data & Attribution

The north-up district models **Johar Town, Lahore**, including Lahore Expo Centre, Emporium Mall, Khokhar Chowk, the **University of Central Punjab**, and **Shaukat Khanum Memorial Cancer Hospital**. West Relief Point, Shaukat Khanum, and East Relief Point model roadside shelter capacities of **10, 10, and 8** beds.

- **3,751 road junctions** and **5,097 navigable links** derived from **OpenStreetMap** under the ODbL.
- **15,008 building footprints** (`540` OSM outlines + `14,468` detections) incorporating **Microsoft Global ML Building Footprints** under CDLA Permissive 2.0.
- See [public/maps/README.md](public/maps/README.md) for data sources, licensing terms, and reproduction scripts.

> *Sentinel AI is an academic Agent-Based Modelling simulator. Fire spread rates, triage severities, shelter capacities, and intake locations are simulation assumptions designed to evaluate multi-agent coordination policies.*
