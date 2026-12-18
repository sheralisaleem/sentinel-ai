'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Flame,
  GitBranch,
  ListTree,
  Network,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  buildTickHistogram,
  computeNetworkEdges,
  computeNetworkLayout,
  computeNodeTelemetry,
  getThreadHops,
  type NodeTelemetry,
} from './agent-network-model';
import { AgentNetworkStage } from './agent-network-stage';
import { MessageInspectorPanel } from './message-inspector-panel';
import {
  MessageSequence,
  receiverOf,
  senderOf,
  type SequenceEntry,
  type TransferPhase,
} from './message-sequence';
import { eventFromPacket } from './mission-events';
import {
  activeScenario,
  api,
  coordinate,
  maxCrews,
  msgColors,
  setupQuery,
  tickLabel,
  unitProfiles,
  type Message,
  type Performative,
  type Pos,
  type Profile,
  type Run,
  type RunSetup,
  type UnitId,
} from './model';
import { useSimulation } from './simulation';
import { Empty, Logo } from './ui';
import './messages.css';

type Recording = Run & { profiles: Profile[] };
type PacketLink = { setup: RunSetup; packetId?: string; error?: string };
type ViewMode = 'network' | 'sequence';

const groupOf = (packet?: Message) =>
  typeof packet?.payload.group_id === 'string' ? packet.payload.group_id : undefined;

function resolveRecording(params: Pick<URLSearchParams, 'get' | 'has'>, current: RunSetup): PacketLink {
  const packetId = params.get('packet') ?? undefined;
  if (!packetId || !['scenario', 'seed', 'origin', 'medical_units', 'rescue_units'].some(key => params.has(key))) {
    return { setup: current, packetId };
  }

  const scenario = params.get('scenario');
  if (scenario && scenario !== activeScenario) {
    return { setup: current, error: 'This message belongs to a district that is no longer available.' };
  }
  const seedValue = params.get('seed') ?? String(current.seed);
  const seed = Number(seedValue);
  if (!/^\d+$/.test(seedValue) || seed > 1_000_000) {
    return { setup: current, error: 'This message link has an invalid seed.' };
  }
  const originValue = params.get('origin');
  if (originValue !== null && !/^\d{1,3},\d{1,3}$/.test(originValue)) {
    return { setup: current, error: 'This message link has an invalid fire origin.' };
  }
  const origin = originValue === null ? null : (originValue.split(',').map(Number) as Pos);
  const medical_units = Number(params.get('medical_units') ?? 1);
  const rescue_units = Number(params.get('rescue_units') ?? 1);
  if (![medical_units, rescue_units].every(count => Number.isInteger(count) && count >= 1 && count <= maxCrews)) {
    return { setup: current, error: 'This message link has invalid crew counts.' };
  }
  const max_ticks = Number(params.get('max_ticks') ?? 240);
  if (!Number.isInteger(max_ticks) || max_ticks < 1 || max_ticks > 480) {
    return { setup: current, error: 'Invalid safety limit.' };
  }
  return { setup: { scenario: activeScenario, seed, origin, medical_units, rescue_units, max_ticks }, packetId };
}

export function Messages() {
  const { scenario, seed, origin, staffing } = useSimulation();
  const params = useSearchParams();
  const { setup, packetId, error } = resolveRecording(params, { scenario, seed, origin, ...staffing });
  const query = setupQuery(setup);

  return (
    <>
      <header className="page-header">
        <div className="page-header-copy">
          <h1>Message Flow</h1>
          <p>Watch autonomous Python agents coordinate in real time over FIPA-ACL channels, inspect agent reasoning, and trace causal handoff threads.</p>
        </div>
        <div className="page-header-actions">
          <Link href="/concepts?tab=communication" className="button">
            FIPA-ACL Guide <ArrowRight size={13} aria-hidden="true" />
          </Link>
          <Link href="/agents" className="button">
            Agent Lab <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </header>
      {error ? (
        <div className="error glass" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{error}</p>
          <Link href="/messages" className="button">
            Open current recording
          </Link>
        </div>
      ) : (
        <RecordedMessages key={query} query={query} packetId={packetId} />
      )}
    </>
  );
}

