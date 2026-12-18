'use client';

import Link from 'next/link';
import { Maximize, Minimize, PanelRight, ArrowRight, ArrowUpRight, Ban, Check, ChevronDown, Crosshair, Eye, Flag, Flame, FlagTriangleRight, HousePlus, Map as MapIcon, MonitorPlay, Radio, Route, ScanLine, Sparkles, Truck, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { agentKnowledge, outcomeSteps, packetLocation, turningPoints } from './abm-inspection';
import { CityMap } from './city-map';
import { soundFireAlert } from './fire-alert';
import { AgentInbox, LiveCommsFeed, OutcomeInspector } from './mission-inspector';
import { cellKey, directorRole, eventFromPacket, indexMission, sameCell, type EventKind, type MissionEvent } from './mission-events';
import { agentLink, coordinate, packetLink, setupQuery, tickLabel, unitProfiles, type Catalog, type Frame, type Message, type Pos, type UnitId, type UnitProfile, type Run, type Trace } from './model';
import { Report, Resources, endings } from './report';
import { Playback } from './playback';
import { Presenter, PresenterChapters, PresenterNarration } from './presenter';
import { presenterStory } from './presenter-story';
import { RunTrends } from './run-trends';
import { SimulationProvider, useSimulation } from './simulation';
import { MessageBadge, RoleIcon } from './ui';
import './operations.css';

type DirectorTab = 'mission' | 'comms' | 'squad';

const eventIcons: Record<EventKind, typeof Flame> = { fire: Flame, safety: HousePlus, rescue: Crosshair, dispatch: Radio, supply: Truck };

function Objectives({ frame, previous }: { frame: Frame; previous?: Frame }) {
  const { metrics, shelters } = frame;
  const newlySafe = metrics.evacuated - (previous?.metrics.evacuated ?? 0);
  return <div className="ops-objectives" aria-label="Mission objectives and conditions">
    <div className="ops-objective">
      <Users size={20} aria-hidden="true"/>
      <div><span>Evacuated</span><strong>{metrics.evacuated}<small> / {metrics.total}</small></strong></div>
      <div className="objective-meter"><progress value={metrics.evacuated} max={metrics.total || 1} aria-label="Evacuation progress"/>
        {newlySafe > 0 && <small key={frame.tick} className="objective-gain">+{newlySafe} safe</small>}
      </div>
    </div>
    <dl className="ops-readings">
      <div><Flame size={16} aria-hidden="true"/><dt>Fire sites</dt><dd key={metrics.hazards}>{metrics.hazards}</dd></div>
      <div><Ban size={15} aria-hidden="true"/><dt>Closures</dt><dd key={metrics.blocked}>{metrics.blocked}</dd></div>
      <div><HousePlus size={16} aria-hidden="true"/><dt>Open beds</dt><dd>{shelters.reduce((sum, site) => sum + site.capacity - site.occupancy - site.reserved, 0)}</dd></div>
    </dl>
  </div>;
}

function SpotlitEvent({ event, run, roles, onTrace }: { event: MissionEvent; run: Run; roles: UnitProfile[]; onTrace: () => void }) {
  const Icon = eventIcons[event.kind];
  const sender = roles.find(profile => profile.id === (event.packet?.sender_unit ?? event.packet?.sender));
  const receiver = roles.find(profile => profile.id === (event.packet?.receiver_unit ?? event.packet?.receiver));
  return <div className="director-event" data-kind={event.kind}>
    <div className="event-category-row">
      <span className="event-category"><Icon size={15} aria-hidden="true"/>{event.label}</span>
      {event.packet && <MessageBadge type={event.packet.type}/>}
    </div>
    <h3>{event.title}</h3>
    {event.detail && <p>{event.detail}</p>}
    {sender && receiver && <div className="spotlit-route" aria-label={`${sender.short} to ${receiver.short}`}>
      <span className="spotlit-actor"><RoleIcon profile={sender} size={20}/>{sender.short}</span>
      <ArrowRight size={13} aria-hidden="true"/>
      <span className="spotlit-actor"><RoleIcon profile={receiver} size={20}/>{receiver.short}</span>
    </div>}
    <div className="outcome-links">
      {event.packet && <Link className="director-link" href={packetLink(event.packet.id, run)}>Open exchange <ArrowUpRight size={13} aria-hidden="true"/></Link>}
      <button type="button" className="director-link trace-trigger" onClick={onTrace}>Trace outcome</button>
    </div>
  </div>;
}

function RecentSignals({ events, onSelect }: { events: MissionEvent[]; onSelect: (event: MissionEvent) => void }) {
  if (!events.length) return null;
  return <section className="director-signals" aria-label="Recent events">
    <h3>Recent events</h3>
    <ul>{events.map(event => {
      const Icon = eventIcons[event.kind];
      return <li key={event.id}><button type="button" onClick={() => onSelect(event)} data-kind={event.kind}>
        <Icon size={14} aria-hidden="true"/><span>{event.title}</span><small>{tickLabel(event.tick)}</small>
      </button></li>;
    })}</ul>
  </section>;
}

function UnitDecision({ profile, frame, previous, trace, run, triage, focused, showObservations }: { profile: UnitProfile; frame: Frame; previous?: Frame; trace?: Trace; run: Run; triage: Catalog['triage']; focused: boolean; showObservations: boolean }) {
  const agent = frame.agents[profile.id];
  if (!agent) return null;
  const old = previous?.agents[profile.id];
  const moved = old && !sameCell(old.pos, agent.pos);
  const destination = agent.target && !sameCell(agent.target, agent.pos) ? coordinate(agent.target) : undefined;
  return <div className="unit-decision" style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties}>
    <div className="decision-unit"><RoleIcon profile={profile} size={35}/><div><h3>{profile.name}</h3><p>{agent.status}</p></div>
      <Link className="director-link decision-profile" href={agentLink(profile.role)} aria-label={`Open ${profile.name} profile`}><ArrowUpRight size={16} aria-hidden="true"/></Link>
    </div>
    <div className="decision-route" aria-label="Movement this tick">
      <Route size={14} aria-hidden="true"/>{moved ? <><b>{coordinate(old.pos)}</b><ArrowRight size={12} aria-hidden="true"/><b>{coordinate(agent.pos)}</b></> : <span>At <b>{coordinate(agent.pos)}</b></span>}
      {destination && <span className="decision-goal"><FlagTriangleRight size={12} aria-hidden="true"/> Goal <b>{destination}</b></span>}
    </div>
    {trace ? <>
      <div className="decision-rule-pill"><Sparkles size={13} aria-hidden="true"/><span>{trace.rule}</span></div>
      <ol
        aria-label="4-step agent chain of thought"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '6px',
          margin: '8px 0 0',
          padding: 0,
          listStyle: 'none',
        }}
      >
        {([
          ['1 · Observe', trace.observations[0] ?? `At ${coordinate(agent.pos)} (${agent.status})`],
          [
            '2 · Guardrail',
            profile.role === 'fire'
              ? `Water ${frame.metrics.water}/3 in bounds · Open road`
              : profile.role === 'shelter'
              ? 'Occupancy + reserved ≤ capacity'
              : profile.role === 'logistics'
              ? `Reserve stock ${frame.metrics.stock} ≥ 0`
              : 'Open road graph · Valid FIPA schema',
          ],
          ['3 · Rule', trace.rule],
          ['4 · Decision', trace.action],
        ] as const).map(([stepLabel, stepDetail]) => (
          <li
            key={stepLabel}
            style={{
              padding: '6px 8px',
              borderRadius: 'var(--r-sm)',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              display: 'grid',
              gap: '2px',
              minWidth: 0,
            }}
          >
            <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--unit-color)', letterSpacing: '0.03em', textTransform: 'uppercase' }}>
              {stepLabel}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text)', lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
              {stepDetail}
            </span>
          </li>
        ))}
      </ol>
      <dl className="decision-steps">
        {focused && trace.observations.length > 0 && <div><dt>Observed</dt><dd>{trace.observations[0]}</dd></div>}
        <div><dt>Decision</dt><dd>{trace.action}</dd></div>
        <div><dt>Result</dt><dd>{trace.outcome}</dd></div>
      </dl>
      {!!trace.evidence.length && <div className="decision-evidence" aria-label="Evidence">{trace.evidence.map(id => id.startsWith('MSG-')
        ? <Link key={id} className="map-chip" href={packetLink(id, run)}>{id}<ArrowUpRight size={11} aria-hidden="true"/></Link>
        : <span key={id} className="map-chip" title={Object.values(triage).find(card => card.id === id)?.description}>{id}</span>)}</div>}
      <div className="trace-links" style={{ flexWrap: 'wrap', gap: '8px 14px' }}>
        {focused && <Link href={agentLink(profile.role)}>View policy <ArrowUpRight size={13}/></Link>}
        {focused && trace.evidence.filter(id => id.startsWith('MSG-')).slice(0, 1).map(id => <Link key={id} href={packetLink(id, run)}>View exchange <ArrowUpRight size={13}/></Link>)}
        <Link href="/concepts?tab=cot">Inspect full CoT in ABM Concepts <ArrowRight size={13} aria-hidden="true"/></Link>
      </div>
      {trace.observations.length > (focused ? 1 : 0) && <details className="decision-more" key={`${profile.id}:${showObservations}`} open={showObservations || undefined}>
        <summary>Observations ({trace.observations.length}) <ChevronDown size={14} aria-hidden="true"/></summary>
        <ul>{trace.observations.map(observation => <li key={observation}>{observation}</li>)}</ul>
      </details>}
    </> : focused && <p className="director-note">The agent makes its first decision when the run starts.</p>}
  </div>;
}

