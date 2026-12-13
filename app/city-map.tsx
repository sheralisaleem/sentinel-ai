'use client';

import { Building2, Layers3, LocateFixed, Minus, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { memo, useLayoutEffect, useState } from 'react';
import { between, DistrictArtwork, junction, mapHeight, mapWidth, roadKey, roadPath } from './district-art';
import { coordinate, packetLink, type DistrictMap, type Frame, type Message, type Pos, type Profile, type Role, type Run, type Scenario } from './model';
import { sameCell } from './mission-events';
import { MessageBadge, roleIcons } from './ui';

type Viewport = { x: number; y: number; width: number; height: number };
type MotionProps = {
  map: DistrictMap; frame: Frame; previous?: Frame; roles: Profile[]; focusRole?: Role; packet?: Message;
  duration: number; viewport: Viewport; run: Pick<Run, 'scenario' | 'seed'>; layers: boolean;
  onAgent: (id: Role) => void; onClear: () => void;
};

function useTravel(tick: number, previous: Frame | undefined, duration: number) {
  const [progress, setProgress] = useState(1);
  useLayoutEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (!previous || !duration || preference.matches) { setProgress(1); return; }
    setProgress(0);
    const start = performance.now();
    let request: number;
    function draw(now: number) {
      const t = Math.min(1, (now - start) / duration);
      setProgress(t);
      if (t < 1) request = requestAnimationFrame(draw);
    }
    const stop = () => { cancelAnimationFrame(request); setProgress(1); };
    preference.addEventListener('change', stop);
    request = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(request); preference.removeEventListener('change', stop); };
  }, [tick, previous, duration]);
  return progress;
}

const Environment = memo(function Environment({ map, frame, previous }: { map: DistrictMap; frame: Frame; previous?: Frame }) {
  const closed = new Set(frame.fire.filter(cell => cell.blocked).map(cell => cell.pos.join(',')));
  const priorFire = new Set(previous?.fire.map(cell => cell.pos.join(',')));
  return <g>
    {frame.fire.map(({ pos, blocked, intensity }) => {
      const [x, y] = junction(map, pos);
      return <g key={coordinate(pos)} className={priorFire.has(pos.join(',')) ? undefined : 'new-fire'}>
        <circle cx={x} cy={y} r={28 + intensity * 11} className="fire-halo" opacity={.48 + intensity * .43}/>
        <circle cx={x} cy={y} r={11 + intensity * 10} className="fire-core"/>
        <title>{coordinate(pos)} fire intensity {intensity.toFixed(2)}{blocked ? ', junction closed' : ''}</title>
      </g>;
    })}
    <g className="closed-streets">{map.roads.filter(road => closed.has(road.a.join(',')) || closed.has(road.b.join(','))).map(road => <path key={roadKey(road.a, road.b)} d={roadPath(map, road)}/>)}</g>
    {frame.fire.filter(cell => cell.blocked).map(({ pos }) => {
      const [x, y] = junction(map, pos);
      return <g key={coordinate(pos)}><circle cx={x} cy={y} r="7" className="closure-icon"/><path d={`M${x - 3.7},${y}h7.4`} className="closure-bar"/></g>;
    })}
    {frame.groups.filter(group => group.seen && (group.status === 'trapped' || group.status === 'extracted')).map(group => {
      const [x, y] = junction(map, group.pos);
      return <g key={group.id} transform={`translate(${x + 12},${y - 12})`}><path d="M0-5 5 0 0 5-5 0Z" className="civilian-pin"/><text x="8" y="3" className="group-label">{group.id}</text><title>{group.id}, {group.size} civilians, {group.status}</title></g>;
    })}
    {frame.shelters.map(site => {
      const [x, y] = junction(map, site.pos);
      return <g key={site.id} transform={`translate(${x},${y})`}><rect x="-12" y="-12" width="24" height="24" rx="4" className="shelter-pin"/><Building2 x={-7} y={-7} size={14} color="var(--role-shelter)"/><text y="-23" className="shelter-label" textAnchor="middle">{site.id} {site.occupancy}/{site.capacity}</text><title>{site.id}, {site.occupancy} of {site.capacity} occupied</title></g>;
    })}
  </g>;
});

function trimmedLine(from: Pos, to: Pos): [Pos, Pos] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const margin = Math.min(.33, 17 / (length || 1));
  return [between(from, to, margin), between(from, to, 1 - margin)];
}

