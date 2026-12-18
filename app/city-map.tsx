'use client';

import { Vehicle, RadioLinks } from './vehicles';
import { Orbit } from './orbit';
import { Ambulance, Drone, FireExtinguisher, Truck, ArrowUpRight, Ban, Crosshair, FlagTriangleRight, GraduationCap, HousePlus, Layers3, LocateFixed, Minus, Plus, Users, X } from 'lucide-react';
import Link from 'next/link';
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { AgentKnowledge } from './abm-inspection';
import { CityBackdrop } from './city-backdrop';
import { between, DistrictLabels, junction, nearestJunction, roadKey, roadPath, routePoints, traveledRoute } from './district-art';
import { FireLayer } from './fire-layer';
import { MapDispatch, scoutCall } from './map-dispatch';
import { coordinate, packetLink, unitRole, type DistrictMap, type Frame, type Pos, type UnitId, type UnitProfile, type Run, type RunSetup, type Scenario } from './model';
import { cellKey, sameCell, type MissionEvent } from './mission-events';
import { agentOffsets, civilianMarker, visibleCivilians } from './map-symbols';
import { tilt as defaultTilt, mapViewport, responseBounds, type MapCamera } from './map-viewport';
import { motionProgress, type MotionWindow } from './simulation';
import { roleIcons } from './ui';

type MotionProps = {
  map: DistrictMap; frame: Frame; previous?: Frame; roles: UnitProfile[]; focusRole?: UnitId; pinnedRole?: UnitId; event?: MissionEvent;
  motion?: MotionWindow; symbolScale: number; run: Run; showEnvironment: boolean;
  onAgent?: (id: UnitId) => void;
};

function useTravel(previous: Frame | undefined, motion?: MotionWindow) {
  const [progress, setProgress] = useState(1);
  useLayoutEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (!previous || !motion) { setProgress(1); return; }
    const segment = motion;
    let request = 0;
    function draw(now: number) {
      const t = preference.matches ? 1 : motionProgress(segment, now);
      setProgress(t);
      if (t < 1) request = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(request);
      draw(performance.now());
    }
    preference.addEventListener('change', refresh);
    refresh();
    return () => { cancelAnimationFrame(request); preference.removeEventListener('change', refresh); };
  }, [previous, motion]);
  return progress;
}

const Environment = memo(function Environment({ map, frame, previous, animate, scale, destination }: {
  map: DistrictMap; frame: Frame; previous?: Frame; animate: boolean; scale: number; destination?: Pos;
}) {
  const closed = new Set(frame.fire.filter(cell => cell.blocked).map(cell => cellKey(cell.pos)));
  const priorShelter = new Map(previous?.shelters.map(site => [site.id, site.occupancy]));
  const hospital = map.labels.find(label => label.kind === 'hospital');
  return <g>
    {frame.fire.filter(f=>f.blocked).map(f=><g key={cellKey(f.pos)} transform={`translate(${junction(map,f.pos).join(' ')})`}>
      <path d="M-22 -3L-13 -14L2 -12L15 -18L23 6L8 13L-12 10Z" fill="#32170e" opacity=".58"/>
      <path d="M-12 12h24" stroke="#fff2d9" strokeWidth="3"/><path d="M-12 12h24" stroke="#e75533" strokeWidth="3" strokeDasharray="4 4"/>
    </g>)}
    <g className="closed-streets">{map.roads.filter(road => closed.has(cellKey(road.a)) || closed.has(cellKey(road.b))).map(road => <path key={roadKey(road.a, road.b)} d={roadPath(map, road)}/>)}</g>
    {frame.fire.filter(cell => cell.blocked).map(({ pos }) => {
      const [x, y] = junction(map, pos);
      return <g key={coordinate(pos)} className="closure-symbol" transform={`translate(${x + 15 * scale},${y + 9 * scale}) scale(${scale})`}>
        <circle r="6.7"/><Ban x={-4.3} y={-4.3} size={8.6} strokeWidth={2.4}/><title>{coordinate(pos)} junction closed</title>
      </g>;
    })}
    {visibleCivilians(frame).map(group => {
      const [x, y] = civilianMarker(map, group.pos, scale);
      return <g key={group.id} className="civilian-landmark" data-status={group.status} transform={`translate(${x},${y}) scale(${scale})`}>
        <g className="billboard">
        <rect x="-13" y="-8" width="26" height="16" rx="5"/><Users x={-9} y={-5} size={10} strokeWidth={2.1}/>
        <text x="5" y="3" textAnchor="middle">{group.size}</text><title>{group.id}, {group.size} civilians {group.status === 'trapped' ? 'at risk' : 'ready for pickup'}</title></g>
      </g>;
    })}
    {frame.shelters.map(site => {
      const [x, y] = junction(map, site.pos);
      const arrivals = site.occupancy - (priorShelter.get(site.id) ?? site.occupancy);
      const named = hospital?.name === site.id;
      const receiving = destination && sameCell(destination, site.pos);
      const description = `${site.id} roadside intake, ${site.occupancy} of ${site.capacity} sheltered${receiving ? ', receiving this Medical unit' : ''}`;
      return <g key={site.id} className="shelter-landmark" data-destination={receiving || undefined} role="img" tabIndex={0} aria-label={description}
        transform={`translate(${x},${y}) scale(${scale})`}>
        <g className="billboard">{arrivals > 0 && animate && <circle key={frame.tick} r="17" className="shelter-ripple"/>}
        <rect x="-12" y="-12" width="24" height="24" rx="5" className="shelter-symbol"/><HousePlus x={-7.5} y={-7.5} size={15} strokeWidth={2.1}/>
        <g transform="translate(15 -9)" pointerEvents="none">
          <rect width={named ? 126 : 30} height="18" rx="4" className="shelter-plaque"/>
          <path d={`M2 17h${(named ? 122 : 26)*site.occupancy/site.capacity}`} stroke="var(--role-shelter)" strokeWidth="3"/>
          <text x={named ? 7 : 15} y="12" textAnchor={named ? 'start' : 'middle'} className="shelter-name">
            {named ? `${site.id} · ${site.occupancy}/${site.capacity}` : `${site.occupancy}/${site.capacity}`}
          </text>
        </g>
        {!named && <g className="shelter-tooltip" transform="translate(-52 -40)" pointerEvents="none" aria-hidden="true">
          <rect width="104" height="22" rx="4" className="shelter-plaque"/>
          <text x="52" y="14" textAnchor="middle" className="shelter-name">{site.id}</text>
        </g>}
        <title>{description}</title></g>
      </g>;
    })}
  </g>;
});