function unitTone(status: string): 'active' | 'alert' | 'complete' | 'standby' {
  if (/^(Suppressing|Extracting|Transporting|Investigating|Resupplying|Delivered)/i.test(status)) return 'active';
  if (/^(Awaiting|Replanning|Out of stock)/i.test(status)) return 'alert';
  if (/^(Handoff complete)/i.test(status)) return 'complete';
  return 'standby';
}

function unitResourceTag(profile: UnitProfile, frame: Frame): string | undefined {
  const agent = frame.agents[profile.id];
  if (!agent) return undefined;
  if (profile.role === 'fire') return `Water ${frame.metrics.water}/3`;
  if (profile.role === 'logistics') return `Stock ${frame.metrics.stock}/18`;
  if (profile.role === 'shelter') {
    const occ = frame.shelters.reduce((s, site) => s + site.occupancy, 0);
    const cap = frame.shelters.reduce((s, site) => s + site.capacity, 0);
    return `Beds ${occ}/${cap}`;
  }
  if (profile.role === 'medical' && agent.group_id) return `Carrying ${agent.group_id}`;
  if (profile.role === 'rescue' && agent.group_id) return `Group ${agent.group_id}`;
  return undefined;
}

function Squad({ roles, frame, previous, focus, follow, knowledgeRole, onSelect, onInspectBeliefs }: {
  roles: UnitProfile[]; frame: Frame; previous?: Frame; focus?: UnitId; follow?: UnitId; knowledgeRole?: UnitId;
  onSelect: (role: UnitId) => void; onInspectBeliefs: (role: UnitId) => void;
}) {
  return <section className="ops-squad-cards" aria-label="Response team">
    <div className="squad-card-list">{roles.map(profile => {
      const agent = frame.agents[profile.id];
      const old = previous?.agents[profile.id];
      const moved = agent && old && !sameCell(agent.pos, old.pos);
      if (!agent) return null;
      const tone = unitTone(agent.status);
      const tag = unitResourceTag(profile, frame);
      const isFocused = focus === profile.id;
      const isFollowed = follow === profile.id;
      const isBelief = knowledgeRole === profile.id;
      return <div key={profile.id} className="squad-card" data-focus={isFocused} data-followed={isFollowed}
        style={{ '--unit-color': `var(--role-${profile.role})` } as CSSProperties}>
        <button type="button" className="squad-card-main" aria-pressed={isFollowed} onClick={() => onSelect(profile.id)} aria-label={`Follow ${profile.name}`}>
          <div className="squad-card-top">
            <RoleIcon profile={profile} size={28}/>
            <span className="squad-card-name">{profile.short}</span>
            <span className="squad-coordinate">{moved && <ArrowRight size={11} aria-hidden="true"/>}{coordinate(agent.pos)}</span>
          </div>
          <div className="squad-card-bottom">
            <span className="squad-status-pill" data-tone={tone}><i aria-hidden="true"/>{agent.status}</span>
            {tag && <span className="squad-meta-tag">{tag}</span>}
          </div>
        </button>
        <button type="button" className="icon-button squad-eye-btn" aria-pressed={isBelief}
          title={`Inspect ${profile.short} beliefs (Agent view)`} aria-label={`Inspect ${profile.short} beliefs`}
          onClick={() => onInspectBeliefs(profile.id)}><Eye size={14} aria-hidden="true"/></button>
      </div>;
    })}</div>
  </section>;
}

