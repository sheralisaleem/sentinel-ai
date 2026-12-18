import json
import math
from collections import defaultdict, deque
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

Pos = tuple[int, int]
SCENARIO_ID = 'johar-town'

_asset = Path(__file__).resolve().parents[1] / 'public' / 'maps' / 'johar-town.json'
artwork = json.loads(_asset.read_text(encoding='utf-8'))
WIDTH = artwork['columns']
HEIGHT = math.ceil(len(artwork['points']) / WIDTH)
CIVILIAN_SCAN = 320
CLOSURE_SCAN = 220


@dataclass(frozen=True)
class District:
    name: str
    code: str
    ignition: tuple[Pos, ...]
    spread: float
    groups: tuple[Pos, ...]
    starting_agents: tuple[Pos, ...]
    shelters: tuple[tuple[str, Pos, int], ...]


def point(pos: Pos):
    return artwork['points'][pos[1] * WIDTH + pos[0]]


def distance(a: Pos, b: Pos):
    return math.dist(point(a), point(b)) * artwork['metersPerUnit']


cells = [(index % WIDTH, index // WIDTH) for index in range(len(artwork['points']))]
arterial_cells = sorted({tuple(road[end]) for road in artwork['roads'] if road['kind'] == 'arterial' for end in ('a', 'b')})


def nearest_road(x, y, excluded=(), *, candidates=cells):
    return min((pos for pos in candidates if pos not in excluded), key=lambda pos: math.dist((x, y), point(pos)))


# Exercise anchors use projected map coordinates.
_groups = tuple(nearest_road(*location, candidates=arterial_cells) for location in ((562, 533), (606, 528), (831, 312), (243, 263), (425, 589), (725, 500)))
# Roadside intake points along Sher Ali Road, Firdousi Avenue by the hospital, and the east arterial.
_sites = (
    ('West Relief Point', nearest_road(182, 305, candidates=arterial_cells), 10),
    ('Shaukat Khanum', nearest_road(531, 564, candidates=arterial_cells), 10),
    ('East Relief Point', nearest_road(857, 408, candidates=arterial_cells), 8),
)
_agents = (*(nearest_road(*location) for location in ((234, 250), (595, 459), (579, 545), (612, 410), (685, 422))),
           _sites[0][1], nearest_road(564, 520))
_ignition = []
for location in ((817, 286), (620, 371), (606, 404), (262, 331)):
    _ignition.append(nearest_road(*location, excluded=(*_groups, *_agents, *_ignition, *[site[1] for site in _sites])))

SCENARIOS = {SCENARIO_ID: District('Johar Town', 'Lahore', tuple(_ignition), .045, _groups, _agents, _sites)}

_ground = {cell: set() for cell in cells}
_road_weight = {'arterial': 0.78, 'local': 1.0, 'service': 1.25, 'path': 1.55}
ROAD_COSTS: dict[tuple[Pos, Pos], float] = {}
for edge in artwork['roads']:
    a, b = tuple(edge['a']), tuple(edge['b'])
    _ground[a].add(b)
    _ground[b].add(a)
    cost = distance(a, b) * _road_weight.get(edge.get('kind', 'local'), 1.0)
    if (a, b) not in ROAD_COSTS or cost < ROAD_COSTS[(a, b)]:
        ROAD_COSTS[(a, b)] = cost
        ROAD_COSTS[(b, a)] = cost

_air = {cell: set(neighbors) for cell, neighbors in _ground.items()}
_local = {cell: [] for cell in cells}
_buckets = defaultdict(list)
_bucket_size = 180 / artwork['metersPerUnit']
for a in cells:
    x, y = (math.floor(value / _bucket_size) for value in point(a))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for b in _buckets.get((x + dx, y + dy), ()):
                separation = distance(a, b)
                if separation <= 180:
                    _air[a].add(b)
                    _air[b].add(a)
                if separation <= 120:
                    _local[a].append((separation, b))
                    _local[b].append((separation, a))
    _buckets[x, y].append(a)

_fire = {cell: set() for cell in cells}
for cell, candidates in _local.items():
    for _, neighbor in sorted(candidates)[:4]:
        _fire[cell].add(neighbor)
        _fire[neighbor].add(cell)

AIR_LINKS = {cell: tuple(sorted(neighbors)) for cell, neighbors in _air.items()}
AIR_COSTS: dict[tuple[Pos, Pos], float] = {
    (a, b): distance(a, b) for a, neighbors in AIR_LINKS.items() for b in neighbors
}
SPREAD_LINKS = {cell: tuple(sorted(neighbors)) for cell, neighbors in _fire.items()}
artwork['spreadLinks'] = [(cell, neighbor) for cell, neighbors in SPREAD_LINKS.items() for neighbor in neighbors if cell < neighbor]
artwork['scanMeters'] = {'civilians': CIVILIAN_SCAN, 'closures': CLOSURE_SCAN}
NETWORKS = {SCENARIO_ID: ({cell: tuple(sorted(neighbors)) for cell, neighbors in _ground.items()}, artwork)}


def group_positions(district: District, origin: Pos | None):
    positions = district.groups
    if origin is None:
        return positions
    closest = min(positions, key=lambda pos: distance(pos, origin))
    # Preserve every anchor when a group is already within the local fire radius.
    if closest != origin and distance(closest, origin) <= 120:
        return positions
    reserved = {origin, *(site[1] for site in district.shelters), *(pos for pos in positions if pos != closest)}
    nearby = nearest_road(*point(origin), excluded=reserved, candidates=arterial_cells)
    return tuple(nearby if pos == closest else pos for pos in positions)


@lru_cache(maxsize=128)
def incident_deployment(scenario: str, origin: Pos):
    district = SCENARIOS[scenario]
    roads, _ = NETWORKS[scenario]
    distances = {origin: 0}
    parents = {}
    pending = deque([origin])
    while pending:
        current = pending.popleft()
        for neighbor in roads[current]:
            if neighbor not in distances:
                distances[neighbor] = distances[current] + 1
                parents[neighbor] = current
                pending.append(neighbor)

    # Use one approach corridor for the incident team and keep the evacuation team near its normal service area.
    shelters = [position for _, position, _ in district.shelters]
    hub = min((site for site in shelters if site != origin), key=distances.__getitem__)
    corridor = [hub]
    while corridor[-1] != origin:
        corridor.append(parents[corridor[-1]])
    corridor.reverse()
    reserved = {origin, *shelters, *group_positions(district, origin)}

    def stage(steps, near):
        position = min((pos for pos in distances if pos not in reserved),
                       key=lambda pos: (abs(distances[pos] - steps), distance(pos, near), pos))
        reserved.add(position)
        return position

    def on_approach(steps):
        return stage(steps, corridor[min(steps, len(corridor) - 1)])

    command, _, medical, _, _, coordinator, rescue = district.starting_agents
    suppression = on_approach(3)
    scout = on_approach(5)
    logistics = on_approach(7)
    command = stage(max(5, distances[command]), command)
    medical = stage(max(5, distances[medical]), medical)
    rescue = stage(max(5, distances[rescue]), rescue)
    return command, scout, medical, suppression, logistics, hub if coordinator == origin else coordinator, rescue
