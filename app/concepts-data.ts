import type { Performative, Role } from './model';

export type ConceptTabId =
  | 'types'
  | 'reasoning'
  | 'cot'
  | 'communication'
  | 'guardrails'
  | 'mcp'
  | 'memory';

export interface ConceptTab {
  id: ConceptTabId;
  number: string;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export const CONCEPT_TABS: ConceptTab[] = [
  {
    id: 'types',
    number: '01',
    label: 'Agent Types',
    shortLabel: 'Types',
    subtitle: 'Classic ABM agent taxonomy mapped to Sentinel AI roles',
  },
  {
    id: 'reasoning',
    number: '02',
    label: 'Reasoning Methods',
    shortLabel: 'Reasoning',
    subtitle: 'Academic reasoning paradigms & live Full-vs-Baseline benchmark',
  },
  {
    id: 'cot',
    number: '03',
    label: 'Chain of Thought',
    shortLabel: 'CoT',
    subtitle: '6-stage structured decision trace inspector on live ticks',
  },
  {
    id: 'communication',
    number: '04',
    label: 'Communication',
    shortLabel: 'FIPA-ACL',
    subtitle: '7 FIPA speech acts & multi-agent coordination protocols',
  },
  {
    id: 'guardrails',
    number: '05',
    label: 'Guardrails',
    shortLabel: 'Guardrails',
    subtitle: '4-layer safety architecture & live invariant verification',
  },
  {
    id: 'mcp',
    number: '06',
    label: 'MCPs',
    shortLabel: 'MCP',
    subtitle: 'Model Context Protocol JSON-RPC 2.0 tools, resources & prompts',
  },
  {
    id: 'memory',
    number: '07',
    label: 'Memory',
    shortLabel: 'Memory',
    subtitle: '4-layer cognitive memory architecture & live snapshot inspector',
  },
];

export const COURSE_SEEDS = [47, 48, 49, 50, 51] as const;

export const COURSE_AGENT_OPTIONS: { id: Role; code: string; label: string }[] = [
  { id: 'command', code: 'CMD-01', label: 'Ground Commander' },
  { id: 'scout', code: 'UAV-01', label: 'Scout Drone' },
  { id: 'fire', code: 'FIR-01', label: 'Fire Suppression' },
  { id: 'logistics', code: 'LOG-01', label: 'Logistics Unit' },
  { id: 'rescue', code: 'SAR-01', label: 'Search & Rescue' },
  { id: 'medical', code: 'MED-01', label: 'Medical Unit' },
  { id: 'shelter', code: 'SHL-01', label: 'Shelter Coordinator' },
];

export interface AgentTaxonomyItem {
  id: string;
  name: string;
  classification: string;
  architectureTraits: string[];
  perceptionActionLoop: string;
  sentinelRoles: Role[];
  sentinelStatus: 'Implemented' | 'Hybrid' | 'Research Extension';
  sentinelNotes: string;
}

export const AGENT_TAXONOMY: AgentTaxonomyItem[] = [
  {
    id: 'simple-reflex',
    name: 'Simple Reflex Agent',
    classification: 'Condition → Action Rules',
    architectureTraits: [
      'Acts solely on current percepts without internal world history',
      'Ultra-low latency, deterministic, easy to verify',
      'Vulnerable to partial observability and cycling in dynamic graphs',
    ],
    perceptionActionLoop: 'Percept (local call/sensor) → Match condition rule → Execute immediate action',
    sentinelRoles: ['scout'],
    sentinelStatus: 'Hybrid',
    sentinelNotes:
      'Scout (UAV-01) combines reactive call-urgency dispatch with memory of already-reported hazards and civilian groups.',
  },
  {
    id: 'model-based-reflex',
    name: 'Model-Based Reflex Agent',
    classification: 'Internal State + Transition Model',
    architectureTraits: [
      'Maintains internal belief state for unobserved parts of the world',
      'Tracks finite resources, reservations, and road-closure updates',
      'Prevents duplicate dispatches and stale route commitments',
    ],
    perceptionActionLoop: 'Percept + Prior State → Update belief model → Select feasible rule → Act',
    sentinelRoles: ['logistics', 'shelter'],
    sentinelStatus: 'Implemented',
    sentinelNotes:
      'Logistics (LOG-01) tracks water stock & pending refills; Shelter (SHL-01) maintains per-site occupancy & active reservations.',
  },
  {
    id: 'goal-based',
    name: 'Goal-Based Agent',
    classification: 'Explicit Objectives + Graph Search',
    architectureTraits: [
      'Reasons about future states required to satisfy a mission goal',
      'Combines BFS shortest-path planning with live obstacle replanning',
      'Decouples "what to achieve" from "how to route around closures"',
    ],
    perceptionActionLoop: 'Beliefs + Mission Goal → Plan open-road path (BFS) → Advance step / Replan',
    sentinelRoles: ['rescue', 'medical'],
    sentinelStatus: 'Implemented',
    sentinelNotes:
      'Rescue (SAR-01) plans routes to trapped groups and triggers pickup handoffs; Medical (MED-01) plans triage-ordered shelter deliveries.',
  },
  {
    id: 'utility-based',
    name: 'Utility-Based Agent',
    classification: 'Multi-Factor Cost / Value Scoring',
    architectureTraits: [
      'Ranks competing feasible goals via an explicit numerical utility function',
      'Balances travel distance, fire spread risk, road priority, and proximity to civilians',
      'Enables graceful trade-offs under scarce water and time budgets',
    ],
    perceptionActionLoop: 'Candidate Targets → Score U(target) = Σ wᵢ·fᵢ → Argmin/Argmax → Suppress / Route',
    sentinelRoles: ['fire'],
    sentinelStatus: 'Implemented',
    sentinelNotes:
      'Fire Suppression (FIR-01) scores every reachable hazard by path length, priority roads, unburned SPREAD_LINKS, intensity, and civilian proximity.',
  },
  {
    id: 'hierarchical-coordinator',
    name: 'Hierarchical / Coordinator Agent',
    classification: 'Supervisory Decomposition & Allocation',
    architectureTraits: [
      'Aggregates distributed sensor reports into a unified tactical picture',
      'Delegates specialized sub-tasks to heterogeneous field agents via FIPA-ACL',
      'Prevents contention while preserving local autonomy in field execution',
    ],
    perceptionActionLoop: 'Field Inform Messages → Prioritize severity & closures → Dispatch Requests → Monitor',
    sentinelRoles: ['command'],
    sentinelStatus: 'Implemented',
    sentinelNotes:
      'Ground Commander (CMD-01) fuses Scout & Fire sightings to dispatch Rescue, Medical, and Suppression without micromanaging street turns.',
  },
  {
    id: 'learning-adaptive',
    name: 'Learning / Adaptive Agent',
    classification: 'Experience-Driven Policy Improvement',
    architectureTraits: [
      'Updates weights or policies across episodes using reward feedback',
      'Evaluated offline via seeded Full-vs-Baseline benchmarks and exposure metrics',
      'Requires strong runtime guardrails to preserve safety invariants',
    ],
    perceptionActionLoop: 'Episode Metrics (evacuated, exposure) → Critic / Benchmark → Tune policy weights',
    sentinelRoles: ['command', 'fire'],
    sentinelStatus: 'Research Extension',
    sentinelNotes:
      'Sentinel evaluates policy iterations deterministically across seeds (47–51) in Evaluation & Reasoning Benchmark before deployment.',
  },
];

export interface ReasoningMethodItem {
  id: string;
  method: string;
  category: string;
  determinism: 'Deterministic' | 'Bounded' | 'Stochastic';
  latency: string;
  strengths: string;
  tradeoffs: string;
  sentinelUsage: string;
}

export const REASONING_METHODS: ReasoningMethodItem[] = [
  {
    id: 'reactive-rules',
    method: 'Reactive / Rule-Based',
    category: 'Symbolic Reflex',
    determinism: 'Deterministic',
    latency: '< 0.1 ms / tick',
    strengths: 'Instant response, zero hallucination, trivial to audit and unit-test.',
    tradeoffs: 'Myopic on long horizons unless paired with search or state models.',
    sentinelUsage: 'Scout urgency escalation & immediate adjacent-fire containment triggers.',
  },
  {
    id: 'symbolic-bdi',
    method: 'Symbolic / BDI (Belief–Desire–Intention)',
    category: 'Cognitive Architecture',
    determinism: 'Deterministic',
    latency: '< 0.5 ms / tick',
    strengths: 'Explicit beliefs, commitments, and inspectable decision traces per tick.',
    tradeoffs: 'Requires upfront domain modeling of desires, plans, and handoff contracts.',
    sentinelUsage: 'All 7 Python agents emit structured BDI-style Traces (observations, rule, action, outcome).',
  },
  {
    id: 'utility-cost',
    method: 'Utility / Cost-Based Scoring',
    category: 'Decision Theory',
    determinism: 'Deterministic',
    latency: '< 1 ms / tick',
    strengths: 'Principled multi-criteria trade-offs (distance vs spread risk vs severity).',
    tradeoffs: 'Sensitive to weight calibration across diverse district topologies.',
    sentinelUsage: 'Fire containment scoring, Rescue severity/distance tie-breaking, Shelter hazard-weighted routing.',
  },
  {
    id: 'graph-search',
    method: 'Planning / Weighted Dijkstra',
    category: 'Classical Planning',
    determinism: 'Deterministic',
    latency: '0.2–2 ms / tick',
    strengths: 'Guarantees lowest-cost open path on 3,751-junction road graph with dynamic fire closures.',
    tradeoffs: 'Recomputes when roads block or reopen; mitigated by resumable fire-aware Dijkstra caching.',
    sentinelUsage: 'World.path() & route_cost() power ground navigation, Scout air links, and MCP query_shortest_route.',
  },
  {
    id: 'llm-cot',
    method: 'LLM Chain-of-Thought (CoT)',
    category: 'Neural / Generative',
    determinism: 'Stochastic',
    latency: '400–2500 ms / step',
    strengths: 'Flexible open-ended synthesis, natural-language explanations, novel edge cases.',
    tradeoffs: 'High latency, non-deterministic, requires strict MCP & schema guardrails.',
    sentinelUsage: 'Structured 6-stage CoT trace projection & MCP prompt templates for human briefing.',
  },
  {
    id: 'hybrid-mas',
    method: 'Hybrid Multi-Agent (Symbolic + Protocol)',
    category: 'Distributed AI',
    determinism: 'Bounded',
    latency: '< 3 ms / full tick',
    strengths: 'Combines deterministic road planning, utility scoring, and FIPA-ACL coordination.',
    tradeoffs: 'Requires protocol invariants to prevent deadlocks and duplicate claims.',
    sentinelUsage: 'Core Sentinel AI runtime — 7 coordinated Python roles achieving ~95% exposure reduction vs Baseline.',
  },
];

export interface FipaPerformativeSpec {
  performative: Performative;
  fipaLabel: string;
  semantics: string;
  sentinelExample: string;
  topics: string[];
}

export const FIPA_PERFORMATIVES_SPEC: FipaPerformativeSpec[] = [
  {
    performative: 'inform',
    fipaLabel: 'INFORM',
    semantics: 'Communicates a verified observation, belief update, or state change to another agent.',
    sentinelExample: 'Scout → Command: "5 civilians located at D12 (severity 3)"',
    topics: ['civilian_sighting', 'fire_sighting', 'road_blocked', 'road_reopened', 'capacity_reserved'],
  },
  {
    performative: 'request',
    fipaLabel: 'REQUEST',
    semantics: 'Asks a capable recipient agent to execute a specific domain action.',
    sentinelExample: 'Command → Fire: "Suppress fire blocking route at F09"',
    topics: ['suppress_fire', 'extract_group', 'refill_water'],
  },
  {
    performative: 'query',
    fipaLabel: 'QUERY-IF / REF',
    semantics: 'Queries an authority agent for live resource availability or decision constraints.',
    sentinelExample: 'Medical → Shelter: "Reserve 5 beds reachable from current junction"',
    topics: ['capacity_check'],
  },
  {
    performative: 'propose',
    fipaLabel: 'PROPOSE',
    semantics: 'Offers a structured handoff or joint commitment for the receiver to evaluate.',
    sentinelExample: 'Rescue → Medical: "Group C-01 extracted and ready for pickup at D12"',
    topics: ['pickup_offer'],
  },
  {
    performative: 'agree',
    fipaLabel: 'AGREE / ACCEPT',
    semantics: 'Commits to fulfill a pending request or accepts an offered task handoff.',
    sentinelExample: 'Logistics → Fire: "Water refill accepted — routing to rendezvous"',
    topics: ['pickup_accepted', 'refill_accepted'],
  },
  {
    performative: 'confirm',
    fipaLabel: 'CONFIRM',
    semantics: 'Verifies that a requested transfer or mission handoff completed successfully.',
    sentinelExample: 'Shelter → Medical: "Admission confirmed — 5 people safe at Shaukat Khanum"',
    topics: ['admission_confirmed', 'water_delivered'],
  },
  {
    performative: 'refuse',
    fipaLabel: 'REFUSE',
    semantics: 'Declines a request and reports the binding operational constraint (stock/capacity).',
    sentinelExample: 'Shelter → Medical: "No reachable shelter has 5 open beds right now"',
    topics: ['capacity_denied', 'water_unavailable'],
  },
];

export interface FipaProtocolStep {
  from: Role;
  to: Role;
  performative: Performative;
  topic: string;
  note: string;
}

export interface FipaProtocolFlow {
  id: string;
  title: string;
  pattern: string;
  summary: string;
  steps: FipaProtocolStep[];
}

export const FIPA_PROTOCOL_PATTERNS: FipaProtocolFlow[] = [
  {
    id: 'cnp-evacuation',
    title: 'CNP Task Delegation & Evacuation Chain',
    pattern: 'Contract Net + Handoff',
    summary:
      'End-to-end civilian rescue pipeline linking airborne recon, central dispatch, ground extraction, medical transport, and shelter reservation.',
    steps: [
      { from: 'scout', to: 'command', performative: 'inform', topic: 'civilian_sighting', note: 'Verifies group size & triage severity' },
      { from: 'command', to: 'rescue', performative: 'request', topic: 'extract_group', note: 'Dispatches highest-severity group' },
      { from: 'rescue', to: 'medical', performative: 'propose', topic: 'pickup_offer', note: 'Offers extracted civilians for transport' },
      { from: 'medical', to: 'rescue', performative: 'agree', topic: 'pickup_accepted', note: 'Claims pickup & loads patients' },
      { from: 'medical', to: 'shelter', performative: 'query', topic: 'capacity_check', note: 'Requests reachable shelter beds' },
      { from: 'shelter', to: 'medical', performative: 'inform', topic: 'capacity_reserved', note: 'Locks reservation & returns site' },
      { from: 'shelter', to: 'medical', performative: 'confirm', topic: 'admission_confirmed', note: 'Confirms safe evacuation' },
    ],
  },
  {
    id: 'hazard-containment',
    title: 'Hazard Broadcast & Corridor Containment',
    pattern: 'Publish–Dispatch–Clear',
    summary:
      'Closed-loop fire suppression cycle keeping priority evacuation corridors open and broadcasting reopened junctions back to Command.',
    steps: [
      { from: 'scout', to: 'command', performative: 'inform', topic: 'road_blocked', note: 'Reports impassable junction (intensity >= 0.68)' },
      { from: 'command', to: 'fire', performative: 'request', topic: 'suppress_fire', note: 'Assigns hazard to Suppression queue' },
      { from: 'fire', to: 'command', performative: 'inform', topic: 'fire_sighting', note: 'Reports newly spotted local flames' },
      { from: 'fire', to: 'command', performative: 'inform', topic: 'road_reopened', note: 'Confirms junction cooled below 0.68' },
    ],
  },
  {
    id: 'resource-replenishment',
    title: 'Resource Replenishment Loop',
    pattern: 'Request–Agree–Confirm / Refuse',
    summary:
      'Bounded-water coordination ensuring Fire Suppression stays supplied without overdrawing finite district reserves.',
    steps: [
      { from: 'fire', to: 'logistics', performative: 'request', topic: 'refill_water', note: 'Triggered when tank <= 1 unit' },
      { from: 'logistics', to: 'fire', performative: 'agree', topic: 'refill_accepted', note: 'Commits stock & routes to rendezvous' },
      { from: 'logistics', to: 'fire', performative: 'confirm', topic: 'water_delivered', note: 'Transfers min(stock, 3 - water)' },
      { from: 'logistics', to: 'fire', performative: 'refuse', topic: 'water_unavailable', note: 'Explicit refusal if stock == 0' },
    ],
  },
];

export interface GuardrailLayerSpec {
  layer: 'Input' | 'Policy' | 'Protocol' | 'Termination';
  title: string;
  summary: string;
  formula: string;
  invariants: string[];
  sourceFiles: string[];
}

export const GUARDRAIL_LAYERS: GuardrailLayerSpec[] = [
  {
    layer: 'Input',
    title: 'Input & Schema Validation',
    summary:
      'Rejects malformed seeds, out-of-range ticks, unknown agents, and invalid MCP payloads before simulation or tool execution.',
    formula: 'seed >= 0  ∧  0 <= tick <= max_tick  ∧  agent ∈ ActiveUnits',
    invariants: [
      'Pydantic v2 validation on all Message, Payload, and Trace objects',
      'Strict MCP argument type & bounds checks returning HTTP 422 on violation',
      'Coordinate & road-graph existence checks before BFS routing',
    ],
    sourceFiles: ['server/mcp_server.py', 'server/api.py', 'server/world.py'],
  },
  {
    layer: 'Policy',
    title: 'Domain & Physical Safety Policy',
    summary:
      'Enforces physical conservation laws and movement safety so no agent violates capacity, water bounds, or road closures.',
    formula: '0 <= water <= 3  ∧  occ + res <= cap  ∧  pos_ground ∉ BlockedCells',
    invariants: [
      'Fire tank water strictly bounded in [0, 3] and Logistics stock >= 0',
      'Shelter occupancy + reservations never exceed site capacity',
      'Ground vehicles never traverse junctions with fire intensity >= 0.68',
    ],
    sourceFiles: ['server/agents/fire.py', 'server/agents/shelter.py', 'server/world.py'],
  },
  {
    layer: 'Protocol',
    title: 'FIPA-ACL Protocol & Claim Integrity',
    summary:
      'Guarantees every inter-agent message uses an allowlisted speech act and prevents duplicate simultaneous civilian claims.',
    formula: 'msg.type ∈ FIPA_ALLOWLIST  ∧  |claimants(group_id)| <= 1',
    invariants: [
      'All messages restricted to 7 FIPA performatives with correlation_id links',
      'Deterministic tie-breaking (can_claim) prevents Rescue/Medical race conditions',
      'Stale shelter reservations released automatically when routes close',
    ],
    sourceFiles: ['server/catalog.py', 'server/world.py', 'server/agents/medical.py'],
  },
  {
    layer: 'Termination',
    title: 'Bounded Horizon & Stall Detection',
    summary:
      'Guarantees every run terminates cleanly with an explainable reason rather than looping indefinitely.',
    formula: 'tick <= T_max (<= 480)  ∧  (tick - last_progress < 24)',
    invariants: [
      'Hard ceiling at configured max_ticks (default 240, max 480)',
      '24-tick zero-progress stall detector classifies complete / partial / stalled',
      'Per-group failure explanation generated automatically on incomplete runs',
    ],
    sourceFiles: ['server/world.py', 'server/course_concepts.py'],
  },
];

export interface MemoryLayerSpec {
  id: 'working' | 'episodic' | 'semantic' | 'blackboard';
  layer: string;
  title: string;
  scope: string;
  persistence: string;
  backingStructure: string;
  summary: string;
  sentinelExamples: string[];
}

export const MEMORY_LAYERS: MemoryLayerSpec[] = [
  {
    id: 'working',
    layer: 'Layer 1',
    title: 'Working Memory',
    scope: 'Per-agent · Current tick',
    persistence: 'Ephemeral (overwritten each tick)',
    backingStructure: 'Agent dataclass (pos, status, target, route, group_id)',
    summary:
      'Holds immediate short-term operational state needed to execute the current tick step without recomputing intent from scratch.',
    sentinelExamples: [
      'Active destination junction & planned road route tuple',
      'Currently claimed civilian group_id and onboard status',
      'Current water tank level (0–3) and pending refill handle',
    ],
  },
  {
    id: 'episodic',
    layer: 'Layer 2',
    title: 'Episodic Memory',
    scope: 'Per-agent · Run timeline',
    persistence: 'Append-only across ticks 0..T',
    backingStructure: 'World.traces[] & filtered inbox/outbox Message[] history',
    summary:
      'Records chronological observations, rules fired, actions taken, and message evidence so every decision is auditable and replayable.',
    sentinelExamples: [
      'Per-tick Trace records (observations, rule, action, outcome, evidence)',
      'Sent & received FIPA messages linked by correlation_id',
      'Previously reported fire cells & fulfilled logistics request IDs',
    ],
  },
  {
    id: 'semantic',
    layer: 'Layer 3',
    title: 'Semantic Memory',
    scope: 'Domain-wide · Static knowledge',
    persistence: 'Immutable scenario & protocol rules',
    backingStructure: 'DistrictMap graph, SPREAD_LINKS, PROFILES, TRIAGE',
    summary:
      'Encodes long-term structural knowledge of Johar Town geography, triage priority definitions, and FIPA protocol semantics.',
    sentinelExamples: [
      '3,751 road junctions, 5,097 road links, and airborne UAV graph',
      'Triage priority cards (SIM-01..SIM-03) and scan radii (320m / 220m)',
      'Fixed 3 relief shelter locations & capacities (West, Shaukat Khanum, East)',
    ],
  },
  {
    id: 'blackboard',
    layer: 'Layer 4',
    title: 'Shared Blackboard',
    scope: 'Multi-agent · Coordinated state',
    persistence: 'Live mutable world state',
    backingStructure: 'World (fire, calls, sites, priority_roads, messages)',
    summary:
      'Provides a synchronized shared workspace where verified sightings, shelter reservations, and road closures become visible across roles.',
    sentinelExamples: [
      'Live fire intensity map & blocked junction set (intensity >= 0.68)',
      'Emergency dispatch call queue (queued / investigating / confirmed / clear)',
      'Shelter occupancy & per-group bed reservation ledger',
    ],
  },
];