const statusCopy: Record<string, string> = {
  Ready: 'Ready for the run to start',
  'Investigating fire': 'Flying directly to verify the fire alert',
  'Investigating civilian': 'Flying to verify a report of civilians needing help',
  'Investigating road closure': 'Flying to check a reported blocked road',
  Coordinating: 'Reviewing reports and assigning crews',
  'On standby': 'Waiting for an assignment', 'Awaiting refill': 'Waiting for more water', Replanning: 'Looking for another route',
  'En route': 'Traveling to the assignment', Suppressing: 'Using water to bring the fire under control',
  'Out of stock': 'No reserve water left to deliver', 'Staging supplies': 'Moving closer to the fire crew', Resupplying: 'Bringing water to the fire crew', Delivered: 'Water delivered to the fire crew',
  'Locating group': 'Heading to the trapped group', Extracting: 'Getting the group ready for pickup', Transporting: 'Transporting civilians',
  'Awaiting capacity': 'Waiting for a shelter with room', 'Handoff complete': 'Civilians safely delivered to shelter',
  'Managing capacity': 'Checking and reserving shelter places',
};

function Callout({ event, profile, status, current, target, run, onClear, onEvent }: {
  event?: MissionEvent; profile?: UnitProfile; status?: string; current?: Pos; target?: Pos | null;
  run: RunSetup; onClear?: () => void; onEvent?: (event: MissionEvent) => void;
}) {
  const headingTo = status === 'En route' && target && current && !sameCell(current, target) ? `Traveling toward ${coordinate(target)}` : undefined;
  const action = headingTo ?? (status && statusCopy[status]) ?? status;
  return <div className="live-callout" data-kind={event?.kind} data-callout={event ? 'event' : 'agent'}>
      {event && onEvent ? <button type="button" onClick={() => onEvent(event)} className="map-callout-card" aria-label={`Trace ${event.title}`}>
        <span className="callout-row">{event.label} <ArrowUpRight size={11} aria-hidden="true"/></span><strong>{event.title}</strong>
      </button> : event?.packet ? <Link href={packetLink(event.packet.id, run)} className="map-callout-card" aria-label={`Inspect ${event.title}`}>
        <span className="callout-row">{event.label} <ArrowUpRight size={11} aria-hidden="true"/></span><strong>{event.title}</strong>
      </Link> : <div className="map-callout-card" aria-label={event ? event.title : `${profile?.name} map details`}>
        <div className="callout-row">{event ? event.label : <><span>{profile?.short} {current && `· ${coordinate(current)}`}</span><button type="button" aria-label="Close agent popup" onClick={onClear}><X size={12} aria-hidden="true"/></button></>}</div>
        <strong>{event?.title ?? action}</strong>
      </div>}
  </div>;
}

function lineThrough(points: Pos[]) {
  return `M${points.map(point => point.join(',')).join(' L')}`;
}

