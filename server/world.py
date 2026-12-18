from heapq import heappop, heappush
from dataclasses import dataclass, field
from random import Random
from typing import Any, Literal, cast

from pydantic import BaseModel, Field

from .catalog import PROFILES, Performative, Role
from .districts import AIR_COSTS, AIR_LINKS, NETWORKS, ROAD_COSTS, SCENARIOS, SPREAD_LINKS, Pos, distance, group_positions, incident_deployment, nearest_road, point

TICKS = 240
MAX_TICKS = 480
ACTIVE = ('scout', 'command', 'fire', 'logistics', 'rescue', 'medical', 'shelter')
BASELINE_ROLES = frozenset(('command', 'scout', 'medical'))
MAX_CREWS = 3


def unit_role(unit: str) -> Role:
    return cast(Role, unit.split('-', 1)[0])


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
    sender_unit: str | None = None
    receiver_unit: str | None = None
    type: Performative
    summary: str
    correlation_id: str
    payload: Payload


class Trace(BaseModel):
    agent: Role
    unit: str | None = None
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
    route: tuple[Pos, ...] = ()
    group_id: str | None = None


@dataclass
class Group:
    id: str
    pos: Pos
    size: int
    severity: int
    status: Literal['trapped', 'extracted', 'in_transit', 'evacuated'] = 'trapped'
    seen: bool = False


@dataclass
class Call:
    id: str
    kind: Literal['fire', 'civilians', 'closure']
    pos: Pos
    received_tick: int
    group_id: str | None = None
    severity: int = 0
    status: Literal['queued', 'investigating', 'confirmed', 'clear'] = 'queued'

    @property
    def priority(self):
        return {'fire': 3, 'civilians': self.severity + 1, 'closure': 1}[self.kind]


@dataclass
class Site:
    pos: Pos
    capacity: int
    occupancy: int = 0
    reserved: dict[str, int] = field(default_factory=dict)

    @property
    def available(self):
        return self.capacity - self.occupancy - sum(self.reserved.values())


def cell(pos: Pos):
    return f'{chr(65 + pos[1])}{pos[0] + 1:02}'


