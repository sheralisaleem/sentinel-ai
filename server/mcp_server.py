from __future__ import annotations

from time import perf_counter
from typing import Any, Callable

from .agent_directory import agent_reference
from .catalog import PROTOCOL, RELATIONSHIPS
from .course_concepts import (
    build_agent_cot,
    build_agent_memory,
    evaluate_guardrails,
)
from .districts import NETWORKS, SCENARIO_ID, SCENARIOS, Pos, distance
from .world import MAX_TICKS, World, cell


class McpGuardrailError(Exception):
    """Raised when an MCP request violates an input, protocol, or domain guardrail."""

    def __init__(self, guardrail: str, message: str):
        super().__init__(message)
        self.guardrail = guardrail
        self.message = message


def _sample_nodes() -> tuple[list[int], list[int]]:
    settings = SCENARIOS[SCENARIO_ID]
    start = list(settings.starting_agents[2])  # Medical starting junction
    target = list(settings.shelters[1][1])  # Shaukat Khanum junction
    return start, target


def get_mcp_manifest() -> dict[str, Any]:
    start_node, target_node = _sample_nodes()
    return {
        'protocolVersion': '2025-03-26',
        'serverInfo': {
            'name': 'sentinel-abm-mcp',
            'version': '1.0.0',
            'description': 'Model Context Protocol server exposing Sentinel AI multi-agent inspection, guardrail auditing, memory introspection, and road-graph routing tools.',
        },
        'capabilities': {
            'tools': {'listChanged': False},
            'resources': {'subscribe': False, 'listChanged': False},
            'prompts': {'listChanged': False},
        },
        'tools': [
            {
                'name': 'inspect_agent_cot',
                'title': 'Inspect Agent Chain of Thought',
                'description': 'Returns the 6-step grounded Chain of Thought (Perceive, Memory, Guardrail, Reasoning, Action, FIPA) for a specific agent at a given tick.',
                'inputSchema': {
                    'type': 'object',
                    'properties': {
                        'seed': {'type': 'integer', 'minimum': 0, 'maximum': 1000000, 'default': 47},
                        'agent': {'type': 'string', 'description': 'Unit ID (command, scout, fire, medical, rescue, logistics, shelter).'},
                        'tick': {'type': 'integer', 'minimum': 0, 'maximum': MAX_TICKS},
                    },
                    'required': ['seed', 'agent', 'tick'],
                },
                'exampleArgs': {'seed': 47, 'agent': 'fire', 'tick': 8},
            },
            {
                'name': 'evaluate_guardrails',
                'title': 'Evaluate Runtime Guardrails',
                'description': 'Audits 7 formal invariants (water bounds, shelter capacity, road closure safety, FIPA allowlist, unique claims, termination bound, Pydantic schema) across a simulation run.',
                'inputSchema': {
                    'type': 'object',
                    'properties': {
                        'seed': {'type': 'integer', 'minimum': 0, 'maximum': 1000000, 'default': 47},
                        'tick': {'type': 'integer', 'minimum': 0, 'maximum': MAX_TICKS, 'description': 'Optional upper tick bound; defaults to full run.'},
                    },
                    'required': ['seed'],
                },
                'exampleArgs': {'seed': 47},
            },
            {
                'name': 'inspect_agent_memory',
                'title': 'Inspect 4-Layer Agent Memory',
                'description': 'Extracts a live 4-layer memory snapshot (Working, Episodic, Semantic, Blackboard) for an agent at a specific tick.',
                'inputSchema': {
                    'type': 'object',
                    'properties': {
                        'seed': {'type': 'integer', 'minimum': 0, 'maximum': 1000000, 'default': 47},
                        'agent': {'type': 'string'},
                        'tick': {'type': 'integer', 'minimum': 0, 'maximum': MAX_TICKS},
                    },
                    'required': ['seed', 'agent', 'tick'],
                },
                'exampleArgs': {'seed': 47, 'agent': 'command', 'tick': 10},
            },
            {
                'name': 'query_shortest_route',
                'title': 'Query Shortest District Route',
                'description': 'Computes the shortest passable road or airborne route between two Johar Town road-network junctions using World.path().',
                'inputSchema': {
                    'type': 'object',
                    'properties': {
                        'start': {'type': 'array', 'items': {'type': 'integer'}, 'minItems': 2, 'maxItems': 2},
                        'target': {'type': 'array', 'items': {'type': 'integer'}, 'minItems': 2, 'maxItems': 2},
                        'airborne': {'type': 'boolean', 'default': False},
                    },
                    'required': ['start', 'target'],
                },
                'exampleArgs': {'start': start_node, 'target': target_node, 'airborne': False},
            },
            {
                'name': 'check_shelter_capacity',
                'title': 'Check Shelter Capacity & Reservations',
                'description': 'Returns live occupancy, reservations, and available bed counts for all Johar Town shelters at a given tick.',
                'inputSchema': {
                    'type': 'object',
                    'properties': {
                        'seed': {'type': 'integer', 'minimum': 0, 'maximum': 1000000, 'default': 47},
                        'tick': {'type': 'integer', 'minimum': 0, 'maximum': MAX_TICKS},
                    },
                    'required': ['seed', 'tick'],
                },
                'exampleArgs': {'seed': 47, 'tick': 18},
            },
        ],
        'resources': [
            {
                'uri': 'sentinel://district/johar-town/summary',
                'name': 'Johar Town District Summary',
                'mimeType': 'application/json',
                'description': 'Geospatial topology, road counts, shelter locations, and spread parameters for Johar Town.',
            },
            {
                'uri': 'sentinel://agents/directory',
                'name': 'Multi-Agent Role Directory',
                'mimeType': 'application/json',
                'description': 'Complete specification of all 7 Sentinel AI agent roles, decision flows, and Python implementation references.',
            },
            {
                'uri': 'sentinel://protocol/fipa-acl',
                'name': 'FIPA-ACL Protocol Specification',
                'mimeType': 'application/json',
                'description': 'All 7 supported FIPA performatives and the 15 allowlisted inter-agent communication routes.',
            },
            {
                'uri': 'sentinel://guardrails/manifest',
                'name': 'Guardrails & Safety Manifest',
                'mimeType': 'application/json',
                'description': 'Formal specification of Sentinel AI Input, Policy, Protocol, and Termination guardrails.',
            },
        ],
        'prompts': [
            {
                'name': 'incident_briefing',
                'description': 'Generate an executive emergency operations briefing from a seeded Sentinel AI run.',
                'arguments': [
                    {'name': 'seed', 'description': 'Deterministic scenario seed (0..1000000)', 'required': True},
                ],
                'template': 'Summarize the Johar Town incident for seed {{seed}}: highlight initial ignition, Scout reconnaissance, Fire containment actions, and final evacuation status.',
            },
            {
                'name': 'guardrail_audit_report',
                'description': 'Produce a formal safety & protocol compliance audit across all 7 invariants.',
                'arguments': [
                    {'name': 'seed', 'description': 'Deterministic scenario seed', 'required': True},
                ],
                'template': 'Review the 7 Sentinel AI guardrail checks for seed {{seed}} across Input, Policy, Protocol, and Termination layers and certify compliance.',
            },
            {
                'name': 'reasoning_comparison_prompt',
                'description': 'Compare Full Roster multi-agent coordination against the 3-agent Baseline.',
                'arguments': [
                    {'name': 'seed', 'description': 'Deterministic scenario seed', 'required': True},
                ],
                'template': 'Compare Full Roster vs Baseline on seed {{seed}} using exposure reduction %, peak hazard count, and civilian evacuations to explain the value of multi-agent coordination.',
            },
        ],
    }


