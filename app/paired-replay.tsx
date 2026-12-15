'use client';

import { ChevronLeft, ChevronRight, GitCompareArrows, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CityMap } from './city-map';
import { api, setupQuery, tickLabel, unitProfiles, type Evaluation, type Profile, type Run, type Scenario } from './model';
import { RunTrends } from './run-trends';
import type { MotionWindow } from './simulation';
import { SectionTitle } from './ui';

type Pair = { full: Run; baseline: Run };

function ReplayPair({ pair, district, roles }: { pair: Pair; district: Scenario; roles: Profile[] }) {
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [motion, setMotion] = useState<MotionWindow>();
  const total = Math.max(pair.full.frames.length, pair.baseline.frames.length) - 1;
  const duration = 850;
  const divergence = pair.full.frames.find((frame, index) => index < pair.baseline.frames.length &&
    (frame.metrics.evacuated !== pair.baseline.frames[index].metrics.evacuated || frame.metrics.hazards !== pair.baseline.frames[index].metrics.hazards));

  useEffect(() => {
    if (!playing) return;
    const delay = motion ? Math.max(0, Math.ceil(motion.startedAt + motion.duration - performance.now())) : 0;
    const timer = window.setTimeout(() => {
      if (tick >= total) { setPlaying(false); return; }
      setMotion({ startedAt: performance.now(), duration });
      setTick(tick + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [motion, playing, tick, total]);

  function seek(next: number) {
    setPlaying(false);
    setMotion(undefined);
    setTick(next);
  }

  function toggle() {
    if (playing) { setPlaying(false); return; }
    if (tick >= total) { setTick(0); setMotion(undefined); }
    setPlaying(true);
  }

  return <>
    <div className="pair-controls">
      <button type="button" className="button primary" onClick={toggle}>{playing ? <Pause size={15}/> : <Play size={15}/>}{playing ? 'Pause comparison' : tick === total ? 'Replay comparison' : 'Play comparison'}</button>
      <button type="button" className="icon-button" aria-label="Previous comparison tick" disabled={!tick} onClick={() => seek(tick - 1)}><ChevronLeft size={17}/></button>
      <button type="button" className="icon-button" aria-label="Next comparison tick" disabled={tick >= total} onClick={() => seek(tick + 1)}><ChevronRight size={17}/></button>
      <input type="range" min="0" max={total} value={tick} aria-label="Comparison tick" aria-valuetext={`Tick ${tick} of ${total}`} onChange={event => seek(event.target.valueAsNumber)}/>
      <span className="mono">{tickLabel(tick)} / {tickLabel(total)}</span>
    </div>
    {divergence && <div className="pair-divergence"><button className="button" type="button" onClick={() => seek(divergence.tick)}>First outcome difference · Tick {tickLabel(divergence.tick)}</button></div>}
    <div className="pair-maps">{(['full', 'baseline'] as const).map(roster => {
      const run = pair[roster];
      const frame = run.frames[tick] ?? run.frames.at(-1)!;
      return <section key={roster} className={`pair-map ${roster}`} aria-label={roster === 'full' ? 'Full roster replay' : 'Baseline replay'}>
        <header><h3>{roster === 'full' ? 'Full roster' : 'Baseline'}</h3><span>{frame.end && `Ended at ${frame.tick} · `}{frame.metrics.evacuated} evacuated <i/> {frame.metrics.hazards} active fires</span></header>
        <CityMap district={district} frame={frame} previous={run.frames[tick - 1]} roles={unitProfiles(roles, run.frames[0])} motion={motion} playing={playing} run={run} compact/>
      </section>;
    })}</div>
    <RunTrends frames={pair.full.frames} baseline={pair.baseline.frames} tick={tick} total={total} onSeek={seek}/>
  </>;
}

export function PairedReplay({ data, district, roles }: { data: Evaluation; district: Scenario; roles: Profile[] }) {
  const [seed, setSeed] = useState(data.rows[0].seed);
  const [pair, setPair] = useState<Pair>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setPair(undefined);
    const setup = { scenario: data.scenario, seed, max_ticks: data.max_ticks, origin: data.origin };
    const full = setupQuery({ ...setup, medical_units: data.medical_units, rescue_units: data.rescue_units });
    Promise.all([api<Run>(`run?${full}`, controller.signal), api<Run>(`run?${setupQuery(setup)}&baseline=true`, controller.signal)])
      .then(([full, baseline]) => { if (!controller.signal.aborted) setPair({ full, baseline }); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load recordings.'); });
    return () => controller.abort();
  }, [data.max_ticks, data.scenario, data.origin, data.medical_units, data.rescue_units, seed, retry]);

  return <section className="glass paired-replay" aria-label="Paired replay">
    <SectionTitle icon={GitCompareArrows} action={<label className="select-field">Seed <select aria-label="Comparison seed" value={seed}
      onChange={event => { setPair(undefined); setSeed(Number(event.target.value)); }}>{data.rows.map(row => <option key={row.seed}>{row.seed}</option>)}</select></label>}>Paired replay</SectionTitle>
    {pair ? <ReplayPair key={pair.full.seed} pair={pair} district={district} roles={roles}/> :
      error ? <p className="pair-message" role="alert">{error} <button type="button" className="button" onClick={() => setRetry(value => value + 1)}>Retry</button></p> :
        <p className="pair-message" role="status">Loading both recordings for seed {seed}…</p>}
  </section>;
}
