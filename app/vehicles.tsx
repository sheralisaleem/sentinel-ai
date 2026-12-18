import type { Message, Pos, Role, UnitId } from './model';

const colors = {inform:'#68b9ff', request:'#ffc458', propose:'#ffb464', query:'#ffda79', agree:'#55efad', refuse:'#ff696b', confirm:'#ce98ff'};

export function RadioLinks({messages, points, scale, progress}: {
  messages:Message[]; points:Map<UnitId,Pos>; scale:number; progress:number;
}) {
  return <g className="radio-links" pointerEvents="none">
    {messages.map((m,i)=>{
      const start=points.get(m.sender_unit ?? m.sender), end=points.get(m.receiver_unit ?? m.receiver);
      if (!start || !end) return null;
      const [x,y]=start, dx=end[0]-x, dy=end[1]-y;
      const bend=.14+.035*(i%3);
      const raw=Math.min(1,progress*1.22);
      const t=1-(1-raw)*(1-raw);
      const tail=Math.max(0,t-.08);
      const px=x+dx*t-2*dy*bend*t*(1-t), py=y+dy*t+2*dx*bend*t*(1-t);
      const tx=x+dx*tail-2*dy*bend*tail*(1-tail), ty=y+dy*tail+2*dx*bend*tail*(1-tail);
      return <g key={m.id} color={colors[m.type]}>
        <title>{m.type} · {m.summary}</title>
        <path d={`M${x} ${y}q${dx/2-dy*bend} ${dy/2+dx*bend} ${dx} ${dy}`} stroke="currentColor" strokeWidth={1.65*scale} strokeDasharray={`${4*scale} ${3*scale}`} opacity=".78" fill="none"/>
        <circle cx={tx} cy={ty} r={2.2*scale} fill="currentColor" opacity=".48"/>
        <circle cx={px} cy={py} r={3.9*scale} fill="currentColor" stroke="#fff" strokeWidth={scale}/>
      </g>;
    })}
  </g>;
}

export function Vehicle({role, heading, busy, level}: {role:Role; heading:number; busy:boolean; level?:number}) {
  if(role==='scout') return <g className="drone">
    {/* Offset ground shadow communicates airborne altitude */}
    <ellipse cx="9" cy="14" rx="11" ry="6.5" className="drone-shadow"/>
    {busy && <circle r="19" className="drone-scan-ring"/>}
    <g transform={`rotate(${heading})`}>
      {busy && <path d="M4 -5L26 -14A24 24 0 0 1 26 14L4 5Z" fill="#5be8be" opacity=".16"/>}
      <path d="M-9 -9L9 9M-9 9L9 -9" stroke="#b1ffe9" strokeWidth="2.8" strokeLinecap="round"/>
      {[-1,1].flatMap(i=>[-1,1].map(j=><g key={i+':'+j} transform={`translate(${i*8.2} ${j*8.2})`}>
        <circle r="5.1" stroke="currentColor" strokeWidth="1.15" fill="#102536" fillOpacity=".92"/>
        <path className="rotor" stroke="#dcfff5" strokeWidth="1.5" d="M-3.8 0H3.8M0 -3.8V3.8"/>
      </g>))}
      <rect x="-5.5" y="-3.8" width="11" height="7.6" rx="3" fill="#f4fcff" stroke="#10755b" strokeWidth=".9"/>
      <circle cx="3" cy="0" r="2.1" fill="#34d399"/>
    </g>
  </g>;
  const medical=role==='medical', fire=role==='fire', supply=role==='logistics';
  const paint=medical?'#f2f9ff':fire?'#ef4444':supply?'#f59e0b':'#ec4899';
  const fillRatio=level===undefined?undefined:Math.max(0,Math.min(1,level));
  return <g transform={`rotate(${heading})`} className="street-vehicle">
    {busy && !supply && <circle cx="3" cy="0" r="16" className="siren-halo"/>}
    {busy && <path d="M14 -4.5L36 -11.5V11.5L14 4.5Z" fill="#fff1b8" opacity=".24"/>}
    <ellipse cx="0" cy="2" rx="15.5" ry="8.5" fill="#040b16" opacity=".38"/>
    <path d="M-11 -7.8h5.5v15.6H-11zM5.5 -7.8H11v15.6H5.5z" fill="#08111f"/>
    <rect x="-14" y="-6.5" width="28" height="13" rx="2.8" fill={paint} stroke="#ffffff" strokeWidth=".9"/>
    <path d="M6 -5h4.2l1.1 10H6Z" fill="#0f2338"/>
    <path d="M14 -4.6v2.6m0 4v2.6" stroke="#fff9c4" strokeWidth="2.1" strokeLinecap="round"/>
    {medical ? <path d="M-5 -4v8m-4 -4h8" stroke="#dc2626" strokeWidth="2.8" strokeLinecap="round"/> :
      fire ? <>
        <path d="M-11.5 -2.8H2M-11.5 2.8H2M-9.5 -2.8v5.6m4 -5.6v5.6m4 -5.6v5.6" stroke="#fff" strokeWidth="1.2"/>
        {fillRatio!==undefined && <g transform="translate(-12.5 5.2)">
          <rect width="14" height="2.2" rx="1" fill="#1e293b"/>
          <rect width={14*fillRatio} height="2.2" rx="1" fill="#38bdf8"/>
        </g>}
      </> :
      supply ? <>
        <rect x="-12" y="-4.8" width="14.5" height="9.6" rx="3.5" fill="#fef3c7" stroke="#92400e" strokeWidth=".9"/>
        {fillRatio!==undefined && <rect x="-10.5" y="-3.2" width={11.5*fillRatio} height="6.4" rx="2.2" fill="#38bdf8" opacity=".88"/>}
      </> :
      <path d="M-11 -4l5 4-5 4m6 -8 5 4-5 4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>}
    {!supply && <g className={busy?'beacon':''}><rect x="2" y="-5" width="3" height="5" rx=".7" fill="#2563eb"/><rect x="2" width="3" height="5" rx=".7" fill="#ef4444"/></g>}
    {supply && busy && <rect x="2" y="-3.5" width="2.8" height="7" rx="1" fill="#fbbf24" className="beacon"/>}
  </g>;
}
