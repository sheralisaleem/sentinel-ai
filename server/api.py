from collections import OrderedDict
from dataclasses import dataclass, field
from functools import lru_cache
from statistics import mean
from threading import Lock
from typing import Any, Literal, TypedDict
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import JSONResponse
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

from .agent_directory import agent_reference
from .agents import POLICIES
from .catalog import PROFILES, PROTOCOL, RELATIONSHIPS, TRIAGE
from .course_concepts import build_reasoning_benchmark
from .districts import HEIGHT, NETWORKS, SCENARIO_ID, SCENARIOS, WIDTH, Pos
from .mcp_server import McpGuardrailError, execute_mcp_call, get_mcp_manifest
from .world import ACTIVE, MAX_CREWS, MAX_TICKS, TICKS, World

Scenario = Literal['johar-town']
app = FastAPI(title='Sentinel AI', version='1.0.0')


class State(TypedDict):
    world: World


def advance(state: State):
    state['world'].advance_hazard()
    return state


def record(state: State):
    world = state['world']
    world.finish_tick()
    return state


def actor(role):
    def act(state: State):
        world = state['world']
        if role in {'medical', 'rescue'}:
            for unit in world.units.get(role, ()):
                POLICIES[role](world, unit)
        elif role in world.agents:
            POLICIES[role](world)
        return state
    return act


graph = StateGraph(State)
graph.add_node('hazard', advance)
for role in ACTIVE:
    graph.add_node(role, actor(role))
graph.add_node('record', record)
chain = (START, 'hazard', *ACTIVE, 'record', END)
for source, target in zip(chain, chain[1:]):
    graph.add_edge(source, target)
simulation = graph.compile()


def advance_tick(world: World):
    simulation.invoke({'world': world})


def simulate(scenario: Scenario, seed: int, baseline=False, origin: Pos | None = None, medical_units: int = 1, rescue_units: int = 1, max_ticks: int = TICKS):
    world = World(scenario, seed, baseline, origin, medical_units, rescue_units)
    world.limit = max_ticks
    while not world.frames[-1].get("end"):
        advance_tick(world)
    return world


class StartRun(BaseModel):
    max_ticks: int = Field(default=TICKS, ge=1, le=MAX_TICKS)
    scenario: Scenario = SCENARIO_ID
    seed: int = Field(default=47, ge=0, le=1000000)
    origin: Pos | None = None
    medical_units: int = Field(default=1, ge=1, le=MAX_CREWS)
    rescue_units: int = Field(default=1, ge=1, le=MAX_CREWS)


def validate_origin(scenario: Scenario, origin: Pos | None):
    if origin is not None and origin not in NETWORKS[scenario][0]:
        raise HTTPException(422, 'Select a fire origin on the district road network.')
    return origin


def query_origin(scenario: Scenario, value: str | None):
    if value is None:
        return None
    x, y = value.split(',')
    return validate_origin(scenario, (int(x), int(y)))


class TickRequest(BaseModel):
    tick: int = Field(ge=1, le=MAX_TICKS)


@dataclass
class LiveRun:
    world: World
    lock: Lock = field(default_factory=Lock)


live_runs: OrderedDict[str, LiveRun] = OrderedDict()
live_runs_lock = Lock()


@app.post('/api/sessions', status_code=201)
def start_run(request: StartRun):
    session = uuid4().hex
    world = World(request.scenario, request.seed, False, validate_origin(request.scenario, request.origin), request.medical_units, request.rescue_units)
    world.limit = request.max_ticks
    with live_runs_lock:
        live_runs[session] = LiveRun(world)
        if len(live_runs) > 24:
            live_runs.popitem(last=False)
    return {'session': session, 'frame': world.frames[0]}


@app.post('/api/sessions/{session}/tick')
def next_tick(session: str, request: TickRequest):
    with live_runs_lock:
        run = live_runs.get(session)
        if run is None:
            raise HTTPException(404, 'This live session ended. Reset the scenario to start again.')
        live_runs.move_to_end(session)
    with run.lock:
        world = run.world
        if request.tick > world.tick + 1:
            raise HTTPException(409, 'A live run must advance one tick at a time.')
        if request.tick == world.tick + 1:
            if world.frames[-1].get("end"):
                raise HTTPException(409, "This run has ended.")
            advance_tick(world)
        return {'frame': world.frames[request.tick],
                'messages': [message for message in world.messages if message.tick == request.tick],
                'traces': [trace for trace in world.traces if trace.tick == request.tick]}


