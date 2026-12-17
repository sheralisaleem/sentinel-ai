'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import type { CSSProperties } from 'react';
import { tickLabel } from './model';
import { useSimulation } from './simulation';

export function Playback({ milestones = [] }: { milestones?: number[] }) {
  const confirmEnd = useRef<HTMLDialogElement>(null);
  const { ended, endRun, tick, total, latest, playing, stepping, speed, play, go, step, setSpeed, alertMuted, setAlertMuted } = useSimulation();
  const action = playing ? 'Pause run' : tick === total ? 'Replay from start' : tick ? 'Resume run' : 'Start run';
  return <div className="playback">
    <button type="button" className="button primary play-toggle" title={`${action} (Space)`} onClick={play}>{playing ? <Pause size={14} aria-hidden="true"/> : <Play size={14} aria-hidden="true"/>}{action}</button>
    <div className="tick-buttons">
      <button type="button" className="icon-button jump" aria-label="Reset to tick zero" title="Reset to tick zero" onClick={() => go(0)} disabled={!tick}><RotateCcw size={15} aria-hidden="true"/></button>
      <button type="button" className="icon-button" aria-label="Previous tick" title="Previous tick (←)" onClick={() => go(tick - 1)} disabled={!tick}><ChevronLeft size={19} aria-hidden="true"/></button>
      <button type="button" className="icon-button" aria-label="Next tick" title="Next tick (→)" onClick={step} disabled={stepping || tick >= total}><ChevronRight size={19} aria-hidden="true"/></button>
      <button type="button" className="icon-button jump" aria-label="Latest recorded tick" title="Latest recorded tick" onClick={() => go(latest)} disabled={tick >= latest}><SkipForward size={15} aria-hidden="true"/></button>
    </div>
    <div className="seek-track">
      {milestones.map((at,i) => <i key={i} style={{left: `${100*at/total}%`}}/>)}
      <input className="timeline-range" type="range" name="tick" aria-label="Simulation tick" aria-valuetext={`Tick ${tick}; ${latest} of ${total} recorded`} min="0" max={total || 1} step="1" disabled={!latest} value={tick} onChange={event => go(Number(event.target.value))} style={{ '--progress': `${total ? tick / total * 100 : 0}%`, '--recorded': `${total ? latest / total * 100 : 0}%` } as CSSProperties}/>
    </div><span className="tick-count"><strong>{tickLabel(tick)}</strong><span title={ended ? 'Recorded ticks' : 'Safety limit'}>/ {tickLabel(total)}</span></span>
    <label className="speed-label"><span className="sr-only">Playback speed</span><select name="speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option><option value="16">16×</option></select></label>
    {!ended && <button type="button" className="end-run" disabled={!tick || stepping} onClick={() => { go(tick); confirmEnd.current?.showModal(); }}>End run</button>}
    <dialog ref={confirmEnd} className="glass config-modal" aria-label="End this run">
      <h2>End at tick {tick}?</h2><p>The report will cover ticks 1–{tick}. Later ticks will be discarded. You can replay this recording.</p>
      <form method="dialog" className="modal-actions"><button className="button">Keep paused</button><button className="button primary" onClick={endRun}>End and review</button></form>
    </dialog>
    <button type="button" className="icon-button" aria-label="Fire alert sound" aria-pressed={!alertMuted} title={alertMuted ? 'Enable fire alert sound' : 'Mute fire alert sound'}
      onClick={() => setAlertMuted(!alertMuted)}>{alertMuted ? <VolumeX size={16} aria-hidden="true"/> : <Volume2 size={16} aria-hidden="true"/>}</button>
  </div>;
}
