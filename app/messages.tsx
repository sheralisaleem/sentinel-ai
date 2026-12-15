'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Braces, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, GitBranch, Pause, Play, Radio, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { eventFromPacket } from './mission-events';
import { MessageSequence, receiverOf, senderOf, type SequenceEntry, type TransferPhase } from './message-sequence';
import { activeScenario, api, coordinate, maxCrews, setupQuery, tickLabel, unitProfiles, type Message, type Performative, type Pos,
  type Profile, type Run, type RunSetup, type UnitId, type UnitProfile } from './model';
import { useSimulation } from './simulation';
import { Empty, Logo, MessageBadge, RoleIcon, SectionTitle } from './ui';
import './messages.css';

type Recording = Run & { profiles: Profile[] };
type PacketLink = { setup: RunSetup; packetId?: string; error?: string };

const groupOf = (packet?: Message) => typeof packet?.payload.group_id === 'string' ? packet.payload.group_id : undefined;

function resolveRecording(params: Pick<URLSearchParams, 'get' | 'has'>, current: RunSetup): PacketLink {
  const packetId = params.get('packet') ?? undefined;
  if (!packetId || !['scenario', 'seed', 'origin', 'medical_units', 'rescue_units'].some(key => params.has(key))) {
    return { setup: current, packetId };
  }

  const scenario = params.get('scenario');
  if (scenario && scenario !== activeScenario) return { setup: current, error: 'This message belongs to a district that is no longer available.' };
  const seedValue = params.get('seed') ?? String(current.seed);
  const seed = Number(seedValue);
  if (!/^\d+$/.test(seedValue) || seed > 1_000_000) return { setup: current, error: 'This message link has an invalid seed.' };
  const originValue = params.get('origin');
  if (originValue !== null && !/^\d{1,3},\d{1,3}$/.test(originValue)) return { setup: current, error: 'This message link has an invalid fire origin.' };
  const origin = originValue === null ? null : originValue.split(',').map(Number) as Pos;
  const medical_units = Number(params.get('medical_units') ?? 1);
  const rescue_units = Number(params.get('rescue_units') ?? 1);
  if (![medical_units, rescue_units].every(count => Number.isInteger(count) && count >= 1 && count <= maxCrews)) {
    return { setup: current, error: 'This message link has invalid crew counts.' };
  }
  const max_ticks = Number(params.get('max_ticks') ?? 240);
  if (!Number.isInteger(max_ticks) || max_ticks < 1 || max_ticks > 480) return { setup: current, error: 'Invalid safety limit.' };
  return { setup: { scenario: activeScenario, seed, origin, medical_units, rescue_units, max_ticks }, packetId };
}

export function Messages() {
  const { scenario, seed, origin, staffing } = useSimulation();
  const params = useSearchParams();
  const { setup, packetId, error } = resolveRecording(params, { scenario, seed, origin, ...staffing });
  const query = setupQuery(setup);

  return <>
    <h1 className="sr-only">Message Flow</h1>
    {error ? <div className="error glass" role="alert"><CircleAlert size={18} aria-hidden="true"/><p>{error}</p>
      <Link href="/messages" className="button">Open current recording</Link></div> : <RecordedMessages key={query} query={query} packetId={packetId}/>}
  </>;
}

