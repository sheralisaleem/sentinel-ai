'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Braces,
  ChevronDown,
  Cpu,
  Radio,
  RotateCw,
  Search,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import type { NodeTelemetry, ThreadHop } from './agent-network-model';
import type { SequenceEntry } from './message-sequence';
import {
  agentLink,
  coordinate,
  msgColors,
  tickLabel,
  type Message,
  type Performative,
  type Pos,
  type UnitId,
  type UnitProfile,
} from './model';
import { Empty, MessageBadge, RoleIcon, SectionTitle } from './ui';

const groupOf = (packet?: Message) =>
  typeof packet?.payload.group_id === 'string' ? packet.payload.group_id : undefined;

function isPos(value: unknown): value is Pos {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}

function PayloadChips({ payload }: { payload: Message['payload'] }) {
  const chips: { key: string; label?: string; value: string; accent?: 'topic' | 'hazard' }[] = [];
  if (payload.topic) {
    chips.push({ key: 'topic', value: payload.topic.replace(/_/g, ' '), accent: 'topic' });
  }
  if (typeof payload.group_id === 'string') {
    chips.push({ key: 'group', label: 'Group', value: payload.group_id });
  }
  if (typeof payload.people === 'number') {
    chips.push({ key: 'people', label: 'People', value: String(payload.people) });
  }
  if (typeof payload.site_id === 'string') {
    chips.push({ key: 'site', label: 'Shelter', value: payload.site_id });
  }
  if (isPos(payload.location)) {
    chips.push({ key: 'loc', label: 'Cell', value: coordinate(payload.location) });
  }
  if (typeof payload.severity === 'number') {
    chips.push({
      key: 'sev',
      label: 'Sev',
      value: `${payload.severity}/3`,
      accent: payload.severity >= 3 ? 'hazard' : undefined,
    });
  }
  if (typeof payload.intensity === 'number') {
    chips.push({
      key: 'int',
      label: 'Fire',
      value: `${Math.round(payload.intensity * 100)}%`,
      accent: 'hazard',
    });
  }
  if (typeof payload.amount === 'number') {
    chips.push({ key: 'amt', label: 'Water', value: `${payload.amount}u` });
  }
  if (typeof payload.reason === 'string' && payload.reason) {
    chips.push({ key: 'reason', label: 'Reason', value: payload.reason });
  }
  if (!chips.length) return null;
  return (
    <div className="flow-payload-chips" aria-label="FIPA payload attributes">
      {chips.map(chip => (
        <span key={chip.key} className="flow-payload-chip" data-accent={chip.accent}>
          {chip.label && <span>{chip.label}</span>}
          <strong>{chip.value}</strong>
        </span>
      ))}
    </div>
  );
}

export type MessageInspectorPanelProps = {
  entries: SequenceEntry[];
  actors: UnitProfile[];
  tick: number;
  selectedEntry?: SequenceEntry;
  selectedAgentId?: UnitId;
  telemetry: Map<UnitId, NodeTelemetry>;
  activeThread: ThreadHop[];
  performativeFilter: Performative | 'all';
  onPerformativeFilter: (type: Performative | 'all') => void;
  onSelectEntry: (entry: SequenceEntry) => void;
  onSelectAgent: (id: UnitId | undefined) => void;
  onReplayFlight: () => void;
};

export function MessageInspectorPanel({
  entries,
  actors,
  tick,
  selectedEntry,
  selectedAgentId,
  telemetry,
  activeThread,
  performativeFilter,
  onPerformativeFilter,
  onSelectEntry,
  onSelectAgent,
  onReplayFlight,
}: MessageInspectorPanelProps) {
  const selectedActor = selectedAgentId
    ? actors.find(actor => actor.id === selectedAgentId)
    : undefined;
  const selectedTelemetry = selectedAgentId ? telemetry.get(selectedAgentId) : undefined;

  return (
    <aside className="flow-side" aria-label="Agent brain, selected message, and live feed">
      {selectedActor && selectedTelemetry ? (
        <AgentBrainCard
          actor={selectedActor}
          telemetry={selectedTelemetry}
          tick={tick}
          entries={entries}
          hasPacket={!!selectedEntry}
          onSelectEntry={onSelectEntry}
          onShowPacket={() => onSelectAgent(undefined)}
        />
      ) : selectedEntry ? (
        <SelectedExchangeCard
          entry={selectedEntry}
          activeThread={activeThread}
          onSelectEntry={onSelectEntry}
          onSelectAgent={onSelectAgent}
          onReplayFlight={onReplayFlight}
        />
      ) : (
        <section className="glass flow-detail" aria-label="Exchange inspector">
          <SectionTitle icon={Braces}>FIPA inspector</SectionTitle>
          <Empty>Click any agent node or message to inspect Python reasoning and FIPA payloads.</Empty>
        </section>
      )}

      <LiveMessageFeed
        entries={entries}
        actors={actors}
        tick={tick}
        selectedId={selectedEntry?.message.id}
        performativeFilter={performativeFilter}
        onPerformativeFilter={onPerformativeFilter}
        onSelectEntry={onSelectEntry}
      />
    </aside>
  );
}