class World:
    def __init__(self, scenario: str, seed: int, baseline: bool, origin: Pos | None = None, medical_units: int = 1, rescue_units: int = 1):
        self.scenario = scenario
        self.seed = seed
        self.baseline = baseline
        self.origin = origin
        self.medical_units = medical_units
        self.rescue_units = rescue_units
        self.tick = 0
        self.limit = TICKS
        self.last_progress = 0
        self.staging = set()
        self.priority_roads = set()
        self.rng = Random(seed)
        settings = SCENARIOS[scenario]
        self.roads, _ = NETWORKS[scenario]
        self._paths: dict[tuple, tuple[dict[Pos, Pos | None], dict[Pos, float], list[tuple[float, Pos]], set[Pos]]] = {}
        self.spread = settings.spread
        ignition = (origin,) if origin is not None else settings.ignition
        self.fire = {pos: 0.67 + self.rng.random() * 0.15 for pos in ignition}
        self.ever_burned = set(self.fire)
        self.fire_sources: dict[Pos, Pos] = {}
        positions = group_positions(settings, origin)
        self.groups = {f'C-{index:02}': Group(f'C-{index:02}', pos, size, severity)
                       for index, (pos, (size, severity)) in enumerate(zip(positions, ((5, 3), (4, 2), (3, 1), (4, 2), (5, 3), (3, 1)), strict=True), 1)}
        deployment = settings.starting_agents if origin is None else incident_deployment(scenario, origin)
        self.agents = {role: Agent(pos) for role, pos in zip(
            ('command', 'scout', 'medical', 'fire', 'logistics', 'shelter', 'rescue'),
            deployment, strict=True)
            if not baseline or role in BASELINE_ROLES}
        self.sites = {name: Site(pos, capacity) for name, pos, capacity in settings.shelters}
        self.units = {role: (role,) for role in self.agents}
        if not baseline:
            reserved = {*(agent.pos for agent in self.agents.values()), *positions, *self.fire}
            staging = [settings.shelters[1][1], settings.shelters[-1][1]]
            for role, count in (('medical', medical_units), ('rescue', rescue_units)):
                self.units[role] = (role, *(f'{role}-{number}' for number in range(2, count + 1)))
                for unit, anchor in zip(self.units[role][1:], staging):
                    pos = nearest_road(*point(anchor), excluded=reserved)
                    self.agents[unit] = Agent(pos)
                    reserved.add(pos)
        self.fire_reports: list[Pos] = []
        self.reported_fire: set[Pos] = set()
        self.observed_fire: set[Pos] = set()
        self.assigned_fire: set[Pos] = set()
        self.dispatched: set[str] = set()
        self.water = 3
        self.stock = 18
        self.calls = {f'fire:{cell(pos)}': Call(f'fire:{cell(pos)}', 'fire', pos, 0) for pos in ignition}
        self.active_call: str | None = None
        self.logistics_job: Message | None = None
        self.refill: Message | None = None
        self.queries: set[str] = set()
        self.admissions: set[str] = set()
        self.formerly_blocked: set[Pos] = set()
        self.messages: list[Message] = []
        self.traces: list[Trace] = []
        self.frames = [self.snapshot()]

    def receive_calls(self):
        # Dispatch gets simulated location reports, which the Scout verifies from the air.
        for index, group in enumerate(self.groups.values()):
            if self.tick == 2 + index and not group.seen and group.id not in self.calls:
                self.calls[group.id] = Call(group.id, 'civilians', group.pos, self.tick, group.id, group.severity)
        for pos in sorted(self.fire):
            id = f'closure:{cell(pos)}'
            if (self.blocked(pos) and id not in self.calls and pos not in self.reported_fire
                    and f'fire:{cell(pos)}' not in self.calls):
                self.calls[id] = Call(id, 'closure', pos, self.tick)

    def blocked(self, pos: Pos):
        return self.fire.get(pos, 0) >= 0.68

    def neighbors(self, pos: Pos):
        return self.roads[pos]

    def _search(self, start: Pos, target: Pos, airborne=False):
        blocked = frozenset() if airborne else frozenset(pos for pos in self.fire if self.blocked(pos))
        if target in blocked and target != start:
            return None, float('inf')
        hazards = () if airborne else tuple(sorted((pos, round(intensity, 2)) for pos, intensity in self.fire.items() if pos not in blocked))
        key = (start, airborne, blocked, hazards)
        # Resume Dijkstra for the next query from this origin. Ground vehicles prefer
        # arterial boulevards (ROAD_COSTS) and detour around active unblocked fires.
        if key not in self._paths:
            self._paths[key] = ({start: None}, {start: 0.0}, [(0.0, start)], set())
        parents, best_cost, heap, settled = self._paths[key]
        roads = AIR_LINKS if airborne else self.roads
        edge_costs = AIR_COSTS if airborne else ROAD_COSTS
        fire_map = None if airborne else self.fire
        while heap and target not in settled:
            cost, current = heappop(heap)
            if current in settled:
                continue
            settled.add(current)
            if current == target:
                break
            for neighbor in roads[current]:
                if neighbor in settled or neighbor in blocked:
                    continue
                step = edge_costs.get((current, neighbor))
                if step is None:
                    step = distance(current, neighbor)
                if fire_map and neighbor in fire_map and neighbor != target:
                    step += 420.0 * fire_map[neighbor]
                next_cost = cost + step
                if next_cost < best_cost.get(neighbor, float('inf')):
                    best_cost[neighbor] = next_cost
                    parents[neighbor] = current
                    heappush(heap, (next_cost, neighbor))
        if target not in settled:
            return None, float('inf')
        return parents, best_cost[target]

    def path(self, start: Pos, target: Pos, airborne=False):
        parents, _ = self._search(start, target, airborne)
        if parents is None:
            return []
        route = [target]
        while (parent := parents[route[-1]]) is not None:
            route.append(parent)
        route.reverse()
        return route

    def route_cost(self, start: Pos, target: Pos, airborne=False):
        _, cost = self._search(start, target, airborne)
        return cost

    def move(self, role: str, target: Pos, airborne=False, steps=1):
        agent = self.agents[role]
        agent.target = target
        route = self.path(agent.pos, target, airborne)
        if len(route) > 1:
            end = min(steps, len(route) - 1)
            agent.pos = route[end]
            agent.route = tuple(route[end:])
            return f'Moved to {cell(agent.pos)} toward {cell(target)}.'
        if route:
            return f'At {cell(target)}.'
        return f'Road closures prevent access to {cell(target)}.'

    def send(self, sender: str, receiver: str, type: Performative, summary: str,
             topic: str, reply: Message | None = None, **details: Any):
        id = f'MSG-{len(self.messages) + 1:04}'
        author = unit_role(sender)
        recipient = unit_role(receiver)
        message = Message(id=id, tick=self.tick, sender=author, receiver=recipient, type=type, summary=summary,
                          sender_unit=sender if sender != author else None, receiver_unit=receiver if receiver != recipient else None,
                          correlation_id=reply.correlation_id if reply else id,
                          payload=Payload(topic=topic, **details))
        self.messages.append(message)
        return message

    def inbox(self, unit: str, topic: str, *, shared=False):
        recipient = unit_role(unit) if shared else unit
        return [message for message in self.messages if (message.receiver_unit or message.receiver) == recipient and message.payload.topic == topic]

    def claimed_groups(self, unit: str):
        return {self.agents[peer].group_id for peer in self.units[unit_role(unit)] if peer != unit}

    def pickup_distance(self, unit: str, target: Pos):
        return self.route_cost(self.agents[unit].pos, target)

    def can_claim(self, unit: str, group: Group):
        pool = self.units[unit_role(unit)]
        own = self.pickup_distance(unit, group.pos)
        return all(
            (own, pool.index(unit)) <= (self.pickup_distance(peer, group.pos), index)
            for index, peer in enumerate(pool)
            if peer != unit and self.agents[peer].group_id is None
        )

    def trace(self, role: str, status: str, observations: list[str], rule: str, action: str, outcome: str, evidence=()):
        self.agents[role].status = status
        author = unit_role(role)
        self.traces.append(Trace(agent=author, unit=role if role != author else None, tick=self.tick, observations=observations, rule=rule,
                                 action=action, outcome=outcome, evidence=list(evidence)))

    def advance_hazard(self):
        self.tick += 1
        self.staging.clear()
        self._paths.clear()
        for agent in self.agents.values():
            agent.route = ()
        if self.origin is not None:
            self.advance_selected_fire()
            return

        ignition = {}
        for pos, intensity in sorted(self.fire.items()):
            if self.tick % 4 == 0:
                self.fire[pos] = min(1.0, intensity + 0.035)
            if intensity >= 0.55:
                for neighbor in SPREAD_LINKS[pos]:
                    if neighbor not in self.fire and self.rng.random() < self.spread * intensity:
                        ignition[neighbor] = 0.34
                        self.fire_sources[neighbor] = pos
        self.fire.update(ignition)
        self.ever_burned.update(ignition)

    def advance_selected_fire(self):
        if self.tick % 4 == 0:
            for pos, intensity in self.fire.items():
                self.fire[pos] = min(1.0, intensity + 0.09)
        if self.tick % 2 == 0:
            return

        # Advance one connected patch per spread tick. Favor open space so a single origin
        # produces a visible front even when some neighboring junctions are very close.
        frontier: dict[Pos, list[Pos]] = {}
        for source, intensity in sorted(self.fire.items()):
            if intensity < 0.55:
                continue
            for neighbor in sorted(set(SPREAD_LINKS[source]).union(self.roads[source])):
                if neighbor not in self.ever_burned:
                    frontier.setdefault(neighbor, []).append(source)
        if not frontier:
            return

        def expansion(pos: Pos):
            spacing = min(distance(pos, burned) for burned in self.ever_burned)
            return spacing * self.rng.uniform(0.8, 1.2)

        target = max(frontier, key=expansion)
        source = min(frontier[target], key=lambda pos: distance(pos, target))
        self.fire[target] = 0.49
        self.fire_sources[target] = source
        self.ever_burned.add(target)

    def finish_tick(self):
        frame = self.snapshot()
        previous = self.frames[-1]
        # Do not count patrols, repeated messages, or fire growth as evacuation progress.
        if (previous['groups'] != frame['groups'] or previous['shelters'] != frame['shelters']
                or previous['metrics']['reopened'] != frame['metrics']['reopened']
                or any(agent.pos != previous['agents'][unit]['pos'] for unit, agent in self.agents.items()
                       if unit_role(unit) in ('medical', 'rescue'))):
            self.last_progress = self.tick
        remaining = [g for g in self.groups.values() if g.status != 'evacuated']
        reason = None
        if not remaining:
            reason = 'complete'
        elif self.tick - self.last_progress >= 24:
            reason = 'stalled'
        elif self.tick >= self.limit:
            reason = 'limit'
        if reason:
            reasons = {g.id: self.explain(g) for g in remaining}
            if reason == 'stalled' and (self.baseline or self.water + self.stock == 0) and all(
                    'No open route' in detail or 'No shelter space' in detail for detail in reasons.values()):
                reason = 'partial'
            frame['end'] = {'reason': reason, 'groups': reasons}
        self.frames.append(frame)

    def explain(self, group):
        if not group.seen:
            return 'Awaiting Scout verification'
        if group.status == 'in_transit':
            unit = next(a for key, a in self.agents.items() if key.startswith('medical') and a.group_id == group.id)
            places = [site for site in self.sites.values()
                      if site.available + site.reserved.get(group.id, 0) >= group.size]
            if not places:
                return 'No shelter space for the whole group'
            if not any(self.path(unit.pos, site.pos) for site in places):
                return 'No open route to a shelter with space'
            return 'In transport or awaiting a reservation'
        role = 'rescue' if group.status == 'trapped' and not self.baseline else 'medical'
        if not any(self.path(self.agents[key].pos, group.pos) for key in self.units[role]):
            return f'No open route from {role.title()} to the group'
        return f'Waiting for {role.title()} at {cell(group.pos)}'

    def snapshot(self):
        return {
            'tick': self.tick,
            'agents': {role: {'pos': agent.pos, 'status': agent.status, 'target': agent.target, 'route': agent.route, 'group_id': agent.group_id}
                       for role, agent in self.agents.items()},
            'fire': [{'pos': pos, 'intensity': round(level, 2), 'blocked': self.blocked(pos), 'source': self.fire_sources.get(pos)}
                     for pos, level in sorted(self.fire.items())],
            'groups': [{'id': group.id, 'pos': group.pos, 'size': group.size, 'severity': group.severity,
                        'status': group.status, 'seen': group.seen} for group in self.groups.values()],
            'shelters': [{'id': id, 'pos': site.pos, 'capacity': site.capacity, 'occupancy': site.occupancy,
                          'reserved': sum(site.reserved.values())} for id, site in self.sites.items()],
            'alerts': [vars(call).copy() for call in self.calls.values()],
            'metrics': {'evacuated': sum(g.size for g in self.groups.values() if g.status == 'evacuated'),
                        'total': sum(g.size for g in self.groups.values()), 'hazards': len(self.fire),
                        'blocked': sum(self.blocked(pos) for pos in self.fire), 'messages': len(self.messages),
                        'reopened': len(self.formerly_blocked), 'water': self.water, 'stock': self.stock},
        }

    def export(self):
        return {'max_ticks': self.limit, 'scenario': self.scenario, 'seed': self.seed, 'baseline': self.baseline, 'origin': self.origin,
                'medical_units': self.medical_units, 'rescue_units': self.rescue_units, 'frames': self.frames,
                'messages': self.messages, 'traces': self.traces, 'profiles': PROFILES}
