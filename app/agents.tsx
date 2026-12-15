'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Braces, Check, ChevronRight, Clipboard, ContactRound, Cpu, Eye, GitFork, Radio, Search, Terminal, X } from 'lucide-react';
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { agentLink, api, type ActionReference, type AgentDirectory, type AgentReference, type Message, type Relationship } from './model';
import { Empty, MessageBadge, RoleIcon } from './ui';

const sections = [
  { id: 'overview', label: 'Overview', icon: ContactRound },
  { id: 'relationships', label: 'Relationships', icon: GitFork },
  { id: 'messages', label: 'Example messages', icon: Radio },
  { id: 'implementation', label: 'Implementation', icon: Terminal },
] as const;

function Copy({ label, text }: { label: string; text: string }) {
  const [result, setResult] = useState<'idle' | 'copied' | 'error'>('idle');
  return <div className="reference-copy">
    <button className="button" type="button" aria-label={label} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setResult('copied'); }
      catch { setResult('error'); }
    }}>{result === 'copied' ? <Check size={14} aria-hidden="true"/> : <Clipboard size={14} aria-hidden="true"/>}{result === 'copied' ? 'Copied' : label}</button>
    <span className={result === 'error' ? 'copy-note' : 'sr-only'} role="status">{result === 'copied' ? `${label.replace('Copy ', '')} copied to clipboard.` : result === 'error' ? 'Select the text to copy it.' : ''}</span>
  </div>;
}

function Actions({ agent, initialAction }: { agent: AgentReference; initialAction?: string }) {
  const [selected, select] = useState<ActionReference | undefined>(() => agent.actions.find(action => action.name === initialAction));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (selected && !dialog.current?.open) dialog.current?.showModal();
  }, [selected]);

  return <section>
    <h4><Braces size={16} aria-hidden="true"/>Available actions</h4>
    <ul className="reference-actions">{agent.actions.map(action => <li key={action.name}>
      <button aria-haspopup="dialog" type="button" onClick={() => select(action)}>{action.name}<ChevronRight size={14} aria-hidden="true"/></button>
    </li>)}</ul>
    <dialog ref={dialog} className="glass reference-action-dialog" aria-labelledby="action-heading" aria-describedby="action-description" onClose={() => select(undefined)}>
      {selected && <>
        <header><div><p>{agent.name}</p><h3 id="action-heading">{selected.name}</h3></div>
          <button className="icon-button" type="button" aria-label="Close action" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true"/></button>
        </header>
        <p id="action-description">{selected.description}</p>
        <section className="reference-code-box" aria-label="Action source">
          <header><div><h4>Python</h4><p className="mono">{agent.implementation.path}:{selected.first_line}</p></div><Copy key={selected.name} label="Copy Python" text={selected.source}/></header>
          <pre tabIndex={0} aria-label="Python action excerpt"><code>{selected.source}</code></pre>
        </section>
      </>}
    </dialog>
  </section>;
}

// One representative fork per full-roster policy, alongside the complete flow.
const policyForks = {
  scout: ['Is there an open call?', 'Investigate the highest-priority call', 'Hold position'],
  command: ['Has Rescue been assigned to the group?', 'Keep the assignment', 'Dispatch by severity'],
  rescue: ['Is there an open route?', 'Approach the group', 'Check again next tick'],
  medical: ['Is the reserved route still open?', 'Continue to the shelter', 'Request a new reservation'],
  shelter: ['Is there enough reachable capacity?', 'Reserve the lowest-cost option', 'Decline the request'],
  logistics: ['Is water in stock?', 'Accept a refill request', 'Report empty stock'],
  fire: ['Is the tank down to one unit?', 'Request a refill', 'Continue the assignment'],
};

function Overview({ agent, peers, total, initialAction }: { agent: AgentReference; peers: AgentReference[]; total: number; initialAction?: string }) {
  const [question, yes, no] = policyForks[agent.id];
  return <div className="reference-content">
    <h3>Behavior profile</h3>
    <dl className="reference-meta">
      <div><dt>Agent type</dt><dd>{agent.model}</dd></div>
      <div><dt>Mobility</dt><dd>{agent.mobility}</dd></div>
      <div><dt>Roster</dt><dd>{agent.baseline ? 'Full and baseline' : 'Full roster'}</dd></div>
      <div><dt>Turn order</dt><dd>Agent {agent.schedule_order} of {total}</dd></div>
    </dl>
    <p className="reference-intro"><strong>Custom fire deployment.</strong> {agent.deployment}</p>
    <div className="reference-capabilities">
      <section><h4><Eye size={16} aria-hidden="true"/>Perception</h4><ul>{agent.perceives.map(detail => <li key={detail}>{detail}</li>)}</ul></section>
      <Actions agent={agent} initialAction={initialAction}/>
      <section><h4><Cpu size={16} aria-hidden="true"/>State and memory</h4><ul>{agent.memory.map(detail => <li key={detail}>{detail}</li>)}</ul></section>
    </div>
    <section className="reference-decision" aria-labelledby="decision-flow-heading">
      <h4 id="decision-flow-heading"><GitFork size={16} aria-hidden="true"/>Decision flow</h4>
      <div className="policy-fork">
        <strong>{question}</strong>
        <span><b>Yes</b>{yes}</span><span><b>No</b>{no}</span>
      </div>
      <ol>{agent.decision_flow.map(step => <li key={step.title}><strong>{step.title}</strong><p>{step.description}</p></li>)}</ol>
    </section>
    <section className="reference-peers">
      <h4>Works with</h4>
      <ul>{peers.map(peer => <li key={peer.id}><Link href={agentLink(peer.id)} scroll={false}><RoleIcon profile={peer} size={25}/>{peer.name}<ChevronRight size={13} aria-hidden="true"/></Link></li>)}</ul>
    </section>
  </div>;
}

