import { useEffect, useRef } from 'react';
import { Download, X, ChartNoAxesCombined } from 'lucide-react';
import { type Frame, type Run, type UnitProfile } from './model';
import { useSimulation } from './simulation';
import { RunTrends } from './run-trends';
import { sameCell } from './mission-events';

export const endings = {complete:'Mission complete', partial:'Partial evacuation', stalled:'Mission stalled', limit:'Safety limit reached', manual:'Ended by operator'};

export function Resources({frame}: {frame: Frame}) {
  const {metrics, shelters, agents} = frame;
  const medical = Object.entries(agents).filter(([key]) => key.startsWith('medical'));
  const capacity = shelters.reduce((n,s) => n+s.capacity,0);
  const open = capacity - shelters.reduce((n,s) => n+s.occupancy+s.reserved,0);
  const rescued = frame.groups.reduce((n,g) => n+(g.status === 'trapped' ? 0 : g.size),0);
  const carrying = medical.filter(([,a]) => a?.group_id && frame.groups.some(g => g.id === a.group_id && g.status === 'in_transit')).length;
  const items: Array<{ name: string; value: number; max: number; sub?: string; warn?: boolean }> = [
    { name: 'Extracted', value: rescued, max: metrics.total },
    { name: 'Water', value: metrics.water, max: 3, sub: `${metrics.stock} res`, warn: metrics.water === 0 },
    { name: 'Open beds', value: open, max: capacity, warn: open <= 4 },
    { name: 'In transit', value: carrying, max: Math.max(1, medical.length), sub: metrics.reopened > 0 ? `${metrics.reopened} cleared` : undefined },
  ];
  return <div className="resource-row">{items.map(({ name, value, max, sub, warn }) => (
    <label key={name} data-warn={warn ? 'true' : undefined}>
      <span className="resource-label">{name}{sub && <small>{sub}</small>}</span>
      <strong>{value}/{max}</strong>
      <progress max={max} value={value}/>
    </label>
  ))}</div>;
}

export function Report({run, roles, show, seek}: {run:Run; roles:UnitProfile[]; show:boolean; seek:(tick:number)=>void}) {
  const {pause} = useSimulation();
  const dialog = useRef<HTMLDialogElement>(null);
  const final = run.frames.at(-1)!;
  const end = final.end!;
  const {tick,metrics:m} = final;
  const pct = Math.round(100*m.evacuated/m.total);
  useEffect(() => {if(show) dialog.current?.showModal();},[show]);
  const groups = final.groups.map((group,i) => {
    const first = (test:(g:typeof group)=>boolean) => run.frames.find(f => test(f.groups[i]))?.tick;
    const seen = first(g => g.seen), ready = run.messages.find(p=>p.payload.topic==='pickup_offer' && p.payload.group_id===group.id)?.tick ?? first(g => g.status === 'extracted');
    const pickup = first(g => g.status === 'in_transit'), arrival = first(g => g.status === 'evacuated');
    return {id: group.id, people:group.size, seen, ready, pickup, arrival,
      wait:ready == null ? undefined : (pickup ?? tick)-ready, reason:end.groups[group.id]};
  });
  const arrivals = groups.flatMap(g => g.arrival == null ? [] : [g.arrival]);
  const units = roles.map(({id,short}) => {
    const traces = run.traces.filter(t => (t.unit ?? t.agent) === id);
    const moves = run.frames.slice(1).filter((f,i) => !sameCell(f.agents[id]!.pos,run.frames[i].agents[id]!.pos)).length;
    const sent = run.messages.filter(p => (p.sender_unit ?? p.sender) === id).length;
    const idle = traces.filter(t => /^(Hold position|Monitor inbox|Track reservations|Hold transport)$/.test(t.action)).length;
    return {id,short,moves,sent,idle,active:Math.round(100*(traces.length-idle)/Math.max(1,traces.length))};
  });
  const used = run.frames[0].metrics.water + run.frames[0].metrics.stock - m.water - m.stock;
  const types = run.messages.reduce<Record<string,number>>((counts,msg) => {
    counts[msg.type]=(counts[msg.type] ?? 0)+1;
    return counts;
  },{});
  function jump(at:number) {dialog.current?.close();seek(at);}
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({groups, units, types, waterUsed:used, recording:run},null,2)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download=`sentinel-${run.seed}-tick-${tick}.json`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <>
    <button className="button" onClick={()=>{pause();dialog.current?.showModal();}}><ChartNoAxesCombined size={15}/>Results</button>
    <dialog ref={dialog} className="mission-report" aria-labelledby="report-heading">
      <header><div><small>Johar Town · Seed {run.seed} · {tick} ticks</small><h2 id="report-heading">{endings[end.reason]}</h2></div>
        <button className="button" onClick={download}><Download size={15}/>Download JSON</button>
        <button aria-label="Close results" className="icon-button" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
      <div className="report-content">
        <div className="report-score"><strong>{pct}%</strong><div>{m.evacuated} of {m.total} people reached shelter
          <progress value={m.evacuated} max={m.total} aria-label="Evacuated"/></div>
          {arrivals.length>0 && <><button onClick={()=>jump(Math.min(...arrivals))}>First arrival <b>Tick {Math.min(...arrivals)}</b></button>
          <button onClick={()=>jump(Math.max(...arrivals))}>Last arrival <b>Tick {Math.max(...arrivals)}</b></button></>}
        </div>
        {['stalled','partial'].includes(end.reason) && <p>Evacuation made no progress for 24 ticks. {end.reason==='partial' && 'No remaining group had a viable route or enough shelter space, and no further road clearance was available.'}</p>}
        <RunTrends frames={run.frames} tick={tick} total={tick} onSeek={jump}/>
        <h3>Group timelines</h3><p>Select a tick to inspect it. Pickup wait starts at extraction and ends at collection or the end of the run.</p>
        <table><thead><tr>{['Group','People','Seen','Ready','Pickup','Arrival','Pickup wait','Outcome'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{groups.map(g=><tr key={g.id}><th>{g.id}</th><td>{g.people}</td>{[g.seen,g.ready,g.pickup,g.arrival].map((t,i)=><td key={i}>{t==null?'—':<button onClick={()=>jump(t)}>{t}</button>}</td>)}
            <td>{g.wait==null?'—':g.wait===1?'1 tick':g.wait+' ticks'}</td><td>{g.reason ?? 'Sheltered'}</td></tr>)}</tbody></table>
        <h3>Response team</h3><p>Active time excludes holding position, monitoring the inbox, tracking reservations and waiting for a destination.</p>
        <table><thead><tr><th>Unit</th><th>Ticks moving</th><th>Idle ticks</th><th>Sent</th><th>Active time</th></tr></thead>
          <tbody>{units.map(u=><tr key={u.id}><th>{u.short}</th><td>{u.moves}</td><td>{u.idle}</td><td>{u.sent}</td><td><meter value={u.active} max={100} aria-label={u.short}/> {u.active}%</td></tr>)}</tbody></table>
        <h3>Resources and communications</h3><p>{used} water units used · {m.stock} in reserve · {m.reopened} roads reopened · {m.messages} messages</p>
        <p>{Object.entries(types).map(([type,n])=>n+' '+type).join(' · ')}</p>
      </div>
    </dialog>
  </>;
}