function RecordedMessages({ query, packetId }: { query: string; packetId?: string }) {
  const [recording, setRecording] = useState<Recording>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Recording>(`run?${query}`, controller.signal)
      .then(value => {
        if (!controller.signal.aborted) setRecording(value);
      })
      .catch(cause => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Could not load the recording.');
        }
      });
    return () => controller.abort();
  }, [query, attempt]);

  if (error) {
    return (
      <div className="error glass" role="alert">
        <CircleAlert size={18} aria-hidden="true" />
        <div>
          <strong>Could not load the message recording</strong>
          <p>{error}</p>
        </div>
        <button
          type="button"
          className="button"
          onClick={() => {
            setError('');
            setAttempt(value => value + 1);
          }}
        >
          Retry
        </button>
        {packetId && (
          <Link href="/messages" className="button">
            Open current recording
          </Link>
        )}
      </div>
    );
  }
  if (!recording) {
    return (
      <div className="loading glass" role="status">
        <Logo />
        <strong>Loading message recording…</strong>
      </div>
    );
  }
  return <MessageReplay key={packetId ?? 'live'} run={recording} packetId={packetId} />;
}

function MessageReplay({ run, packetId }: { run: Recording; packetId?: string }) {
  const actors = useMemo(() => unitProfiles(run.profiles, run.frames[0]), [run.profiles, run.frames]);
  const actorById = useMemo(() => new Map(actors.map(actor => [actor.id, actor])), [actors]);
  const entries = useMemo<SequenceEntry[]>(
    () =>
      run.messages.map(message => ({
        message,
        copy: eventFromPacket(message, run.frames[message.tick]),
        from: actorById.get(senderOf(message))!,
        to: actorById.get(receiverOf(message))!,
      })),
    [run.messages, run.frames, actorById],
  );

  const groupsWithMessages = useMemo(() => new Set(run.messages.map(groupOf)), [run.messages]);
  const groups = useMemo(
    () => run.frames.at(-1)?.groups.filter(group => groupsWithMessages.has(group.id)) ?? [],
    [run.frames, groupsWithMessages],
  );

  const linked = useMemo(
    () => entries.find(({ message }) => message.id === packetId),
    [entries, packetId],
  );

  const totalTicks = Math.max(0, run.frames.length - 1);
  const firstMessageTick = entries[0]?.message.tick ?? 0;

  const [viewMode, setViewMode] = useState<ViewMode>('network');
  const [scope, setScope] = useState<string>(() =>
    linked ? groupOf(linked.message) ?? 'all' : 'all',
  );
  const [tick, setTick] = useState<number>(() => (linked ? linked.message.tick : firstMessageTick));
  const [playing, setPlaying] = useState<boolean>(() => {
    if (linked || !entries.length) return false;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });
  const [speed, setSpeed] = useState<number>(1);
  const [replayNonce, setReplayNonce] = useState<number>(() => (linked ? 1 : 0));
  const [selectedMessageId, setSelectedMessageId] = useState<string | undefined>(
    () => linked?.message.id ?? entries[0]?.message.id,
  );
  const [selectedAgentId, setSelectedAgentId] = useState<UnitId | undefined>(undefined);
  const [performativeFilter, setPerformativeFilter] = useState<Performative | 'all'>('all');

  // Sequence Lanes sub-state (preserved for Sequence view toggle)
  const [phase, setPhase] = useState<TransferPhase>('ready');
  const [seqPaused, setSeqPaused] = useState(false);

  const sequence = useMemo(
    () => entries.filter(({ message }) => scope === 'all' || groupOf(message) === scope),
    [entries, scope],
  );

  const filteredSequence = useMemo(
    () =>
      performativeFilter === 'all'
        ? sequence
        : sequence.filter(({ message }) => message.type === performativeFilter),
    [sequence, performativeFilter],
  );

  // Distinct sorted ticks that contain messages in the active scope/filter
  const activeMessageTicks = useMemo(
    () => [...new Set(filteredSequence.map(item => item.message.tick))].sort((a, b) => a - b),
    [filteredSequence],
  );

  const prevMessageTick = useMemo(() => {
    for (let i = activeMessageTicks.length - 1; i >= 0; i--) {
      if (activeMessageTicks[i] < tick) return activeMessageTicks[i];
    }
    return undefined;
  }, [activeMessageTicks, tick]);

  const nextMessageTick = useMemo(() => {
    for (let i = 0; i < activeMessageTicks.length; i++) {
      if (activeMessageTicks[i] > tick) return activeMessageTicks[i];
    }
    return undefined;
  }, [activeMessageTicks, tick]);

  // Network layout, edges, telemetry, histogram & conversation thread
  const nodes = useMemo(() => computeNetworkLayout(actors), [actors]);
  const edges = useMemo(() => computeNetworkEdges(nodes, sequence, tick), [nodes, sequence, tick]);
  const currentFrame = run.frames[Math.min(tick, totalTicks)] ?? run.frames.at(-1);

  const telemetry = useMemo(() => {
    const map = new Map<UnitId, NodeTelemetry>();
    for (const actor of actors) {
      map.set(actor.id, computeNodeTelemetry(actor, currentFrame, sequence, run.traces, tick));
    }
    return map;
  }, [actors, currentFrame, sequence, run.traces, tick]);

  const histogram = useMemo(
    () => buildTickHistogram(filteredSequence, totalTicks),
    [filteredSequence, totalTicks],
  );
  const maxBurst = useMemo(
    () => Math.max(1, ...histogram.map(bucket => bucket.count)),
    [histogram],
  );

  // Resolve currently highlighted message (either explicitly selected or latest up to tick)
  const selectedEntry = useMemo(() => {
    const explicit = entries.find(e => e.message.id === selectedMessageId);
    if (explicit) return explicit;
    for (let i = filteredSequence.length - 1; i >= 0; i--) {
      if (filteredSequence[i].message.tick <= tick) return filteredSequence[i];
    }
    return filteredSequence[0] ?? sequence[0];
  }, [entries, selectedMessageId, filteredSequence, sequence, tick]);

  const activeThread = useMemo(
    () => getThreadHops(entries, selectedEntry?.message.correlation_id),
    [entries, selectedEntry?.message.correlation_id],
  );

  // Sequence view index
  const seqIndex = Math.max(
    0,
    sequence.findIndex(({ message }) => message.id === selectedEntry?.message.id),
  );
  const seqNextId = sequence[seqIndex + 1]?.message.id;

  // KPI metrics synced to run.frames[tick]
  const sentUpToTick = useMemo(
    () => sequence.reduce((count, entry) => count + (entry.message.tick <= tick ? 1 : 0), 0),
    [sequence, tick],
  );
  const activeAgentCount = useMemo(() => {
    let count = 0;
    for (const t of telemetry.values()) {
      if (t.isCriticalActive) count++;
    }
    return count;
  }, [telemetry]);

  const group = groups.find(item => item.id === scope);
  const groupAdmitted =
    group &&
    sequence.some(
      ({ message }) =>
        message.tick <= tick && message.payload.topic === 'admission_confirmed',
    );
  const groupStatusText = !group
    ? ''
    : groupAdmitted
    ? `Group ${group.id} admitted to shelter`
    : selectedEntry && selectedEntry.message.tick <= tick
    ? `${selectedEntry.from.short} → ${selectedEntry.to.short} · ${selectedEntry.copy.title}`
    : `Tracking Group ${group.id} (${group.size} people)`;

  const jumpToTick = useCallback(
    (nextTick: number, stopPlayback = true) => {
      const clamped = Math.max(0, Math.min(totalTicks, nextTick));
      if (stopPlayback) setPlaying(false);
      setTick(clamped);
      const match =
        filteredSequence.find(e => e.message.tick === clamped) ??
        sequence.find(e => e.message.tick === clamped);
      if (match) {
        setSelectedMessageId(match.message.id);
        setPhase('sending');
      }
    },
    [totalTicks, filteredSequence, sequence],
  );

  const selectEntry = useCallback(
    (entry: SequenceEntry) => {
      if (scope !== 'all' && groupOf(entry.message) !== scope) {
        setScope(groupOf(entry.message) ?? 'all');
      }
      setSelectedAgentId(undefined);
      setSelectedMessageId(entry.message.id);
      setTick(entry.message.tick);
      setPlaying(false);
      setSeqPaused(false);
      setPhase('sending');
      setReplayNonce(n => n + 1);
    },
    [scope],
  );

  const togglePlay = useCallback(() => {
    if (viewMode === 'sequence') {
      if (!sequence.length) return;
      if (playing) {
        setSeqPaused(phase === 'sending');
        setPlaying(false);
      } else {
        if (phase === 'received' && !seqNextId) {
          const first = sequence[0];
          if (first) {
            setSelectedMessageId(first.message.id);
            setTick(first.message.tick);
          }
          setPhase('sending');
        } else if (phase === 'ready') {
          setPhase('sending');
        }
        setSeqPaused(false);
        setPlaying(true);
      }
      return;
    }

    if (playing) {
      setPlaying(false);
      return;
    }
    if (tick >= totalTicks) {
      const restartTick = activeMessageTicks[0] ?? 0;
      setTick(restartTick);
      const first = filteredSequence.find(e => e.message.tick === restartTick);
      if (first) setSelectedMessageId(first.message.id);
      setReplayNonce(n => n + 1);
    }
    setPlaying(true);
  }, [viewMode, sequence, playing, phase, seqNextId, tick, totalTicks, activeMessageTicks, filteredSequence]);

  // Real-time tick playback loop for Live Network mode
  useEffect(() => {
    if (!playing || viewMode !== 'network') return;
    if (tick >= totalTicks) {
      setPlaying(false);
      return;
    }
    const delayMs = Math.max(240, Math.round(1150 / speed));
    const timer = window.setTimeout(() => {
      const next = tick + 1;
      setTick(next);
      const firing = filteredSequence.find(e => e.message.tick === next);
      if (firing) setSelectedMessageId(firing.message.id);
      if (next >= totalTicks) setPlaying(false);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [playing, viewMode, tick, totalTicks, speed, filteredSequence]);

  // Sequence Lanes playback auto-advance (preserved behavior)
  useEffect(() => {
    if (!playing || viewMode !== 'sequence' || phase !== 'received') return;
    const timer = window.setTimeout(() => {
      if (seqNextId) {
        const nextEntry = sequence.find(e => e.message.id === seqNextId);
        if (nextEntry) {
          setSelectedMessageId(nextEntry.message.id);
          setTick(nextEntry.message.tick);
        }
        setPhase('sending');
      } else {
        setPlaying(false);
      }
    }, Math.max(300, Math.round(900 / speed)));
    return () => window.clearTimeout(timer);
  }, [playing, viewMode, phase, seqNextId, sequence, speed]);

  // Keyboard shortcuts: Space (Play/Pause), Left/Right (Prev/Next Tick)
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (target instanceof Element &&
          target.closest('a, button, input, select, textarea, summary, [role="button"], [contenteditable], dialog'))
      ) {
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        togglePlay();
      } else if (event.key === 'ArrowLeft' && tick > 0) {
        event.preventDefault();
        jumpToTick(tick - 1);
      } else if (event.key === 'ArrowRight' && tick < totalTicks) {
        event.preventDefault();
        jumpToTick(tick + 1);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, jumpToTick, tick, totalTicks]);

  function changeScope(value: string) {
    setScope(value);
    setPlaying(false);
    setSeqPaused(false);
    setPhase('ready');
    const scopedEntries = entries.filter(
      ({ message }) => value === 'all' || groupOf(message) === value,
    );
    const first = scopedEntries[0];
    if (first) {
      setTick(first.message.tick);
      setSelectedMessageId(first.message.id);
      setReplayNonce(n => n + 1);
    } else {
      setTick(0);
      setSelectedMessageId(undefined);
    }
  }

  return (
    <div className="message-flow">
      {packetId && !linked && (
        <div className="error glass" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <p>That message was not found in this recording.</p>
          <Link href="/messages" className="button">
            Open current recording
          </Link>
        </div>
      )}

      <div className="flow-layout">
        <section className="glass flow-console" aria-label="Living multi-agent message flow">
          <header className="flow-heading">
            <div>
              <h2>
                <GitBranch size={19} aria-hidden="true" /> Multi-agent interaction flow
              </h2>
              <p>
                Johar Town · Seed {run.seed} · {run.rescue_units ?? 1} Rescue ·{' '}
                {run.medical_units ?? 1} Medical
                {run.origin && <> · Fire at {coordinate(run.origin)}</>}
              </p>
            </div>

            <div className="flow-heading-controls">
              {linked && (
                <Link className="flow-return" href="/messages">
                  Use current run settings
                </Link>
              )}

              <div className="flow-scope">
                <label htmlFor="flow-scope">Follow</label>
                <select
                  id="flow-scope"
                  value={scope}
                  onChange={event => changeScope(event.target.value)}
                >
                  <option value="all">All agents &amp; traffic</option>
                  {groups.map(item => (
                    <option key={item.id} value={item.id}>
                      Group {item.id} · {item.size} people
                    </option>
                  ))}
                </select>
              </div>

              <div className="flow-view-toggle" role="group" aria-label="Diagram view mode">
                <button
                  type="button"
                  aria-pressed={viewMode === 'network'}
                  onClick={() => setViewMode('network')}
                >
                  <Network size={14} aria-hidden="true" /> Live Network
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'sequence'}
                  onClick={() => setViewMode('sequence')}
                >
                  <ListTree size={14} aria-hidden="true" /> Sequence Lanes
                </button>
              </div>
            </div>
          </header>

          {/* Live Mission KPI Telemetry Strip */}
          {currentFrame && (
            <dl className="flow-kpis" aria-label="Live mission telemetry at current tick">
              <div>
                <Users size={14} aria-hidden="true" />
                <dt>Evacuated</dt>
                <dd>
                  <strong>{currentFrame.metrics.evacuated}</strong>
                  <span> / {currentFrame.metrics.total}</span>
                </dd>
              </div>
              <div>
                <Flame size={14} aria-hidden="true" />
                <dt>Active fires</dt>
                <dd>
                  <strong>{currentFrame.metrics.hazards}</strong>
                </dd>
              </div>
              <div>
                <Radio size={14} aria-hidden="true" />
                <dt>FIPA sent</dt>
                <dd>
                  <strong>{sentUpToTick}</strong>
                  <span> / {sequence.length}</span>
                </dd>
              </div>
              <div>
                <Activity size={14} aria-hidden="true" />
                <dt>Active agents</dt>
                <dd>
                  <strong>{activeAgentCount}</strong>
                  <span> / {actors.length}</span>
                </dd>
              </div>
            </dl>
          )}

          {group && (
            <div className="flow-context" aria-live="polite" data-admitted={!!groupAdmitted}>
              <span className="flow-context-dot" aria-hidden="true" />
              <span>{groupStatusText}</span>
            </div>
          )}

          {/* Real-Time Transport Bar + Burst-Histogram Scrubber */}
          <div className="message-playback network-transport" role="group" aria-label="Timeline playback">
            <button
              className="button primary"
              type="button"
              disabled={!entries.length}
              onClick={togglePlay}
            >
              {playing ? (
                <Pause size={14} aria-hidden="true" />
              ) : (
                <Play size={14} fill="currentColor" aria-hidden="true" />
              )}
              {playing ? 'Pause' : tick >= totalTicks ? 'Replay' : 'Play'}
            </button>

            <div className="network-step-controls">
              <button
                type="button"
                className="icon-button"
                aria-label="Previous message tick"
                title="Jump to previous message tick"
                disabled={prevMessageTick === undefined}
                onClick={() => prevMessageTick !== undefined && jumpToTick(prevMessageTick)}
              >
                <SkipBack size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Previous tick"
                title="Previous tick (←)"
                disabled={tick <= 0}
                onClick={() => jumpToTick(tick - 1)}
              >
                <ChevronLeft size={19} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Next tick"
                title="Next tick (→)"
                disabled={tick >= totalTicks}
                onClick={() => jumpToTick(tick + 1)}
              >
                <ChevronRight size={19} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Next message tick"
                title="Jump to next message tick"
                disabled={nextMessageTick === undefined}
                onClick={() => nextMessageTick !== undefined && jumpToTick(nextMessageTick)}
              >
                <SkipForward size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="network-burst-track">
              <div className="network-burst-bars" aria-hidden="true">
                {histogram.map(bucket => {
                  const pct = bucket.count > 0 ? Math.max(18, Math.round((bucket.count / maxBurst) * 100)) : 0;
                  const color = bucket.dominantType ? msgColors[bucket.dominantType] : 'var(--border)';
                  return (
                    <span
                      key={bucket.tick}
                      className="network-burst-bar"
                      data-active={bucket.tick === tick || undefined}
                      data-past={bucket.tick < tick || undefined}
                      data-empty={bucket.count === 0 || undefined}
                      style={
                        {
                          '--bar-h': `${pct}%`,
                          '--bar-color': color,
                        } as CSSProperties
                      }
                    />
                  );
                })}
              </div>
              <input
                type="range"
                className="network-scrubber"
                aria-label="Simulation tick timeline"
                aria-valuetext={`Tick ${tick} of ${totalTicks}`}
                min={0}
                max={totalTicks || 1}
                value={tick}
                disabled={totalTicks === 0}
                onChange={event => jumpToTick(event.target.valueAsNumber)}
                style={
                  {
                    '--progress': `${totalTicks ? (tick / totalTicks) * 100 : 0}%`,
                  } as CSSProperties
                }
              />
            </div>

            <output className="network-tick-readout" aria-label="Current tick">
              <b>Tick {tickLabel(tick)}</b>
              <span> / {tickLabel(totalTicks)}</span>
            </output>

            <label className="speed-label" title="Playback speed">
              <span className="sr-only">Playback speed</span>
              <select
                value={speed}
                onChange={event => setSpeed(Number(event.target.value))}
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
            </label>
          </div>

          {/* Primary Visualization Stage: Live Network vs Sequence Lanes */}
          {!entries.length ? (
            <Empty>No messages were sent in this recording. Try a different seed or fire origin.</Empty>
          ) : viewMode === 'network' ? (
            <AgentNetworkStage
              nodes={nodes}
              edges={edges}
              telemetry={telemetry}
              tick={tick}
              playing={playing}
              speed={speed}
              replayNonce={replayNonce}
              selectedMessageId={selectedEntry?.message.id}
              selectedAgentId={selectedAgentId}
              activeThread={activeThread}
              performativeFilter={performativeFilter}
              onSelectAgent={setSelectedAgentId}
              onSelectMessage={selectEntry}
              onPerformativeFilter={setPerformativeFilter}
            />
          ) : sequence.length ? (
            <MessageSequence
              entries={sequence}
              index={seqIndex}
              phase={phase}
              paused={seqPaused}
              onSelect={position => selectEntry(sequence[position])}
              onArrival={() => setPhase('received')}
            />
          ) : (
            <Empty>No messages for this group in the recording.</Empty>
          )}
        </section>

        <MessageInspectorPanel
          entries={entries}
          actors={actors}
          tick={tick}
          selectedEntry={selectedEntry}
          selectedAgentId={selectedAgentId}
          telemetry={telemetry}
          activeThread={activeThread}
          performativeFilter={performativeFilter}
          onPerformativeFilter={setPerformativeFilter}
          onSelectEntry={selectEntry}
          onSelectAgent={setSelectedAgentId}
          onReplayFlight={() => {
            if (selectedEntry) setTick(selectedEntry.message.tick);
            setReplayNonce(n => n + 1);
          }}
        />
      </div>
    </div>
  );
}
