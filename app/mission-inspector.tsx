'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight, GitFork, Radio, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { AgentKnowledge, OutcomeStep } from './abm-inspection';
import { eventFromPacket, type MissionEvent } from './mission-events';
import { agentActionLink, agentLink, coordinate, packetLink, tickLabel, type Frame, type Message, type Profile, type Run, type UnitId, type UnitProfile } from './model';
import { MessageBadge, RoleIcon } from './ui';

export function OutcomeInspector({ outcome, steps, selected, run, roles, onSelect, onClose, openEvidenceInNewTab }: {
  outcome: MissionEvent; steps: OutcomeStep[]; selected?: MissionEvent; run: Run; roles: Profile[];
  onSelect: (event: MissionEvent) => void; onClose: () => void;
  openEvidenceInNewTab?: boolean;
}) {
  const current = steps.find(step => step.event.id === selected?.id);
  const trace = current && run.traces.find(item => item.tick === current.event.tick && item.agent === current.role);
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const element = list.current;
    const active = element?.querySelector('[aria-current="step"]');
    if (!element || !active) return;
    const outside = active.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom;
    if (outside > 0) element.scrollTop += outside + 4;
  }, [selected?.id]);
  return <section className="outcome-inspector" aria-label="Outcome trace">
    <header>
      <div><h3><GitFork size={16} aria-hidden="true"/> Outcome trace</h3><p>{outcome.title}</p></div>
      <button type="button" className="button outcome-back" onClick={onClose}><X size={13} aria-hidden="true"/> Back to live</button>
    </header>
    <ol ref={list} className="outcome-timeline">{steps.map(({ event, role }) => {
      const unitId = (event.actor ?? role) as UnitId | undefined;
      return <li key={event.id}>
        <button type="button" aria-current={event.id === selected?.id ? 'step' : undefined} onClick={() => onSelect(event)}>
          {unitId ? <RoleIcon profile={{ id: unitId }} size={24}/> : <span className="trace-dot" aria-hidden="true"/>}
          <span className="trace-step-body">
            <span className="trace-step-meta">
              <span className="trace-time">T{tickLabel(event.tick)}</span>
              <small>{roles.find(profile => profile.id === role)?.short ?? event.label}</small>
              {event.packet && <MessageBadge type={event.packet.type}/>}
            </span>
            <strong>{event.title}</strong>
          </span>
        </button>
      </li>;
    })}</ol>
    {current && <section className="outcome-evidence" aria-label="Selected trace step">
      <h4>{current.event.label}</h4>
      {trace ? <dl><div><dt>Observed</dt><dd>{trace.observations.join(' · ')}</dd></div><div><dt>Applied rule</dt><dd>{trace.rule}</dd></div>
        <div><dt>Decision</dt><dd>{trace.action}</dd></div><div><dt>Result</dt><dd>{trace.outcome}</dd></div></dl> : current.event.detail && <p>{current.event.detail}</p>}
      <div className="outcome-links">
        {current.role && <Link className="director-link" href={current.action ? agentActionLink(current.role, current.action) : agentLink(current.role, 'implementation')}
          target={openEvidenceInNewTab ? '_blank' : undefined} rel={openEvidenceInNewTab ? 'noreferrer' : undefined}>
          {current.action ?? 'Read policy'} <ArrowUpRight size={13} aria-hidden="true"/></Link>}
        {current.event.packet && <Link className="director-link" href={packetLink(current.event.packet.id, run)}
          target={openEvidenceInNewTab ? '_blank' : undefined} rel={openEvidenceInNewTab ? 'noreferrer' : undefined}>Open exchange <ArrowUpRight size={13} aria-hidden="true"/></Link>}
      </div>
    </section>}
  </section>;
}

export function AgentInbox({ knowledge, run }: { knowledge: AgentKnowledge; run: Run }) {
  return <section className="agent-inbox" aria-label="Agent inbox">
    <h3>Agent inbox</h3>
    <p>Messages available when this agent took its turn.</p>
    {knowledge.received.length ? <ul>{knowledge.received.map(packet => <li key={packet.id}>
      <Link href={packetLink(packet.id, run)}>
        <MessageBadge type={packet.type}/>
        <span>{eventFromPacket(packet).title}</span>
        <small className="mono">T{tickLabel(packet.tick)}</small>
        <ArrowUpRight size={12} aria-hidden="true"/>
      </Link>
    </li>)}</ul> : <p>No incoming reports yet.</p>}
  </section>;
}

function payloadTags(packet: Message): string[] {
  const tags: string[] = [];
  const p = packet.payload;
  if (typeof p.group_id === 'string') tags.push(p.group_id);
  if (typeof p.site_id === 'string') tags.push(p.site_id);
  if (typeof p.amount === 'number') tags.push(`${p.amount} water`);
  if (Array.isArray(p.location)) tags.push(coordinate(p.location));
  return tags;
}

export function LiveCommsFeed({ run, roles, tick, frame, onSelectPacket }: {
  run: Run; roles: UnitProfile[]; tick: number; frame: Frame; onSelectPacket: (packet: Message) => void;
}) {
  const byId = new Map(roles.map(r => [r.id, r]));
  const items = run.messages.filter(m => m.tick <= tick).slice().reverse();
  if (!items.length) {
    return <div className="live-comms-empty">
      <Radio size={18} aria-hidden="true"/>
      <p>No FIPA messages exchanged yet. Start or step the run to watch Python agents coordinate.</p>
    </div>;
  }
  return <section className="live-comms" aria-label="Live FIPA communications">
    <ul className="live-comms-list">{items.slice(0, 60).map(packet => {
      const fromId = (packet.sender_unit ?? packet.sender) as UnitId;
      const toId = (packet.receiver_unit ?? packet.receiver) as UnitId;
      const from = byId.get(fromId);
      const to = byId.get(toId);
      const copy = eventFromPacket(packet, packet.tick === tick ? frame : run.frames[packet.tick]);
      const live = packet.tick === tick;
      const tags = payloadTags(packet);
      return <li key={packet.id} className="live-comms-item" data-live={live ? 'true' : undefined}>
        <div className="live-comms-head">
          <MessageBadge type={packet.type}/>
          <span className="live-comms-route">
            {from?.short ?? packet.sender}<ArrowRight size={11} aria-hidden="true"/>{to?.short ?? packet.receiver}
          </span>
          <span className="live-comms-tick">{live && <i aria-hidden="true"/>}T{tickLabel(packet.tick)}</span>
        </div>
        <button type="button" className="live-comms-body" onClick={() => onSelectPacket(packet)}>
          <strong>{copy.title}</strong>
          {tags.length > 0 && <span className="live-comms-tags">{tags.map(tag => <span key={tag} className="map-chip">{tag}</span>)}</span>}
        </button>
        <div className="live-comms-foot">
          <span className="mono">{packet.id}</span>
          <Link className="director-link" href={packetLink(packet.id, run)}>Open in Flow <ArrowUpRight size={12} aria-hidden="true"/></Link>
        </div>
      </li>;
    })}</ul>
  </section>;
}
