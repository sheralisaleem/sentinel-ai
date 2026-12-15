'use client';

import type { CSSProperties } from 'react';
import { tickLabel, type Frame } from './model';
import './abm.css';

type TrendMeasure = 'evacuated' | 'hazards' | 'blocked';
type Series = { name: string; color: string; frames: Frame[]; dashed?: boolean };

const measures = {
  evacuated: { label: 'Evacuated', color: 'var(--mint)' },
  hazards: { label: 'Active fires', color: 'var(--heat)' },
  blocked: { label: 'Road closures', color: 'var(--danger)' },
};

function TrendRow({ metric, tracks, tick, total, markChanges, onSeek }: {
  metric: TrendMeasure; tracks: Series[]; tick: number; total: number; markChanges: boolean; onSeek: (tick: number) => void;
}) {
  const label = measures[metric].label;
  const max = Math.max(1, ...tracks.flatMap(track => track.frames.map(frame => frame.metrics[metric])));
  const x = (t: number) => t * 100 / (total || 1);
  const y = (value: number) => 88 - value * 76 / max;
  const changes = markChanges ? tracks[0].frames.filter((frame, index, frames) => index > 0 && frames[index - 1].metrics[metric] !== frame.metrics[metric]) : [];
  return <div className="trend-row">
    <div className="trend-label"><strong>{label}</strong><span>{tracks.map(track => <b key={track.name} style={{ color: track.color }}>
      {tracks.length > 1 && <span className="sr-only">{track.name} </span>}{(track.frames[tick] ?? track.frames.at(-1)!).metrics[metric]}
    </b>)}</span></div>
    <div className="trend-plot" aria-label={`${label} over time, scale 0 to ${max}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {[12, 50, 88].map(line => <path key={line} className="trend-guide" d={`M0 ${line}H100`}/>)}
        <path className="trend-cursor" d={`M${x(tick)} 2V98`}/>
        {tracks.map(track => <path key={track.name} className="trend-series" stroke={track.color} strokeDasharray={track.dashed ? '4 3' : undefined}
          d={track.frames.map((frame, index) => index
            ? `H${x(frame.tick)}V${y(frame.metrics[metric])}`
            : `M0 ${y(frame.metrics[metric])}`).join(' ')}/>) }
      </svg>
      {changes.map(frame => {
        const description = `${label} changed to ${frame.metrics[metric]} at tick ${tickLabel(frame.tick)}`;
        return <button key={frame.tick} type="button" className="trend-change" aria-label={description} title={description}
          aria-current={frame.tick === tick ? 'step' : undefined} style={{ left: `${x(frame.tick)}%`, top: `${y(frame.metrics[metric])}%`, '--series': tracks[0].color } as CSSProperties} onClick={() => onSeek(frame.tick)}/>;
      })}
    </div>
  </div>;
}

export function RunTrends({ frames, baseline, tick, total, traceTicks = [], onSeek }: {
  frames: Frame[]; baseline?: Frame[]; tick: number; total: number; traceTicks?: number[]; onSeek: (tick: number) => void;
}) {
  const metrics: TrendMeasure[] = baseline ? ['evacuated', 'hazards'] : ['evacuated', 'hazards', 'blocked'];
  return <section className="run-trends" aria-label={baseline ? 'Paired outcome curves' : 'Mission timeline'}>
    <header><h2>{baseline ? 'Outcomes over time' : 'Mission timeline'}</h2><span>Tick {tickLabel(tick)} / {tickLabel(total)}</span></header>
    {baseline && <div className="trend-key"><span>Full roster</span><span>Baseline</span></div>}
    <div className="trend-scroll"><div className="trend-grid">
      {metrics.map(metric => <TrendRow key={metric} metric={metric} tick={tick} total={total} markChanges={!baseline} onSeek={onSeek}
        tracks={baseline ? [{ name: 'Full roster', frames, color: 'var(--mint)' }, { name: 'Baseline', frames: baseline, color: 'var(--role-command)', dashed: true }]
          : [{ name: measures[metric].label, frames, color: measures[metric].color }]}/>)}
      {traceTicks.length > 0 && <div className="trend-row trace-ticks"><strong>Outcome trace</strong><div className="trend-plot">{[...new Set(traceTicks)].map(value => <button key={value} type="button"
        aria-current={tick === value ? 'step' : undefined} aria-label={`Outcome trace at tick ${tickLabel(value)}`} title={`Trace step · ${tickLabel(value)}`}
        style={{ left: `${value * 100 / (total || 1)}%` }} onClick={() => onSeek(value)}><span/></button>)}</div></div>}
    </div></div>
  </section>;
}
