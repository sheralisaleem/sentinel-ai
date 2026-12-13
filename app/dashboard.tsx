'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, BarChart3, ChevronDown, ContactRound, Map, Radio, Settings2, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Agents } from './agents';
import { EvaluationView } from './evaluation';
import { Messages } from './messages';
import { Operations } from './operations';
import { useSimulation } from './simulation';
import { ThemeControl } from './theme';
import { Logo } from './ui';
import type { ScenarioId } from './model';

const pages = [
  { href: '/', label: 'Operations', icon: Map },
  { href: '/agents', label: 'Agent Lab', icon: ContactRound },
  { href: '/messages', label: 'Message Flow', icon: Radio },
  { href: '/evaluation', label: 'Evaluation', icon: BarChart3 },
] as const;

function ScenarioControl() {
  const { scenario, seed, catalog, configure, loading } = useSimulation();
  const modal = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<ScenarioId>(scenario);
  const [draftSeed, setDraftSeed] = useState(seed);
  const active = catalog?.scenarios.find(item => item.id === scenario);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    configure(choice, draftSeed);
    modal.current?.close();
  }

  return <>
    <button className="button top-scenario" disabled={!catalog || loading} onClick={() => { setChoice(scenario); setDraftSeed(seed); modal.current?.showModal(); }}>
      <Settings2 size={15} aria-hidden="true"/><span>{active?.name ?? 'Scenario'}</span><ChevronDown size={14} aria-hidden="true"/>
    </button>
    <dialog className="glass config-modal" ref={modal} aria-labelledby="scenario-heading">
      <form onSubmit={submit}>
        <div className="modal-heading"><h2 id="scenario-heading">Configure scenario</h2><button type="button" className="icon-button" aria-label="Close settings" onClick={() => modal.current?.close()}><X size={18}/></button></div>
        <label>District<select name="district" value={choice} onChange={event => setChoice(event.target.value as ScenarioId)}>{catalog?.scenarios.map(option => <option key={option.id} value={option.id}>{option.name} ({option.code})</option>)}</select></label>
        <label>Random seed<input name="seed" type="number" min="0" max="1000000" step="1" inputMode="numeric" required value={Number.isNaN(draftSeed) ? '' : draftSeed} onChange={event => setDraftSeed(event.target.valueAsNumber)}/></label>
        <p className="muted">Use the same district and seed to reproduce a run.</p>
        <button className="button primary" type="submit"><Settings2 size={16}/> Apply scenario</button>
      </form>
    </dialog>
  </>;
}

export function Dashboard() {
  const path = usePathname();
  const directory = path === '/agents';
  const { catalog, frame, run, error, loading, configure, scenario, seed } = useSimulation();

  return <div className="workspace">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand"><Logo/><strong>Sentinel<span>AI</span></strong></Link>
        <nav aria-label="Main navigation">{pages.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`nav-link ${path === href ? 'current' : ''}`} aria-current={path === href ? 'page' : undefined}><Icon size={16} strokeWidth={1.7} aria-hidden="true"/>{label}</Link>)}</nav>
        <div className="top-actions">{!directory && <ScenarioControl/>}<ThemeControl/></div>
      </div>
    </header>
      <main className="main-content" id="main-content" tabIndex={-1}>
        {directory ? <Agents/> : <>
        {error && <div className="error glass" role="alert"><Activity size={18}/><div><strong>Could not load the simulation</strong><p>{error}</p></div><button className="button" onClick={() => configure(scenario, seed)}>Retry</button></div>}
        {!error && (!catalog || !frame || !run) && <div className="loading glass" role="status"><Logo/><strong>Loading the simulation…</strong></div>}
        {catalog && frame && run && !error && <div className={loading ? 'view-busy' : ''} aria-busy={loading}>
          {path === '/messages' ? <Messages/> : path === '/evaluation' ? <EvaluationView/> : <Operations/>}
        </div>}
        </>}
      </main>
  </div>;
}