const RouteHistory = memo(function RouteHistory({ map, run, tick, roles, focusRole }: { map: DistrictMap; run: Run; tick: number; roles: UnitProfile[]; focusRole?: UnitId }) {
  const recent = run.frames.slice(Math.max(0, tick - 5), tick);
  return <g className="unit-history" aria-hidden="true">{roles.filter(profile => profile.id === focusRole).map(profile => {
    const points: Pos[] = [];
    for (const frame of recent) {
      const agent = frame.agents[profile.id];
      if (agent && (!points.length || !sameCell(points[points.length - 1], agent.pos))) points.push(agent.pos);
    }
    return points.length > 1 && <path key={profile.id} className="unit-track" data-focus={profile.id === focusRole}
      style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties} d={lineThrough(routePoints(map, points, profile.role === 'scout'))}/>;
  })}</g>;
});

const mapIcons = { ...roleIcons, scout: Drone, medical: Ambulance, fire: FireExtinguisher, logistics: Truck };

function smoothHeading(prev: number | undefined, target: number, blend: number) {
  if (prev === undefined) return target;
  const delta = ((target - prev + 540) % 360) - 180;
  return prev + delta * blend;
}

function easeProgress(progress: number, continuing: boolean) {
  if (progress <= 0 || progress >= 1) return progress;
  const smooth = progress * progress * (3 - 2 * progress);
  if (continuing) return progress * 0.84 + smooth * 0.16;
  return progress < 0.5 ? 2 * progress * progress : 1 - ((-2 * progress + 2) ** 2) / 2;
}

