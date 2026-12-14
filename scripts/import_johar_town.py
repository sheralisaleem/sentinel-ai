"""Project a bounded OpenStreetMap XML extract into the Johar Town map asset."""

import argparse
import json
import math
import re
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

WIDTH, HEIGHT = 1060, 741
COLUMNS = 160
UCP_WAY = '1434464828'
SHAUKAT_KHANUM_WAY = '164230651'
ARTERIAL = {'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'}
DRIVABLE = ARTERIAL | {'residential', 'service', 'unclassified', 'living_street'}
LAND = {
    'park': 'green', 'garden': 'green', 'recreation_ground': 'green', 'grass': 'green', 'playground': 'green',
    'sports_centre': 'green', 'pitch': 'field', 'wood': 'green', 'forest': 'green', 'scrub': 'green',
    'commercial': 'campus', 'retail': 'campus', 'school': 'campus', 'university': 'campus',
    'parking': 'parking', 'residential': 'residential', 'water': 'water', 'basin': 'water', 'reservoir': 'water',
}


def tags(entity):
    return {tag.attrib['k']: tag.attrib['v'] for tag in entity.findall('tag')}


def numeric(value):
    match = re.match(r'\d+(?:\.\d+)?', value or '')
    return float(match[0]) if match else None


def within(point, margin=0):
    return margin <= point[0] <= WIDTH - margin and margin <= point[1] <= HEIGHT - margin


def midpoint(points):
    return [round(sum(point[axis] for point in points) / len(points), 2) for axis in range(2)]