function RecordedMessages({ query, packetId }: { query: string; packetId?: string }) {
  const [recording, setRecording] = useState<Recording>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Recording>(`run?${query}`, controller.signal)
      .then(value => { if (!controller.signal.aborted) setRecording(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load the recording.'); });
    return () => controller.abort();
  }, [query, attempt]);

  if (error) return <div className="error glass" role="alert"><CircleAlert size={18} aria-hidden="true"/>
    <div><strong>Could not load the message recording</strong><p>{error}</p></div>
    <button type="button" className="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button>
    {packetId && <Link href="/messages" className="button">Open current recording</Link>}
  </div>;
  if (!recording) return <div className="loading glass" role="status"><Logo/><strong>Loading message recording…</strong></div>;
  return <MessageReplay key={packetId} run={recording} packetId={packetId}/>;
}

function MessageReplay({ run, packetId }: { run: Recording; packetId?: string }) {
  const actors = unitProfiles(run.profiles, run.frames[0]);
  const actorById = new Map(actors.map(actor => [actor.id, actor]));
  const entries = run.messages.map(message => ({
    message, copy: eventFromPacket(message, run.frames[message.tick]),
    from: actorById.get(senderOf(message))!, to: actorById.get(receiverOf(message))!,
  }));
  const groupsWithMessages = new Set(run.messages.map(groupOf));
  const groups = run.frames.at(-1)?.groups.filter(group => groupsWithMessages.has(group.id)) ?? [];
  const linked = entries.find(({ message }) => message.id === packetId);
  const firstArrival = run.messages.find(packet => packet.payload.topic === 'admission_confirmed');
  const [scope, setScope] = useState(linked ? groupOf(linked.message) ?? 'all' : groupOf(firstArrival) ??
    groups.find(group => group.status === 'in_transit')?.id ?? groups.find(group => group.status === 'extracted')?.id ?? groups[0]?.id ?? 'all');
  const [selectedId, setSelectedId] = useState(linked?.message.id);
  const [phase, setPhase] = useState<TransferPhase>('ready');
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const sequence = entries.filter(({ message }) => scope === 'all' || groupOf(message) === scope);
  const index = Math.max(0, sequence.findIndex(({ message }) => message.id === selectedId));
  const current = sequence[index];
  const nextId = sequence[index + 1]?.message.id;
  const hasNext = nextId !== undefined;
  const group = groups.find(item => item.id === scope);
  const result = group && sequence.slice(0, index + Number(phase === 'received')).find(({ message }) => message.payload.topic === 'admission_confirmed')?.copy.title;
  const status = !group ? '' : result ?? (hasNext || phase !== 'received'
    ? current ? `${current.from.short} → ${current.to.short} · ${current.copy.title}` : 'No exchanges'
    : {
    evacuated: 'Reached shelter', in_transit: 'In transport at the end of the run',
    extracted: 'Waiting for pickup at the end of the run', trapped: 'Awaiting rescue at the end of the run',
  }[group.status]);

  useEffect(() => {
    if (!playing || phase !== 'received') return;
    const timer = window.setTimeout(() => {
      if (nextId) {
        setSelectedId(nextId);
        setPhase('sending');
      } else {
        setPlaying(false);
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [playing, phase, nextId]);

  function select(entry: SequenceEntry) {
    if (scope !== 'all' && groupOf(entry.message) !== scope) setScope(groupOf(entry.message) ?? 'all');
    setSelectedId(entry.message.id);
    setPhase('sending');
    setPlaying(false);
    setPaused(false);
  }

  function changeScope(value: string) {
    setScope(value);
    setSelectedId(undefined);
    setPhase('ready');
    setPlaying(false);
    setPaused(false);
  }

  function togglePlay() {
    if (!current) return;
    if (playing) {
      setPaused(phase === 'sending');
      setPlaying(false);
    } else {
      if (phase === 'received' && !hasNext) {
        setSelectedId(undefined);
        setPhase('sending');
      } else if (phase === 'ready') {
        setPhase('sending');
      }
      setPaused(false);
      setPlaying(true);
    }
  }

  return <div className="message-flow">
    {packetId && !linked && <div className="error glass" role="alert"><CircleAlert size={16} aria-hidden="true"/>
      <p>That message was not found in this recording.</p><Link href="/messages" className="button">Open current recording</Link>
    </div>}
    <div className="flow-layout">
      <section className="glass flow-console" aria-label="Message replay">
        <header className="flow-heading">
          <div><h2><GitBranch size={19} aria-hidden="true"/> Message replay</h2>
            <p>Johar Town · Seed {run.seed} · {run.rescue_units ?? 1} Rescue · {run.medical_units ?? 1} Medical
              {run.origin && <> · Fire at {coordinate(run.origin)}</>}</p></div>
          <div>
            {linked && <Link className="flow-return" href="/messages">Use current run settings</Link>}
            <div className="flow-scope"><label htmlFor="flow-scope">Follow</label><select id="flow-scope" value={scope} onChange={event => changeScope(event.target.value)}>
              {groups.map(item => <option key={item.id} value={item.id}>Group {item.id} · {item.size} people</option>)}
              <option value="all">All messages</option>
            </select></div>
          </div>
        </header>
        {group && <div className="flow-context" aria-live="polite" data-admitted={!!result}><span className="flow-context-dot" aria-hidden="true"/><span>{status}</span></div>}
        <div className="message-playback" role="group" aria-label="Message playback">
          <button className="button primary" type="button" disabled={!current} onClick={togglePlay}>
            {playing ? <Pause size={14} aria-hidden="true"/> : <Play size={14} aria-hidden="true"/>}
            {playing ? 'Pause' : phase === 'received' && !hasNext ? 'Replay' : 'Play'}
          </button>
          <button type="button" className="icon-button" aria-label="Previous message" title="Previous message" disabled={index === 0}
            onClick={() => select(sequence[index - 1])}><ChevronLeft size={20} aria-hidden="true"/></button>
          <button type="button" className="icon-button" aria-label="Next message" title="Next message" disabled={!hasNext}
            onClick={() => select(sequence[index + 1])}><ChevronRight size={20} aria-hidden="true"/></button>
          {!!sequence.length && <input type="range" aria-label="Message position" aria-valuetext={`Message ${index + 1} of ${sequence.length}`}
            min={0} max={sequence.length - 1} value={index} disabled={sequence.length === 1} onChange={event => select(sequence[event.target.valueAsNumber])}/>}
          <output aria-label="Playback position">{current ? <><b>{index + 1}</b> / {sequence.length} <span>· Tick {tickLabel(current.message.tick)}</span></> : '0 messages'}</output>
        </div>
        {current ? <MessageSequence entries={sequence} index={index} phase={phase} paused={paused}
          onSelect={position => select(sequence[position])} onArrival={() => setPhase('received')}/> :
          <Empty>No messages were sent in this recording. Try a different seed or fire origin.</Empty>}
      </section>
      <aside className="flow-side" aria-label="Message details and log">
        {current && <PacketDetails entry={current} entries={entries} onSelect={select}/>}
        <PacketLog entries={entries} actors={actors} selectedId={current?.message.id} onSelect={select}/>
      </aside>
    </div>
  </div>;
}

function PacketDetails({ entry, entries, onSelect }: { entry: SequenceEntry; entries: SequenceEntry[]; onSelect: (entry: SequenceEntry) => void }) {
  const { message, from, to, copy } = entry;
  const thread = entries.filter(({ message: packet }) => packet.correlation_id === message.correlation_id);
  const packetJSON = { id: message.id, tick: message.tick, sender: from.code, receiver: to.code, performative: message.type,
    correlation_id: message.correlation_id, payload: Object.fromEntries(Object.entries(message.payload).filter(([, value]) => value !== null)) };
  return <section className="glass flow-detail" aria-label="Selected message">
    <SectionTitle icon={Braces} action={<span className="flow-packet-id">{message.id}</span>}>Selected message</SectionTitle>
    <div className="flow-detail-body">
      <MessageBadge type={message.type}/>
      <h3>{copy.title}</h3>
      <div className="flow-detail-route">
        <span><RoleIcon profile={from} size={24}/><span><strong>{from.short}</strong><small>{from.code}</small></span></span>
        <ArrowRight size={15} aria-label="to"/>
        <span><RoleIcon profile={to} size={24}/><span><strong>{to.short}</strong><small>{to.code}</small></span></span>
      </div>
      {copy.detail && <p>{copy.detail}</p>}
      {thread.length > 1 && <div className="flow-thread" role="group" aria-label="Conversation messages">
        <span>Conversation</span>
        {thread.map(item => <button className="map-chip" type="button" key={item.message.id} aria-pressed={item.message.id === message.id}
          onClick={() => onSelect(item)} title={item.copy.title}>{item.message.id}</button>)}
      </div>}
    </div>
    <details className="flow-raw">
      <summary>Packet JSON <ChevronDown size={15} aria-hidden="true"/></summary>
      <pre className="code-panel">{JSON.stringify(packetJSON, null, 2)}</pre>
    </details>
  </section>;
}

function PacketLog({ entries, actors, selectedId, onSelect }: {
  entries: SequenceEntry[]; actors: UnitProfile[]; selectedId?: string; onSelect: (entry: SequenceEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<Performative | 'all'>('all');
  const [agent, setAgent] = useState<UnitId | 'all'>('all');
  const terms = query.trim().toLowerCase();
  const types = [...new Set(entries.map(({ message }) => message.type))].sort();
  const filtered = entries.filter(({ message, from, to, copy }) =>
    (type === 'all' || message.type === type) && (agent === 'all' || from.id === agent || to.id === agent) &&
    (!terms || `${message.id} ${copy.title} ${message.summary} ${message.payload.topic} ${groupOf(message) ?? ''} ${from.code} ${to.code} ${from.name} ${to.name}`.toLowerCase().includes(terms)));

  return <section className="glass flow-log" aria-label="Full message log">
    <SectionTitle icon={Radio} action={<span className="count-pill" aria-label={`${filtered.length} messages`}>{filtered.length}</span>}>Full message log</SectionTitle>
    <div className="flow-filters">
      <label className="search-field"><Search size={15} aria-hidden="true"/><input type="search" placeholder="Search messages…" aria-label="Search messages"
        value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label className="select-field"><span className="sr-only">Message type</span><select value={type} onChange={event => setType(event.target.value as typeof type)}>
        <option value="all">All message types</option>{types.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></label>
      <label className="select-field"><span className="sr-only">Filter by agent</span><select value={agent} onChange={event => setAgent(event.target.value as typeof agent)}>
        <option value="all">All agents</option>{actors.map(actor => <option key={actor.id} value={actor.id}>{actor.short}</option>)}</select></label>
    </div>
    <div className="flow-log-list">
      {filtered.length ? filtered.map(entry => <button type="button" key={entry.message.id} aria-pressed={selectedId === entry.message.id} onClick={() => onSelect(entry)}>
        <span className="flow-log-route"><b>{entry.from.short} <ArrowRight size={12} aria-label="to"/> {entry.to.short}</b>
          <small>Tick {tickLabel(entry.message.tick)}</small></span><strong>{entry.copy.title}</strong>
      </button>) : <Empty>{entries.length ? 'No messages match these filters.' : 'This recording has no messages.'}</Empty>}
    </div>
  </section>;
}