function AgentBrainCard({
  actor,
  telemetry,
  tick,
  entries,
  hasPacket,
  onSelectEntry,
  onShowPacket,
}: {
  actor: UnitProfile;
  telemetry: NodeTelemetry;
  tick: number;
  entries: SequenceEntry[];
  hasPacket: boolean;
  onSelectEntry: (entry: SequenceEntry) => void;
  onShowPacket: () => void;
}) {
  const activeTrace = telemetry.tickTrace ?? telemetry.latestTrace;
  const isCurrentTickTrace = !!telemetry.tickTrace;
  const entryById = new Map(entries.map(item => [item.message.id, item]));

  return (
    <section
      className="glass flow-detail agent-brain"
      aria-label={`${actor.name} live Python brain`}
      style={{ '--brain-color': `var(--role-${actor.role})` } as CSSProperties}
    >
      <SectionTitle
        icon={Cpu}
        action={
          <div className="agent-brain-head-actions">
            {hasPacket && (
              <button type="button" className="map-chip" onClick={onShowPacket}>
                Show selected packet
              </button>
            )}
            <Link
              className="agent-brain-code-link"
              href={agentLink(actor.role, 'implementation')}
              title={`Open ${actor.name} Python policy source`}
            >
              Python code <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          </div>
        }
      >
        Python agent brain
      </SectionTitle>

      <div className="agent-brain-body">
        <div className="agent-brain-identity">
          <RoleIcon profile={actor} size={34} />
          <div className="agent-brain-title">
            <h3>{actor.name}</h3>
            <span className="mono">{actor.code} · {actor.model}</span>
          </div>
          <span
            className="agent-brain-status"
            data-critical={telemetry.isCriticalActive || undefined}
          >
            <i aria-hidden="true" />
            {telemetry.status}
          </span>
        </div>

        <div className="agent-brain-metrics">
          <div>
            <span>Position</span>
            <strong className="mono">
              {telemetry.coord}
              {telemetry.targetCoord && telemetry.targetCoord !== telemetry.coord && (
                <> <ArrowRight size={11} aria-hidden="true" /> {telemetry.targetCoord}</>
              )}
            </strong>
          </div>
          <div>
            <span>Resource</span>
            <strong>{telemetry.resourceLabel}</strong>
            {telemetry.resourceRatio !== undefined && (
              <span className="agent-brain-bar" aria-hidden="true">
                <i style={{ width: `${Math.round(telemetry.resourceRatio * 100)}%` }} />
              </span>
            )}
          </div>
          <div>
            <span>Traffic</span>
            <strong className="mono">↑{telemetry.sentCount} ↓{telemetry.receivedCount}</strong>
          </div>
        </div>

        {activeTrace ? (
          <div className="agent-brain-trace">
            <header>
              <strong>
                {isCurrentTickTrace
                  ? `Tick ${tickLabel(tick)} decision`
                  : `Latest decision · Tick ${tickLabel(activeTrace.tick)}`}
              </strong>
            </header>
            <dl>
              {activeTrace.observations.length > 0 && (
                <div>
                  <dt>Observed</dt>
                  <dd>{activeTrace.observations.join(' · ')}</dd>
                </div>
              )}
              <div>
                <dt>Rule</dt>
                <dd>{activeTrace.rule}</dd>
              </div>
              <div>
                <dt>Decision</dt>
                <dd>{activeTrace.action}</dd>
              </div>
              <div>
                <dt>Outcome</dt>
                <dd>{activeTrace.outcome}</dd>
              </div>
            </dl>
            {activeTrace.evidence.length > 0 && (
              <div className="agent-brain-evidence" aria-label="Decision evidence">
                <span>Evidence</span>
                {activeTrace.evidence.map(id => {
                  const linked = entryById.get(id);
                  return linked ? (
                    <button
                      key={id}
                      type="button"
                      className="map-chip"
                      onClick={() => onSelectEntry(linked)}
                      title={`${linked.from.short} → ${linked.to.short}: ${linked.copy.title}`}
                    >
                      {id}
                    </button>
                  ) : (
                    <span key={id} className="map-chip">{id}</span>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="muted agent-brain-empty">
            No LangGraph decision recorded yet at tick {tickLabel(tick)}.
          </p>
        )}
      </div>
    </section>
  );
}

function SelectedExchangeCard({
  entry,
  activeThread,
  onSelectEntry,
  onSelectAgent,
  onReplayFlight,
}: {
  entry: SequenceEntry;
  activeThread: ThreadHop[];
  onSelectEntry: (entry: SequenceEntry) => void;
  onSelectAgent: (id: UnitId) => void;
  onReplayFlight: () => void;
}) {
  const { message, from, to, copy } = entry;
  const packetJSON = {
    id: message.id,
    tick: message.tick,
    sender: from.code,
    receiver: to.code,
    performative: message.type,
    correlation_id: message.correlation_id,
    payload: Object.fromEntries(
      Object.entries(message.payload).filter(([, value]) => value !== null),
    ),
  };

  return (
    <section className="glass flow-detail" aria-label="Selected FIPA exchange">
      <SectionTitle
        icon={Braces}
        action={
          <div className="flow-detail-actions">
            <span className="flow-packet-id">{message.id} · T{tickLabel(message.tick)}</span>
            <button
              type="button"
              className="map-chip replay-flight-btn"
              onClick={onReplayFlight}
              title="Replay this packet flight across the network"
            >
              <RotateCw size={11} aria-hidden="true" /> Replay flight
            </button>
          </div>
        }
      >
        Selected exchange
      </SectionTitle>

      <div className="flow-detail-body">
        <div className="flow-detail-badges">
          <MessageBadge type={message.type} />
          <span className="flow-corr-chip mono" title="FIPA Correlation ID">
            {message.correlation_id}
          </span>
        </div>

        <h3>{copy.title}</h3>

        <div className="flow-detail-route">
          <button
            type="button"
            className="flow-route-actor"
            onClick={() => onSelectAgent(from.id)}
            title={`Inspect ${from.name} Python brain`}
          >
            <RoleIcon profile={from} size={24} />
            <span>
              <strong>{from.short}</strong>
              <small>{from.code}</small>
            </span>
          </button>
          <ArrowRight size={15} aria-label="to" />
          <button
            type="button"
            className="flow-route-actor"
            onClick={() => onSelectAgent(to.id)}
            title={`Inspect ${to.name} Python brain`}
          >
            <RoleIcon profile={to} size={24} />
            <span>
              <strong>{to.short}</strong>
              <small>{to.code}</small>
            </span>
          </button>
        </div>

        {copy.detail && <p>{copy.detail}</p>}

        <PayloadChips payload={message.payload} />

        {activeThread.length > 1 && (
          <div className="flow-thread" role="group" aria-label="Conversation thread hops">
            <span>Thread ({activeThread.length} hops)</span>
            {activeThread.map(hop => (
              <button
                className="map-chip flow-thread-hop"
                type="button"
                key={hop.entry.message.id}
                aria-pressed={hop.entry.message.id === message.id}
                style={{ '--hop-color': msgColors[hop.entry.message.type] } as CSSProperties}
                onClick={() => onSelectEntry(hop.entry)}
                title={`Step ${hop.step}/${hop.total} · ${hop.entry.from.short} → ${hop.entry.to.short}: ${hop.entry.copy.title}`}
              >
                <b className="flow-hop-num">{hop.step}</b>
                {hop.entry.message.id}
              </button>
            ))}
          </div>
        )}
      </div>

      <details className="flow-raw">
        <summary>
          Packet JSON <ChevronDown size={15} aria-hidden="true" />
        </summary>
        <pre className="code-panel">{JSON.stringify(packetJSON, null, 2)}</pre>
      </details>
    </section>
  );
}

function LiveMessageFeed({
  entries,
  actors,
  tick,
  selectedId,
  performativeFilter,
  onPerformativeFilter,
  onSelectEntry,
}: {
  entries: SequenceEntry[];
  actors: UnitProfile[];
  tick: number;
  selectedId?: string;
  performativeFilter: Performative | 'all';
  onPerformativeFilter: (type: Performative | 'all') => void;
  onSelectEntry: (entry: SequenceEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const [agent, setAgent] = useState<UnitId | 'all'>('all');
  const [streamMode, setStreamMode] = useState<'upto' | 'all'>('upto');
  const terms = query.trim().toLowerCase();
  const types = [...new Set(entries.map(({ message }) => message.type))].sort();

  const filtered = entries.filter(({ message, from, to, copy }) => {
    if (streamMode === 'upto' && message.tick > tick) return false;
    if (performativeFilter !== 'all' && message.type !== performativeFilter) return false;
    if (agent !== 'all' && from.id !== agent && to.id !== agent) return false;
    if (!terms) return true;
    return `${message.id} ${copy.title} ${message.summary} ${message.payload.topic} ${groupOf(message) ?? ''} ${from.code} ${to.code} ${from.name} ${to.name}`
      .toLowerCase()
      .includes(terms);
  });

  // In live "Up to tick" stream mode, show most recent messages first so active tick sits at the top.
  const ordered = streamMode === 'upto' ? [...filtered].reverse() : filtered;

  return (
    <section className="glass flow-log" aria-label="Live streaming message feed">
      <SectionTitle
        icon={Radio}
        action={
          <div className="flow-log-head-controls">
            <div className="flow-stream-toggle" role="group" aria-label="Feed time window">
              <button
                type="button"
                aria-pressed={streamMode === 'upto'}
                onClick={() => setStreamMode('upto')}
              >
                Up to tick
              </button>
              <button
                type="button"
                aria-pressed={streamMode === 'all'}
                onClick={() => setStreamMode('all')}
              >
                All
              </button>
            </div>
            <span className="count-pill" aria-label={`${ordered.length} messages`}>
              {ordered.length}
            </span>
          </div>
        }
      >
        Live message feed
      </SectionTitle>

      <div className="flow-filters">
        <label className="search-field">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search messages, topics, agents…"
            aria-label="Search messages"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        <label className="select-field">
          <span className="sr-only">Message type</span>
          <select
            value={performativeFilter}
            onChange={event => onPerformativeFilter(event.target.value as Performative | 'all')}
          >
            <option value="all">All performatives</option>
            {types.map(value => (
              <option key={value} value={value}>
                {value[0].toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="select-field">
          <span className="sr-only">Filter by agent</span>
          <select value={agent} onChange={event => setAgent(event.target.value as UnitId | 'all')}>
            <option value="all">All agents</option>
            {actors.map(actor => (
              <option key={actor.id} value={actor.id}>
                {actor.short}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flow-log-list">
        {ordered.length ? (
          ordered.map(entry => {
            const isLive = entry.message.tick === tick;
            return (
              <button
                type="button"
                key={entry.message.id}
                aria-pressed={selectedId === entry.message.id}
                data-live={isLive || undefined}
                onClick={() => onSelectEntry(entry)}
              >
                <span className="flow-log-route">
                  <b>
                    {isLive && <span className="flow-live-dot" aria-hidden="true" />}
                    {entry.from.short} <ArrowRight size={12} aria-label="to" /> {entry.to.short}
                  </b>
                  <span className="flow-log-meta">
                    <MessageBadge type={entry.message.type} />
                    <small>T{tickLabel(entry.message.tick)}</small>
                  </span>
                </span>
                <strong>{entry.copy.title}</strong>
              </button>
            );
          })
        ) : (
          <Empty>
            {entries.length
              ? streamMode === 'upto'
                ? 'No messages sent up to this tick yet. Press Play or switch to All.'
                : 'No messages match these filters.'
              : 'This recording has no messages.'}
          </Empty>
        )}
      </div>
    </section>
  );
}