@app.get('/api/health')
def health():
    return {'status': 'ok'}


@app.get('/api/catalog')
def catalog():
    return {'roles': PROFILES, 'protocol': PROTOCOL, 'triage': TRIAGE, 'scheduler': ACTIVE,
            'dimensions': [WIDTH, HEIGHT], 'ticks': TICKS,
            'scenarios': [{'id': id, 'name': value.name, 'code': value.code, 'spread': value.spread, 'map': NETWORKS[id][1]}
                          for id, value in SCENARIOS.items()],
            'relationships': [{'from': sender, 'to': receiver, 'type': type, 'summary': summary}
                              for sender, receiver, type, summary in RELATIONSHIPS]}


@app.get('/api/agent-directory')
def agent_directory():
    return agent_reference()


@lru_cache(maxsize=24)
def get_run(scenario: Scenario, seed: int, baseline: bool, origin: Pos | None = None, medical_units: int = 1, rescue_units: int = 1, max_ticks: int = TICKS):
    return simulate(scenario, seed, baseline, origin, medical_units, rescue_units, max_ticks).export()


@app.get('/api/run')
def run(scenario: Scenario = SCENARIO_ID, seed: int = Query(47, ge=0, le=1000000), baseline: bool = False,
        origin: str | None = Query(None, pattern=r'^\d{1,3},\d{1,3}$'),
        medical_units: int = Query(1, ge=1, le=MAX_CREWS), rescue_units: int = Query(1, ge=1, le=MAX_CREWS), max_ticks: int = Query(TICKS, ge=1, le=MAX_TICKS)):
    return get_run(scenario, seed, baseline, query_origin(scenario, origin), medical_units, rescue_units, max_ticks)


@app.get('/api/evaluate')
def evaluate(scenario: Scenario = SCENARIO_ID, seed: int = Query(47, ge=0, le=1000000), trials: int = Query(8, ge=1, le=24),
             origin: str | None = Query(None, pattern=r'^\d{1,3},\d{1,3}$'),
             medical_units: int = Query(1, ge=1, le=MAX_CREWS), rescue_units: int = Query(1, ge=1, le=MAX_CREWS), max_ticks: int = Query(TICKS, ge=1, le=MAX_TICKS)):
    selected_origin = query_origin(scenario, origin)
    rows = []
    first_seed = min(seed, 1000001 - trials)
    for value in range(first_seed, first_seed + trials):
        row = {'seed': value}
        for group, baseline in (('full', False), ('baseline', True)):
            history = get_run(scenario, value, baseline, selected_origin, medical_units if not baseline else 1,
                              rescue_units if not baseline else 1, max_ticks)['frames']
            metrics = history[-1]['metrics']
            row[group] = {**metrics, 'duration': len(history)-1, 'reason': history[-1]['end']['reason'], 'exposure': sum(frame['metrics']['hazards'] for frame in history[1:])}
        rows.append(row)
    means = {group: {metric: round(mean(row[group][metric] for row in rows), 2)
                     for metric in ('evacuated', 'exposure', 'messages', 'reopened')} for group in ('full', 'baseline')}
    return {'max_ticks': max_ticks, 'scenario': scenario, 'origin': selected_origin, 'medical_units': medical_units, 'rescue_units': rescue_units,
            'trials': trials, 'rows': rows, 'means': means}


class McpCallRequest(BaseModel):
    method: str
    name: str | None = None
    arguments: dict[str, Any] | None = None
    uri: str | None = None


@app.get('/api/mcp/manifest')
def mcp_manifest():
    return get_mcp_manifest()


@app.post('/api/mcp/call')
def mcp_call(request: McpCallRequest):
    try:
        return execute_mcp_call(
            request.method,
            name=request.name,
            arguments=request.arguments,
            uri=request.uri,
            get_run_fn=get_run,
        )
    except McpGuardrailError as exc:
        return JSONResponse(
            status_code=422,
            content={
                'error': 'mcp_guardrail_violation',
                'guardrail': exc.guardrail,
                'message': exc.message,
            },
        )


@app.get('/api/course/reasoning-benchmark')
def course_reasoning_benchmark(seed: int = Query(47, ge=0, le=1000000)):
    return build_reasoning_benchmark(seed=seed, get_run_fn=get_run)
