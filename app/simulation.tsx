'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { soundFireAlert } from './fire-alert';
import { activeScenario as scenario, api, defaultStaffing, type Catalog, type LiveStart, type Pos, type Run, type Staffing, type TickUpdate } from './model';

const tickInterval = 1550;

export type MotionWindow = { startedAt: number; duration: number };

export function motionProgress({ startedAt, duration }: MotionWindow, now: number) {
  return Math.max(0, Math.min(1, (now - startedAt) / duration));
}

function useSimulationState(enabled: boolean, initialSeed: number, initialOrigin: Pos | null, initialStaffing: Staffing, autoStart: boolean, alertMuted: boolean, initialCatalog?: Catalog) {
  const suppliedCatalog = useRef(initialCatalog).current;
  const [catalog, setCatalog] = useState<Catalog | undefined>(suppliedCatalog);
  const startup = useRef<AbortController>(null);
  const alerted = useRef(false);
  const [run, setRun] = useState<Run>();
  const [session, setSession] = useState<string>();
  const [seed, setSeed] = useState(initialSeed);
  const [origin, setOrigin] = useState(initialOrigin);
  const [staffing, setStaffing] = useState(initialStaffing);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [stepping, setStepping] = useState(false);
  const [motion, setMotion] = useState<MotionWindow>();
  const [speed, setSpeed] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [advanceError, setAdvanceError] = useState('');
  const ended = !!run?.frames.at(-1)?.end;
  const total = ended ? run!.frames.length - 1 : staffing.max_ticks ?? catalog?.ticks ?? 240;
  const latest = (run?.frames.length ?? 1) - 1;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    startup.current = controller;
    Promise.all([suppliedCatalog ?? api<Catalog>('catalog', controller.signal), api<LiveStart>('sessions', controller.signal, { scenario, seed, origin, ...staffing })])
      .then(([nextCatalog, start]) => {
        if (controller.signal.aborted) return;
        setCatalog(nextCatalog);
        setSession(start.session);
        setRun({ scenario, seed, origin, ...staffing, baseline: false, frames: [start.frame], messages: [], traces: [] });
        setTick(0);
        if (autoStart) setPlaying(true);
        setLoading(false);
      })
      .catch(err => {
        if (!controller.signal.aborted) { setError(err.message); setLoading(false); }
      });
    return () => controller.abort();
  }, [enabled, seed, origin, staffing, revision, autoStart, suppliedCatalog]);

  useEffect(() => {
    if ((!playing && !stepping) || !session || loading) return;
    const next = tick + 1;
    const controller = new AbortController();
    const deadline = !stepping && motion ? motion.startedAt + motion.duration : 0;
    let timer: number | undefined;
    async function prepare() {
      try {
        // Load one tick ahead while the current segment is moving. Publish it only when the segment ends.
        const update = next > latest && next <= total
          ? await api<TickUpdate>(`sessions/${session}/tick`, controller.signal, { tick: next })
          : undefined;
        if (controller.signal.aborted) return;
        timer = window.setTimeout(() => {
          if (next > total) { setPlaying(false); return; }
          if (update) setRun(current => current && current.frames.length === next ? {
            ...current, frames: [...current.frames, update.frame], messages: [...current.messages, ...update.messages], traces: [...current.traces, ...update.traces],
          } : current);
          setMotion({ startedAt: performance.now(), duration: stepping ? 410 : tickInterval / speed });
          setTick(next);
          setStepping(false);
        }, Math.max(0, Math.ceil(deadline - performance.now())));
      } catch (err) {
        if (controller.signal.aborted) return;
        setAdvanceError(err instanceof Error ? err.message : 'Could not advance the run.');
        setPlaying(false);
        setStepping(false);
      }
    }
    void prepare();
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [playing, stepping, tick, speed, total, latest, session, loading, motion]);

  function go(next: number) {
    if (next === 0 && tick !== 0) alerted.current = false;
    setPlaying(false);
    setStepping(false);
    setMotion(undefined);
    setTick(Math.max(0, Math.min(latest, next)));
  }

  function endRun() {
    if (!run || !tick || ended || stepping) return;
    pause();
    setMotion(undefined);
    const frame = run.frames[tick];
    const groups = Object.fromEntries(frame.groups.filter(g => g.status !== 'evacuated').map(g =>
      [g.id, g.status === 'trapped' ? 'Awaiting rescue' : g.status === 'extracted' ? 'Awaiting pickup' : 'In transport']));
    setRun({ ...run, frames: [...run.frames.slice(0,tick), {...frame, end:{reason:'manual',groups}}],
      messages: run.messages.filter(m => m.tick <= tick), traces: run.traces.filter(t => t.tick <= tick) });
  }

  function pause() {
    setPlaying(false);
    setStepping(false);
  }

  function step() {
    if (!run || loading || tick >= total) return;
    if (tick === 0) signalIncident();
    setPlaying(false);
    setAdvanceError('');
    setStepping(true);
  }

  function play() {
    if (!run || loading) return;
    if (playing) { setPlaying(false); return; }
    if (tick >= total) { alerted.current = false; setTick(0); setMotion(undefined); }
    if (tick === 0 || tick >= total) signalIncident();
    setStepping(false);
    setAdvanceError('');
    setPlaying(true);
  }

  function signalIncident() {
    if (alerted.current) return;
    alerted.current = true;
    if (!alertMuted) soundFireAlert();
  }

  function configure(nextSeed: number, nextOrigin = origin, nextStaffing = staffing) {
    alerted.current = false;
    setPlaying(false);
    setStepping(false);
    setMotion(undefined);
    setLoading(true);
    setError('');
    setAdvanceError('');
    setSeed(nextSeed);
    setOrigin(nextOrigin);
    setStaffing(nextStaffing);
    setRevision(current => current + 1);
  }

  function viewRecording(recorded: Run, position: number, autoplay = false) {
    startup.current?.abort();
    setRun(recorded);
    setPlaying(autoplay);
    setStepping(false);
    setMotion(undefined);
    setTick(position);
    setLoading(false);
    setError('');
    setAdvanceError('');
  }

  return { catalog, run, frame: run?.frames[tick], scenario: scenario as typeof scenario, seed, origin, staffing, tick, total, latest, playing, stepping, motion, speed,
    ended, endRun, go, pause, step, play, configure, viewRecording, setSpeed, loading, error, advanceError };
}

