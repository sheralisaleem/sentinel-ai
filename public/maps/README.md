# Johar Town map data

`johar-town.json` is derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and is distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The map covers part of Johar Town, Lahore, including [University of Central Punjab](https://www.openstreetmap.org/way/1434464828), Lahore Expo Centre, Emporium Mall, and Khokhar Chowk.

`johar-town-buildings.json` is a separate local layer of aerial detections from [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) under [CDLA Permissive 2.0](CDLA-Permissive-2.0.txt). It fills gaps in the visual layer. OpenStreetMap supplies the streets, mapped building footprints, and campus boundary used by the app. The relief and building details are stylized. The renderer estimates building heights where source heights and levels are unavailable. The simulation treats its selected road links as bidirectional. Incident locations, shelters, and responses are fictional.

[Shaukat Khanum Memorial Cancer Hospital](https://www.openstreetmap.org/way/164230651) is a real landmark used as a fictional shelter in the exercise. The [UCP logo](https://seekvectors.com/post/university-of-central-punjab-ucp-logo) identifies the mapped campus and is a trademark of the university.

To rebuild the asset from the current OpenStreetMap extract, run the following from the repository root. Map edits can change routes and outcomes for the same seed.

```powershell
New-Item -ItemType Directory -Force output/maps | Out-Null
curl.exe -fL "https://api.openstreetmap.org/api/0.6/map?bbox=74.2455,31.4427,74.2955,31.4725" -o output/maps/johar-town.osm
uv run python scripts/import_johar_town.py output/maps/johar-town.osm
```

To regenerate the separately licensed footprint layer, use the [Microsoft index dated November 12, 2026](https://bfppub.blob.core.windows.net/%24web/2026-11-12/dataset-links.csv) to find the `Pakistan` tile `123121001`, save it as `output/maps/johar-footprints.csv.gz`, and run:

```powershell
uv run --with 'shapely>=2,<3' python scripts/import_johar_buildings.py output/maps/johar-footprints.csv.gz
```