function Relationships({ agent, directory, relationships }: { agent: AgentReference; directory: AgentDirectory; relationships: Relationship[] }) {
  return <div className="reference-content reference-relationships">
    <div className="network-graph">
      {(['to','from'] as const).map(direction => <div key={direction}>
        <strong>{direction === 'to' ? 'Incoming' : 'Outgoing'}</strong>
        {directory.agents.map(peer => {
          const links = relationships.filter(edge => edge[direction] === agent.id && edge[direction === 'to' ? 'from' : 'to'] === peer.id);
          return links.length > 0 && <Link key={peer.id} scroll={false} href={agentLink(peer.id, 'relationships')} title={links.map(l => l.summary).join(' • ')}>
            <RoleIcon profile={peer} size={25}/>{peer.name}<ArrowRight size={16}/>
          </Link>;
        })}
      </div>)}
      <strong><RoleIcon profile={agent} size={36}/>{agent.name}</strong>
    </div>
    {(['Sends to', 'Receives from'] as const).map(direction => {
      const outgoing = direction === 'Sends to';
      const exchanges = relationships.filter(relationship => outgoing ? relationship.from === agent.id : relationship.to === agent.id);
      return <section key={direction}>
        <h3>{direction}</h3>
        {exchanges.length === 0 ? <p className="muted">No {outgoing ? 'outgoing' : 'incoming'} exchanges are defined for this role.</p> : <div className="reference-table-scroll"><table>
          <thead><tr><th scope="col">Agent</th><th scope="col">Message type</th><th scope="col">Purpose</th></tr></thead>
          <tbody>{exchanges.map(exchange => {
            const peer = directory.agents.find(item => item.id === (outgoing ? exchange.to : exchange.from))!;
            return <tr key={`${peer.id}-${exchange.type}`}>
              <th scope="row"><Link href={agentLink(peer.id, 'relationships')} scroll={false}><RoleIcon profile={peer} size={27}/>{peer.name}</Link></th>
              <td><MessageBadge type={exchange.type}/></td><td>{exchange.summary}</td>
            </tr>;
          })}</tbody>
        </table></div>}
      </section>;
    })}
  </div>;
}

function MessageExamples({ agent, directory }: { agent: AgentReference; directory: AgentDirectory }) {
  const [direction, setDirection] = useState<'Sent' | 'Received'>('Sent');
  const [selectedId, setSelectedId] = useState<string>();
  const sent = directory.messages.filter(message => message.sender === agent.id);
  const received = directory.messages.filter(message => message.receiver === agent.id);
  const active = direction === 'Sent' ? sent : received;
  const selected = active.find(message => message.id === selectedId) ?? active[0];
  const reference = (id: Message['sender']) => directory.agents.find(item => item.id === id)!;
  const sender = selected && reference(selected.sender);
  const receiver = selected && reference(selected.receiver);
  const json = selected && JSON.stringify(selected, null, 2);

  return <div className="reference-content">
    <h3>Example messages</h3>
    <p className="reference-intro">Illustrative packets use the simulator’s message format.</p>
    <div className="example-layout">
      <div className="example-library">
        <div className="reference-segment" role="group" aria-label="Message direction">
          {(['Sent', 'Received'] as const).map(value => <button type="button" key={value} aria-pressed={value === direction}
            onClick={() => { setDirection(value); setSelectedId(undefined); }}>{value} <span>{value === 'Sent' ? sent.length : received.length}</span></button>)}
        </div>
        <ul className="example-list" aria-label={`${direction} message examples`}>{active.map(message => <li key={message.id}>
          <button type="button" aria-pressed={message.id === selected?.id} onClick={() => setSelectedId(message.id)}>
            <span><strong>{message.summary}</strong><small>{direction === 'Sent' ? `To ${reference(message.receiver).name}` : `From ${reference(message.sender).name}`}</small></span>
            <MessageBadge type={message.type}/>
          </button>
        </li>)}</ul>
        {!active.length && <Empty>No {direction.toLowerCase()} examples for this role.</Empty>}
      </div>
      {selected && sender && receiver && json && <section className="reference-code-box example-packet" aria-label="Example packet">
        <header><div><h4>{selected.summary}</h4><p>{directory.protocol[selected.type]}</p></div><Copy key={selected.id} label="Copy JSON" text={json}/></header>
        <div className="example-route">
          <Link href={agentLink(sender.id)} scroll={false}><RoleIcon profile={sender} size={24}/>{sender.name}</Link>
          <ArrowRight size={15} aria-hidden="true"/>
          <Link href={agentLink(receiver.id)} scroll={false}><RoleIcon profile={receiver} size={24}/>{receiver.name}</Link>
        </div>
        <pre tabIndex={0} aria-label="Example packet JSON"><code>{json}</code></pre>
      </section>}
    </div>
  </div>;
}

