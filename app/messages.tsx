'use client';

import { useSearchParams } from 'next/navigation';
import { ArrowRight, ArrowUpRight, Braces, ChevronDown, ChevronLeft, ChevronRight, GitBranch, Network, Radio, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { activeScenario, api, maxCrews, msgColors, setupQuery, tickLabel, unitCode, type Catalog, type Message, type Performative, type Pos, type Role, type Run } from './model';
import { useSimulation } from './simulation';
import { Empty, MessageBadge, RoleIcon, SectionTitle, roleIcons } from './ui';

const positions: Record<Role, Pos> = { scout: [95, 111], command: [277, 56], fire: [465, 65], logistics: [638, 120], rescue: [155, 257], medical: [376, 258], shelter: [613, 263] };

function MessageNetwork({ catalog, packets, selected, filter, onFilter }: { catalog: Catalog; packets: Message[]; selected?: Message; filter: string; onFilter: (role: Role) => void }) {
  const pairs = [...new Map(catalog.relationships.map(rel => [[rel.from, rel.to].sort().join(':'), rel])).values()];
  return <svg className="network" viewBox="0 0 730 330" role="group" aria-label="Agent communication network">
    <defs><pattern id="network-dot" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="var(--border-strong)" opacity=".5"/></pattern></defs>
    <rect width="730" height="330" fill="url(#network-dot)"/>
    {pairs.map(({ from, to }) => {
      const [x, y] = positions[from];
      const [a, b] = positions[to];
      const onEdge = (packet: Message) => packet.sender === from && packet.receiver === to || packet.sender === to && packet.receiver === from;
      const edgePackets = packets.filter(onEdge);
      const hot = selected && onEdge(selected);
      const renderedFrom = hot ? positions[selected.sender] : [x, y];
      const renderedTo = hot ? positions[selected.receiver] : [a, b];
      const path = `M${renderedFrom.join(' ')} L${renderedTo.join(' ')}`;
      const fill = hot ? msgColors[selected.type] : edgePackets.length ? 'var(--fog)' : 'var(--border-strong)';
      return <g key={`${from}-${to}`}>
        <path d={path} fill="none" stroke={fill} strokeOpacity={hot ? .94 : .65} strokeWidth={hot ? 1.85 : 1} strokeDasharray={hot ? '5 5' : edgePackets.length ? undefined : '3 5'}/>
        {hot && <circle className="motion-dot" r="4" fill={fill} key={selected.id}><animateMotion dur="1.4s" path={path}/></circle>}
        {edgePackets.length > 0 && <g transform={`translate(${(x + a) / 2},${(y + b) / 2})`}><rect x="-10" y="-9" width="20" height="18" rx="4" fill="var(--surface)" stroke={fill} strokeOpacity=".6"/><text y="3.5" textAnchor="middle" fill={hot ? fill : 'var(--text)'}>{edgePackets.length}</text></g>}
        <title>{from} and {to}: {edgePackets.length} packets through selected tick</title>
      </g>;
    })}
    {catalog.roles.map(role => {
      const Icon = roleIcons[role.id];
      const [x, y] = positions[role.id];
      const isActive = filter === role.id || selected?.sender === role.id || selected?.receiver === role.id;
      const color = `var(--role-${role.id})`;
      return <g key={role.id} transform={`translate(${x},${y})`} className="network-node" role="button" tabIndex={0} aria-label={`Filter messages for ${role.name}`} aria-pressed={filter === role.id}
        onClick={() => onFilter(role.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onFilter(role.id); } }}>
        <circle r={isActive ? 30 : 25} fill={color} fillOpacity={isActive ? .16 : .07} stroke={color} strokeOpacity={isActive ? .65 : .3}/>
        <circle r="18" fill="var(--surface)" stroke={color} strokeWidth="1.2"/><Icon x={-9} y={-9} size={18} color={color}/>
        <rect x="-43" y="29" width="86" height="21" rx="4" fill="var(--surface)" stroke={color} strokeOpacity=".28"/><text y="43" textAnchor="middle" fill={color}>{role.short}</text>
      </g>;
    })}
  </svg>;
}

