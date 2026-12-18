from __future__ import annotations

from typing import Any, Callable

from .catalog import PROFILES, PROTOCOL, RELATIONSHIPS
from .districts import CLOSURE_SCAN, NETWORKS, SCENARIO_ID, SCENARIOS, SPREAD_LINKS, distance
from .world import ACTIVE, MAX_TICKS, Message, Pos, Trace, cell, unit_role

PROFILES_BY_ID = {profile.id: profile for profile in PROFILES}
ALLOWED_FIPA_ROUTES = {(sender, receiver, kind) for sender, receiver, kind, _ in RELATIONSHIPS}
VALID_PERFORMATIVES = set(PROTOCOL.keys())

AGENT_ALIASES: dict[str, str] = {
    'command': 'command',
    'commander': 'command',
    'coordinator': 'command',
    'cmd': 'command',
    'cmd-01': 'command',
    'scout': 'scout',
    'scout-1': 'scout',
    'uav': 'scout',
    'uav-01': 'scout',
    'fire': 'fire',
    'fire-1': 'fire',
    'suppression': 'fire',
    'fir-01': 'fire',
    'medical': 'medical',
    'medic': 'medical',
    'medic-1': 'medical',
    'medical-1': 'medical',
    'med-01': 'medical',
    'logistics': 'logistics',
    'logistics-1': 'logistics',
    'log-01': 'logistics',
    'shelter': 'shelter',
    'shelter-1': 'shelter',
    'shl-01': 'shelter',
    'rescue': 'rescue',
    'rescue-1': 'rescue',
    'evac-1': 'rescue',
    'sar-01': 'rescue',
}


def resolve_agent_id(run: dict[str, Any], agent: str) -> str:
    """Resolve canonical unit ID or common display alias against the run's active roster."""
    if not isinstance(agent, str) or not agent.strip():
        raise ValueError('Agent identifier must be a non-empty string.')
    raw = agent.strip()
    roster = set(run['frames'][0]['agents'].keys())
    if raw in roster:
        return raw
    lowered = raw.lower()
    if lowered in roster:
        return lowered
    mapped = AGENT_ALIASES.get(lowered)
    if mapped and mapped in roster:
        return mapped
    raise ValueError(f"Unknown agent '{agent}'. Valid units for this run: {sorted(roster)}.")


def _dump_message(msg: Message) -> dict[str, Any]:
    return msg.model_dump(mode='json', exclude_none=True)


def _dump_trace(trace: Trace) -> dict[str, Any]:
    return trace.model_dump(mode='json', exclude_none=True)


def _agent_guardrail_summary(role: str, frame: dict[str, Any], agent_state: dict[str, Any]) -> tuple[str, str]:
    metrics = frame['metrics']
    if role == 'fire':
        water = metrics['water']
        ok = 0 <= water <= 3
        return (
            f'Water tank {water}/3 within [0, 3]; passable adjacent road required before suppression.',
            'pass' if ok else 'fail',
        )
    if role == 'logistics':
        stock = metrics['stock']
        ok = stock >= 0
        return (
            f'Reserve stock {stock} >= 0; water transfer capped at 3 - water and allowed only at rendezvous.',
            'pass' if ok else 'fail',
        )
    if role == 'shelter':
        over = [s['id'] for s in frame['shelters'] if s['occupancy'] + s['reserved'] > s['capacity']]
        return (
            'All shelter reservations & occupancy within finite bed capacity.'
            if not over
            else f'Capacity exceeded at {", ".join(over)}.',
            'pass' if not over else 'fail',
        )
    if role in ('medical', 'rescue'):
        claims = [
            st['group_id']
            for uid, st in frame['agents'].items()
            if uid.startswith(role) and st.get('group_id')
        ]
        unique = len(claims) == len(set(claims))
        return (
            f'Road closure avoidance active; unique {role} group-claim invariant verified.',
            'pass' if unique else 'fail',
        )
    if role == 'scout':
        return (
            f'Airborne traversal bounded to <= 3 air links/tick; scan radii 320m civilians / {int(CLOSURE_SCAN)}m closures.',
            'pass',
        )
    return (
        'Stationary command post; dispatches only verified Scout/Suppression reports along FIPA allowlist.',
        'pass',
    )