type Simulation = ReturnType<typeof useSimulationState> & { alertMuted: boolean; setAlertMuted: (muted: boolean) => void };
const Context = createContext<Simulation | null>(null);

export function SimulationProvider({ children, initialSeed = 47, initialOrigin = null, initialStaffing = defaultStaffing, autoStart = false, initialCatalog }: {
  children: ReactNode; initialSeed?: number; initialOrigin?: Pos | null; initialStaffing?: Staffing; autoStart?: boolean; initialCatalog?: Catalog;
}) {
  const path = usePathname();
  const parent = useContext(Context);
  const [muted, setMuted] = useState(false);
  const alertMuted = parent?.alertMuted ?? muted;
  const setAlertMuted = parent?.setAlertMuted ?? setMuted;
  const needsSimulation = path !== '/agents' && path !== '/messages' && path !== '/tech-stack' && path !== '/concepts' && path !== '/mcp';
  const [enabled, setEnabled] = useState(needsSimulation);
  useEffect(() => { if (needsSimulation) setEnabled(true); }, [needsSimulation]);
  const simulation = useSimulationState(enabled, initialSeed, initialOrigin, initialStaffing, autoStart, alertMuted, initialCatalog);
  return <Context.Provider value={{ ...simulation, alertMuted, setAlertMuted }}>{children}</Context.Provider>;
}

export function useSimulation() {
  const simulation = useContext(Context);
  if (!simulation) throw new Error('SimulationProvider is required.');
  return simulation;
}