function MovingOverlay({ map, frame, previous, roles, focusRole, pinnedRole, event, motion, symbolScale, run, showEnvironment, onAgent, destination, angle, pitch, signals }: MotionProps & { destination?: Pos; angle?: number; pitch:number; signals?:boolean }) {
  const progress = useTravel(previous, motion);
  const headings = useRef(new Map<UnitId, number>());
  const priorFrame = frame.tick >= 2 ? run.frames[frame.tick - 2] : undefined;
  const offsets = useMemo(() => agentOffsets(map, frame, roles, symbolScale, showEnvironment, angle, pitch), [map, frame, roles, symbolScale, showEnvironment, angle, pitch]);
  const previousOffsets = useMemo(() => previous ? agentOffsets(map, previous, roles, symbolScale, showEnvironment, angle, pitch) : undefined,
    [map, previous, roles, symbolScale, showEnvironment, angle, pitch]);
  const markers = roles.flatMap(profile => {
    const agent = frame.agents[profile.id];
    if (!agent) return [];
    const old = previous?.agents[profile.id];
    const from = old?.pos ?? agent.pos;
    const moved = !sameCell(from, agent.pos);
    const priorPos = priorFrame?.agents[profile.id]?.pos;
    const continuing = moved && !!priorPos && !sameCell(priorPos, from);
    const eased = moved ? easeProgress(progress, continuing) : progress;
    const offset = offsets[profile.id] ?? [0, 0];
    const priorOffset = previousOffsets?.[profile.id] ?? offset;
    const trail = traveledRoute(routePoints(map, [from, agent.pos], profile.role === 'scout'), eased);
    const traveled = trail[trail.length - 1];
    // Fade junction collision offsets mid-transit so moving vehicles stay centered on roads.
    const midFactor = moved ? 1 - 0.65 * Math.sin(Math.PI * eased) : 1;
    const [rawX, rawY] = between(priorOffset, offset, eased);
    const x = rawX * midFactor;
    const y = rawY * midFactor;
    const a = trail.at(-2), b = trail.at(-1)!;
    let rawHeading = headings.current.get(profile.id);
    if (moved && a && Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.15) {
      const targetAngle = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      rawHeading = smoothHeading(rawHeading, targetAngle, 0.34);
    } else if (profile.role === 'fire' && agent.status === 'Suppressing' && agent.target) {
      const [tx, ty] = junction(map, agent.target);
      const aimAngle = Math.atan2(ty - b[1], tx - b[0]) * 180 / Math.PI;
      rawHeading = smoothHeading(rawHeading, aimAngle, 0.25);
    } else if (rawHeading === undefined) {
      rawHeading = 0;
    }
    headings.current.set(profile.id, rawHeading);
    return [{ profile, agent, trail, heading: rawHeading, anchor: traveled, position: [traveled[0] + x * symbolScale, traveled[1] + y * symbolScale] as Pos,
      shifted: Math.hypot(x, y) > 3, moved }];
  });
  const focus = markers.find(marker => marker.profile.id === focusRole);
  const packet = !pinnedRole ? event?.packet : undefined;
  const eventPosition = event?.position;
  const location = eventPosition ? junction(map, eventPosition) : undefined;
  const planned = focus?.agent.route && routePoints(map, focus.agent.route, focus.profile.role === 'scout');
  const target = planned && planned.length > 1 ? planned[planned.length - 1] : undefined;
  const focusColor = { '--unit-color': `var(--role-${focusRole && unitRole(focusRole)})` } as CSSProperties;
  return <g>
    {focusRole && <RouteHistory map={map} run={run} tick={frame.tick} roles={roles} focusRole={focusRole}/>}
    {markers.map(({ profile, agent }) => {
      if (profile.id === focusRole || !agent.route || agent.route.length <= 1) return null;
      const pts = routePoints(map, agent.route, profile.role === 'scout');
      if (pts.length <= 1) return null;
      return <path key={`ambient-${profile.id}`} className="ambient-route" style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties} d={lineThrough(pts)} aria-hidden="true"/>;
    })}
    {planned && planned.length > 1 && <path className="planned-route" data-route={focusRole} d={lineThrough(planned)} style={focusColor} aria-hidden="true"/>}
    {target && !destination && <g className="agent-goal" transform={`translate(${target[0]},${target[1]}) scale(${symbolScale})`} style={focusColor} aria-hidden="true"><circle r="9.5"/><FlagTriangleRight x={-5.5} y={-5.5} size={11}/></g>}
    {markers.filter(marker => marker.moved).map(({ profile, trail }) => <path key={profile.id} className="current-track" data-focus={profile.id === focusRole}
      style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties} d={lineThrough(trail)} aria-hidden="true"/>)}
    {event && !pinnedRole && location && <g className="map-event-location" data-kind={event.kind} transform={`translate(${location[0]},${location[1]}) scale(${symbolScale})`} aria-hidden="true"><circle r="22"/></g>}
    {markers.filter(marker => marker.shifted).map(({ profile, anchor, position }) => <path key={profile.id} className="unit-position-tether"
      style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties} d={lineThrough([anchor, position])} aria-hidden="true"/>)}
    {showEnvironment && markers.map(({agent,profile,position}) => {
      if (agent.status!=='Suppressing'||!agent.target) return null;
      const [x,y]=junction(map,agent.target);
      return <path key={profile.id} className="water-jet" d={`M${position.join(' ')} Q${(x+position[0])/2} ${Math.min(y,position[1])-19*symbolScale} ${x} ${y}`}
        fill="none" stroke="#83dcff" strokeWidth={2.7*symbolScale} strokeDasharray="4 2"/>;
    })}
    {signals && <RadioLinks messages={run.messages.filter(m => m.tick===frame.tick)}
      points={new Map(markers.map(m=>[m.profile.id,m.position]))} scale={symbolScale} progress={progress}/>}
    {markers.map(({ profile, agent, heading, moved, position: [x, y] }) => {
      const direction=(heading+(angle??0))*Math.PI/180;
      const yaw=Math.atan2(Math.sin(direction)*(angle===undefined?1:pitch),Math.cos(direction))*180/Math.PI;
      const vehicle=profile.role!=='command' && profile.role!=='shelter';
      const Icon = mapIcons[profile.role];
      const active = focusRole === profile.id;
      const exchanging = profile.id === (packet?.sender_unit ?? packet?.sender) || profile.id === (packet?.receiver_unit ?? packet?.receiver);
      const number = profile.id === profile.role ? undefined : profile.id.split('-')[1];
      const aboard = profile.role === 'medical' && frame.groups.find(group => group.status === 'in_transit' &&
        (agent.group_id === group.id || (agent.group_id === undefined && profile.id === 'medical')))?.size;
      const level = profile.role === 'fire' ? frame.metrics.water / 3 : profile.role === 'logistics' ? frame.metrics.stock / 18 : undefined;
      const busy = moved || agent.status === 'Suppressing' || agent.status.startsWith('Investigating') || agent.status === 'Extracting';
      const label = aboard ? `${aboard} aboard` : profile.short;
      const labelWidth = Math.max(34, label.length * 5.5 + 12);
      return <g key={profile.id} className="map-agent" data-role={profile.role} data-unit={profile.id} data-focus={active}
        style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties} transform={`translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${symbolScale})`}>
        <g className="billboard" tabIndex={onAgent ? 0 : undefined} role={onAgent ? 'button' : undefined} aria-label={`${onAgent ? 'Follow ' : ''}${profile.name} at ${coordinate(agent.pos)}`} aria-pressed={onAgent ? pinnedRole === profile.id : undefined}
          onClick={onAgent ? () => onAgent(profile.id) : undefined} onKeyDown={onAgent ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onAgent(profile.id); } } : undefined}>
          {active && <circle r="18" className="unit-focus-ring"/>}
          {exchanging && !active && <circle r="16.5" className="unit-exchange-ring"/>}
          {vehicle ? <>
            <circle r="15" fill="#061326" fillOpacity=".35"/>
            <Vehicle role={profile.role} heading={yaw} busy={busy} level={level}/>
          </> : <><circle r="13.3" className="unit-token"/><Icon x={-7.3} y={-7.3} size={14.6} strokeWidth={2}/></>}
          {agent.status==='Extracting' || (agent.status==='Transporting' && !moved && aboard)
            ? <g className="passengers" fill="#ffc96a">{[0,1,2].map(i=><circle key={i} r="2.3" cx={-18-i*5} cy={6-i*3}/>)}</g> : null}
          {number && <g className="crew-number" aria-hidden="true"><circle cx="10" cy="-10" r="5.2"/><text x="10" y="-7.8">{number}</text></g>}
          <title>{profile.name} at {coordinate(agent.pos)}, {agent.status}</title>
        </g>
        {(active || (!focusRole && aboard)) && <g className="billboard" pointerEvents="none"><g className="unit-label" transform={`translate(${-labelWidth / 2},-33)`}>
          <rect width={labelWidth} height="17" rx="4"/><text x={labelWidth / 2} y="11.7" textAnchor="middle">{label}</text></g>
        </g>}
      </g>;
    })}
  </g>;
}

