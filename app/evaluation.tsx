'use client';

import Link from 'next/link';
import { Activity, ArrowDownToLine, ArrowRight, BarChart3, BookOpen, GitCompareArrows, Network, Play, Route, ScrollText } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { api, coordinate, setupQuery, type Evaluation, type EvaluationMetric } from './model';
import { PairedReplay } from './paired-replay';
import { useSimulation } from './simulation';
import { Empty, SectionTitle } from './ui';

const measures = [
  { key: 'evacuated', label: 'Civilians evacuated', info: 'People at shelter when each run ends.' },
  { key: 'exposure', label: 'Hazard cell-ticks', info: 'Sum of fire sites over each run. Longer runs accumulate more exposure.' },
  { key: 'messages', label: 'Messages exchanged', info: 'Typed packets sent during the run.' },
  { key: 'reopened', label: 'Road cells reopened', info: 'Unique closures removed by suppression.' },
] as const;

export function EvaluationView() {
  const { catalog, scenario, seed, origin, staffing } = useSimulation();
  const [draft, setDraft] = useState(8);
  const [request, setRequest] = useState({ count: 8, revision: 0 });
  const [data, setData] = useState<Evaluation>();
  const [error, setError] = useState('');
  const [progress,setProgress] = useState(0);
  const [busy, setBusy] = useState(true);
  const [metric, setMetric] = useState<EvaluationMetric>('evacuated');

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError('');
    setProgress(0);
    setData(undefined);
    // One matched pair per request keeps longer trials cancellable between seeds.
    async function collect() {
      const rows: Evaluation['rows'] = [];
      const first = Math.min(seed, 1_000_001 - request.count);
      for (let i = 0; i < request.count; i++) {
        const query = setupQuery({ scenario, seed: first+i, origin, ...staffing });
        const pair = await api<Evaluation>(`evaluate?${query}&trials=1`, controller.signal);
        if (controller.signal.aborted) return;
        rows.push(pair.rows[0]);
        setProgress(rows.length);
        if (rows.length === request.count) {
          for (const roster of ['full','baseline'] as const) {
            for (const {key} of measures) {
              pair.means[roster][key] = Number((rows.reduce((sum,row)=>sum+row[roster][key],0)/rows.length).toFixed(2));
            }
          }
          setData({...pair,rows,trials:rows.length});
          setBusy(false);
        }
      }
    }
    void collect().catch(err => { if (!controller.signal.aborted) { setError(err.message); setBusy(false); } });
    return () => controller.abort();
  }, [scenario, seed, origin, staffing, request]);

  function download() {
    if (!data) return;
    const headers = ['scenario', 'seed', 'fire_origin', 'roster', 'duration', 'ending', 'medical_units', 'rescue_units', ...measures.map(item => item.key)];
    const location = data.origin ? coordinate(data.origin) : 'default';
    const rows = data.rows.flatMap(row => (['full', 'baseline'] as const).map(roster => [data.scenario, row.seed, location, roster, row[roster].duration, row[roster].reason, roster === 'full' ? data.medical_units ?? 1 : 1, roster === 'full' ? data.rescue_units ?? 1 : 0, ...measures.map(item => row[roster][item.key])].join(',')));
    const url = URL.createObjectURL(new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `sentinel-${data.scenario}-${data.rows[0].seed}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 100);
  }

  const current = measures.find(item => item.key === metric)!;
  const max = data ? Math.max(1, ...data.rows.flatMap(row => [row.full[metric], row.baseline[metric]])) : 1;
  const district = catalog?.scenarios.find(item => item.id === scenario);
  const differences = data?.rows.map(row => row.full[metric] - row.baseline[metric]) ?? [];
  const higher = differences.filter(delta => delta > 0).length;
  const equal = differences.filter(delta => delta === 0).length;

  return <>
    <header className="page-header">
      <div className="page-header-copy">
        <h1>Evaluation</h1>
        <p>Paired multi-seed benchmark comparing the full 7-agent roster against the 3-role baseline under identical fire ignitions and civilian placements.</p>
      </div>
      <form className="page-header-actions experiment-controls-inline" onSubmit={event => { event.preventDefault(); setRequest(previous => ({ count: draft, revision: previous.revision + 1 })); }}>
        <label className="select-field"><span>Trial pairs</span><input type="number" min="2" max="24" step="1" required value={Number.isNaN(draft) ? '' : draft} onChange={event => setDraft(event.target.valueAsNumber)} style={{ width: 52, textAlign: 'right' }}/></label>
        <button className="button primary" disabled={busy}><Play size={14} fill="currentColor"/>{busy ? `Running ${progress}/${request.count}…` : 'Run trials'}</button>
        <button className="button" type="button" disabled={busy || !data} onClick={download}><ArrowDownToLine size={15}/>Export CSV</button>
      </form>
    </header>
    {error && <div className="error glass" role="alert">{error}</div>}
    {!data && !error && <section className="glass skeleton-stack" role="status" aria-label={`Completed ${progress} of ${request.count} matched pairs`}>
      <div className="skeleton-grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton-card"/>)}</div>
      <div className="skeleton-bar" style={{ width: '48%' }}/>
      <div className="skeleton-card" style={{ height: 220 }}/>
      <p className="muted mono" style={{ fontSize: 12 }}>Running matched seed pairs: {progress} of {request.count} complete…</p>
    </section>}
    {data && <div aria-busy={busy} className={busy ? 'view-busy' : ''}>
      <div className="trial-summary" role="group" aria-label="Mean results across paired trials — click a metric to inspect by seed">{measures.map(item => {
        const full = data.means.full[item.key], base = data.means.baseline[item.key];
        const diff = full - base;
        const change = base ? diff / base * 100 : diff;
        const favorable = item.key === 'exposure' ? diff < 0 : diff > 0;
        return <button key={item.key} type="button" className="trial-summary-card" aria-pressed={metric === item.key} onClick={() => setMetric(item.key)}>
          <span className="trial-label">{item.label}</span>
          <strong>{full} <small>vs {base} baseline</small></strong>
          <span className="trial-delta" data-tone={!diff || item.key === 'messages' ? 'neutral' : favorable ? 'gain' : 'loss'}>
            {change > 0 ? '+' : ''}{Number(change.toFixed(1))}{base ? '%' : ' abs'}{item.key === 'exposure' && ' · lower is better'}
          </span>
        </button>;
      })}</div>
      <p className="trial-caption">Across {data.trials} matched seeds, the full roster evacuated more people in {data.rows.filter(row => row.full.evacuated > row.baseline.evacuated).length} runs and tied in {data.rows.filter(row => row.full.evacuated === row.baseline.evacuated).length}.</p>
      {district && catalog && <PairedReplay key={`${data.max_ticks}:${data.scenario}:${data.rows.at(0)?.seed}:${data.trials}:${data.origin?.join(',')}:${data.medical_units}:${data.rescue_units}`} data={data} district={district} roles={catalog.roles}/>}

      <div className="evaluation-grid">
        <section className="glass comparison">
          <SectionTitle icon={BarChart3} action={<label className="select-field"><span className="sr-only">Comparison metric</span><select value={metric} onChange={event => setMetric(event.target.value as EvaluationMetric)}>{measures.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>}>Results by seed</SectionTitle>
          <div className="chart-legend"><span><i/>Full roster · {data.rescue_units ?? 1} Rescue · {data.medical_units ?? 1} Medical</span><span><i/>Three-role baseline</span><small>{current.info}</small></div>
          <p className="pair-summary">Across {differences.length} matched seeds, the full roster was higher in {higher}, lower in {differences.length - higher - equal}, and tied in {equal}.</p>
          <div className="bar-chart" aria-label={`Comparison of ${current.label} by seed`}>{data.rows.map(row => {
            const delta = row.full[metric] - row.baseline[metric];
            const tone = !delta || metric === 'messages' ? 'neutral' : (metric === 'exposure' ? delta < 0 : delta > 0) ? 'gain' : 'loss';
            const deltaText = metric === 'exposure' && row.baseline[metric] > 0
              ? `${delta > 0 ? '+' : ''}${Math.round((delta / row.baseline[metric]) * 100)}%`
              : `${delta > 0 ? '+' : ''}${delta}`;
            return <div className="bar-pair" key={row.seed}><span className="mono muted">{row.seed}</span><div className="bar-pair-track">
              {(['full', 'baseline'] as const).map(roster => <div key={roster} className={`chart-bar ${roster}`} style={{ '--ratio': `${row[roster][metric] / max * 100}%` } as CSSProperties}><i/><span>{row[roster][metric]}</span></div>)}</div>
              <span className="bar-pair-delta" data-tone={tone}>{deltaText}</span>
            </div>;
          })}</div>
        </section>
        <section className="glass model-card"><SectionTitle icon={GitCompareArrows}>Experiment design</SectionTitle><dl><div><dt>Independent variable</dt><dd>Responder roster</dd></div><div><dt>Matched conditions</dt><dd>District, seed, ignition map, civilian groups</dd></div><div><dt>Safety limit</dt><dd>{data.max_ticks} ticks</dd></div><div><dt>Paired trials</dt><dd>{data.trials}</dd></div><div><dt>Seed range</dt><dd>{data.rows[0].seed} to {data.rows.at(-1)?.seed}</dd></div></dl><p>Runs end independently. Compare cumulative counts alongside each run’s duration. Changes in both staffing and handoff rules contribute to the observed differences. These results describe the simulator.</p></section>
      </div>
    </div>}
    <section className="glass course-panel">
      <SectionTitle icon={BookOpen}>Interactive ABM Course Bridges</SectionTitle>
      <div className="course-grid">
        <div>
          <Route size={19}/>
          <h3>Environment &amp; Guardrails</h3>
          <p>Dynamic Johar Town roads, finite shelter beds, and 7 runtime safety invariants.</p>
          <Link href="/concepts?tab=guardrails" className="course-card-link">Guardrails Lab <ArrowRight size={12} aria-hidden="true"/></Link>
        </div>
        <div>
          <Activity size={19}/>
          <h3>7-Agent Autonomy Spectrum</h3>
          <p>Fixed LangGraph schedule: {catalog?.scheduler.map(role => catalog.roles.find(item => item.id === role)?.short).join(' → ')}.</p>
          <Link href="/concepts?tab=types" className="course-card-link">Agent Types <ArrowRight size={12} aria-hidden="true"/></Link>
        </div>
        <div>
          <Network size={19}/>
          <h3>FIPA-ACL Coordination</h3>
          <p>7 typed speech acts with correlation IDs connecting dispatch, negotiation, and handoff.</p>
          <Link href="/messages" className="course-card-link">Live Message Flow <ArrowRight size={12} aria-hidden="true"/></Link>
        </div>
        <div>
          <ScrollText size={19}/>
          <h3>Reasoning &amp; Emergence</h3>
          <p>Compare 6 reasoning paradigms and inspect live Full-vs-Baseline trade-offs.</p>
          <Link href="/concepts?tab=reasoning" className="course-card-link">Reasoning Lab <ArrowRight size={12} aria-hidden="true"/></Link>
        </div>
      </div>
    </section>
  </>;
}