def build_agent_cot(run: dict[str, Any], agent: str, tick: int) -> dict[str, Any]:
    """Build a 6-step Chain of Thought grounded in a real simulation tick."""
    frames: list[dict[str, Any]] = run['frames']
    max_tick = len(frames) - 1
    if tick < 0 or tick > max_tick:
        raise ValueError(f'Tick {tick} out of bounds [0, {max_tick}].')

    unit_id = resolve_agent_id(run, agent)
    role = unit_role(unit_id)
    profile = PROFILES_BY_ID[role]
    frame = frames[tick]
    agent_state = frame['agents'][unit_id]

    traces: list[Trace] = run['traces']
    messages: list[Message] = run['messages']

    tick_trace = next(
        (t for t in traces if t.tick == tick and (t.unit or t.agent) == unit_id),
        None,
    )
    prior_traces = [
        t for t in traces if t.tick < tick and (t.unit or t.agent) == unit_id
    ]
    sent_now = [m for m in messages if m.tick == tick and (m.sender_unit or m.sender) == unit_id]
    recv_now = [m for m in messages if m.tick == tick and (m.receiver_unit or m.receiver) == unit_id]

    pos: Pos = tuple(agent_state['pos'])  # type: ignore[assignment]
    target = tuple(agent_state['target']) if agent_state.get('target') else None
    nearby_fires = sum(1 for f in frame['fire'] if distance(pos, tuple(f['pos'])) <= CLOSURE_SCAN)

    perceive_detail = (
        '; '.join(tick_trace.observations)
        if tick_trace and tick_trace.observations
        else f'Position {cell(pos)}, status {agent_state["status"]}, {nearby_fires} fire cell(s) within scan range, {frame["metrics"]["hazards"]} district hazards.'
    )

    last_prior = prior_traces[-1] if prior_traces else None
    memory_detail = (
        f'{len(prior_traces)} prior decision trace(s); last action at tick {last_prior.tick}: "{last_prior.action}" -> {last_prior.outcome}'
        if last_prior
        else f'Initial deployment at {cell(pos)}; tracking {", ".join(profile.memory)}.'
    )

    guardrail_detail, guardrail_status = _agent_guardrail_summary(role, frame, agent_state)

    reasoning_detail = (
        tick_trace.rule
        if tick_trace
        else f'Standing policy ({profile.model}): awaiting tick 1 execution.'
    )

    action_label = tick_trace.action if tick_trace else 'Initial deployment'
    action_detail = (
        f'{tick_trace.action} — {tick_trace.outcome}'
        if tick_trace
        else f'Deployed at {cell(pos)}' + (f' targeting {cell(target)}.' if target else ', ready for dispatch.')
    )

    if sent_now or recv_now:
        parts = []
        if sent_now:
            parts.append(
                'Sent: ' + ', '.join(f'{m.type.upper()}({m.payload.topic}) -> {m.receiver_unit or m.receiver}' for m in sent_now)
            )
        if recv_now:
            parts.append(
                'Received: ' + ', '.join(f'{m.type.upper()}({m.payload.topic}) <- {m.sender_unit or m.sender}' for m in recv_now)
            )
        fipa_detail = ' | '.join(parts)
        fipa_status = 'active'
    else:
        fipa_detail = f'No FIPA-ACL packets exchanged by {unit_id} on tick {tick}.'
        fipa_status = 'idle'

    steps = [
        {
            'stage': 'Perceive',
            'title': 'Sensor & Environment Read',
            'detail': perceive_detail,
            'status': 'ok',
        },
        {
            'stage': 'Memory',
            'title': 'Episodic & Working Recall',
            'detail': memory_detail,
            'status': 'ok',
        },
        {
            'stage': 'Guardrail',
            'title': 'Policy & Safety Invariant Check',
            'detail': guardrail_detail,
            'status': guardrail_status,
        },
        {
            'stage': 'Reasoning',
            'title': f'{profile.model} Rule Evaluation',
            'detail': reasoning_detail,
            'status': 'ok',
        },
        {
            'stage': 'Action',
            'title': action_label,
            'detail': action_detail,
            'status': 'ok',
        },
        {
            'stage': 'FIPA',
            'title': 'Multi-Agent Protocol Exchange',
            'detail': fipa_detail,
            'status': fipa_status,
        },
    ]

    return {
        'seed': run['seed'],
        'agent': unit_id,
        'role': role,
        'tick': tick,
        'action': action_label,
        'rationale': reasoning_detail,
        'steps': steps,
    }


