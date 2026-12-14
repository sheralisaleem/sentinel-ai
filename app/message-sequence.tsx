import { ChevronRight, Mail } from 'lucide-react';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { msgColors, tickLabel, type Message, type UnitId, type UnitProfile } from './model';
import { MessageBadge, RoleIcon } from './ui';

export const senderOf = (message: Message) => message.sender_unit ?? message.sender;
export const receiverOf = (message: Message) => message.receiver_unit ?? message.receiver;

type MessageLabels = { title: string; detail?: string };
export type SequenceEntry = { message: Message; copy: MessageLabels; from: UnitProfile; to: UnitProfile };
export type TransferPhase = 'ready' | 'sending' | 'received';

export function MessageSequence({ entries, index, phase, paused, onSelect, onArrival }: {
  entries: SequenceEntry[]; index: number; phase: TransferPhase; paused: boolean;
  onSelect: (index: number) => void; onArrival: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLLIElement>(null);
  const current = entries[index];
  const lanes = [...new Map<UnitId, UnitProfile>(entries.flatMap(({ from, to }) => [[from.id, from], [to.id, to]])).values()];
  const lanePositions = new Map(lanes.map((lane, position) => [lane.id, (position + .5) * 100 / lanes.length]));

  useLayoutEffect(() => {
    const container = viewport.current;
    const item = active.current;
    if (!container || !item) return;
    const view = container.getBoundingClientRect();
    const bounds = item.getBoundingClientRect();
    const top = view.top + (header.current?.offsetHeight ?? 0);
    if (bounds.top < top) container.scrollTop += bounds.top - top;
    else if (bounds.bottom > view.bottom) container.scrollTop += bounds.bottom - view.bottom;
  }, [current?.message.id]);

  return <div className="flow-scroll" ref={viewport} style={{ '--flow-lanes': lanes.length } as CSSProperties}>
    <div className="flow-lanes" ref={header} aria-hidden="true">
      <span>Tick</span>
      <div className="flow-lane-grid">
        {lanes.map(lane => <div key={lane.id} className="flow-lane" style={{ '--lane-color': `var(--role-${lane.role})` } as CSSProperties}
          data-active={lane.id === current?.from.id || lane.id === current?.to.id}
          data-endpoint={lane.id === current?.from.id && phase === 'sending' ? 'sending' : lane.id === current?.to.id && phase === 'received' ? 'received' : undefined}>
          <RoleIcon profile={lane} size={30}/><strong title={lane.name}>{lane.short}</strong><small>{lane.code}</small>
        </div>)}
      </div>
      <span>Message</span>
    </div>
    <ol className="flow-sequence" aria-label="Message sequence">
      {entries.map(({ message, copy, from, to }, position) => {
        const selected = position === index;
        const start = lanePositions.get(from.id)!;
        const end = lanePositions.get(to.id)!;
        const style = { '--lane-from': `${start}%`, '--lane-to': `${end}%`, '--lane-start': `${Math.min(start, end)}%`,
          '--lane-span': `${Math.abs(end - start)}%`, '--packet-color': msgColors[message.type] } as CSSProperties;
        return <li key={message.id} ref={selected ? active : undefined} data-active={selected}
          data-transfer={selected ? phase : position < index ? 'past' : 'upcoming'}>
          <button type="button" className="flow-row" onClick={() => onSelect(position)} aria-current={selected ? 'step' : undefined}
            aria-label={`Message ${position + 1}, tick ${message.tick}, ${from.short} to ${to.short}. ${copy.title}`}>
            <span className="flow-time" aria-hidden="true"><b>{tickLabel(message.tick)}</b><small>{message.id.slice(4)}</small></span>
            <span className="flow-track" style={style} data-backward={end < start} aria-hidden="true">
              <span className="flow-lifelines"/>
              <span className="flow-mobile-endpoints"><strong>{from.short}</strong><strong>{to.short}</strong></span>
              <span className="flow-line"><svg width="100%" height="20" viewBox="0 0 100 20" preserveAspectRatio="none">
                <path d="M0 10H100" vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" strokeWidth="1.5"/>
              </svg></span>
              <span className="flow-origin"/>
              <ChevronRight size={16} strokeWidth={2.4} className="flow-arrow"/>
              {selected && phase === 'sending' && <span className="flow-flight" data-paused={paused} onAnimationEnd={onArrival}><Mail size={12}/></span>}
            </span>
            <span className="flow-copy"><span className="flow-copy-meta"><MessageBadge type={message.type}/>
              {selected && phase !== 'ready' && <span className="flow-phase">{phase === 'received' ? 'Received' : paused ? 'Paused' : 'Sending'}</span>}
            </span><strong>{copy.title}</strong></span>
          </button>
        </li>;
      })}
    </ol>
  </div>;
}
