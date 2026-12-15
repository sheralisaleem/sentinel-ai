import { junction } from './district-art';
import type { DistrictMap, Frame, Pos } from './model';

export const tilt = .64;
export type MapFocus = 'overview' | 'campus' | 'response';
export type MapCamera = { focus: MapFocus; zoom: number; center?: Pos };
export type MapViewport = { x: number; y: number; width: number; height: number; unit: number };
type Size = { width: number; height: number };

const position = (ideal: number, spare: number) => spare < 0 ? spare / 2 : Math.max(0, Math.min(ideal, spare));

export function responseBounds(map: DistrictMap, initial: Frame, landmark?: Pos) {
  const positions = [
    ...Object.values(initial.agents).flatMap(agent => agent ? [agent.pos] : []),
    ...initial.fire.map(site => site.pos),
    ...initial.shelters.map(site => site.pos),
  ].map(position => junction(map, position));
  if (landmark) positions.push(landmark);
  const xs = positions.map(point => point[0]);
  const ys = positions.map(point => point[1]);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const center: Pos = [(left + right) / 2, (top + bottom) / 2];
  return { center, width: right - left + 160, height: bottom - top + 78 };
}

export function mapViewport(map: DistrictMap, camera: MapCamera, size: Size, response: ReturnType<typeof responseBounds>, campus?: Pos): MapViewport {
  const aspect = size.width / size.height;
  const fillWidth = Math.min(map.width, map.height * aspect);
  const defaultWidth = camera.focus === 'response' ? Math.min(fillWidth, Math.max(response.width, (response.height + 42) * aspect))
    : camera.focus === 'campus' ? Math.min(fillWidth, Math.max(250, 220 * aspect))
      : Math.max(map.width, map.height * aspect);
  const width = defaultWidth / camera.zoom;
  const height = width / aspect;
  const overview: Pos = [map.width / 2, map.height * .55];
  const center = camera.center ?? (camera.focus === 'response' ? [response.center[0], response.center[1] - 26]
    : camera.focus === 'campus' && campus ? campus : overview);
  return { x: position(center[0] - width / 2, map.width - width), y: position(center[1] - height / 2, map.height - height),
    width, height, unit: width / size.width };
}