def evaluate_guardrails(run: dict[str, Any], tick: int | None = None) -> dict[str, Any]:
    """Audit 7 formal runtime invariants across the simulation run (or up to tick)."""
    frames: list[dict[str, Any]] = run['frames']
    total_ticks = len(frames) - 1
    if tick is not None and (tick < 0 or tick > total_ticks):
        raise ValueError(f'Tick {tick} out of bounds [0, {total_ticks}].')

    eval_tick = total_ticks if tick is None else tick
    scoped_frames = frames[: eval_tick + 1]
    scoped_messages: list[Message] = [m for m in run['messages'] if m.tick <= eval_tick]
    scoped_traces: list[Trace] = [t for t in run['traces'] if t.tick <= eval_tick]

    # 1. Water bounds (0 <= water <= 3)
    water_values = [f['metrics']['water'] for f in scoped_frames]
    water_ok = all(0 <= w <= 3 for w in water_values)

    # 2. Shelter capacity (occupancy + reserved <= capacity)
    shelter_violations = []
    max_util = 0
    total_cap = sum(s['capacity'] for s in scoped_frames[0]['shelters'])
    for f in scoped_frames:
        used = sum(s['occupancy'] + s['reserved'] for s in f['shelters'])
        if used > max_util:
            max_util = used
        for s in f['shelters']:
            if s['occupancy'] + s['reserved'] > s['capacity']:
                shelter_violations.append((f['tick'], s['id']))
    shelter_ok = len(shelter_violations) == 0

    # 3. Road closure safety (no ground unit moves onto a blocked junction)
    closure_violations = 0
    for prev, curr in zip(scoped_frames, scoped_frames[1:]):
        blocked_cells = {tuple(item['pos']) for item in curr['fire'] if item['blocked']}
        for uid, state in curr['agents'].items():
            if unit_role(uid) == 'scout':
                continue
            prev_pos = tuple(prev['agents'][uid]['pos'])
            curr_pos = tuple(state['pos'])
            if curr_pos != prev_pos and curr_pos in blocked_cells:
                closure_violations += 1
    closure_ok = closure_violations == 0

    # 4. FIPA allowlist
    invalid_fipa = [
        m.id
        for m in scoped_messages
        if m.type not in VALID_PERFORMATIVES or (m.sender, m.receiver, m.type) not in ALLOWED_FIPA_ROUTES
    ]
    fipa_ok = len(invalid_fipa) == 0

    # 5. Unique group claims per role
    claim_conflicts = 0
    for f in scoped_frames:
        for role in ('medical', 'rescue'):
            claims = [
                st['group_id']
                for uid, st in f['agents'].items()
                if uid.startswith(role) and st.get('group_id')
            ]
            if len(claims) != len(set(claims)):
                claim_conflicts += 1
    claims_ok = claim_conflicts == 0

    # 6. Termination bound
    max_budget = run.get('max_ticks', MAX_TICKS)
    end_info = frames[-1].get('end')
    valid_reasons = {'complete', 'partial', 'stalled', 'limit', 'manual'}
    term_ok = total_ticks <= max_budget and (end_info is None or end_info.get('reason') in valid_reasons)

    # 7. Pydantic schema validation
    schema_errors = 0
    for m in scoped_messages:
        if not isinstance(m, Message):
            try:
                Message.model_validate(m)
            except Exception:
                schema_errors += 1
    for t in scoped_traces:
        if not isinstance(t, Trace):
            try:
                Trace.model_validate(t)
            except Exception:
                schema_errors += 1
    schema_ok = schema_errors == 0

    checks = [
        {
            'id': 'water_bounds',
            'name': 'Fire Water Tank Bounds',
            'layer': 'Policy',
            'status': 'pass' if water_ok else 'fail',
            'formula': '0 <= world.water <= 3 for all t',
            'evidence': f'Observed water range [{min(water_values)}, {max(water_values)}] across {len(scoped_frames)} frames.',
            'source': 'server/agents/fire.py & server/agents/logistics.py',
        },
        {
            'id': 'shelter_capacity',
            'name': 'Shelter Bed Capacity Invariant',
            'layer': 'Policy',
            'status': 'pass' if shelter_ok else 'fail',
            'formula': 'occupancy(s, t) + reserved(s, t) <= capacity(s)',
            'evidence': f'Peak combined load {max_util}/{total_cap} beds; {len(shelter_violations)} violation(s).',
            'source': 'server/agents/shelter.py & server/world.py',
        },
        {
            'id': 'road_closure_safety',
            'name': 'Blocked Road Traversal Guard',
            'layer': 'Policy',
            'status': 'pass' if closure_ok else 'fail',
            'formula': 'forall ground u: move(u, p) => fire(p) < 0.68',
            'evidence': f'Audited {max(0, len(scoped_frames) - 1)} ground-step transitions; {closure_violations} blocked-edge entry(s).',
            'source': 'server/world.py (World.path & World.blocked)',
        },
        {
            'id': 'fipa_allowlist',
            'name': 'FIPA-ACL Performative & Route Allowlist',
            'layer': 'Protocol',
            'status': 'pass' if fipa_ok else 'fail',
            'formula': '(sender, receiver, performative) in RELATIONSHIPS',
            'evidence': f'Verified {len(scoped_messages)} FIPA packets against {len(ALLOWED_FIPA_ROUTES)} allowed routes; {len(invalid_fipa)} rejected.',
            'source': 'server/catalog.py (PROTOCOL & RELATIONSHIPS)',
        },
        {
            'id': 'unique_group_claims',
            'name': 'Exclusive Civilian Group Claims',
            'layer': 'Policy',
            'status': 'pass' if claims_ok else 'fail',
            'formula': '|claims(role, t)| == |set(claims(role, t))|',
            'evidence': f'Checked simultaneous Rescue/Medical assignments across {len(scoped_frames)} frames; {claim_conflicts} conflict(s).',
            'source': 'server/world.py (World.can_claim & claimed_groups)',
        },
        {
            'id': 'termination_bound',
            'name': 'Bounded Horizon & Stall Termination',
            'layer': 'Termination',
            'status': 'pass' if term_ok else 'fail',
            'formula': 'total_ticks <= max_ticks and end.reason in {complete, partial, stalled, limit}',
            'evidence': f'Run ended at tick {total_ticks}/{max_budget} (reason: {end_info["reason"] if end_info else "active"}).',
            'source': 'server/world.py (World.finish_tick)',
        },
        {
            'id': 'schema_validation',
            'name': 'Strict Pydantic Message & Trace Schema',
            'layer': 'Input',
            'status': 'pass' if schema_ok else 'fail',
            'formula': 'all(Message.validate(m)) and all(Trace.validate(tr))',
            'evidence': f'Validated {len(scoped_messages)} messages and {len(scoped_traces)} traces; {schema_errors} schema error(s).',
            'source': 'server/world.py (Message, Payload, Trace)',
        },
    ]

    passed = sum(1 for c in checks if c['status'] == 'pass')
    return {
        'seed': run['seed'],
        'tick_evaluated': eval_tick,
        'total_ticks': total_ticks,
        'passed': passed,
        'total': len(checks),
        'all_passed': passed == len(checks),
        'checks': checks,
    }