const MapKnowledge = memo(function MapKnowledge({ map, knowledge, frame, scale }: { map: DistrictMap; knowledge: AgentKnowledge; frame: Frame; scale: number }) {
  const scout = knowledge.role === 'scout' && frame.agents.scout;
  const origin = scout && junction(map, scout.pos);
  return <g className="map-knowledge" aria-hidden="true">
    {origin && Object.entries(map.scanMeters).map(([kind, range]) => <circle key={kind} className="scout-range" data-inner={kind === 'closures'}
      cx={origin[0]} cy={origin[1]} r={range / map.metersPerUnit}/>)}
    {knowledge.locations.map(({ position, label, kind }, index) => {
      const [x, y] = junction(map, position);
      return <g key={`${cellKey(position)}-${kind}`} className="knowledge-point" data-kind={kind} transform={`translate(${x},${y}) scale(${scale})`}>
        <path d="M0 -6 6 0 0 6 -6 0Z"/><text x="9" y={index % 2 ? '-8' : '12'}>{label}</text>
      </g>;
    })}
  </g>;
});

type CityMapProps = { cinematic?: boolean; signals?: boolean } & Omit<MotionProps, 'map' | 'symbolScale' | 'showEnvironment'> & {
  district: Scenario; playing: boolean; knowledge?: AgentKnowledge; tracePlaces?: Pos[]; compact?: boolean;
  onClear?: () => void; onEvent?: (event: MissionEvent) => void;
  onOriginChange?: (origin: Pos | null) => void; originDisabled?: boolean;
};

