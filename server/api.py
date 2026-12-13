from collections import OrderedDict
from dataclasses import dataclass, field
from functools import lru_cache
from statistics import mean
from threading import Lock
from typing import Literal, TypedDict
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

from .agent_directory import agent_reference
from .catalog import PROFILES, PROTOCOL, RELATIONSHIPS, TRIAGE
from .districts import HEIGHT, NETWORKS, SCENARIOS, WIDTH
from .policies import POLICIES
from .world import ACTIVE, TICKS, World

Scenario = Literal['ember', 'crosswind', 'harbor']
app = FastAPI(title='Sentinel AI', version='1.0.0')


class State(TypedDict):
    world: World


def advance(state: State):
    state['world'].advance_hazard()
    return state


def record(state: State):
    world = state['world']
    world.frames.append(world.snapshot())
    return state


def actor(role):
    def act(state: State):
        world = state['world']
        if role in world.agents:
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


def simulate(scenario: Scenario, seed: int, baseline=False):
    world = World(scenario, seed, baseline)
    for _ in range(TICKS):
        advance_tick(world)
    return world


class StartRun(BaseModel):
    scenario: Scenario = 'ember'
    seed: int = Field(default=47, ge=0, le=1000000)


class TickRequest(BaseModel):
    tick: int = Field(ge=1, le=TICKS)


@dataclass
class LiveRun:
    world: World
    lock: Lock = field(default_factory=Lock)


live_runs: OrderedDict[str, LiveRun] = OrderedDict()
live_runs_lock = Lock()


@app.post('/api/sessions', status_code=201)
def start_run(request: StartRun):
    session = uuid4().hex
    world = World(request.scenario, request.seed, False)
    with live_runs_lock:
        live_runs[session] = LiveRun(world)
        if len(live_runs) > 128:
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
def get_run(scenario: Scenario, seed: int, baseline: bool):
    return simulate(scenario, seed, baseline).export()


@app.get('/api/run')
def run(scenario: Scenario = 'ember', seed: int = Query(47, ge=0, le=1000000), baseline: bool = False):
    return get_run(scenario, seed, baseline)


@app.get('/api/evaluate')
def evaluate(scenario: Scenario = 'ember', seed: int = Query(47, ge=0, le=1000000), trials: int = Query(8, ge=2, le=24)):
    rows = []
    for value in range(seed, seed + trials):
        row = {'seed': value}
        for group, baseline in (('full', False), ('baseline', True)):
            history = get_run(scenario, value, baseline)['frames']
            metrics = history[-1]['metrics']
            row[group] = {**metrics, 'exposure': sum(frame['metrics']['hazards'] for frame in history[1:])}
        rows.append(row)
    means = {group: {metric: round(mean(row[group][metric] for row in rows), 2)
                     for metric in ('evacuated', 'exposure', 'messages', 'reopened')} for group in ('full', 'baseline')}
    return {'scenario': scenario, 'trials': trials, 'rows': rows, 'means': means}
