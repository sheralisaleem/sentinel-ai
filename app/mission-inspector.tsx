'use client';

import Link from 'next/link';
import { ArrowUpRight, GitFork, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { AgentKnowledge, OutcomeStep } from './abm-inspection';
import { eventFromPacket, type MissionEvent } from './mission-events';
import { agentActionLink, agentLink, packetLink, tickLabel, type Profile, type Run } from './model';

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
    <header><div><h3><GitFork size={16} aria-hidden="true"/> Outcome trace</h3><p>{outcome.title}</p></div>
      <button type="button" className="icon-button" aria-label="Close outcome trace" onClick={onClose}><X size={16} aria-hidden="true"/></button></header>
    <ol ref={list}>{steps.map(({ event, role }) => <li key={event.id}>
      <button type="button" aria-current={event.id === selected?.id ? 'step' : undefined} onClick={() => onSelect(event)}>
        <span className="trace-time">{tickLabel(event.tick)}</span><span><strong>{event.title}</strong><small>{roles.find(profile => profile.id === role)?.short ?? event.label}</small></span>
      </button>
    </li>)}</ol>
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
      <Link href={packetLink(packet.id, run)}><span>{eventFromPacket(packet).title}</span><small>{tickLabel(packet.tick)}</small><ArrowUpRight size={12} aria-hidden="true"/></Link>
    </li>)}</ul> : <p>No incoming reports yet.</p>}
  </section>;
}