def _require_int(args: dict[str, Any], key: str, minimum: int, maximum: int, *, optional: bool = False) -> int | None:
    if key not in args or args[key] is None:
        if optional:
            return None
        raise McpGuardrailError('input_validation', f"Missing required integer argument '{key}'.")
    value = args[key]
    if isinstance(value, bool) or not isinstance(value, int):
        raise McpGuardrailError('input_validation', f"Argument '{key}' must be an integer, got {type(value).__name__}.")
    if value < minimum or value > maximum:
        raise McpGuardrailError(
            'bounds_guardrail',
            f"Argument '{key}'={value} violates allowed range [{minimum}, {maximum}].",
        )
    return value


def _parse_node(value: Any, name: str) -> Pos:
    network = NETWORKS[SCENARIO_ID][0]
    pos: Pos | None = None
    if isinstance(value, (list, tuple)) and len(value) == 2 and all(isinstance(v, int) and not isinstance(v, bool) for v in value):
        pos = (value[0], value[1])
    elif isinstance(value, str) and len(value.strip()) >= 2:
        text = value.strip().upper()
        if text[0].isalpha() and text[1:].isdigit():
            pos = (int(text[1:]) - 1, ord(text[0]) - 65)
    if pos is None or pos not in network:
        raise McpGuardrailError(
            'graph_node_guardrail',
            f"Argument '{name}'={value!r} is not a valid Johar Town road-network junction.",
        )
    return pos


