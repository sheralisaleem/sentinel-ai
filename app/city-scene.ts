import * as THREE from 'three';
import { contains, extent, paintSurface, sequence } from './city-surface';
import type { DistrictMap, MapBuilding } from './model';

type Solid = { x: number; y: number; z: number; width: number; depth: number; height: number; angle: number; color: string };
type Batch = { points: number[]; colors: number[] };

const palette = {
  day: { roofs: ['#d4c8ad', '#baa890', '#c7c5ac', '#be9c7a', '#dad1bc'], walls: ['#c7ae90', '#b9a283', '#bbb49f'], crown: ['#7b965d', '#688d55', '#8ca363'] },
  night: { roofs: ['#697169', '#6e685e', '#76746a', '#68655c', '#726d62'], walls: ['#726657', '#6c6460', '#626d68'], crown: ['#3f6244', '#3c5846', '#4f6a4d'] },
};

function addTriangle(batch: Batch, points: number[][], color: THREE.Color) {
  for (const point of points) {
    batch.points.push(...point);
    batch.colors.push(color.r, color.g, color.b);
  }
}

function meshFromBatch<T extends THREE.Material>(batch: Batch, material: T) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(batch.colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function repeated(geometry: THREE.BufferGeometry, objects: Solid[], material: THREE.MeshStandardMaterial) {
  const mesh = new THREE.InstancedMesh(geometry, material, objects.length);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  objects.forEach(({ x, y, z, width, depth, height, angle, color: tint }, index) => {
    transform.position.set(x, y, z);
    transform.scale.set(width, depth, height);
    transform.rotation.z = angle;
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, color.set(tint));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function addBuildings(scene: THREE.Scene, map: DistrictMap, detected: MapBuilding[], dark: boolean) {
  const buildings: Batch = { points: [], colors: [] };
  const details: Solid[] = [];
  const windows: Batch = { points: [], colors: [] };
  const colors = dark ? palette.night : palette.day;
  const random = sequence(919);
  const campus = map.land.find(area => area.kind === 'university')?.outline;
  const footprints = [...map.buildings, ...detected];
  for (const [buildingIndex, { outline, kind, height }] of footprints.entries()) {
    const estimatedFootprint = buildingIndex >= map.buildings.length;
    const { left, right, top, bottom } = extent(outline);
    if (right < 0 || left > map.width || bottom < 0 || top > map.height) continue;
    const x = (left + right) * .5;
    const y = (top + bottom) * .5;
    const university = campus && contains(campus, x, y);
    const large = kind === 'mall' || kind === 'expo';
    const meters = height ?? (kind === 'expo' ? 17 : kind === 'mall' ? 29 : university ? 18 : kind === 'house' ? 5 + random() * 5 : 6 + random() * 7);
    const elevation = meters / map.metersPerUnit * (large || university ? 2.2 : 1.65);
    const vertices = outline.map(([x, y]) => new THREE.Vector2(x, map.height - y));
    if (THREE.ShapeUtils.isClockWise(vertices)) vertices.reverse();
    const faces = THREE.ShapeUtils.triangulateShape(vertices, []);
    const roof = new THREE.Color(university ? (dark ? '#689188' : '#a9c5b9') : kind === 'mall' ? (dark ? '#5e818b' : '#a8c5ca') : colors.roofs[Math.floor(random() * colors.roofs.length)]);
    const wall = new THREE.Color(large || university ? (dark ? '#617c7d' : '#89a4a3') : colors.walls[Math.floor(random() * colors.walls.length)]);
    for (const [a, b, c] of faces) addTriangle(buildings, [a, b, c].map(index => [vertices[index].x, vertices[index].y, elevation]), roof);
    vertices.forEach((a, index) => {
      const b = vertices[(index + 1) % vertices.length];
      const p = [a.x, a.y, 0], q = [b.x, b.y, 0], s = [a.x, a.y, elevation], r = [b.x, b.y, elevation];
      addTriangle(buildings, [p, q, s], wall);
      addTriangle(buildings, [s, q, r], wall);
      const length = a.distanceTo(b);
      if (estimatedFootprint || length < 3.4 || elevation < 2.6) return;
      const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
      const count = Math.max(1, Math.floor(length / (large ? 3.1 : 2.4)));
      const stories = Math.min(6, Math.floor(elevation / 2.5));
      for (let floor = 0; floor < stories; floor++) {
        const base = (floor + .31) * elevation / stories;
        const top = base + Math.min(1.08, elevation * .38 / stories);
        for (let bay = 0; bay < count; bay++) {
          const opening = (bay + .5) * length / count;
          const glass = new THREE.Color(dark && random() > .65 ? (university ? '#a9e3d4' : '#ebc59a') : dark ? '#34484a' : large ? '#4e706f' : '#887f72');
          const a1 = opening - (large ? .94 : .59), b1 = opening + (large ? .94 : .59);
          const corner = (distance: number, height: number) => [a.x + dx * distance + dy * .04, a.y + dy * distance - dx * .04, height];
          addTriangle(windows, [corner(a1, base), corner(b1, base), corner(a1, top)], glass);
          addTriangle(windows, [corner(a1, top), corner(b1, base), corner(b1, top)], glass);
        }
      }
    });

    // Place ventilators and skylights only where they fit inside the traced roof.
    const span = Math.min(right - left, bottom - top);
    if (span < 3.5 || estimatedFootprint) continue;
    const count = large ? 26 : Math.min(5, Math.round(span / 4));
    for (let index = 0; index < count; index++) {
      const px = left + (right - left) * random();
      const py = top + (bottom - top) * random();
      const radius = large ? 2 : .85;
      if (![-radius, radius].every(dx => [-radius, radius].every(dy => contains(outline, px + dx, py + dy)))) continue;
      details.push({ x: px, y: map.height - py, z: elevation + .45, width: radius * 1.3, depth: radius * 1.8,
        height: .9, angle: 0, color: dark ? '#82908b' : '#e6decd' });
    }
  }
  scene.add(meshFromBatch(buildings, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87 })));
  const glass = meshFromBatch(windows, new THREE.MeshBasicMaterial({ vertexColors: true }));
  glass.castShadow = false;
  scene.add(glass, repeated(new THREE.BoxGeometry(), details, new THREE.MeshStandardMaterial({ roughness: .62 })));
}

function addTrees(scene: THREE.Scene, map: DistrictMap, dark: boolean) {
  const crowns: Solid[] = [], trunks: Solid[] = [];
  const random = sequence(173);
  const colors = dark ? palette.night.crown : palette.day.crown;
  const plant = (x: number, screenY: number) => {
    const y = map.height - screenY;
    const diameter = 1.4 + random() * 2.7;
    const height = diameter * (.85 + random() * .45);
    const z = height * .48 + .55;
    crowns.push({ x, y, z, width: diameter, depth: diameter * (.8 + random() * .3), height, angle: random() * Math.PI,
      color: colors[Math.floor(random() * colors.length)] });
    trunks.push({ x, y, z: z * .5, width: .3, depth: .3, height: z, angle: 0, color: dark ? '#514a3d' : '#87725c' });
  };
  for (const { outline, kind } of map.land) {
    if (kind === 'tree') plant(...outline[0]);
    if (kind !== 'green') continue;
    const { left, right, top, bottom } = extent(outline);
    const count = Math.min(95, Math.ceil((right - left) * (bottom - top) / 23));
    for (let index = 0; index < count; index++) {
      const x = left + (right - left) * random();
      const y = top + (bottom - top) * random();
      if (x >= 0 && x <= map.width && y >= 0 && y <= map.height && contains(outline, x, y)) plant(x, y);
    }
  }
  if (crowns.length) scene.add(
    repeated(new THREE.IcosahedronGeometry(.62, 1), crowns, new THREE.MeshStandardMaterial({ roughness: .94, flatShading: true })),
    repeated(new THREE.BoxGeometry(), trunks, new THREE.MeshStandardMaterial({ roughness: 1 })),
  );
}

function cameraFor({ width, height }: DistrictMap) {
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, 1600);
  camera.position.set(width / 2, height / 2, 700);
  // Shear only height. Ground coordinates stay registered to the north-up SVG.
  const projection = camera.projectionMatrix.elements;
  projection[8] = -.62 / width;
  projection[9] = 1.23 / height;
  projection[12] += projection[8] * camera.position.z;
  projection[13] += projection[9] * camera.position.z;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return camera;
}