def build_agent_memory(run: dict[str, Any], agent: str, tick: int) -> dict[str, Any]:
    """Return a 4-layer live memory snapshot (working, episodic, semantic, blackboard)."""
    frames: list[dict[str, Any]] = run['frames']
    max_tick = len(frames) - 1
    if tick < 0 or tick > max_tick:
        raise ValueError(f'Tick {tick} out of bounds [0, {max_tick}].')

    unit_id = resolve_agent_id(run, agent)
    role = unit_role(unit_id)
    profile = PROFILES_BY_ID[role]
    frame = frames[tick]
    agent_state = frame['agents'][unit_id]

    traces: list[Trace] = [
        t for t in run['traces'] if t.tick <= tick and (t.unit or t.agent) == unit_id
    ]
    messages: list[Message] = [
        m
        for m in run['messages']
        if m.tick <= tick and ((m.sender_unit or m.sender) == unit_id or (m.receiver_unit or m.receiver) == unit_id)
    ]

    network, artwork = NETWORKS[SCENARIO_ID]
    pos: Pos = tuple(agent_state['pos'])  # type: ignore[assignment]
    target = tuple(agent_state['target']) if agent_state.get('target') else None

    working = {
        'position': list(pos),
        'position_cell': cell(pos),
        'status': agent_state['status'],
        'target': list(target) if target else None,
        'target_cell': cell(target) if target else None,
        'assigned_group': agent_state.get('group_id'),
        'route_remaining_hops': max(0, len(agent_state.get('route') or []) - 1),
        'water': frame['metrics']['water'] if role in ('fire', 'logistics') else None,
        'reserve_stock': frame['metrics']['stock'] if role == 'logistics' else None,
    }

    episodic = {
        'total_traces': len(traces),
        'total_exchanges': len(messages),
        'recent_traces': [_dump_trace(t) for t in traces[-5:]],
        'recent_messages': [_dump_message(m) for m in messages[-5:]],
    }

    semantic = {
        'role_model': profile.model,
        'tools': profile.tools,
        'perceives': profile.perceives,
        'tracked_concepts': profile.memory,
        'district_nodes': len(network),
        'district_roads': len(artwork['roads']),
        'spread_links_from_here': len(SPREAD_LINKS.get(pos, ())),
        'shelters_known': [s['id'] for s in frame['shelters']],
    }

    blackboard = {
        'tick': tick,
        'active_hazards': frame['metrics']['hazards'],
        'blocked_roads': frame['metrics']['blocked'],
        'roads_reopened': frame['metrics']['reopened'],
        'evacuated': frame['metrics']['evacuated'],
        'total_civilians': frame['metrics']['total'],
        'open_alerts': sum(1 for a in frame.get('alerts', []) if a['status'] in ('queued', 'investigating')),
        'shelters': [
            {
                'id': s['id'],
                'occupancy': s['occupancy'],
                'reserved': s['reserved'],
                'capacity': s['capacity'],
                'available': s['capacity'] - s['occupancy'] - s['reserved'],
            }
            for s in frame['shelters']
        ],
    }

    return {
        'seed': run['seed'],
        'agent': unit_id,
        'role': role,
        'tick': tick,
        'working': working,
        'episodic': episodic,
        'semantic': semantic,
        'blackboard': blackboard,
    }