def graph(way_edges, nodes, max_segment):
    links = defaultdict(dict)
    for a, b, kind in way_edges:
        if a == b or not within(nodes[a], 8) or not within(nodes[b], 8) or nodes[a] == nodes[b]:
            continue
        links[a][b] = links[b][a] = kind

    connected = []
    unseen = set(links)
    while unseen:
        pending = [unseen.pop()]
        component = set(pending)
        while pending:
            for other in links[pending.pop()]:
                if other in unseen:
                    unseen.remove(other)
                    component.add(other)
                    pending.append(other)
        connected.append(component)
    selected = max(connected, key=len)
    junctions = {vertex for vertex in selected if len(links[vertex]) != 2}
    visited = set()
    roads = []

    def append_road(start, end, points, kind):
        if start == end:
            return
        if all(last == first for first, last in zip(points, points[1:])):
            return
        roads.append((start, end, points, kind))

    for start in sorted(junctions):
        for successor, kind in sorted(links[start].items()):
            visited_edge = frozenset((start, successor))
            if visited_edge in visited:
                continue
            visited.add(visited_edge)
            prior, current = start, successor
            route = [nodes[start], nodes[successor]]
            while current not in junctions:
                next_node = next(node for node in links[current] if node != prior)
                visited.add(frozenset((current, next_node)))
                route.append(nodes[next_node])
                prior, current = current, next_node
            # Place additional simulation points along longer sections of the real road.
            segment_start = start
            accumulated, part = 0., [route[0]]
            for end_point in route[1:]:
                begin = part[-1]
                distance = math.dist(begin, end_point)
                while accumulated + distance > max_segment:
                    ratio = (max_segment - accumulated) / distance
                    point = tuple(round(a + (b - a) * ratio, 2) for a, b in zip(begin, end_point))
                    virtual = f'{start}/{successor}/{len(roads)}'
                    nodes[virtual] = point
                    append_road(segment_start, virtual, [*part, point], kind)
                    segment_start, part, begin, accumulated = virtual, [point], point, 0.
                    distance = math.dist(begin, end_point)
                if end_point != part[-1]:
                    part.append(end_point)
                    accumulated += distance
            if len(part) == 1 and segment_start != current:
                # An inserted point landed on the same coordinates as this junction.
                a, b, line, road_kind = roads[-1]
                roads[-1] = (a, current, line, road_kind)
            else:
                append_road(segment_start, current, part, kind)
    by_endpoints = {}
    for road in sorted(roads, key=lambda road: sum(math.dist(a, b) for a, b in zip(road[2], road[2][1:]))):
        by_endpoints.setdefault(frozenset(road[:2]), road)
    roads = list(by_endpoints.values())
    keys = sorted({key for road in roads for key in road[:2]}, key=lambda key: (*nodes[key][::-1], key))
    indices = {key: [index % COLUMNS, index // COLUMNS] for index, key in enumerate(keys)}
    return [nodes[key] for key in keys], [
        {'a': indices[a], 'b': indices[b], 'path': line, 'kind': kind} for a, b, line, kind in roads
    ]


def generate(root):
    bounds = root.find('bounds').attrib
    west, south, east, north = (float(bounds[key]) for key in ('minlon', 'minlat', 'maxlon', 'maxlat'))
    centre_lat = (south + north) * .5
    meters_per_unit = 111320 * (east - west) * math.cos(math.radians(centre_lat)) / WIDTH
    nodes = {node.attrib['id']: (
        round((float(node.attrib['lon']) - west) * WIDTH / (east - west), 2),
        round((north - float(node.attrib['lat'])) * HEIGHT / (north - south), 2),
    ) for node in root.findall('node')}

    buildings, land, streets, road_edges, labels = [], [], [], [], []
    campus = root.find(f"way[@id='{UCP_WAY}']")
    campus_outline = [nodes[node.attrib['ref']] for node in campus.findall('nd')[:-1]]
    campus_centre = midpoint(campus_outline)
    road_labels = {'abdul haq': 'Abdul Haq Road', 'main boulevard': 'Main Boulevard', 'jinnah': 'Khayaban-e-Jinnah'}
    label_candidates = {}
    for way in root.findall('way'):
        way_tags = tags(way)
        ids = [item.attrib['ref'] for item in way.findall('nd') if item.attrib['ref'] in nodes]
        if len(ids) < 2:
            continue
        points = [nodes[key] for key in ids]
        road = way_tags.get('highway')
        name = way_tags.get('name:en') or way_tags.get('name')
        if road in DRIVABLE or road in {'footway', 'pedestrian', 'path'}:
            kind = 'arterial' if road in ARTERIAL else 'service' if road == 'service' else 'local' if road in DRIVABLE else 'path'
            streets.append({'path': points, 'kind': kind})
            if road in DRIVABLE and way_tags.get('access') not in {'private', 'no'} and way_tags.get('service') not in {'driveway', 'parking_aisle'}:
                road_edges.extend((a, b, kind) for a, b in zip(ids, ids[1:]))
            label = next((display for needle, display in road_labels.items() if needle in (name or '').lower()), None)
            if label and kind in {'arterial', 'local'}:
                for a, b in zip(points, points[1:]):
                    centre = midpoint([a, b])
                    if not within(centre, 80):
                        continue
                    angle = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
                    score = math.dist(a, b)
                    if label == 'Khayaban-e-Jinnah':
                        score -= math.dist(centre, campus_centre) * .35
                    if label not in label_candidates or score > label_candidates[label][0]:
                        label_candidates[label] = (score, {'name': label, 'point': centre, 'kind': 'road', 'angle': round((angle + 90) % 180 - 90, 1)})
        if ids[0] != ids[-1] or len(ids) < 4:
            continue
        points = points[:-1]
        centre = midpoint(points)
        if way_tags.get('building') not in {None, 'no', 'ruins'}:
            kind = 'mall' if way.attrib['id'] == '620739083' else 'expo' if way.attrib['id'] == '620478066' else 'house' if way_tags['building'] == 'house' else 'commercial'
            levels = numeric(way_tags.get('building:levels'))
            height = numeric(way_tags.get('height')) or (levels * 3.4 if levels else None)
            buildings.append({'outline': points, 'kind': kind, **({'height': height} if height else {})})
            if kind in {'expo', 'mall'}:
                labels.append({'name': 'Lahore Expo Centre' if kind == 'expo' else 'Emporium Mall', 'point': centre, 'kind': 'landmark'})
        feature = next((LAND[way_tags[key]] for key in ('leisure', 'natural', 'landuse', 'amenity') if way_tags.get(key) in LAND), None)
        if way.attrib['id'] == SHAUKAT_KHANUM_WAY:
            feature = 'hospital'
            labels.append({'name': 'Shaukat Khanum', 'point': centre, 'kind': feature})
        if feature:
            if way.attrib['id'] == UCP_WAY:
                feature = 'university'
                labels.append({'name': 'University of Central Punjab', 'point': campus_centre, 'kind': feature})
            land.append({'outline': points, 'kind': feature})
            if name and feature in {'green', 'field'} and within(centre, 25):
                labels.append({'name': name, 'point': centre, 'kind': 'park'})
    for node in root.findall('node'):
        node_tags = tags(node)
        if node.attrib['id'] == '582609494':
            labels.append({'name': 'Khokhar Chowk', 'point': nodes[node.attrib['id']], 'kind': 'landmark'})
        if node_tags.get('natural') == 'tree' and within(nodes[node.attrib['id']]):
            land.append({'outline': [nodes[node.attrib['id']]], 'kind': 'tree'})
    labels.extend(label for _, label in label_candidates.values())
    points, roads = graph(road_edges, nodes, 149 / meters_per_unit)
    return {
        'source': '© OpenStreetMap contributors · ODbL 1.0', 'license': 'https://www.openstreetmap.org/copyright',
        'bounds': [west, south, east, north], 'width': WIDTH, 'height': HEIGHT, 'columns': COLUMNS,
        'metersPerUnit': round(meters_per_unit, 4), 'points': points, 'roads': roads,
        'streets': streets, 'land': land, 'buildings': buildings, 'labels': labels,
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='OpenStreetMap XML extract from the bounds in the map data README')
    parser.add_argument('--output', type=Path, default=Path('public/maps/johar-town.json'))
    args = parser.parse_args()
    result = generate(ET.parse(args.source).getroot())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f"{len(result['points'])} route points, {len(result['roads'])} road links, {len(result['buildings'])} building footprints")