function Implementation({ agent }: { agent: AgentReference }) {
  const { implementation } = agent;
  return <div className="reference-content">
    <h3>Implementation</h3>
    <p className="reference-intro">This Python function runs when the scheduler reaches {agent.name}.</p>
    <div className="implementation-layout">
      <section className="reference-code-box" aria-label="Policy source">
        <header><div><h4><code>{implementation.function}()</code></h4><p className="mono">{implementation.path}:{implementation.first_line}</p></div>
          <Copy label="Copy Python" text={implementation.source}/></header>
        <pre tabIndex={0} aria-label={`${agent.name} Python policy`}><code>{implementation.source.split('\n').map((line, index) => <span className="source-line" data-line={implementation.first_line + index} key={index}>{line}{'\n'}</span>)}</code></pre>
      </section>
      <section className="reference-code-box role-prompt" aria-label="Role prompt">
        <header><h4>Role prompt</h4><Copy label="Copy prompt" text={agent.prompt}/></header>
        <p>Written reference for the role’s rules and expected output.</p>
        <pre tabIndex={0} aria-label={`${agent.name} prompt`}><code>{agent.prompt}</code></pre>
      </section>
    </div>
  </div>;
}

export const Agents = memo(function Agents() {
  const params = useSearchParams();
  const [directory, setDirectory] = useState<AgentDirectory>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api<AgentDirectory>('agent-directory', controller.signal).then(setDirectory).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load agent profiles.');
    });
    return () => controller.abort();
  }, [retry]);

  if (error) return <div className="glass error" role="alert"><p>Could not load the agent directory. {error}</p>
    <button className="button" type="button" onClick={() => { setError(''); setRetry(value => value + 1); }}>Retry</button></div>;
  if (!directory) return <div className="glass loading" role="status">Loading the agent directory…</div>;

  const active = sections.find(section => section.id === params.get('section'))?.id ?? 'overview';
  const agent = directory.agents.find(entry => entry.id === params.get('agent')) ?? directory.agents[0];
  const query = filter.trim().toLowerCase();
  const results = directory.agents.filter(entry => `${entry.name} ${entry.code} ${entry.model} ${entry.mobility}`.toLowerCase().includes(query));
  const relationships = directory.relationships.filter(item => item.from === agent.id || item.to === agent.id);
  const peerIds = new Set(relationships.map(item => item.from === agent.id ? item.to : item.from));
  const peers = directory.agents.filter(entry => peerIds.has(entry.id));

  return <div className="reference-layout">
    <aside className="reference-index glass" aria-label="Agent directory index">
      <header><h1><ContactRound size={17} aria-hidden="true"/> Agent directory</h1><span className="count-pill" aria-label={`${directory.agents.length} agents`}>{directory.agents.length}</span></header>
      <div className="reference-search"><label className="search-field"><Search size={15} aria-hidden="true"/><input type="search" name="agent-search" aria-label="Search agents" placeholder="Search by name, code, or type…" value={filter} onChange={event => setFilter(event.target.value)}/></label></div>
      <nav aria-label="Agent profiles"><ul>{results.map(entry => <li key={entry.id}>
        <Link href={agentLink(entry.id, active)} scroll={false} aria-current={entry.id === agent.id ? 'page' : undefined}>
          <RoleIcon profile={entry} size={36}/><span><strong>{entry.name}</strong><small>{entry.model}</small></span><code>{entry.code}</code>
        </Link>
      </li>)}</ul></nav>
      {results.length === 0 && <Empty>No agents match your search.</Empty>}
    </aside>

    <article className="reference-profile glass" aria-labelledby="profile-heading" style={{ '--role-color': `var(--role-${agent.id})` } as CSSProperties}>
      <header className="reference-identity"><RoleIcon profile={agent} size={49}/><div><h2 id="profile-heading">{agent.name}</h2><p>{agent.summary}</p></div><code>{agent.code}</code></header>
      <nav className="reference-tabs" aria-label="Agent profile sections">{sections.map(({ id, label, icon: Icon }) =>
        <Link href={agentLink(agent.id, id)} scroll={false} key={id} aria-current={id === active ? 'page' : undefined}><Icon size={15} aria-hidden="true"/>{label}</Link>)}</nav>
      {active === 'overview' && <Overview key={`${agent.id}:${params.get('action') ?? ''}`} agent={agent} peers={peers} total={directory.agents.length} initialAction={params.get('action') ?? undefined}/>}
      {active === 'relationships' && <Relationships agent={agent} directory={directory} relationships={relationships}/>}
      {active === 'messages' && <MessageExamples key={agent.id} agent={agent} directory={directory}/>}
      {active === 'implementation' && <Implementation key={agent.id} agent={agent}/>}
    </article>
  </div>;
});
