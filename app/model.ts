export type Role = 'command' | 'scout' | 'medical' | 'fire' | 'logistics' | 'shelter' | 'rescue';
export type Performative = 'inform' | 'request' | 'query' | 'propose' | 'agree' | 'refuse' | 'confirm';
export type ScenarioId = 'ember' | 'crosswind' | 'harbor';
export type Pos = [number, number];

export type Profile = {
  id: Role; code: string; name: string; short: string; model: string; color: string; summary: string;
  prompt: string; perceives: string[]; tools: string[]; memory: string[];
};
export type Relationship = { from: Role; to: Role; type: Performative; summary: string };
export type Road = { a: Pos; b: Pos; kind: 'local' | 'arterial' | 'bridge' };
export type DistrictMap = { columns: number; points: Pos[]; roads: Road[]; parks: Pos[]; labels: [string, Pos][] };
export type Scenario = { id: ScenarioId; name: string; code: string; spread: number; map: DistrictMap };
export type Catalog = {
  roles: Profile[]; protocol: Record<Performative, string>; scheduler: Role[]; dimensions: Pos; ticks: number;
  scenarios: Scenario[]; relationships: Relationship[];
  triage: Record<string, { id: string; label: string; description: string }>;
};
export type Message = {
  id: string; tick: number; sender: Role; receiver: Role; type: Performative; summary: string;
  correlation_id: string; payload: { topic: string; [key: string]: string | number | Pos | null };
};
export type Trace = { agent: Role; tick: number; observations: string[]; rule: string; action: string; outcome: string; evidence: string[] };
export type AgentReference = Profile & {
  mobility: string; baseline: boolean; schedule_order: number;
  implementation: { path: string; function: string; first_line: number; source: string };
};
export type AgentDirectory = {
  agents: AgentReference[]; relationships: Relationship[]; messages: Message[]; protocol: Catalog['protocol'];
};
export type AgentSection = 'overview' | 'relationships' | 'messages' | 'implementation';
export type Metrics = { evacuated: number; total: number; hazards: number; blocked: number; messages: number; reopened: number; water: number; stock: number };
export type Frame = {
  tick: number; agents: Partial<Record<Role, { pos: Pos; status: string; target: Pos | null }>>;
  fire: { pos: Pos; intensity: number; blocked: boolean }[];
  groups: { id: string; pos: Pos; size: number; severity: number; status: 'trapped' | 'extracted' | 'in_transit' | 'evacuated'; seen: boolean }[];
  shelters: { id: string; pos: Pos; capacity: number; occupancy: number; reserved: number }[];
  metrics: Metrics;
};
export type Run = { scenario: ScenarioId; seed: number; baseline: boolean; frames: Frame[]; messages: Message[]; traces: Trace[] };
export type LiveStart = { session: string; frame: Frame };
export type TickUpdate = { frame: Frame; messages: Message[]; traces: Trace[] };
export type EvaluationMetric = 'evacuated' | 'exposure' | 'messages' | 'reopened';
export type Evaluation = {
  scenario: ScenarioId; trials: number; means: Record<'full' | 'baseline', Record<EvaluationMetric, number>>;
  rows: { seed: number; full: Metrics & { exposure: number }; baseline: Metrics & { exposure: number } }[];
};

export const coordinate = ([x, y]: Pos) => `${String.fromCharCode(65 + y)}${String(x + 1).padStart(2, '0')}`;
export const tickLabel = (tick: number) => String(tick).padStart(2, '0');
export const packetLink = (id: string, run: Pick<Run, 'scenario' | 'seed'>) => `/messages?packet=${id}&scenario=${run.scenario}&seed=${run.seed}`;
export const agentLink = (id: Role, section: AgentSection = 'overview') => `/agents?agent=${id}${section === 'overview' ? '' : `&section=${section}`}`;
export const msgColors: Record<Performative, string> = {
  inform: 'var(--role-command)', request: 'var(--warning)', query: 'var(--role-shelter)', propose: 'var(--role-rescue)',
  agree: 'var(--mint)', refuse: 'var(--danger)', confirm: 'var(--role-scout)',
};

export async function api<T>(route: string, signal?: AbortSignal, body?: object): Promise<T> {
  const options = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
  const response = await fetch(`/api/${route}`, { signal, ...options });
  if (!response.ok) {
    const description = await response.json().then(data => data.detail).catch(() => undefined);
    throw new Error(typeof description === 'string' ? description : `Simulation API returned ${response.status}.`);
  }
  return response.json() as Promise<T>;
}