function markerOffset(frame: Frame | undefined, id: Role, position: Pos, roles: Profile[]) {
  const peers = roles.filter(role => {
    const agent = frame?.agents[role.id];
    return agent && sameCell(agent.pos, position);
  });
  return { peers: peers.length, offset: peers.length ? (peers.findIndex(role => role.id === id) - (peers.length - 1) / 2) * 22 : 0 };
}

function Callout({ anchor, viewport, packet, profile, status, current, run, onClear }: {
  anchor: Pos; viewport: Viewport; packet?: Message; profile?: Profile; status?: string; current?: Pos;
  run: Pick<Run, 'scenario' | 'seed'>; onClear: () => void;
}) {
  const [x, y] = anchor;
  if (x < viewport.x + 12 || x > viewport.x + viewport.width - 12 || y < viewport.y + 12 || y > viewport.y + viewport.height - 12) return null;
  const width = 173;
  const height = 69;
  const placeRight = x + width + 29 < viewport.x + viewport.width;
  const left = placeRight ? x + 23 : Math.max(viewport.x + 9, x - width - 23);
  const top = Math.max(viewport.y + 10, Math.min(y - 70, viewport.y + viewport.height - height - 12));
  const edgeX = placeRight ? left : left + width;
  return <g className="live-callout" data-callout={packet ? 'event' : 'agent'}>
    <path d={`M${x},${y} L${edgeX},${top + 40}`} className="callout-leader"/>
    <foreignObject x={left} y={top} width={width} height={height} className="callout-object">
      {packet ? <Link href={packetLink(packet.id, run)} className="map-callout-card" aria-label={`Inspect ${packet.summary}`}>
        <MessageBadge type={packet.type}/><strong>{packet.summary}</strong>
      </Link> : <div className="map-callout-card" aria-label={`${profile?.name} map details`}>
        <div className="callout-row"><span>{profile?.code} {current && `· ${coordinate(current)}`}</span><button type="button" aria-label="Close agent popup" onClick={onClear}><X size={12} aria-hidden="true"/></button></div>
        <strong>{status}</strong>
      </div>}
    </foreignObject>
  </g>;
}

function MovingOverlay({ map, frame, previous, roles, focusRole, packet, duration, viewport, run, layers, onAgent, onClear }: MotionProps) {
  const progress = useTravel(frame.tick, previous, duration);
  const markers = roles.flatMap(profile => {
    const agent = frame.agents[profile.id];
    if (!agent) return [];
    const old = previous?.agents[profile.id];
    const from = junction(map, old?.pos ?? agent.pos);
    const to = junction(map, agent.pos);
    const { offset, peers } = markerOffset(frame, profile.id, agent.pos, roles);
    const priorOffset = old ? markerOffset(previous, profile.id, old.pos, roles).offset : offset;
    const position = between(from, to, progress);
    return [{ profile, agent, from, position: [position[0] + priorOffset + (offset - priorOffset) * progress, position[1]] as Pos, peers }];
  });
  const focus = markers.find(marker => marker.profile.id === focusRole);
  const sender = markers.find(marker => marker.profile.id === packet?.sender);
  const receiver = markers.find(marker => marker.profile.id === packet?.receiver);
  const location = Array.isArray(packet?.payload.location) ? junction(map, packet.payload.location) : undefined;
  const exchange = sender && receiver && !sameCell(sender.position, receiver.position) ? trimmedLine(sender.position, receiver.position) : undefined;
  const target = focus?.agent.target && !sameCell(focus.agent.pos, focus.agent.target) ? junction(map, focus.agent.target) : undefined;
  const eventAnchor = location ?? receiver?.position ?? sender?.position;
  return <g>
    {packet && exchange && <path key={packet.id} className="exchange-line" d={`M${exchange[0].join(',')} L${exchange[1].join(',')}`} markerEnd="url(#exchange-arrow)" aria-hidden="true"/>}
    {packet && location && <g className="map-event-location" transform={`translate(${location[0]},${location[1]})`} aria-hidden="true"><circle r="18"/><circle r="4"/></g>}
    {focus && !sameCell(focus.from, focus.position) && <path className="agent-trail" d={`M${focus.from.join(',')} L${focus.position.join(',')}`} aria-hidden="true"/>}
    {target && <g className="agent-target" transform={`translate(${target[0]},${target[1]})`} aria-hidden="true"><circle r="12"/><text y="-15" textAnchor="middle">Goal</text></g>}
    {markers.map(({ profile, agent, position: [x, y], peers }, index) => {
      const Icon = roleIcons[profile.id];
      const color = `var(--role-${profile.id})`;
      const active = focusRole === profile.id || packet?.sender === profile.id || packet?.receiver === profile.id;
      return <g key={profile.id} className="map-agent" data-role={profile.id} transform={`translate(${x.toFixed(2)},${y.toFixed(2)})`}>
        <g tabIndex={0} role="button" aria-label={`Follow ${profile.name} at ${coordinate(agent.pos)}`} aria-pressed={focusRole === profile.id}
          onClick={() => onAgent(profile.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onAgent(profile.id); } }}>
          {active && <circle r="17" fill={color} fillOpacity=".15" stroke={color} strokeWidth="1"/>}
          <circle r="12" fill="var(--map-marker)" stroke={color} strokeWidth="1.6"/>
          <Icon x={-7} y={-7} size={14} color={color} strokeWidth={1.85}/>
          <title>{profile.name} at {coordinate(agent.pos)}, {agent.status}</title>
        </g>
        {(peers < 2 || active) && <g pointerEvents="none" transform={`translate(${index % 2 ? 13 : -56},10)`}><rect width="43" height="15" rx="3" fill="var(--map-marker)" stroke={color} strokeOpacity=".45"/><text x="21.5" y="10.7" className="map-id" fill={color} textAnchor="middle">{profile.code}</text></g>}
      </g>;
    })}
    {layers && (focus ? <Callout key={focus.profile.id} anchor={focus.position} viewport={viewport} profile={focus.profile} status={focus.agent.status} current={focus.agent.pos} run={run} onClear={onClear}/> : packet && eventAnchor && <Callout key={packet.id} anchor={eventAnchor} viewport={viewport} packet={packet} run={run} onClear={onClear}/>)}
  </g>;
}