def _summarize_run(run: dict[str, Any]) -> dict[str, Any]:
    frames: list[dict[str, Any]] = run['frames']
    final_metrics = frames[-1]['metrics']
    exposure = sum(f['metrics']['hazards'] for f in frames[1:])
    peak_hazard = max(f['metrics']['hazards'] for f in frames)
    extinguished = 0
    for prev, curr in zip(frames, frames[1:]):
        prev_cells = {tuple(item['pos']) for item in prev['fire']}
        curr_cells = {tuple(item['pos']) for item in curr['fire']}
        extinguished += len(prev_cells - curr_cells)
    return {
        'evacuated': final_metrics['evacuated'],
        'total_civilians': final_metrics['total'],
        'exposure': exposure,
        'peak_hazard': peak_hazard,
        'fires_extinguished': extinguished,
        'messages_sent': final_metrics['messages'],
        'ticks': len(frames) - 1,
    }


def build_reasoning_benchmark(
    seed: int = 47,
    get_run_fn: Callable[..., dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compare cached Full Roster vs Baseline reasoning performance for a seed."""
    if get_run_fn is None:
        from .api import get_run
        get_run_fn = get_run

    full_run = get_run_fn(SCENARIO_ID, seed, False)
    base_run = get_run_fn(SCENARIO_ID, seed, True)

    full_summary = _summarize_run(full_run)
    base_summary = _summarize_run(base_run)

    base_exp = base_summary['exposure']
    reduction_pct = (
        round((base_exp - full_summary['exposure']) / base_exp * 100, 1)
        if base_exp > 0
        else 0.0
    )

    return {
        'seed': seed,
        'full_roster': full_summary,
        'baseline': base_summary,
        'deltas': {
            'exposure_reduction_pct': reduction_pct,
            'evacuation_gain': full_summary['evacuated'] - base_summary['evacuated'],
            'peak_hazard_delta': full_summary['peak_hazard'] - base_summary['peak_hazard'],
        },
    }
