import { ArrowUpRight, Ban, Crosshair, Flame, HeartPulse, HousePlus, Users } from 'lucide-react';
import { coordinate, type DispatchCall, type Frame } from './model';

const callTypes = [
  { kind: 'fire', label: 'Fire', Icon: Flame },
  { kind: 'civilians', label: 'Civilians', Icon: Users },
  { kind: 'closure', label: 'Road closures', Icon: Ban },
] as const;

const stages = [
  { status: 'trapped', label: 'Awaiting rescue', Icon: Users },
  { status: 'extracted', label: 'Ready for pickup', Icon: Crosshair },
  { status: 'in_transit', label: 'In transport', Icon: HeartPulse },
  { status: 'evacuated', label: 'At shelter', Icon: HousePlus },
] as const;

export function scoutCall(frame: Frame): DispatchCall | undefined {
  const scout = frame.agents.scout;
  const target = scout?.target;
  if (!target || !scout.status.startsWith('Investigating')) return;
  const kind = scout.status === 'Investigating fire' ? 'fire'
    : scout.status === 'Investigating civilian' ? 'civilians' : 'closure';
  return frame.alerts?.find(call => call.kind === kind && call.pos[0] === target[0] && call.pos[1] === target[1]);
}

export function MapDispatch({ frame, previous, playing, onScout }: {
  frame: Frame; previous?: Frame; playing: boolean; onScout?: () => void;
}) {
  const current = scoutCall(frame);
  const alerts = frame.alerts ?? [];
  const waiting = alerts.filter(call => call.status === 'queued' || call.status === 'investigating');
  const answered = alerts.filter(call => call.status === 'confirmed' || call.status === 'clear').length;
  const report = current ? `${callTypes.find(type => type.kind === current.kind)?.label} · ${coordinate(current.pos)}`
    : frame.tick === 0 ? 'Waiting for the run to start' : 'Standing by for calls';
  const transporting = frame.groups.some(group => group.status === 'in_transit');
  return <div className="map-dispatch" data-playing={playing}>
    <section className="dispatch-pane incoming-calls" aria-labelledby="incoming-calls-title">
      <header><RadioWave pulse={playing} sequence={alerts.length}/><h3 id="incoming-calls-title">Emergency calls</h3></header>
      <div className="dispatch-scout">
        <span>{current ? current.status === 'confirmed' ? 'Scout verified' : 'Scout investigating' : 'Scout'}</span>
        {onScout ? <button type="button" aria-label={`Follow Scout. ${report}`} onClick={onScout}>{report}<ArrowUpRight size={13} aria-hidden="true"/></button>
          : <strong>{report}</strong>}
      </div>
      <dl className="dispatch-counts" aria-label="Open calls by type">
        {callTypes.map(({ kind, label, Icon }) => <div key={kind} data-kind={kind}>
          <dt><Icon size={15} aria-hidden="true"/>{label}</dt><dd>{waiting.filter(call => call.kind === kind).length}</dd>
        </div>)}
      </dl>
      <footer>{waiting.length} open <span aria-hidden="true">·</span> {answered} resolved</footer>
    </section>
    <section className="dispatch-pane evacuation-flow" aria-labelledby="evacuation-flow-title">
      <header><HousePlus size={17} aria-hidden="true"/><h3 id="evacuation-flow-title">Evacuation</h3></header>
      <ol>
        {stages.map(({ status, label, Icon }, index) => {
          const people = frame.groups.reduce((count, group) => count + (group.status === status ? group.size : 0), 0);
          const gained = playing && previous && people > previous.groups.reduce((count, group) => count + (group.status === status ? group.size : 0), 0);
          return <li key={status} data-stage={status} data-populated={people > 0}>
            {index > 0 && <svg className="flow-link" viewBox="0 0 22 16" fill="none" aria-hidden="true">
              <path className="flow-rail" d="M11 0v14m-2-3 2 3 2-3"/>
              {gained && <path key={frame.tick} className="flow-transfer" d="M11 0v14" pathLength="20"/>}
              {status === 'evacuated' && transporting && playing && <circle className="flow-transport" cx="11" cy="2" r="2"/>}
            </svg>}
            <span className="flow-node">
              {gained && <svg key={frame.tick} className="flow-ripple" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>}
              <Icon size={14} aria-hidden="true"/>
            </span>
            <span>{label}</span><strong>{people}</strong>
          </li>;
        })}
      </ol>
      <footer>{frame.metrics.evacuated} of {frame.metrics.total} people safe</footer>
    </section>
  </div>;
}

function RadioWave({ pulse, sequence }: { pulse: boolean; sequence: number }) {
  return <svg viewBox="0 0 22 22" width="19" height="19" fill="none" aria-hidden="true" className="dispatch-radio">
    <circle cx="11" cy="11" r="2" fill="currentColor"/>
    <path d="M7.7 7.7a4.7 4.7 0 0 0 0 6.6m6.6-6.6a4.7 4.7 0 0 1 0 6.6M5.1 5.1a8.3 8.3 0 0 0 0 11.8M16.9 5.1a8.3 8.3 0 0 1 0 11.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
    {pulse && <circle key={sequence} className="dispatch-wave" cx="11" cy="11" r="7.3"/>}
  </svg>;
}
