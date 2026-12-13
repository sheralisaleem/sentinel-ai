'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, CircleHelp, Map, Radio, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CityMap } from './city-map';
import { describeChanges, indexMission, sameCell } from './mission-events';
import { agentLink, coordinate, packetLink, tickLabel, type Catalog, type Frame, type Message, type Role, type Run } from './model';
import { Playback } from './playback';
import { useSimulation } from './simulation';
import { MessageBadge, RoleIcon } from './ui';

const noPackets: Message[] = [];

function MissionBoard({ catalog, run, frame }: { catalog: Catalog; run: Run; frame: Frame }) {
  const { total, latest, playing, stepping, motion, go, advanceError } = useSimulation();
  const [pane, setPane] = useState<'activity' | 'agents'>('activity');
  const [follow, setFollow] = useState<Role>();
  const [packetId, setPacketId] = useState<string>();
  const activityScroll = useRef<HTMLDivElement>(null);
  const { packets: byTick, checkpoints } = useMemo(() => indexMission(run), [run]);
  const { tick, metrics } = frame;
  const previous = run.frames[tick - 1];
  const district = catalog.scenarios.find(item => item.id === run.scenario);
  const packets = byTick.get(tick) ?? noPackets;
  const selected = packets.find(packet => packet.id === packetId) ?? packets[0];
  const profile = catalog.roles.find(item => item.id === follow);
  const agent = follow && frame.agents[follow];
  const trace = follow && run.traces.find(item => item.agent === follow && item.tick === tick);
  const changes = describeChanges(frame, previous);
  const movement = previous ? catalog.roles.flatMap(item => {
    const before = previous.agents[item.id];
    const now = frame.agents[item.id];
    return before && now && !sameCell(before.pos, now.pos) ? [{ profile: item, from: before.pos, to: now.pos }] : [];
  }) : [];
  const moving = movement.length;

  useEffect(() => { if (activityScroll.current) activityScroll.current.scrollTop = 0; }, [tick]);

  function selectAgent(id: Role) {
    setFollow(id);
    setPane('agents');
  }

  function selectPacket(packet: Message) {
    setPacketId(packet.id);
    setPane('activity');
    go(packet.tick);
  }

  const live = playing && tick === latest && latest < total;

  return <>
    <div className="mission-console">
    <header className="district-strip">
      <div><h1>{district?.name ?? 'Operations'}</h1><span>{district?.code} · Seed {run.seed}</span></div>
      <dl className="mission-readings" aria-label="Current district conditions">
        <div><dt>Evacuated</dt><dd>{metrics.evacuated}<span> / {metrics.total}</span></dd></div>
        <div><dt>Fire sites</dt><dd>{metrics.hazards}</dd></div>
        <div><dt>Closed junctions</dt><dd>{metrics.blocked}</dd></div>
        <div><dt>Messages sent</dt><dd>{metrics.messages}</dd></div>
      </dl>
    </header>
      <div className="mission-controls"><Playback/>
        <span className={`replay-state ${live ? 'in-progress' : ''}`} role="status"><i/>{live ? 'Live' : playing ? 'Replay' : stepping ? 'Advancing' : tick === total ? 'Complete' : tick ? 'Paused' : 'Ready'}</span>
      </div>
      {advanceError && <p className="mission-error" role="alert">{advanceError}</p>}
      <div className="mission-grid">
        <section className="map-panel" aria-label="District map">
          <header className="map-heading"><h2><Map size={16} aria-hidden="true"/> District map</h2>
            <span className="map-context">{pane === 'agents' ? (profile ? `Following ${profile.short}` : 'Select an agent to follow') : selected ? 'Selected exchange highlighted' : tick ? 'No exchange at this tick' : 'Initial conditions'}</span>
          </header>
          {district && <CityMap district={district} frame={frame} previous={previous} roles={catalog.roles} focusRole={pane === 'agents' ? follow : undefined}
            packet={pane === 'activity' ? selected : undefined} duration={motion} run={run} onAgent={selectAgent} onClear={() => setFollow(undefined)}/>}
          <div className="map-legend"><span><i className="legend-agent"/> Agent</span><span><i className="legend-heat"/> Fire</span><span><i className="legend-closure"/> Road closed</span><span><i className="legend-civilian"/> Located civilians</span><span><i className="legend-shelter"/> Shelter</span></div>
        </section>

        <aside className="mission-inspector" aria-label="Replay inspector">
          <nav className="inspector-nav" aria-label="Replay details">
            <button type="button" aria-pressed={pane === 'activity'} onClick={() => setPane('activity')}><Radio size={15} aria-hidden="true"/> Activity{packets.length > 0 && <span>{packets.length}</span>}</button>
            <button type="button" aria-pressed={pane === 'agents'} onClick={() => setPane('agents')}><Users size={15} aria-hidden="true"/> Agents</button>
          </nav>
          {pane === 'activity' ? <div className="inspector-body" ref={activityScroll}>
            <div className="tick-summary">
              <h2>{tick === 0 ? 'Before dispatch' : `Tick ${tickLabel(tick)}`}</h2>
              {tick === 0 ? <p className="tick-note">Fire is already active. Start the run to watch scouts locate civilians and the Commander dispatch a response.</p> : <>
                <p className="tick-note">{packets.length ? `${packets.length} ${packets.length === 1 ? 'message' : 'messages'}` : 'No new messages'}<span className="heading-separator"/>{moving ? `${moving} ${moving === 1 ? 'agent moved' : 'agents moved'}` : 'No movement'}</p>
                {changes.length > 0 && <ul className="tick-changes" aria-label="Changes from the previous tick">{changes.map(change => <li key={change}>{change}</li>)}</ul>}
              </>}
            </div>
            {packets.length > 0 ? <>
              {selected && <Link className="inspect-link packet-inspect-link" href={packetLink(selected.id, run)}>Inspect selected message <ArrowUpRight size={14} aria-hidden="true"/></Link>}
              <div className="tick-packets" aria-label="Messages at this tick">{packets.map(packet => {
                const sender = catalog.roles.find(role => role.id === packet.sender);
                const receiver = catalog.roles.find(role => role.id === packet.receiver);
                return <button type="button" className="tick-packet" key={packet.id} aria-pressed={selected?.id === packet.id} onClick={() => selectPacket(packet)}>
                  <span><strong>{packet.summary}</strong><small>{sender?.short}<ArrowRight size={12} aria-hidden="true"/>{receiver?.short}</small></span><MessageBadge type={packet.type}/>
                </button>;
              })}</div>
            </> : tick === 0 ? <dl className="initial-readings">
              <div><dt>Units on the map</dt><dd>{Object.keys(frame.agents).length}</dd></div>
              <div><dt>Initial fire cells</dt><dd className="mono">{frame.fire.map(cell => coordinate(cell.pos)).join(', ') || 'None'}</dd></div>
              {frame.shelters.map(site => <div key={site.id}><dt>{site.id}</dt><dd>{site.capacity - site.occupancy - site.reserved} places open</dd></div>)}
            </dl> : movement.length > 0 ? <div className="mission-roster" aria-label="Agent movement at this tick">{movement.map(({ profile, from, to }) => <button type="button" key={profile.id} className="roster-row" onClick={() => selectAgent(profile.id)}>
              <RoleIcon profile={profile} size={28}/><span className="roster-info"><strong>{profile.name}</strong></span><span className="agent-coordinate">{coordinate(from)} <ArrowRight size={12} aria-hidden="true"/> {coordinate(to)}</span>
            </button>)}</div> : <p className="quiet-note">Select an agent on the map to see its decision for this tick.</p>}
          </div> : <div className="inspector-body">
            {profile && agent ? <>
              <div className="follow-heading"><RoleIcon profile={profile} size={42}/><div><h2>{profile.name}</h2><p>{coordinate(agent.pos)} <span className="heading-separator"/> {agent.status}</p></div>
                <button className="icon-button" aria-label="Stop following agent" type="button" onClick={() => setFollow(undefined)}><X size={16} aria-hidden="true"/></button></div>
              <dl className="follow-details">
                {agent.target && !sameCell(agent.pos, agent.target) && <div><dt>Destination</dt><dd>{coordinate(agent.target)}</dd></div>}
                {trace ? <><div><dt>Action</dt><dd>{trace.action}</dd></div><div><dt>Outcome</dt><dd>{trace.outcome}</dd></div></> : <div><dt>Decision</dt><dd>Agent decisions begin at tick 01.</dd></div>}
              </dl>
              {trace && <details className="agent-picker decision-details"><summary>Decision trace <ChevronDown size={14} aria-hidden="true"/></summary>
                <h3>Observations</h3><ul>{trace.observations.map(observation => <li key={observation}>{observation}</li>)}</ul>
                <h3>Applied rule</h3><p>{trace.rule}</p>
                {trace.evidence.length > 0 && <><h3>Evidence</h3><div className="evidence">{trace.evidence.map(id => id.startsWith('MSG-')
                  ? <Link key={id} className="map-chip" href={packetLink(id, run)} onClick={() => go(tick)}>{id}<ArrowUpRight size={12} aria-hidden="true"/></Link>
                  : <span key={id} className="map-chip" title={Object.values(catalog.triage).find(card => card.id === id)?.description}>{id}</span>)}</div></>}
              </details>}
              <Link className="inspect-link" href={agentLink(profile.id)}>View agent profile <ArrowUpRight size={14} aria-hidden="true"/></Link>
              <details className="agent-picker"><summary>Switch agent <ChevronDown size={14} aria-hidden="true"/></summary><Roster roles={catalog.roles} frame={frame} follow={follow} onSelect={selectAgent}/></details>
            </> : <><div className="tick-summary"><h2>Agent positions</h2><p className="tick-note">Select an agent to follow its movements and decisions.</p></div><Roster roles={catalog.roles} frame={frame} follow={follow} onSelect={selectAgent}/></>}
          </div>}
        </aside>
      </div>
      <section className="checkpoints" aria-label="Replay checkpoints">
        <h2>Checkpoints</h2>{checkpoints.length ? <ol>{checkpoints.map(({ label, packet }) => <li key={packet.id}>
          <button type="button" onClick={() => selectPacket(packet)} aria-current={selected?.id === packet.id && pane === 'activity' ? 'step' : undefined}>
            <span>{tickLabel(packet.tick)}</span>{label}<ChevronRight size={14} aria-hidden="true"/>
          </button>
        </li>)}</ol> : <p>Milestones appear as the run progresses.</p>}
      </section>
    </div>
    <details className="run-notes"><summary><CircleHelp size={16} aria-hidden="true"/> Map and simulation guide <ChevronDown size={14} aria-hidden="true"/></summary>
      <p>Ground units travel along open streets. Drones fly directly between patrol positions. Select an agent to follow its movement or select a message to see where the report was made and who received it.</p>
      <p>Fire intensity of 0.68 or greater closes a junction. The map reveals civilian groups as scouts find them. Shelters show the people already admitted.</p>
      <dl><div><dt>Roads reopened</dt><dd>{metrics.reopened}</dd></div><div><dt>Suppression water</dt><dd>{metrics.water} / 3</dd></div><div><dt>Active agents</dt><dd>{Object.keys(frame.agents).length}</dd></div></dl>
    </details>
  </>;
}

function Roster({ roles, frame, follow, onSelect }: { roles: Catalog['roles']; frame: Frame; follow?: Role; onSelect: (role: Role) => void }) {
  return <div className="mission-roster">{roles.map(profile => {
    const agent = frame.agents[profile.id];
    return agent && <button type="button" key={profile.id} className="roster-row" onClick={() => onSelect(profile.id)} aria-pressed={profile.id === follow}>
      <RoleIcon profile={profile} size={30}/><span className="roster-info"><strong>{profile.name}</strong><small>{agent.status}</small></span><span className="agent-coordinate">{coordinate(agent.pos)}</span><ChevronRight size={14} aria-hidden="true"/>
    </button>;
  })}</div>;
}

export function Operations() {
  const { catalog, run, frame } = useSimulation();
  return catalog && run && frame ? <MissionBoard key={`${run.scenario}-${run.seed}`} catalog={catalog} run={run} frame={frame}/> : null;
}