function MissionBoard({ catalog, run, frame, presenting, recording, onStartDemo }: {
  catalog: Catalog; run: Run; frame: Frame; presenting?: boolean; recording?: boolean; onStartDemo?: () => void;
}) {
  const { total, latest, playing, stepping, motion, go, step, play, configure, loading, advanceError } = useSimulation();
  const [cinema, setCinema] = useState(!!presenting);
  const [links, setLinks] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const [follow, setFollow] = useState<UnitId>();
  const [pinnedEvent, setPinnedEvent] = useState<MissionEvent>();
  const [traceRoot, setTraceRoot] = useState<MissionEvent>();
  const [agentView, setAgentView] = useState(false);
  const [directorTab, setDirectorTab] = useState<DirectorTab>('mission');
  const { moments, checkpoints } = useMemo(() => indexMission(run), [run]);
  const { tick, metrics } = frame;
  const commsUpToTick = useMemo(() => run.messages.filter(m => m.tick <= tick).length, [run.messages, tick]);
  const hasTickComms = useMemo(() => run.messages.some(m => m.tick === tick), [run.messages, tick]);
  const story = useMemo(() => presenting ? presenterStory(run, tick) : undefined, [presenting, run, tick]);
  const previous = run.frames[tick - 1];
  const district = catalog.scenarios.find(item => item.id === run.scenario);
  const complete = tick === total && !playing;
  const selected = !playing && pinnedEvent?.tick === tick ? pinnedEvent : undefined;
  const event = selected ?? (story && !story.arrival ? story.current : moments.get(tick)?.[0]);
  const showTrace = !playing && traceRoot;
  const steps = useMemo(() => showTrace ? outcomeSteps(run, showTrace) : [], [run, showTrace]);
  const tracePlaces = useMemo(() => {
    const places = steps.flatMap(({ event: step }) => {
      const position = step.position ?? (step.packet && packetLocation(step.packet, run.frames[step.tick]));
      return position ? [position] : [];
    });
    return [...new Map(places.map(place => [cellKey(place), place])).values()];
  }, [run.frames, steps]);
  const knowledge = useMemo(() => agentView && follow ? agentKnowledge(run, frame, follow, catalog.scheduler) : undefined, [agentView, follow, run, frame, catalog.scheduler]);
  const debrief = complete && !follow && !selected;
  const focus = debrief && !story ? undefined : follow ?? (frame.agents.scout?.status === 'Investigating fire' ? 'scout' : directorRole(frame, previous, event));
  const initial = run.frames[0];
  const roles = useMemo(() => unitProfiles(catalog.roles, initial), [catalog.roles, initial]);
  const profile = roles.find(item => item.id === focus);
  const trace = focus ? run.traces.find(item => (item.unit ?? item.agent) === focus && item.tick === tick) : undefined;
  const titles = new Set(event ? [event.title] : []);
  const signals = [];
  for (let position = tick; position > Math.max(0, tick - 10) && signals.length < 3; position--) {
    for (const signal of moments.get(position) ?? []) {
      if (titles.has(signal.title)) continue;
      titles.add(signal.title);
      signals.push(signal);
      if (signals.length === 3) break;
    }
  }
  const rest = Math.max(0, metrics.total - metrics.evacuated);
  const state = playing ? recording || tick < latest ? 'Replaying' : 'Live' : stepping ? 'Advancing' : complete && frame.end ? endings[frame.end.reason] : tick ? 'Paused' : 'Ready';
  const DistrictHeading = presenting ? 'h2' : 'h1';

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (target instanceof Element && target.closest('a, button, input, select, textarea, summary, [role="button"], [contenteditable], dialog'))) return;
      if (event.key === ' ') { event.preventDefault(); play(); }
      if (event.key === 'ArrowLeft' && tick > 0) { event.preventDefault(); go(tick - 1); }
      if (event.key === 'ArrowRight' && tick < total && !stepping) { event.preventDefault(); step(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, play, step, stepping, tick, total]);

  function selectAgent(role: UnitId) {
    setPinnedEvent(undefined);
    setTraceRoot(undefined);
    setCollapsed(false);
    setFollow(role);
    setDirectorTab('mission');
    setCinema(false);
  }

  function inspectAgentBeliefs(role: UnitId) {
    setPinnedEvent(undefined);
    setTraceRoot(undefined);
    setCollapsed(false);
    setFollow(role);
    setAgentView(true);
    setDirectorTab('mission');
    setCinema(false);
  }

  function selectPacketFromFeed(packet: Message) {
    const evt = eventFromPacket(packet, run.frames[packet.tick]);
    setFollow(undefined);
    setAgentView(false);
    setCollapsed(false);
    setPinnedEvent(evt);
    setTraceRoot(undefined);
    setDirectorTab('mission');
    go(packet.tick);
  }

  function selectEvent(next: MissionEvent, openTrace = false) {
    setFollow(undefined);
    setAgentView(false);
    setCollapsed(false);
    setPinnedEvent(next);
    setTraceRoot(openTrace ? next : undefined);
    go(next.tick);
  }

  function selectTraceStep(next: MissionEvent) {
    setCollapsed(false);
    setPinnedEvent(next);
    go(next.tick);
  }

  function seekTimeline(next: number) {
    const step = steps.find(item => item.event.tick === next);
    setPinnedEvent(step?.event ?? moments.get(next)?.[0]);
    go(next);
  }

  function autoDirect() {
    setFollow(undefined);
    setPinnedEvent(undefined);
    setTraceRoot(undefined);
    setAgentView(false);
  }

  function selectOrigin(origin: Pos | null) {
    autoDirect();
    configure(run.seed, origin);
  }

  return <div data-collapsed={collapsed} data-ready={!tick && !follow && !story} className={`ops-console${story ? ' is-presenting' : ''}`}>
    <header className="ops-hud">
      <div className="ops-district"><span className="district-icon"><MapIcon size={19} aria-hidden="true"/></span><div>
        <DistrictHeading>{district?.name ?? 'Operations'}</DistrictHeading><p>{district?.code} <span className="heading-separator"/> Seed {run.seed}</p>
      </div></div>
      <Objectives frame={frame} previous={previous}/>
      <div className="ops-hud-actions">
        {run.frames.at(-1)?.end && <Report run={run} roles={roles} show={complete} seek={seekTimeline}/>}
        <button className="icon-button" title={collapsed ? 'Show mission panel' : 'Hide mission panel'} aria-label="Mission panel" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><PanelRight size={17}/></button>
        <button className="icon-button" title={full ? 'Exit fullscreen' : 'Fullscreen'} aria-label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={e => {
          const target = e.currentTarget.closest<HTMLElement>('.presenter-shell') ?? e.currentTarget.closest<HTMLElement>('.ops-console')!;
          if (document.fullscreenElement) void document.exitFullscreen();
          else void target.requestFullscreen();
        }}>{full ? <Minimize size={17}/> : <Maximize size={17}/>}</button>
        <span className="ops-status" data-state={state} role="status"><i/>{state}</span>
        {onStartDemo && <button type="button" className="button start-demo" onClick={onStartDemo}><MonitorPlay size={15} aria-hidden="true"/> Start demo</button>}
      </div>
    </header>
    {advanceError && <p className="mission-error" role="alert">{advanceError}</p>}
    {story && <PresenterChapters story={story} tick={tick} onSelect={selectEvent}/>}
    <div className="ops-stage">
      <section className="ops-map" aria-label="District map">
        <header className="ops-panel-header"><h2><ScanLine size={16} aria-hidden="true"/> District map</h2>{story ? <span>{story.group ?? 'Responding to the first call'}</span> : <div className="map-perspective" role="group" aria-label="Map perspective">
          <button type="button" aria-pressed={!knowledge} onClick={() => setAgentView(false)}>City view</button>
          <button type="button" aria-pressed={!!knowledge} onClick={() => { selectAgent(follow ?? focus ?? 'scout'); setAgentView(true); }}>Agent view</button>
          {profile && <span>{profile.short}</span>}
        </div>}</header>
        {district && <CityMap district={district} frame={frame} previous={previous} roles={roles} cinematic={cinema && !complete} signals={links} focusRole={focus} pinnedRole={follow}
          event={debrief && !story ? undefined : event} motion={motion} playing={playing} run={run} onAgent={story ? undefined : selectAgent} onClear={autoDirect}
          onEvent={item => selectEvent(item, true)} knowledge={knowledge} tracePlaces={tracePlaces}
          onOriginChange={!presenting ? selectOrigin : undefined} originDisabled={playing || stepping || loading}/>}
        <div className="ops-legend" aria-label="Map legend">
          <button aria-pressed={cinema} onClick={() => {autoDirect();setCinema(!cinema);}}><MonitorPlay size={14}/>Cinema</button>
          {!knowledge && <button aria-pressed={links} onClick={()=>setLinks(!links)}><Radio size={14}/>Signals</button>}
          <span><Route size={15} aria-hidden="true"/> Unit route</span>{knowledge ? <>
            <span><i className="known-location-key"/> Last reported location</span>
            {knowledge.role === 'scout' && district && <><span><i className="scout-range-key"/> Civilian scan · {district.map.scanMeters.civilians} m</span><span><i className="scout-range-key inner"/> Fire and closure scan · {district.map.scanMeters.closures} m</span></>}
          </> : <><span><i className="fire-swatch" aria-hidden="true"/> Active fire</span>
            <span><Ban size={14} aria-hidden="true"/> Street closed</span><span><Users size={15} aria-hidden="true"/> Civilian group</span><span><HousePlus size={15} aria-hidden="true"/> Shelter</span>
            {frame.agents.scout?.status.startsWith('Investigating') && <span><Crosshair size={14} aria-hidden="true"/> Scout’s call</span>}
            {showTrace && <span><i className="trace-location-key"/> Trace location</span>}
          </>}
        </div>
      </section>
      <aside hidden={collapsed} className="ops-director" aria-label={story ? 'Demo narration' : 'Mission director'}>
        <header className="ops-panel-header director-heading"><h2><Radio size={16} aria-hidden="true"/> {story ? 'Handoffs' : 'Mission director'}</h2>
          {!story && <button type="button" aria-pressed={!follow} className="director-auto" onClick={autoDirect}><ScanLine size={13} aria-hidden="true"/> Auto focus</button>}</header>
        <Resources frame={frame}/>
        {!story && !showTrace && <nav className="director-tabs" role="tablist" aria-label="Mission director views">
          <button type="button" role="tab" aria-selected={directorTab === 'mission'} onClick={() => setDirectorTab('mission')}>Mission</button>
          <button type="button" role="tab" aria-selected={directorTab === 'comms'} onClick={() => setDirectorTab('comms')}>
            Comms{hasTickComms && <i className="tab-live-dot" aria-hidden="true"/>}<span>{commsUpToTick}</span>
          </button>
          <button type="button" role="tab" aria-selected={directorTab === 'squad'} onClick={() => setDirectorTab('squad')}>
            Squad<span>{roles.length}</span>
          </button>
        </nav>}
        <div className="director-content">
          {showTrace ? <OutcomeInspector outcome={showTrace} steps={steps} selected={selected} run={run} roles={catalog.roles}
            onSelect={selectTraceStep} onClose={() => setTraceRoot(undefined)} openEvidenceInNewTab={!!story}/> : story ?
            <PresenterNarration story={story} complete={complete} run={run} roles={catalog.roles} onTrace={item => selectEvent(item, true)}/> :
            directorTab === 'comms' ? <LiveCommsFeed run={run} roles={roles} tick={tick} frame={frame} onSelectPacket={selectPacketFromFeed}/> :
            directorTab === 'squad' ? <Squad roles={roles} frame={frame} previous={previous} focus={focus} follow={follow} knowledgeRole={knowledge?.role} onSelect={selectAgent} onInspectBeliefs={inspectAgentBeliefs}/> :
            debrief ? <div className="director-event ops-debrief" data-kind="safety">
            <span className="event-category"><Flag size={15} aria-hidden="true"/> After-action report</span><h3>{metrics.evacuated} people reached safety</h3>
            <p>{rest ? `${rest} people remained in the district at the end of the run.` : 'Everyone in the district reached shelter.'}</p>
            <dl><div><dt>Roads reopened</dt><dd>{metrics.reopened}</dd></div><div><dt>Fire sites active</dt><dd key={metrics.hazards}>{metrics.hazards}</dd></div></dl>
            <div className="turning-points"><h4>Turning points</h4>{turningPoints(run).map(point => <button type="button" key={point.label} onClick={() => seekTimeline(point.tick)}>
              <small>{tickLabel(point.tick)}</small>{point.label}<ArrowRight size={12} aria-hidden="true"/>
            </button>)}</div>
          </div> : <>
            {!tick && !follow && <div className="director-event ops-brief" data-kind={playing ? 'fire' : 'dispatch'}>
              <span className="event-category"><FlagTriangleRight size={15} aria-hidden="true"/> {playing ? 'Fire alert' : 'Mission briefing'}</span>
              <h3>{playing ? 'Scout dispatched' : `Evacuate ${metrics.total} people`}</h3><p>{playing ? 'The Scout is flying to verify the fire report.' : `Track the response from the first call to shelter intake with a safety limit of ${total} ticks.`}</p>
              {!playing && <div className="brief-route">{['Scout','Rescue','Medical','Shelter'].map((role,index) => <span key={role}>{index > 0 && <ArrowRight size={13}/>}{role}</span>)}</div>}
            </div>}
            {event && !follow && <SpotlitEvent key={event.id} event={event} run={run} roles={roles} onTrace={() => selectEvent(event, true)}/>}
            {profile && <UnitDecision profile={profile} frame={frame} previous={previous} trace={trace} run={run} triage={catalog.triage} focused={!!follow} showObservations={!!knowledge}/>}
            {knowledge && <AgentInbox knowledge={knowledge} run={run}/>}
            {!follow && <RecentSignals events={signals} onSelect={selectEvent}/>}
          </>}
        </div>
      </aside>
    </div>
    <div className="ops-transport"><Playback milestones={checkpoints.flatMap(({event}) => event ? [event.tick] : [])}/></div>
    {!story && <><section className="ops-milestones" aria-label="Mission milestones">
      <h2><Flag size={14} aria-hidden="true"/> Milestones</h2>
      <ol>{checkpoints.map(({ label, event: checkpoint }) => <li key={label}>
        <button type="button" disabled={!checkpoint} data-reached={checkpoint && checkpoint.tick <= tick ? 'true' : undefined}
          aria-current={checkpoint && checkpoint.id === event?.id ? 'step' : undefined} onClick={() => checkpoint && selectEvent(checkpoint, true)}>
          <span className="milestone-tick">{checkpoint && checkpoint.tick <= tick ? <Check size={12} aria-hidden="true"/> : <i/>}</span>
          {label}{checkpoint && <small>{tickLabel(checkpoint.tick)}</small>}
        </button>
      </li>)}</ol>
    </section>
    <RunTrends frames={run.frames} tick={tick} total={total} traceTicks={steps.map(item => item.event.tick)} onSeek={seekTimeline}/></>}
  </div>;
}

function PresenterBoard({ recording }: { recording: boolean }) {
  const { catalog, run, frame } = useSimulation();
  return catalog && run && frame ? <MissionBoard catalog={catalog} run={run} frame={frame} presenting recording={recording}/> : null;
}

export function Operations() {
  const { catalog, run, frame, pause, alertMuted } = useSimulation();
  const [presenting, setPresenting] = useState(false);
  if (!catalog || !run || !frame) return null;
  if (presenting) return <SimulationProvider key={setupQuery(run)} initialSeed={run.seed} initialOrigin={run.origin}
    initialStaffing={{ max_ticks: run.max_ticks, medical_units: run.medical_units ?? 1, rescue_units: run.rescue_units ?? 1 }} initialCatalog={catalog} autoStart>
    <Presenter onExit={() => setPresenting(false)}>{recording => <PresenterBoard recording={recording}/>}</Presenter>
  </SimulationProvider>;
  return <MissionBoard key={setupQuery(run)} catalog={catalog} run={run} frame={frame} onStartDemo={() => {
    pause();
    if (!alertMuted) soundFireAlert();
    setPresenting(true);
  }}/>;
}
