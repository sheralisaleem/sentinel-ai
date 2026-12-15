'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, GitFork, MonitorPlay, Play, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { soundFireAlert } from './fire-alert';
import type { MissionEvent } from './mission-events';
import { activeScenario, agentLink, api, setupQuery, tickLabel, type Profile, type Run, type RunSetup } from './model';
import type { PresenterStory } from './presenter-story';
import { useSimulation } from './simulation';
import { RoleIcon } from './ui';
import './presenter.css';

const replayStorage = 'sentinel-presenter-replay-v8';

function usableReplay(value: Run | undefined, setup: RunSetup, total: number): value is Run {
  return !!value && value.seed === setup.seed && value.scenario === setup.scenario && !value.baseline &&
    setupQuery(value) === setupQuery(setup) &&
    value.frames?.length <= (setup.max_ticks ?? total) + 1 && value.frames[0]?.tick === 0 && !!value.frames.at(-1)?.end &&
    Array.isArray(value.messages) && Array.isArray(value.traces);
}

export function Presenter({ onExit, children }: { onExit: () => void; children: (recording: boolean) => ReactNode }) {
  const { seed, origin, staffing, tick, total, loading, error, advanceError, configure, viewRecording, alertMuted } = useSimulation();
  const [saved, setSaved] = useState<Run>();
  const [replayError, setReplayError] = useState(false);
  const [recording, setRecording] = useState(false);
  const [retry, setRetry] = useState(0);
  const replay = usableReplay(saved, { scenario: activeScenario, seed, origin, ...staffing }, total) ? saved : undefined;
  useEffect(() => {
    if (!total) return;
    const setup: RunSetup = { scenario: activeScenario, seed, origin, ...staffing };
    const controller = new AbortController();
    try {
      const cached = JSON.parse(localStorage.getItem(replayStorage) ?? 'null') as Run | undefined;
      if (usableReplay(cached, setup, total)) setSaved(cached);
    } catch { /* The replay can still be loaded from the server. */ }
    setReplayError(false);
    api<Run>(`run?${setupQuery(setup)}`, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!usableReplay(result, setup, total)) { setReplayError(true); return; }
      setSaved(result);
      try { localStorage.setItem(replayStorage, JSON.stringify(result)); } catch { /* Keep the replay available for this session. */ }
    }).catch(() => { if (!controller.signal.aborted) setReplayError(true); });
    return () => controller.abort();
  }, [seed, origin, staffing, total, retry]);

  function openReplay() {
    if (!replay) return;
    setRecording(true);
    viewRecording(replay, tick < total ? tick : 0, true);
  }

  function restartLive() {
    if (!alertMuted) soundFireAlert();
    setRecording(false);
    configure(seed);
  }

  return <section className="presenter-shell" aria-label="Presenter mode">
    <header className="presenter-toolbar glass">
      <div className="presenter-identity"><MonitorPlay size={19} aria-hidden="true"/><div><h1>Presenter mode</h1><span>Johar Town, Lahore · Seed {seed}</span></div></div>
      <div className="presenter-tools">
        <span className="presenter-source" data-recording={recording} role="status">{recording ? 'Saved replay' : loading ? 'Connecting to live run' : error || advanceError ? 'Live run interrupted' : 'Live run'}</span>
        {!recording && (replayError && !replay ? <button type="button" className="button" onClick={() => setRetry(value => value + 1)}>Retry saving replay</button> :
          <button type="button" className="button" onClick={openReplay} disabled={!replay}><Play size={13} aria-hidden="true"/>{replay ? 'Use saved replay' : 'Saving replay…'}</button>)}
        {recording && <button type="button" className="button" onClick={restartLive}>Start live again</button>}
        <button type="button" className="button" onClick={onExit}><X size={14} aria-hidden="true"/> Exit demo</button>
      </div>
    </header>
    {error ? <div className="glass presenter-wait" role="alert"><p>Could not start the live demo. {error}</p><button type="button" className="button" onClick={restartLive}>Retry live run</button></div> :
      loading ? <p className="glass presenter-wait" role="status">Starting the response team…</p> : children(recording)}
  </section>;
}

export function PresenterChapters({ story, tick, onSelect }: { story: PresenterStory; tick: number; onSelect: (event: MissionEvent) => void }) {
  return <nav className="presenter-chapters" aria-label="Demo chapters">
    <ol>{story.chapters.map(chapter => {
      const current = story.reached?.id === chapter.id;
      const reached = chapter.event && chapter.event.tick <= tick;
      return <li key={chapter.id}><button type="button" disabled={!chapter.event}
        aria-current={current ? 'step' : undefined} onClick={() => chapter.event && onSelect(chapter.event)}>
        <span className="chapter-mark">{reached && !current ? <Check size={13} aria-hidden="true"/> : <i/>}</span><strong>{chapter.label}</strong>
        {chapter.event && <small>{tickLabel(chapter.event.tick)}</small>}
      </button></li>;
    })}</ol>
  </nav>;
}

export function PresenterNarration({ story, complete, run, roles, onTrace }: {
  story: PresenterStory; complete: boolean; run: Run; roles: Profile[]; onTrace: (event: MissionEvent) => void;
}) {
  const event = story.current;
  const packet = event?.packet;
  const sender = roles.find(profile => profile.id === packet?.sender);
  const receiver = roles.find(profile => profile.id === packet?.receiver);
  const evidence = packet && run.traces.find(trace => trace.tick === packet.tick && (trace.unit ?? trace.agent) === (packet.sender_unit ?? packet.sender));
  const traceEvent = story.arrival ?? (complete ? story.firstArrival ?? event : undefined);
  const stalled = complete && !story.arrival;
  const waiting = 'The Scout is surveying Johar Town for people who need help.';
  return <div className="presenter-narration" data-kind={event?.kind}>
    <div className="presenter-caption" aria-live="polite">
      <span>{stalled ? 'End of run' : story.reached?.label ?? 'District briefing'}{story.group && ` · ${story.group}`}</span>
      <h3>{stalled ? story.group ? `${story.group} remained in the district` : 'The Scout found no group' : event?.title ?? 'Find a route to safety'}</h3>
      <p>{stalled ? `${run.frames.at(-1)?.metrics.evacuated ?? 0} people reached shelter across the city.` : event?.detail ?? waiting}</p>
      {!stalled && story.related && <p className="presenter-related">{story.related.title}.</p>}
    </div>
    {sender && receiver && <div className="presenter-handoff" aria-label={`${sender.name} to ${receiver.name}`}>
      <span><RoleIcon profile={sender} size={29}/>{sender.short}</span><ArrowRight size={15} aria-hidden="true"/><span><RoleIcon profile={receiver} size={29}/>{receiver.short}</span>
    </div>}
    {traceEvent && <button type="button" className="button primary presenter-trace" onClick={() => onTrace(traceEvent)}>
      <GitFork size={16} aria-hidden="true"/>{stalled && story.firstArrival ? 'Trace first shelter arrival' : 'Show outcome trace'}
    </button>}
    {packet && <details key={packet.id} className="presenter-evidence"><summary>Decision evidence</summary>
      <p>{packet.summary}</p>
      {evidence && <dl><div><dt>Rule</dt><dd>{evidence.rule}</dd></div><div><dt>Result</dt><dd>{evidence.outcome}</dd></div></dl>}
      <Link className="director-link" href={agentLink(packet.sender, 'implementation')} target="_blank" rel="noreferrer">Open agent policy <ArrowUpRight size={13} aria-hidden="true"/></Link>
    </details>}
  </div>;
}
