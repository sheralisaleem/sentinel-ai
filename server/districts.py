from dataclasses import dataclass

Pos = tuple[int, int]
WIDTH, HEIGHT = 12, 8


@dataclass(frozen=True)
class District:
    name: str
    code: str
    ignition: tuple[Pos, ...]
    spread: float
    columns: tuple[int, ...]
    rows: tuple[int, ...]
    diagonal: tuple[Pos, ...]
    parks: tuple[Pos, ...]
    labels: tuple[tuple[str, Pos], ...]
    shelters: tuple[str, str]


SCENARIOS = {
    'ember': District('Ember District', 'ED-07', ((5, 3), (6, 3), (6, 4)), .05,
                      (70, 137, 191, 252, 323, 395, 454, 512, 586, 654, 730, 807), (61, 114, 166, 223, 267, 320, 379, 445),
                      ((0, 5), (1, 4), (2, 3), (3, 2), (4, 2), (5, 1)), ((0, 1), (1, 1), (2, 5), (5, 0), (8, 1), (9, 4)),
                      (('Briar Heights', (2, 1)), ('Old Market', (5, 4)), ('River Terrace', (9, 2))), ('North Haven', 'East Haven')),
    'crosswind': District('Crosswind Quarter', 'CQ-04', ((4, 2), (4, 3), (7, 5)), .085,
                         (76, 128, 184, 246, 313, 378, 442, 502, 560, 625, 693, 760), (57, 105, 159, 225, 280, 334, 388, 445),
                         ((0, 6), (1, 5), (2, 4), (3, 3), (4, 2), (5, 2), (6, 3), (7, 4), (8, 5), (9, 6), (10, 6), (11, 7)),
                         ((1, 0), (2, 1), (4, 4), (5, 4), (7, 0), (8, 0), (10, 4)),
                         (('West Commons', (2, 2)), ('Civic Exchange', (6, 3)), ('Foundry Row', (10, 5))), ('Commons Hall', 'Foundry Center')),
    'harbor': District('Harbor Junction', 'HJ-12', ((8, 2), (7, 2), (8, 3)), .035,
                      (70, 131, 185, 244, 305, 360, 416, 580, 642, 704, 772, 842), (66, 122, 173, 230, 284, 336, 384, 444),
                      ((1, 3), (2, 2), (3, 2), (4, 3), (5, 4), (6, 4), (7, 4), (8, 5), (9, 5), (10, 6), (11, 6)),
                      ((0, 0), (3, 1), (4, 5), (7, 0), (8, 5)),
                      (('West Quays', (3, 2)), ('Shipwright Basin', (9, 2)), ('Customs Point', (10, 5))), ('Quay Hall', 'Customs Center')),
}


def nearby(pos: Pos):
    x, y = pos
    return [(a, b) for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
            if 0 <= a < WIDTH and 0 <= b < HEIGHT]


def _road_kind(id: str, start: Pos, end: Pos):
    x, y = start
    horizontal = y == end[1]
    if id == 'harbor' and horizontal and x == 6:
        return 'bridge' if y in (1, 4, 6) else None
    if horizontal and ((id == 'ember' and y in (2, 6)) or (id == 'crosswind' and y in (1, 5))):
        return 'arterial'
    if not horizontal and ((id == 'ember' and x in (2, 8)) or (id == 'crosswind' and x in (4, 8)) or (id == 'harbor' and x in (2, 9))):
        return 'arterial'
    if horizontal:
        return None if (x * 5 + y * 3 + len(id)) % 19 < 2 else 'local'
    return None if (x * 7 + y * 3 + len(id)) % 17 < 3 else 'local'


def _make_network(id: str, district: District):
    cells = [(x, y) for y in range(HEIGHT) for x in range(WIDTH)]
    points = [(district.columns[x], district.rows[y]) for x, y in cells]
    roads = {}

    def add(start: Pos, end: Pos, kind: str):
        roads[frozenset((start, end))] = {'a': start, 'b': end, 'kind': kind}

    for start in cells:
        for end in nearby(start):
            if start >= end:
                continue
            kind = _road_kind(id, start, end)
            if kind:
                add(start, end, kind)
    for start, end in zip(district.diagonal, district.diagonal[1:]):
        add(start, end, 'bridge' if id == 'harbor' and start == (6, 4) else 'arterial')

    linked: dict[Pos, set[Pos]] = {cell: set() for cell in cells}
    for road in roads.values():
        linked[road['a']].add(road['b'])
        linked[road['b']].add(road['a'])
    adjacency = {}
    for start in cells:
        local = [end for end in nearby(start) if end in linked[start]]
        adjacency[start] = tuple([*local, *sorted(linked[start].difference(local))])

    return adjacency, {'columns': WIDTH, 'points': points, 'roads': list(roads.values()),
                       'parks': district.parks, 'labels': district.labels}


NETWORKS = {id: _make_network(id, district) for id, district in SCENARIOS.items()}
