'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, BarChart3, ChevronDown, ContactRound, GraduationCap, Layers, Map, PanelLeftClose, PanelLeftOpen, Plug, Radio, Settings2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Agents } from './agents';
import Concepts from './concepts';
import { EvaluationView } from './evaluation';
import { McpStudio } from './mcp-studio';
import { Messages } from './messages';
import { Operations } from './operations';
import { TechStack } from './tech-stack';
import { maxCrews } from './model';
import { useSimulation } from './simulation';
import { ThemeControl } from './theme';
import { Logo } from './ui';

const navGroups = [
  {
    label: 'Operations',
    items: [
      { href: '/', label: 'Command Center', short: 'Operations', icon: Map },
      { href: '/messages', label: 'Message Flow', short: 'Messages', icon: Radio },
      { href: '/evaluation', label: 'Evaluation', short: 'Evaluation', icon: BarChart3 },
    ],
  },
  {
    label: 'Architecture',
    items: [
      { href: '/agents', label: 'Agent Lab', short: 'Agent Lab', icon: ContactRound },
      { href: '/concepts', label: 'ABM Concepts', short: 'Concepts', icon: GraduationCap },
      { href: '/mcp', label: 'MCP Server', short: 'MCP', icon: Plug },
      { href: '/tech-stack', label: 'Tech Stack', short: 'Tech Stack', icon: Layers },
    ],
  },
] as const;

const sidebarKey = 'sentinel-sidebar-collapsed';

function RunSettings({ forRecording }: { forRecording: boolean }) {
  const { seed, origin, staffing, catalog, configure, loading } = useSimulation();
  const modal = useRef<HTMLDialogElement>(null);
  const [draftSeed, setDraftSeed] = useState(seed);
  const [draftStaffing, setDraftStaffing] = useState(staffing);
  const totalUnits = 5 + staffing.rescue_units + staffing.medical_units;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    configure(draftSeed, origin, draftStaffing);
    modal.current?.close();
  }

  return <>
    <button className="button top-scenario" title={`Run settings · Seed ${seed} · ${totalUnits} units`}
      disabled={!forRecording && (!catalog || loading)} onClick={() => { setDraftSeed(seed); setDraftStaffing(staffing); modal.current?.showModal(); }}>
      <Settings2 size={15} aria-hidden="true"/>
      <span className="scenario-meta"><strong>Run settings</strong><small className="mono">Seed {seed} · {totalUnits} units</small></span>
      <ChevronDown size={14} aria-hidden="true"/>
    </button>
    <dialog className="glass config-modal" ref={modal} aria-labelledby="scenario-heading">
      <form onSubmit={submit}>
        <div className="modal-heading"><h2 id="scenario-heading">Run settings</h2><button type="button" className="icon-button" aria-label="Close settings" onClick={() => modal.current?.close()}><X size={18}/></button></div>
        <label>Random seed<input name="seed" type="number" min="0" max="1000000" step="1" inputMode="numeric" required value={Number.isNaN(draftSeed) ? '' : draftSeed} onChange={event => setDraftSeed(event.target.valueAsNumber)}/></label>
        <label>Safety limit in ticks<input name="max_ticks" type="number" min="1" max="480" required
          value={Number.isNaN(draftStaffing.max_ticks) ? '' : draftStaffing.max_ticks ?? 240}
          onChange={event => setDraftStaffing({...draftStaffing,max_ticks:event.target.valueAsNumber})}/></label>
        <p className="muted">Runs end when everyone reaches shelter or evacuation stops progressing for 24 ticks. The limit can be 1–480 ticks.</p>
        <div className="staffing-settings">
          {([['rescue_units', 'Rescue crews'], ['medical_units', 'Medical units']] as const).map(([key, label]) => <label key={key}>{label}
            <select value={draftStaffing[key]} onChange={event => setDraftStaffing(current => ({ ...current, [key]: Number(event.target.value) }))}>
              {Array.from({ length: maxCrews }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
            </select>
          </label>)}
        </div>
        <p className="muted">{5 + draftStaffing.rescue_units + draftStaffing.medical_units} responders. Apply to prepare a new run.</p>
        <button className="button primary" type="submit"><Settings2 size={16}/> Apply settings</button>
      </form>
    </dialog>
  </>;
}

export function Dashboard() {
  const path = usePathname();
  const directory = path === '/agents';
  const messageFlow = path === '/messages';
  const techStack = path === '/tech-stack';
  const concepts = path === '/concepts';
  const mcp = path === '/mcp';
  const { catalog, frame, run, error, loading, configure, seed } = useSimulation();
  const [railCollapsed, setRailCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(sidebarKey) === '1') setRailCollapsed(true);
    } catch { /* Ignore storage access issues. */ }
  }, []);

  function toggleSidebar() {
    setRailCollapsed(current => {
      const next = !current;
      try { localStorage.setItem(sidebarKey, next ? '1' : '0'); } catch { /* Ignore storage errors. */ }
      return next;
    });
  }

  return <div className="workspace" data-operations={path === '/'} data-rail-collapsed={railCollapsed}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand-row">
          <Link href="/" className="brand" aria-label="Sentinel AI">
            <Logo/>
            <span className="brand-copy"><strong>Sentinel<span>AI</span></strong><small>Johar Town ABM</small></span>
          </Link>
          <button type="button" className="icon-button sidebar-toggle" aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleSidebar}>
            {railCollapsed ? <PanelLeftOpen size={16} aria-hidden="true"/> : <PanelLeftClose size={16} aria-hidden="true"/>}
          </button>
        </div>
        <nav aria-label="Main navigation">
          {navGroups.map(group => <div key={group.label} className="nav-group">
            <span className="nav-group-label">{group.label}</span>
            {group.items.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} title={label} className={`nav-link ${path === href ? 'current' : ''}`} aria-current={path === href ? 'page' : undefined}>
                <Icon size={17} strokeWidth={1.75} aria-hidden="true"/>
                <span>{label}</span>
              </Link>
            ))}
          </div>)}
        </nav>
        <div className="top-actions">{!directory && !techStack && !concepts && !mcp && <RunSettings forRecording={messageFlow}/>}<ThemeControl/></div>
      </div>
    </header>
      <main className="main-content" id="main-content" tabIndex={-1}>
        {directory ? <Agents/> : messageFlow ? <Messages/> : techStack ? <TechStack/> : concepts ? <Concepts/> : mcp ? <McpStudio/> : <>
        {error && <div className="error glass" role="alert"><Activity size={18}/><div><strong>Could not load the simulation</strong><p>{error}</p></div><button className="button" onClick={() => configure(seed)}>Retry</button></div>}
        {!error && (!catalog || !frame || !run) && <div className="loading glass" role="status"><Logo/><strong>Loading the simulation…</strong></div>}
        {catalog && frame && run && !error && <div className={loading ? 'view-busy' : ''} aria-busy={loading}>
          {path === '/evaluation' ? <EvaluationView/> : <Operations/>}
        </div>}
        </>}
      </main>
  </div>;
}