def _read_resource(uri: str) -> dict[str, Any]:
    if uri == 'sentinel://district/johar-town/summary':
        network, artwork = NETWORKS[SCENARIO_ID]
        settings = SCENARIOS[SCENARIO_ID]
        return {
            'uri': uri,
            'mimeType': 'application/json',
            'data': {
                'id': SCENARIO_ID,
                'name': settings.name,
                'code': settings.code,
                'spread_rate': settings.spread,
                'junctions': len(network),
                'roads': len(artwork['roads']),
                'streets': len(artwork['streets']),
                'osm_buildings': len(artwork['buildings']),
                'shelters': [
                    {'id': name, 'pos': list(pos), 'cell': cell(pos), 'capacity': cap}
                    for name, pos, cap in settings.shelters
                ],
                'bounds': artwork['bounds'],
            },
        }
    if uri == 'sentinel://agents/directory':
        ref = agent_reference()
        return {
            'uri': uri,
            'mimeType': 'application/json',
            'data': {
                'count': len(ref['agents']),
                'agents': [
                    {
                        'id': a['id'],
                        'code': a['code'],
                        'name': a['name'],
                        'model': a['model'],
                        'schedule_order': a['schedule_order'],
                        'baseline': a['baseline'],
                        'tools': a['tools'],
                        'source': a['implementation']['path'],
                    }
                    for a in ref['agents']
                ],
            },
        }
    if uri == 'sentinel://protocol/fipa-acl':
        return {
            'uri': uri,
            'mimeType': 'application/json',
            'data': {
                'performatives': PROTOCOL,
                'relationships': [
                    {'from': s, 'to': r, 'type': t, 'summary': desc}
                    for s, r, t, desc in RELATIONSHIPS
                ],
            },
        }
    if uri == 'sentinel://guardrails/manifest':
        return {
            'uri': uri,
            'mimeType': 'application/json',
            'data': {
                'layers': ['Input', 'Policy', 'Protocol', 'Termination'],
                'invariants': [
                    'water_bounds',
                    'shelter_capacity',
                    'road_closure_safety',
                    'fipa_allowlist',
                    'unique_group_claims',
                    'termination_bound',
                    'schema_validation',
                ],
            },
        }
    raise McpGuardrailError('resource_allowlist', f"Unknown MCP resource URI '{uri}'.")