export function Messages() {
  const { catalog, run, tick, latest, total, go, step, stepping, configure, loading, viewRecording } = useSimulation();
  const params = useSearchParams();
  const requested = params.get('packet');
  const requestedScenario = params.get('scenario');
  const retiredScenario = requestedScenario !== null && requestedScenario !== activeScenario;
  const seedValue = params.get('seed');
  const seedNumber = Number(seedValue);
  const requestedSeed = seedValue && Number.isInteger(seedNumber) && seedNumber >= 0 && seedNumber <= 1_000_000 ? seedNumber : undefined;
  const requestedOrigin = params.get('origin');
  const requestedMedical = Number(params.get('medical_units') ?? 1);
  const requestedRescue = Number(params.get('rescue_units') ?? 1);
  const [selectedId, setSelectedId] = useState<string>();
  const [type, setType] = useState('all');
  const [agent, setAgent] = useState('all');
  const [query, setQuery] = useState('');
  const [allTicks, setAllTicks] = useState(false);
  const [linkError, setLinkError] = useState('');
  const loadedLink = useRef<string | null>(null);
  useEffect(() => {
    if (!requested || retiredScenario) { loadedLink.current = null; setLinkError(''); return; }
    const key = `${requested}/${requestedScenario ?? ''}/${requestedSeed ?? ''}/${requestedOrigin ?? ''}/${requestedMedical}/${requestedRescue}`;
    if (!catalog || !run || loading || key === loadedLink.current) return;
    if (requestedSeed !== undefined || requestedOrigin !== null) {
      const map = catalog.scenarios.find(item => item.id === run.scenario)?.map;
      let origin: Pos | null = null;
      if (requestedOrigin !== null) {
        const [x, y] = requestedOrigin.split(',').map(Number);
        if (!/^\d{1,3},\d{1,3}$/.test(requestedOrigin) || !map || x >= map.columns || !map.points[y * map.columns + x]) {
          loadedLink.current = key;
          setLinkError('This link has an invalid fire origin.');
          return;
        }
        origin = [x, y];
      }
      const seed = requestedSeed ?? run.seed;
      if (![requestedMedical, requestedRescue].every(count => Number.isInteger(count) && count >= 1 && count <= maxCrews)) {
        loadedLink.current = key;
        setLinkError('This link has invalid crew counts.');
        return;
      }
      const next = { scenario: run.scenario, seed, origin, medical_units: requestedMedical, rescue_units: requestedRescue };
      if (setupQuery(next) !== setupQuery(run)) {
        configure(seed, origin, { medical_units: requestedMedical, rescue_units: requestedRescue });
        return;
      }
    }
    const packet = run.messages.find(message => message.id === requested);
    if (packet || latest >= total) {
      loadedLink.current = key;
      setLinkError(packet ? '' : 'This message was not found in the run.');
      if (packet && packet.tick > tick) go(packet.tick);
      return;
    }
    const controller = new AbortController();
    api<Run>(`run?${setupQuery(run)}`, controller.signal).then(recording => {
      if (controller.signal.aborted) return;
      loadedLink.current = key;
      const match = recording.messages.find(item => item.id === requested);
      setLinkError(match ? '' : 'This message was not found in the run.');
      if (match) viewRecording(recording, match.tick);
    }).catch(() => {
      if (controller.signal.aborted) return;
      loadedLink.current = key;
      setLinkError('Could not load this recorded message.');
    });
    return () => controller.abort();
  }, [requested, requestedScenario, requestedSeed, requestedOrigin, requestedMedical, requestedRescue, retiredScenario, catalog, run, loading, latest, total, tick, go, configure, viewRecording]);
  if (!catalog || !run) return null;
  const roles = Object.fromEntries(catalog.roles.map(role => [role.id, role])) as Record<Role, Catalog['roles'][number]>;
  const senderCode = (packet: Message) => unitCode(roles[packet.sender], packet.sender_unit ?? packet.sender);
  const receiverCode = (packet: Message) => unitCode(roles[packet.receiver], packet.receiver_unit ?? packet.receiver);
  const packets = run.messages.filter(message => allTicks || message.tick <= tick);
  const filtered = packets.filter(packet => (agent === 'all' || packet.sender === agent || packet.receiver === agent) && (type === 'all' || packet.type === type)
    && `${packet.id} ${packet.summary} ${packet.payload.topic} ${roles[packet.sender].name} ${roles[packet.receiver].name}`.toLowerCase().includes(query.trim().toLowerCase())).reverse();
  const selected = filtered.find(packet => packet.id === (selectedId ?? (retiredScenario ? undefined : requested))) ?? filtered[0];
  const thread = selected ? packets.filter(packet => packet.correlation_id === selected.correlation_id) : [];
  const packetJSON = selected && { id: selected.id, tick: selected.tick, sender: senderCode(selected), receiver: receiverCode(selected), performative: selected.type, correlation_id: selected.correlation_id,
    payload: Object.fromEntries(Object.entries(selected.payload).filter(([, value]) => value !== null)) };
  const types = Object.keys(catalog.protocol) as Performative[];

  return <>
    <h1 className="sr-only">Message Flow</h1>
    {(linkError || (retiredScenario && requested)) && <p className="mission-error" role="alert">{retiredScenario ? 'This message belongs to a district that is no longer available.' : linkError}</p>}
    <div className="message-layout">
      <section className="glass network-panel">
        <SectionTitle icon={Network} action={<div className="network-ticks"><button className="icon-button" aria-label="Previous tick" disabled={!tick} onClick={() => go(tick - 1)}><ChevronLeft size={17}/></button><span className="map-chip">{allTicks ? 'All recorded ticks' : `Tick ${tickLabel(tick)}`}</span><button className="icon-button" aria-label="Next tick" disabled={stepping || tick === total} onClick={step}><ChevronRight size={17}/></button></div>}>Communication network</SectionTitle>
        <MessageNetwork catalog={catalog} packets={packets} selected={selected} filter={agent} onFilter={role => setAgent(old => old === role ? 'all' : role)}/>
        <div className="network-legend"><span><i/>Observed exchange</span><span><i className="dashed"/>Supported exchange</span><span>Select a node to filter</span></div>
      </section>
      <section className="glass packet-panel">
        <SectionTitle icon={Braces} action={selected && <MessageBadge type={selected.type}/>}>Packet inspector</SectionTitle>
        {!selected ? <Empty>Select a message to inspect its payload.</Empty> : <>
          <div className="packet-heading"><strong>{selected.summary}</strong><small>{catalog.protocol[selected.type]}</small><div className="packet-route"><RoleIcon profile={roles[selected.sender]} size={25}/>{senderCode(selected)}<ArrowRight size={14}/><RoleIcon profile={roles[selected.receiver]} size={25}/>{receiverCode(selected)}</div></div>
          <pre className="code-panel packet-code">{JSON.stringify(packetJSON, null, 2)}</pre>
          <div className="thread"><div><GitBranch size={14}/> Conversation <span className="mono muted">{selected.correlation_id}</span></div><div>{thread.map(packet => <button key={packet.id} className={`map-chip ${packet.id === selected.id ? 'current-packet' : ''}`} onClick={() => { setType('all'); setAgent('all'); setQuery(''); setSelectedId(packet.id); }}>{packet.id} <ArrowUpRight size={11}/></button>)}</div></div>
        </>}
      </section>
      <section className="glass transcripts">
        <SectionTitle icon={Radio} action={<span className="count-pill">{filtered.length}</span>}>Message log</SectionTitle>
        <div className="filters"><label className="search-field"><Search size={15} aria-hidden="true"/><input name="message-search" type="search" aria-label="Search messages" placeholder="Search messages…" value={query} onChange={event => setQuery(event.target.value)}/></label>
          <label className="select-field"><span className="sr-only">Message type</span><select value={type} onChange={event => setType(event.target.value)}><option value="all">All message types</option>{types.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select><ChevronDown size={14}/></label>
          <label className="select-field"><span className="sr-only">Filter by agent</span><select value={agent} onChange={event => setAgent(event.target.value)}><option value="all">All agents</option>{catalog.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select><ChevronDown size={14}/></label>
          <label className="checkbox"><input type="checkbox" checked={allTicks} onChange={event => setAllTicks(event.target.checked)}/> All recorded ticks</label>
        </div>
        <div className="packet-rows"><div className="packet-headers"><span>Tick</span><span>Type</span><span>Route</span><span>Message</span></div>
          {filtered.length ? filtered.map(packet => <button key={packet.id} className={`packet-row ${selected?.id === packet.id ? 'selected' : ''}`} onClick={() => setSelectedId(packet.id)} aria-pressed={selected?.id === packet.id}><span className="mono muted">T{tickLabel(packet.tick)}</span><MessageBadge type={packet.type}/><span className="packet-row-route">{senderCode(packet)}<ArrowRight size={12}/>{receiverCode(packet)}</span><strong>{packet.summary}</strong><ArrowUpRight size={13}/></button>) : <Empty>There are no packets matching these filters.</Empty>}
        </div>
      </section>
      <section className="glass protocol-panel"><SectionTitle icon={Braces}>Message types</SectionTitle><div className="protocol-list">{types.map(value => <button className={value === type ? 'selected' : ''} key={value} onClick={() => setType(old => old === value ? 'all' : value)}><MessageBadge type={value}/><span>{catalog.protocol[value]}</span></button>)}</div></section>
    </div>
  </>;
}
