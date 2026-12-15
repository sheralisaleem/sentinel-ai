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
      const t=Math.min(1,progress*1.25);
      return <g key={m.id} color={colors[m.type]}>
        <title>{m.type} · {m.summary}</title>
        <path d={`M${x} ${y}q${dx/2-dy*bend} ${dy/2+dx*bend} ${dx} ${dy}`} stroke="currentColor" strokeWidth={1.65*scale} strokeDasharray={`${4*scale} ${3*scale}`} opacity=".78" fill="none"/>
        <circle cx={x+dx*t-2*dy*bend*t*(1-t)} cy={y+dy*t+2*dx*bend*t*(1-t)} r={3.8*scale} fill="currentColor" stroke="#fff" strokeWidth={scale}/>
      </g>;
    })}
  </g>;
}

export function Vehicle({role, heading, busy}: {role:Role; heading:number; busy:boolean}) {
  if(role==='scout') return <g className="drone">
    <path d="M-9 -9L9 9M-9 9L9 -9" stroke="#b1ffe9" strokeWidth="3"/>
    {[-1,1].flatMap(i=>[-1,1].map(j=><g key={i+':'+j} transform={`translate(${i*8} ${j*8})`}>
      <circle r="5.2" stroke="currentColor" fill="#122b3b"/><path className="rotor" stroke="#dcfff5" strokeWidth="1.6" d="M-4 0H4M0 -4V4"/>
    </g>))}
    <rect x="-4" y="-6" width="8" height="12" rx="3" fill="#f4fcff"/><circle r="2.5" fill="#10755b"/>
  </g>;
  const medical=role==='medical', fire=role==='fire', supply=role==='logistics';
  const paint=medical?'#eff9ff':fire?'#ef4934':supply?'#ffb94d':'#ee71a4';
  return <g transform={`rotate(${heading})`} className="street-vehicle">
    <path d="M-12 -8h6v16h-6zM6 -8h6v16H6z" fill="#060e19"/>
    <rect x="-14" y="-6.5" width="28" height="13" rx="2.5" fill={paint} stroke="#fff" strokeWidth=".85"/>
    <path d="M6 -5h4l1 10H6Z" fill="#11263c"/>
    <path d="M14 -5v3m0 4v3" stroke="#fffacf" strokeWidth="2"/>
    {busy && <path d="M15 -5L31 -10V10L15 5Z" fill="#ffe6a2" opacity=".22"/>}
    {medical ? <path d="M-5 -4v8m-4 -4h8" stroke="#d32631" strokeWidth="2.8"/> :
      fire ? <path d="M-12 -3H2M-12 3H2M-10 -3v6m4 -6v6m4 -6v6" stroke="#fff" strokeWidth="1.25"/> :
      supply ? <rect x="-12" y="-5" width="14" height="10" rx="4" fill="#ffeec1" stroke="#985a18"/> :
      <path d="M-11 -4l5 4-5 4m6 -8 5 4-5 4" stroke="white" strokeWidth="2" fill="none"/>}
    {!supply && <g className={busy?'beacon':''}><rect x="2" y="-5" width="3" height="5" fill="#147bff"/><rect x="2" width="3" height="5" fill="#ff2e52"/></g>}
  </g>;
}
