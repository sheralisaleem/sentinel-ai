from collections import deque
from dataclasses import dataclass, field
from random import Random
from typing import Any, Literal

from pydantic import BaseModel, Field

from .catalog import PROFILES, Performative, Role
from .districts import NETWORKS, SCENARIOS, Pos, nearby

TICKS = 48
ACTIVE = ('scout', 'command', 'fire', 'logistics', 'rescue', 'medical', 'shelter')
BASELINE_ROLES = frozenset(('command', 'scout', 'medical'))


class Payload(BaseModel):
    topic: str
    group_id: str | None = None
    location: Pos | None = None
    people: int | None = None
    severity: int | None = None
    amount: int | None = None
    site_id: str | None = None
    reason: str | None = None
    intensity: float | None = None


class Message(BaseModel):
    id: str
    tick: int
    sender: Role
    receiver: Role
    type: Performative
    summary: str
    correlation_id: str
    payload: Payload


class Trace(BaseModel):
    agent: Role
    tick: int
    observations: list[str]
    rule: str
    action: str
    outcome: str
    evidence: list[str] = Field(default_factory=list)


@dataclass
class Agent:
    pos: Pos
    status: str = 'Ready'
    target: Pos | None = None


@dataclass
class Group:
    id: str
    pos: Pos
    size: int
    severity: int
    status: Literal['trapped', 'extracted', 'in_transit', 'evacuated'] = 'trapped'
    seen: bool = False


@dataclass
class Site:
    pos: Pos
    capacity: int
    occupancy: int = 0
    reserved: dict[str, int] = field(default_factory=dict)

    @property
    def available(self):
        return self.capacity - self.occupancy - sum(self.reserved.values())


def distance(a: Pos, b: Pos):
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def cell(pos: Pos):
    return f'{chr(65 + pos[1])}{pos[0] + 1:02}'


class World:
    def __init__(self, scenario: str, seed: int, baseline: bool):
        self.scenario = scenario
        self.seed = seed
        self.baseline = baseline
        self.tick = 0
        self.rng = Random(seed)
        settings = SCENARIOS[scenario]
        self.roads, _ = NETWORKS[scenario]
        self.spread = settings.spread
        self.fire = {pos: 0.67 + self.rng.random() * 0.15 for pos in settings.ignition}
        self.ever_burned = set(self.fire)
        self.groups = {group.id: group for group in [
            Group('C-01', (7, 2), 5, 3), Group('C-02', (4, 5), 4, 2), Group('C-03', (8, 5), 3, 1),
            Group('C-04', (3, 3), 4, 2), Group('C-05', (6, 1), 5, 3), Group('C-06', (9, 4), 3, 1),
        ]}
        self.agents = {role: Agent(pos) for role, pos in zip(
            ('command', 'scout', 'medical', 'fire', 'logistics', 'shelter', 'rescue'),
            ((1, 6), (3, 2), (3, 6), (4, 3), (3, 5), (1, 1), (6, 6)), strict=True)
            if not baseline or role in BASELINE_ROLES}
        self.sites = {settings.shelters[0]: Site((1, 1), 10), settings.shelters[1]: Site((10, 6), 18)}
        self.fire_reports: list[Pos] = []
        self.reported_fire: set[Pos] = set()
        self.assigned_fire: set[Pos] = set()
        self.dispatched: set[str] = set()
        self.water = 3
        self.stock = 18
        self.patrol = 0
        self.medical_group: str | None = None
        self.rescue_group: str | None = None
        self.logistics_job: Message | None = None
        self.refill: Message | None = None
        self.queries: set[str] = set()
        self.admissions: set[str] = set()
        self.formerly_blocked: set[Pos] = set()
        self.messages: list[Message] = []
        self.traces: list[Trace] = []
        self.frames = [self.snapshot()]

    def blocked(self, pos: Pos):
        return self.fire.get(pos, 0) >= 0.68

    def neighbors(self, pos: Pos):
        return self.roads[pos]

    def path(self, start: Pos, target: Pos, airborne=False):
        paths = {start: [start]}
        queue = deque([start])
        while queue:
            current = queue.popleft()
            if current == target:
                return paths[current]
            for neighbor in nearby(current) if airborne else self.neighbors(current):
                if neighbor not in paths and (airborne or not self.blocked(neighbor)):
                    paths[neighbor] = [*paths[current], neighbor]
                    queue.append(neighbor)
        return []

    def move(self, role: Role, target: Pos, airborne=False):
        agent = self.agents[role]
        agent.target = target
        route = self.path(agent.pos, target, airborne)
        if len(route) > 1:
            agent.pos = route[1]
            return f'Moved to {cell(agent.pos)} toward {cell(target)}.'
        if route:
            return f'At {cell(target)}.'
        return f'Road closures prevent access to {cell(target)}.'

    def send(self, sender: Role, receiver: Role, type: Performative, summary: str,
             topic: str, reply: Message | None = None, **details: Any):
        id = f'MSG-{len(self.messages) + 1:04}'
        message = Message(id=id, tick=self.tick, sender=sender, receiver=receiver, type=type, summary=summary,
                          correlation_id=reply.correlation_id if reply else id,
                          payload=Payload(topic=topic, **details))
        self.messages.append(message)
        return message

    def inbox(self, role: Role, topic: str):
        return [message for message in self.messages if message.receiver == role and message.payload.topic == topic]

    def trace(self, role: Role, status: str, observations: list[str], rule: str, action: str, outcome: str, evidence=()):
        self.agents[role].status = status
        self.traces.append(Trace(agent=role, tick=self.tick, observations=observations, rule=rule,
                                 action=action, outcome=outcome, evidence=list(evidence)))

    def advance_hazard(self):
        self.tick += 1
        ignition = {}
        for pos, intensity in sorted(self.fire.items()):
            if self.tick % 4 == 0:
                self.fire[pos] = min(1.0, intensity + 0.035)
            if intensity >= 0.55:
                for neighbor in nearby(pos):
                    if self.scenario == 'harbor' and (pos[0] < 7) != (neighbor[0] < 7):
                        continue
                    if neighbor not in self.fire and self.rng.random() < self.spread * intensity:
                        ignition[neighbor] = 0.34
        self.fire.update(ignition)
        self.ever_burned.update(ignition)

    def snapshot(self):
        return {
            'tick': self.tick,
            'agents': {role: {'pos': agent.pos, 'status': agent.status, 'target': agent.target}
                       for role, agent in self.agents.items()},
            'fire': [{'pos': pos, 'intensity': round(level, 2), 'blocked': self.blocked(pos)}
                     for pos, level in sorted(self.fire.items())],
            'groups': [{'id': group.id, 'pos': group.pos, 'size': group.size, 'severity': group.severity,
                        'status': group.status, 'seen': group.seen} for group in self.groups.values()],
            'shelters': [{'id': id, 'pos': site.pos, 'capacity': site.capacity, 'occupancy': site.occupancy,
                          'reserved': sum(site.reserved.values())} for id, site in self.sites.items()],
            'metrics': {'evacuated': sum(g.size for g in self.groups.values() if g.status == 'evacuated'),
                        'total': sum(g.size for g in self.groups.values()), 'hazards': len(self.fire),
                        'blocked': sum(self.blocked(pos) for pos in self.fire), 'messages': len(self.messages),
                        'reopened': len(self.formerly_blocked), 'water': self.water, 'stock': self.stock},
        }

    def export(self):
        return {'scenario': self.scenario, 'seed': self.seed, 'baseline': self.baseline, 'frames': self.frames,
                'messages': self.messages, 'traces': self.traces, 'profiles': PROFILES}