def execute_mcp_call(
    method: str,
    name: str | None = None,
    arguments: dict[str, Any] | None = None,
    uri: str | None = None,
    get_run_fn: Callable[..., dict[str, Any]] | None = None,
) -> dict[str, Any]:
    started = perf_counter()
    guardrails_checked = ['method_allowlist']

    if get_run_fn is None:
        from .api import get_run
        get_run_fn = get_run

    manifest = get_mcp_manifest()
    args = arguments if arguments is not None else {}
    if not isinstance(args, dict):
        raise McpGuardrailError('input_validation', 'MCP arguments must be a JSON object.')

    target = name or uri or method
    result: Any

    if method == 'tools/list':
        result = {'tools': manifest['tools']}
    elif method == 'resources/list':
        result = {'resources': manifest['resources']}
    elif method == 'prompts/list':
        result = {'prompts': manifest['prompts']}
    elif method == 'resources/read':
        guardrails_checked.append('resource_allowlist')
        if not uri or not isinstance(uri, str):
            raise McpGuardrailError('input_validation', "Method 'resources/read' requires a valid 'uri'.")
        result = _read_resource(uri)
    elif method == 'prompts/get':
        guardrails_checked.append('prompt_allowlist')
        prompt = next((p for p in manifest['prompts'] if p['name'] == name), None)
        if prompt is None:
            raise McpGuardrailError('prompt_allowlist', f"Unknown MCP prompt '{name}'.")
        seed_val = _require_int(args, 'seed', 0, 1_000_000, optional=True)
        seed_str = str(47 if seed_val is None else seed_val)
        result = {
            'name': prompt['name'],
            'description': prompt['description'],
            'rendered': prompt['template'].replace('{{seed}}', seed_str),
        }
    elif method == 'tools/call':
        guardrails_checked.extend(['tool_allowlist', 'input_validation'])
        if not name:
            raise McpGuardrailError('tool_allowlist', "Method 'tools/call' requires a tool 'name'.")

        if name == 'inspect_agent_cot':
            seed = _require_int(args, 'seed', 0, 1_000_000)
            tick = _require_int(args, 'tick', 0, MAX_TICKS)
            agent = args.get('agent')
            if not isinstance(agent, str) or not agent.strip():
                raise McpGuardrailError('agent_allowlist', "Argument 'agent' must be a non-empty string.")
            guardrails_checked.extend(['bounds_guardrail', 'agent_allowlist'])
            run = get_run_fn(SCENARIO_ID, seed, False)
            try:
                result = build_agent_cot(run, agent, tick)  # type: ignore[arg-type]
            except ValueError as exc:
                code = 'bounds_guardrail' if 'Tick' in str(exc) else 'agent_allowlist'
                raise McpGuardrailError(code, str(exc)) from exc

        elif name == 'evaluate_guardrails':
            seed = _require_int(args, 'seed', 0, 1_000_000)
            tick = _require_int(args, 'tick', 0, MAX_TICKS, optional=True)
            guardrails_checked.append('bounds_guardrail')
            run = get_run_fn(SCENARIO_ID, seed, False)
            try:
                result = evaluate_guardrails(run, tick)
            except ValueError as exc:
                raise McpGuardrailError('bounds_guardrail', str(exc)) from exc

        elif name == 'inspect_agent_memory':
            seed = _require_int(args, 'seed', 0, 1_000_000)
            tick = _require_int(args, 'tick', 0, MAX_TICKS)
            agent = args.get('agent')
            if not isinstance(agent, str) or not agent.strip():
                raise McpGuardrailError('agent_allowlist', "Argument 'agent' must be a non-empty string.")
            guardrails_checked.extend(['bounds_guardrail', 'agent_allowlist'])
            run = get_run_fn(SCENARIO_ID, seed, False)
            try:
                result = build_agent_memory(run, agent, tick)  # type: ignore[arg-type]
            except ValueError as exc:
                code = 'bounds_guardrail' if 'Tick' in str(exc) else 'agent_allowlist'
                raise McpGuardrailError(code, str(exc)) from exc

        elif name == 'query_shortest_route':
            guardrails_checked.append('graph_node_guardrail')
            start = _parse_node(args.get('start'), 'start')
            dest = _parse_node(args.get('target'), 'target')
            airborne = args.get('airborne', False)
            if not isinstance(airborne, bool):
                raise McpGuardrailError('input_validation', "Argument 'airborne' must be a boolean.")
            world = World(SCENARIO_ID, 47, False)
            world.fire.clear()
            path = world.path(start, dest, airborne=airborne)
            total_meters = round(sum(distance(a, b) for a, b in zip(path, path[1:])), 1)
            result = {
                'start': list(start),
                'start_cell': cell(start),
                'target': list(dest),
                'target_cell': cell(dest),
                'airborne': airborne,
                'reachable': len(path) > 0,
                'hops': max(0, len(path) - 1),
                'distance_meters': total_meters,
                'path': [list(p) for p in path],
            }

        elif name == 'check_shelter_capacity':
            seed = _require_int(args, 'seed', 0, 1_000_000)
            tick = _require_int(args, 'tick', 0, MAX_TICKS)
            guardrails_checked.append('bounds_guardrail')
            run = get_run_fn(SCENARIO_ID, seed, False)
            max_tick = len(run['frames']) - 1
            if tick is None or tick > max_tick:
                raise McpGuardrailError('bounds_guardrail', f'Tick {tick} out of bounds [0, {max_tick}].')
            frame = run['frames'][tick]
            shelters = [
                {
                    'id': s['id'],
                    'pos': list(s['pos']),
                    'cell': cell(tuple(s['pos'])),
                    'capacity': s['capacity'],
                    'occupancy': s['occupancy'],
                    'reserved': s['reserved'],
                    'available': s['capacity'] - s['occupancy'] - s['reserved'],
                }
                for s in frame['shelters']
            ]
            result = {
                'seed': seed,
                'tick': tick,
                'total_capacity': sum(s['capacity'] for s in shelters),
                'total_occupancy': sum(s['occupancy'] for s in shelters),
                'total_reserved': sum(s['reserved'] for s in shelters),
                'total_available': sum(s['available'] for s in shelters),
                'shelters': shelters,
            }
        else:
            raise McpGuardrailError('tool_allowlist', f"Unknown MCP tool '{name}'.")
    else:
        raise McpGuardrailError(
            'method_allowlist',
            f"Unsupported MCP method '{method}'. Allowed: tools/list, tools/call, resources/list, resources/read, prompts/list, prompts/get.",
        )

    latency_ms = round((perf_counter() - started) * 1000, 2)
    return {
        'jsonrpc': '2.0',
        'method': method,
        'target': target,
        'latency_ms': latency_ms,
        'guardrails_checked': guardrails_checked,
        'result': result,
    }