const sceneCache = new WeakMap<DistrictMap, Map<boolean, HTMLCanvasElement>>();
let footprintRequest: Promise<MapBuilding[]> | undefined;

export async function loadFootprints() {
  footprintRequest ??= fetch('/maps/johar-town-buildings.json').then(response => {
    if (!response.ok) throw new Error('Supplemental footprints unavailable');
    return response.json() as Promise<MapBuilding[]>;
  }).catch(() => []);
  return footprintRequest;
}

export function renderCity(map: DistrictMap, dark: boolean, detected: MapBuilding[]) {
  let cached = sceneCache.get(map);
  if (!cached) { cached = new Map(); sceneCache.set(map, cached); }
  const found = cached.get(dark);
  if (found) return found;

  const city = createCity(map, dark, detected);
  try {
    const surface = city.draw(cameraFor(map));
    const canvas = document.createElement('canvas');
    canvas.width = surface.width;
    canvas.height = surface.height;
    canvas.getContext('2d')!.drawImage(surface, 0, 0);
    cached.set(dark, canvas);
    return canvas;
  } finally { city.dispose(); }
}

export function orbitCity(map: DistrictMap, dark: boolean, detected: MapBuilding[]) {
  const city = createCity(map, dark, detected);
  const camera = new THREE.PerspectiveCamera(26,1,1,10000);
  return {
    dispose: city.dispose,
    draw(x: number, y: number, width: number, height: number, degrees: number, tilt: number) {
      const angle = degrees * Math.PI / 180;
      const distance = height / (2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
      const radius = distance * Math.sqrt(1 - tilt * tilt);
      const center = new THREE.Vector3(x + width/2, map.height - y - height/2, 0);
      camera.position.set(radius*Math.sin(angle), -radius*Math.cos(angle), distance*tilt).add(center);
      camera.up.set(0,0,1);
      camera.lookAt(center);
      camera.aspect = width/height;
      camera.updateProjectionMatrix();
      return city.draw(camera);
    }
  };
}

function createCity(map: DistrictMap, dark: boolean, detected: MapBuilding[]) {
  const { width, height } = map;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(2);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene();
  const texture = new THREE.CanvasTexture(paintSurface(map, dark));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
  ground.position.set(width / 2, height / 2, 0);
  ground.receiveShadow = true;
  scene.add(ground);
  scene.add(new THREE.HemisphereLight(dark ? '#c3dcec' : '#fff5de', dark ? '#647068' : '#aba78a', dark ? 1.25 : 1.65));
  const light = new THREE.DirectionalLight(dark ? '#afcef3' : '#fff3cd', dark ? .78 : 1.45);
  light.position.set(width / 2 - 360, height / 2 + 320, 510);
  light.target.position.set(width / 2, height / 2, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -width * .66, right: width * .66, top: height * .74, bottom: -height * .74, near: 1, far: 1400 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.radius = 2;
  light.shadow.bias = -.00011;
  light.shadow.normalBias = .23;
  scene.add(light, light.target);

  function dispose() {
    scene.traverse(object => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) { object.geometry.dispose(); object.material.dispose(); }
    });
    light.shadow.dispose();
    texture.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  try {
    addBuildings(scene, map, detected, dark);
    addTrees(scene, map, dark);
    if (dark) {
      const lamps = map.streets.filter(s => s.kind === 'arterial').flatMap(s =>
        s.path.filter(([x,y],i) => i%3===0 && x>=0 && y>=0 && x<=width && y<=height).map(([x,y])=>new THREE.Vector3(x,height-y,1.2)));
      scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(lamps),
        new THREE.PointsMaterial({color:0xffdba3, size:2.4, sizeAttenuation:false, transparent:true, opacity:.72})));
    }
    return { dispose, draw(camera: THREE.Camera) {
      renderer.render(scene, camera);
      return renderer.domElement;
    }};
  } catch (error) {
    dispose();
    throw error;
  }
}
