"""Project supplemental Microsoft building footprints into a local Johar Town layer."""

import argparse
import gzip
import json
from pathlib import Path

from shapely.geometry import LineString, Polygon, box
from shapely.strtree import STRtree


def generate(source, district):
    west, south, east, north = district['bounds']

    def project(outline):
        return [((x - west) * district['width'] / (east - west),
                 (north - y) * district['height'] / (north - south)) for x, y in outline]

    # Prefer surveyed footprints and keep detections clear of roads and water.
    mapped = [Polygon(entry['outline']).buffer(.48) for entry in district['buildings']]
    roads = [LineString(entry['path']).buffer(1.2 if entry['kind'] == 'arterial' else .4)
             for entry in district['streets'] if entry['kind'] in {'arterial', 'local'}]
    water = [Polygon(entry['outline']).buffer(0) for entry in district['land'] if entry['kind'] == 'water']
    exclusions = STRtree([*mapped, *roads, *water])
    boundary = box(0, 0, district['width'], district['height'])
    buildings = []
    for line in source:
        feature = json.loads(line)
        geometry = feature['geometry']
        if geometry['type'] != 'Polygon':
            continue
        outline = geometry['coordinates'][0]
        if not any(west <= x <= east and south <= y <= north for x, y in outline):
            continue
        shape = Polygon(project(outline)).intersection(boundary) if len(outline) >= 4 else Polygon()
        if shape.geom_type != 'Polygon' or shape.area < .95:
            continue
        simplified = shape.simplify(.24).buffer(0)
        if simplified.geom_type != 'Polygon' or simplified.is_empty:
            continue
        matches = exclusions.query(simplified, predicate='intersects')
        if any(simplified.intersection(exclusions.geometries[index]).area > simplified.area * .12 for index in matches):
            continue
        vertices = [[round(x, 1), round(y, 1)] for x, y in simplified.exterior.coords[:-1]]
        if len({tuple(point) for point in vertices}) < 3:
            continue
        properties = feature.get('properties') or {}
        height = properties.get('height')
        buildings.append({'outline': vertices, 'kind': 'house', **({'height': round(height, 1)} if height and height > 0 else {})})
    return buildings


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Microsoft Global ML Building Footprints Pakistan tile 123121001')
    parser.add_argument('--map', type=Path, default=Path('public/maps/johar-town.json'))
    parser.add_argument('--output', type=Path, default=Path('public/maps/johar-town-buildings.json'))
    args = parser.parse_args()
    district = json.loads(args.map.read_text(encoding='utf-8'))
    with gzip.open(args.source, 'rt', encoding='utf-8') as tile:
        buildings = generate(tile, district)
    args.output.write_text(json.dumps(buildings, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(buildings)} supplemental footprints')
