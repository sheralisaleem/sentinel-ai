'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { api, type Catalog, type LiveStart, type Run, type ScenarioId, type TickUpdate } from './model';

function useSimulationState(enabled: boolean) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [run, setRun] = useState<Run>();
  const [session, setSession] = useState<string>();
  const [scenario, setScenario] = useState<ScenarioId>('ember');
  const [seed, setSeed] = useState(47);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [stepping, setStepping] = useState(false);
  const [motion, setMotion] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [advanceError, setAdvanceError] = useState('');
  const total = catalog?.ticks ?? 0;
  const latest = (run?.frames.length ?? 1) - 1;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    Promise.all([api<Catalog>('catalog', controller.signal), api<LiveStart>('sessions', controller.signal, { scenario, seed })])
      .then(([nextCatalog, start]) => {
        if (controller.signal.aborted) return;
        setCatalog(nextCatalog);
        setSession(start.session);
        setRun({ scenario, seed, baseline: false, frames: [start.frame], messages: [], traces: [] });
        setTick(0);
        setLoading(false);
      })
      .catch(err => {
        if (!controller.signal.aborted) { setError(err.message); setLoading(false); }
      });
    return () => controller.abort();
  }, [enabled, scenario, seed, revision]);

  useEffect(() => {
    if ((!playing && !stepping) || !session || loading || tick >= total) return;
    const next = tick + 1;
    const controller = new AbortController();
    const interval = 1120 / speed;
    const timer = window.setTimeout(async () => {
      try {
        if (next > latest) {
          const update = await api<TickUpdate>(`sessions/${session}/tick`, controller.signal, { tick: next });
          if (controller.signal.aborted) return;
          setRun(current => current && current.frames.length === next ? {
            ...current, frames: [...current.frames, update.frame], messages: [...current.messages, ...update.messages], traces: [...current.traces, ...update.traces],
          } : current);
        }
        setMotion(stepping ? 410 : interval * .84);
        setTick(next);
        setStepping(false);
        if (next === total) setPlaying(false);
      } catch (err) {
        if (controller.signal.aborted) return;
        setAdvanceError(err instanceof Error ? err.message : 'Could not advance the run.');
        setPlaying(false);
        setStepping(false);
      }
    }, stepping || tick === 0 ? 0 : interval);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [playing, stepping, tick, speed, total, latest, session, loading]);

  function go(next: number) {
    setPlaying(false);
    setStepping(false);
    setMotion(0);
    setTick(Math.max(0, Math.min(latest, next)));
  }

  function step() {
    if (!run || loading || tick >= total) return;
    setPlaying(false);
    setAdvanceError('');
    setStepping(true);
  }

  function play() {
    if (!run || loading) return;
    if (tick >= total) { setTick(0); setMotion(0); }
    setStepping(false);
    setAdvanceError('');
    setPlaying(current => !current);
  }

  function configure(nextScenario: ScenarioId, nextSeed: number) {
    setPlaying(false);
    setStepping(false);
    setMotion(0);
    setLoading(true);
    setError('');
    setAdvanceError('');
    setScenario(nextScenario);
    setSeed(nextSeed);
    setRevision(current => current + 1);
  }

  function viewRecording(recorded: Run, position: number) {
    setRun(recorded);
    setPlaying(false);
    setStepping(false);
    setMotion(0);
    setTick(position);
  }

  return { catalog, run, frame: run?.frames[tick], scenario, seed, tick, total, latest, playing, stepping, motion, speed,
    go, step, play, configure, viewRecording, setSpeed, loading, error, advanceError };
}

type Simulation = ReturnType<typeof useSimulationState>;
const Context = createContext<Simulation | null>(null);

export function SimulationProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [enabled, setEnabled] = useState(path !== '/agents');
  useEffect(() => { if (path !== '/agents') setEnabled(true); }, [path]);
  const simulation = useSimulationState(enabled);
  return <Context.Provider value={simulation}>{children}</Context.Provider>;
}

export function useSimulation() {
  const simulation = useContext(Context);
  if (!simulation) throw new Error('SimulationProvider is required.');
  return simulation;
}