const mapArrows: Record<string, Pos> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function CityMap({ district, cinematic, signals, playing, knowledge, tracePlaces, compact, onOriginChange, originDisabled, ...props }: CityMapProps) {
  const { map } = district;
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; screen: Pos; center: Pos; orbit?: number } | null>(null);
  const [size, setSize] = useState({ width: map.width, height: map.height });
  const [mapView, setMapView] = useState<MapCamera>();
  const [panning, setPanning] = useState(false);
  const [layers, setLayers] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [aim, setAim] = useState<Pos>();
  const initial = props.run.frames[0];
  const campus = map.labels.find(label => label.kind === 'university');
  const response = useMemo(() => responseBounds(map, initial, campus?.point), [map, initial, campus]);
  const [orbit, setOrbit] = useState(false);
  const [failed, setFailed] = useState(false);
  const wasFollowing = useRef(false);
  const [tilt,setTilt] = useState(defaultTilt);
  const [angle, setAngle] = useState(32);
  const spatial = orbit && !failed && !knowledge && !placing;
  const moment = cinematic && props.frame.tick > 1 && props.event?.tick === props.frame.tick ? props.event : undefined;
  const tracking = props.pinnedRole ?? (cinematic && props.frame.tick ? moment?.actor ?? props.focusRole : undefined);
  const point = moment?.position || (tracking && props.frame.agents[tracking]?.pos);
  const location = point && junction(map, point);
  const tx = location?.[0], ty = location?.[1];
  useLayoutEffect(() => {
    if (wasFollowing.current && !tracking && !spatial) setMapView(undefined);
    wasFollowing.current = !!tracking;
    if (cinematic && !tracking && props.frame.tick === 0) setMapView({focus:'overview',zoom:1});
    if (tx === undefined || ty === undefined || compact || placing) return;
    setMapView({focus:'response', zoom:cinematic ? 1.65 : 1.55, center:[tx,ty]});
  }, [tx,ty,compact,placing,cinematic,tracking,spatial]);
  const camera: MapCamera = mapView ?? { zoom: 1, focus: compact ? 'overview' : 'response' };
  const { zoom, focus } = camera;
  const goal = mapViewport(map, camera, size, response, campus?.point);
  const [viewport, setViewport] = useState(goal);
  const current = useRef(viewport);
  useLayoutEffect(() => {
    const start = current.current;
    const time = performance.now();
    const instant = panning || compact || spatial || !tracking || matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    function move(now: number) {
      const t = instant ? 1 : 1 - Math.pow(1-Math.min(1, Math.max(0,now-time)/440),3);
      const next = {...goal};
      for (const key of ['x','y','width','height','unit'] as const) next[key] = start[key] + (goal[key]-start[key])*t;
      current.current = next;
      setViewport(next);
      if (t<1) raf = requestAnimationFrame(move);
    }
    move(time);
    return () => cancelAnimationFrame(raf);
  }, [goal.x,goal.y,goal.width,goal.height,goal.unit,panning,compact,spatial,tracking]);
  const { x, y, width, height, unit } = viewport;
  const center: Pos = [x + width / 2, y + height / 2];
  const picking = placing && !!onOriginChange && !originDisabled && !knowledge;
  const cursor = aim && aim[0] >= x && aim[0] <= x + width && aim[1] >= y && aim[1] <= y + height ? aim : center;
  const origin = props.run.origin;
  const markedOrigin = picking ? nearestJunction(map, cursor) : props.frame.tick === 0 && !knowledge ? origin : undefined;
  const marker = markedOrigin ? junction(map, markedOrigin) : undefined;
  const smallMap = compact || size.width < 540;
  const symbolScale = unit * (smallMap ? .76 : 1.16);
  const showDispatch = !compact && !knowledge && !!props.frame.alerts;
  const gutter = Math.max(0, -x / unit);
  const rails = !spatial && size.height >= 410 && showDispatch && focus === 'overview' && gutter >= 159;
  const call = !props.pinnedRole || props.pinnedRole === 'scout' ? scoutCall(props.frame) : undefined;
  const callPoint = call && junction(map, call.pos);
  const roles = knowledge ? props.roles.filter(role => role.id === knowledge.role) : props.roles;
  const followed = props.pinnedRole && props.frame.agents[props.pinnedRole];
  const profile = followed && roles.find(role => role.id === props.pinnedRole);
  const focused = props.focusRole && unitRole(props.focusRole) === 'medical' ? props.frame.agents[props.focusRole] : undefined;
  const medicalTarget = focused?.status === 'Transporting' ? focused.target : undefined;
  const destination = layers && !knowledge && medicalTarget
    ? props.frame.shelters.find(site => sameCell(site.pos, medicalTarget))?.pos : undefined;
  useLayoutEffect(() => {
    if (originDisabled || knowledge) setPlacing(false);
  }, [originDisabled, knowledge]);

  useLayoutEffect(() => {
    if (!svg.current) return;
    const measure = ({ width, height }: { width: number; height: number }) => {
      if (width > 0 && height > 0) setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect));
    measure(svg.current.getBoundingClientRect());
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, []);

  function panTo(point: Pos) { setMapView({ ...camera, center: point }); }

  function locationOnMap(element: SVGSVGElement, sx: number, sy: number): Pos | undefined {
    const transform = element.getScreenCTM();
    if (!transform) return;
    const point = new DOMPoint(sx, sy).matrixTransform(transform.inverse());
    if (point.x >= 0 && point.y >= 0 && point.x <= map.width && point.y <= map.height) return [point.x, point.y];
  }

  function finishPicking(point: Pos) {
    setPlacing(false);
    setAim(undefined);
    onOriginChange?.(point);
  }

  function beginPan(event: PointerEvent<SVGSVGElement>) {
    if (picking || compact || event.button !== 0 || !event.isPrimary || (event.target as Element).closest('[role="button"], .shelter-landmark')) return;
    drag.current = { id: event.pointerId, screen: [event.clientX, event.clientY], center, orbit: spatial && !event.shiftKey ? angle : undefined };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: PointerEvent<SVGSVGElement>) {
    if (picking) {
      const position = locationOnMap(event.currentTarget, event.clientX, event.clientY);
      if (position) setAim(position);
      return;
    }
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = (start.screen[0] - event.clientX) * unit;
    const dy = (start.screen[1] - event.clientY) * unit;
    if (!panning && Math.hypot(dx, dy) < 4 * unit) return;
    setPanning(true);
    if (start.orbit !== undefined) {
      setAngle(Math.round((start.orbit + (event.clientX - start.screen[0])*.35 + 540) % 360 - 180));
      return;
    }
    const a = spatial ? angle * Math.PI/180 : 0;
    const localY = spatial ? dy/tilt : dy;
    panTo([start.center[0] + dx*Math.cos(a)+localY*Math.sin(a), start.center[1] - dx*Math.sin(a)+localY*Math.cos(a)]);
  }

  function endPan() { drag.current = null; setPanning(false); }

  const dispatch = showDispatch && <MapDispatch frame={props.frame} previous={props.previous} playing={playing}
    onScout={props.onAgent ? () => props.onAgent?.('scout') : undefined}/>;
  return <div className="map-frame" data-playing={playing} data-spatial={spatial} data-dispatch-rails={rails}
    style={rails ? { '--dispatch-width': `${Math.min(204, gutter - 24)}px` } as CSSProperties : undefined}>
    <div className="map-stage-area">
    {cinematic && !compact && <div className="film-caption">{props.frame.tick === 0 ? 'Johar Town · District overview' : moment?.title ?? (props.focusRole ? `${props.roles.find(r=>r.id===props.focusRole)?.short} · ${props.frame.agents[props.focusRole]?.status}` : 'District overview')}</div>}
    <div className="map-display" data-map-view={knowledge ? 'agent' : 'city'} data-map-focus={focus}>
      {spatial && <Orbit map={map} view={viewport} angle={angle} tilt={tilt} failed={setFailed}/>}
      {/* Apply the camera's ground-plane perspective to the north-up vector overlays. */}
      <svg ref={svg} style={spatial ? {overflow:'visible',transform:`matrix3d(1,0,0,0,0,1,0,${-2*Math.tan(13*Math.PI/180)*Math.sqrt(1-tilt*tilt)/(tilt*size.height)},0,0,1,0,0,0,0,1)`} : undefined} className="city-map" viewBox={`${x} ${y} ${width} ${height}`} aria-label={`${district.name} street map`} role="group"
        tabIndex={compact ? undefined : 0} aria-description={picking ? 'Click, or use the arrow keys and Enter to place the fire origin.' : compact ? undefined : 'Drag to pan in 2D or orbit in 3D. Shift-drag or use arrows to pan in 3D.'}
        data-pan={!compact} data-panning={panning} data-pick-origin={picking} onPointerDown={beginPan} onPointerMove={movePan} onLostPointerCapture={endPan}
        onClick={event => {
          if (!picking) return;
          const point = locationOnMap(event.currentTarget, event.clientX, event.clientY);
          if (point) finishPicking(nearestJunction(map, point));
        }}
        onKeyDown={event => {
          if (event.target !== event.currentTarget || compact) return;
          const offset = mapArrows[event.key];
          if (!offset && !(picking && ['Escape', 'Enter', ' '].includes(event.key))) return;
          event.preventDefault();
          event.stopPropagation();
          if (picking) {
            if (event.key === 'Escape') setPlacing(false);
            else if (offset) setAim([
              Math.max(0, x, Math.min(map.width, x + width, cursor[0] + offset[0] * 24 * unit)),
              Math.max(0, y, Math.min(map.height, y + height, cursor[1] + offset[1] * 24 * unit)),
            ]);
            else finishPicking(nearestJunction(map, cursor));
          } else if (offset) panTo([center[0] + offset[0] * width * .13, center[1] + offset[1] * height * .13]);
        }}>
        {!spatial && <CityBackdrop map={map} night={!compact}/>}
        <g transform={spatial ? `translate(${center.join(' ')}) scale(1 ${tilt}) rotate(${angle}) translate(${-center[0]} ${-center[1]})` : undefined}
          style={{'--billboard': spatial ? `rotate(${-angle}deg) scaleY(${1/tilt})` : 'none'} as CSSProperties}>
        {!spatial && <>
        {focus !== 'campus' && <rect className="city-basemap-wash" width={map.width} height={map.height} aria-hidden="true"/>}
        <DistrictLabels map={map} scale={symbolScale} top={y} detailed={focus === 'campus' && !smallMap}/></>}
        {layers && (knowledge ? <MapKnowledge map={district.map} knowledge={knowledge} frame={props.frame} scale={symbolScale}/> : <>
          {!picking && <FireLayer pitch={tilt} angle={spatial ? angle : undefined} map={district.map} fire={props.frame.fire} previous={props.previous?.fire} motion={props.motion} playing={playing}/>}
          <Environment map={district.map} frame={props.frame} previous={props.previous} animate={!!props.motion} scale={symbolScale} destination={destination}/>
          {!picking && call && callPoint && <g className="scout-call-target" key={call.id} data-call-kind={call.kind}
            transform={`translate(${callPoint.join(',')}) scale(${symbolScale})`} aria-hidden="true">
            <path d="M-19 -12v-7h7m24 0h7v7m0 24v7h-7m-24 0h-7v-7"/>
            {playing && <circle className="scout-call-ripple" r="18"/>}
          </g>}
          {tracePlaces?.map(point => {
            const [x, y] = junction(district.map, point);
            return <g className="map-trace-place" key={cellKey(point)} transform={`translate(${x},${y}) scale(${symbolScale})`} aria-hidden="true"><circle r="22"/></g>;
          })}
        </>)}
        <MovingOverlay {...props} pitch={tilt} signals={signals && !knowledge && !picking} angle={spatial ? angle : undefined} roles={roles} map={district.map} symbolScale={symbolScale} showEnvironment={layers && !knowledge}
          destination={destination} onAgent={picking ? undefined : props.onAgent}/>
        {marker && markedOrigin && <g className="ignition-marker" data-origin={coordinate(markedOrigin)} transform={`translate(${marker.join(',')}) scale(${unit})`} aria-label={`Fire origin at ${coordinate(markedOrigin)}`} role="img">
          <circle r="12"/><path d="M-16 0h7 M9 0h7 M0-16v7 M0 9v7"/><circle r="3" className="ignition-center"/>
        </g>}
        </g>
      </svg>
      <div className="map-compass" style={{transform:spatial ? `rotate(${angle}deg)` : undefined}} aria-label="North"><span>N</span><svg viewBox="0 0 22 26" fill="none" aria-hidden="true"><path d="m11 2 7 20-7-4-7 4Z" stroke="currentColor"/><path d="M11 2v16l-7 4Z" fill="currentColor" fillOpacity=".7"/></svg></div>
      {!compact && <div className="map-places">
        <button type="button" onClick={() => setMapView({ focus: 'response', zoom: 1 })} aria-pressed={focus === 'response'}><LocateFixed size={14} aria-hidden="true"/> Response area</button>
        {campus && <button type="button" title={campus.name} onClick={() => setMapView({ focus: 'campus', zoom: 1 })} aria-pressed={focus === 'campus'}><GraduationCap size={15} aria-hidden="true"/> UCP</button>}
        {onOriginChange && !knowledge && <button type="button" className="ignition-toggle" disabled={originDisabled} aria-pressed={picking}
          onClick={() => { setPlacing(!picking); setAim(origin ? junction(map, origin) : undefined); if (!picking) svg.current?.focus({ preventScroll: true }); }}><Crosshair size={14} aria-hidden="true"/> Set fire origin</button>}
      </div>}
      {onOriginChange && !knowledge && (picking || origin && props.frame.tick === 0) && <div className="ignition-control">
        <span role="status">{picking ? 'Select a map location for a new run.' : origin && `Fire origin at ${coordinate(origin)}`}</span>
        {picking ? <button type="button" onClick={() => setPlacing(false)}>Cancel</button> : <button type="button" disabled={originDisabled} onClick={() => onOriginChange(null)}>Use default</button>}
      </div>}
      {!compact && !knowledge && !picking && <div className="orbit-controls">
        {failed ? <span role="status">3D unavailable · 2D active</span> : <>
          {spatial && <label title="Drag to orbit. Shift-drag to pan.">Tilt <input type="range" min="45" max="92" value={Math.round(tilt*100)} onChange={e=>setTilt(e.target.valueAsNumber/100)}/></label>}
          {spatial && <label>Orbit <input type="range" min="-180" max="180" value={angle} onChange={e => setAngle(e.target.valueAsNumber)}/></label>}
          <button className="button" aria-pressed={spatial} onClick={() => {
            setOrbit(!spatial);
            setMapView(spatial ? undefined : {focus:'response',zoom:1});
          }}>{spatial ? '2D map' : '3D view'}</button>
        </>}
      </div>}
      {!compact && <div className="map-controls">
        <button aria-label="Zoom in" title="Zoom in" disabled={zoom >= 2.75} onClick={() => setMapView({ ...camera, center, zoom: zoom + .25 })}><Plus size={15} aria-hidden="true"/></button>
        <button aria-label="Zoom out" title="Zoom out" disabled={zoom <= 1 && focus === 'overview'} onClick={() => setMapView(zoom <= 1 ? { focus: 'overview', zoom: 1 } : { ...camera, center, zoom: zoom - .25 })}><Minus size={15} aria-hidden="true"/></button>
        <button aria-label="Reset map zoom" title="Reset map zoom" onClick={() => setMapView({ focus: 'overview', zoom: 1 })}><LocateFixed size={14} aria-hidden="true"/></button>
        <button aria-label="Show environment layers" aria-pressed={layers} title="Toggle environment layers" onClick={() => setLayers(value => !value)}><Layers3 size={14} aria-hidden="true"/></button>
      </div>}
    </div>
    <div className="map-credit"><a href={map.license} target="_blank" rel="noreferrer">{map.source}</a>
      <span aria-hidden="true"> · </span><a href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank" rel="noreferrer">Microsoft footprints</a></div>
    {layers && !picking && focus !== 'campus' && (followed && profile ? <Callout key={profile.id} profile={profile} status={followed.status} current={followed.pos}
      target={followed.target} run={props.run} onClear={props.onClear}/>
      : props.event && <Callout key={props.event.id} event={props.event} run={props.run} onEvent={props.onEvent}/>)}
    </div>
    {rails ? dispatch : dispatch && <details className="dispatch-flyout">
      <summary>Calls &amp; evacuation</summary>{dispatch}
    </details>}
  </div>;
}