export function CityMap({ district, ...props }: Omit<MotionProps, 'map' | 'viewport' | 'layers'> & { district: Scenario }) {
  const [zoom, setZoom] = useState(1);
  const [layers, setLayers] = useState(true);
  const width = mapWidth / zoom;
  const height = mapHeight / zoom;
  const viewport = { x: (mapWidth - width) / 2, y: (mapHeight - height) / 2, width, height };
  return <div className="map-display">
    <svg className="city-map" viewBox={`${viewport.x} ${viewport.y} ${width} ${height}`} aria-label={`${district.name} street map`} role="group">
      <defs>
        <pattern id="map-paper" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".5" fill="var(--map-edge)" opacity=".37"/></pattern>
        <radialGradient id="fire-spread"><stop offset="0" stopColor="var(--heat)" stopOpacity=".42"/><stop offset=".68" stopColor="var(--heat)" stopOpacity=".15"/><stop offset="1" stopColor="var(--heat)" stopOpacity="0"/></radialGradient>
        <marker id="exchange-arrow" viewBox="0 0 6 6" markerWidth="4" markerHeight="4" refX="6" refY="3" orient="auto"><path d="M0 0 6 3 0 6Z" fill="var(--mint)"/></marker>
      </defs>
      <DistrictArtwork map={district.map} district={district.id}/>
      {layers && <Environment map={district.map} frame={props.frame} previous={props.previous}/>}
      <MovingOverlay {...props} map={district.map} viewport={viewport} layers={layers}/>
    </svg>
    <div className="map-compass" aria-label="North"><span>N</span><svg viewBox="0 0 22 26" fill="none" aria-hidden="true"><path d="m11 2 7 20-7-4-7 4Z" stroke="currentColor"/><path d="M11 2v16l-7 4Z" fill="currentColor" fillOpacity=".7"/></svg></div>
    <div className="map-controls">
      <button aria-label="Zoom in" title="Zoom in" disabled={zoom >= 1.8} onClick={() => setZoom(value => Math.min(1.8, value + .2))}><Plus size={15} aria-hidden="true"/></button>
      <button aria-label="Zoom out" title="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .2))}><Minus size={15} aria-hidden="true"/></button>
      <button aria-label="Reset map zoom" title="Reset map zoom" onClick={() => setZoom(1)}><LocateFixed size={14} aria-hidden="true"/></button>
      <button aria-label="Show environment layers" aria-pressed={layers} title="Toggle environment layers" onClick={() => setLayers(value => !value)}><Layers3 size={14} aria-hidden="true"/></button>
    </div>
  </div>;
}
