export type Role = 'command' | 'scout' | 'medical' | 'fire' | 'logistics' | 'shelter' | 'rescue';
export type UnitId = Role | `${'medical' | 'rescue'}-${number}`;
export type Staffing = { max_ticks?: number; medical_units: number; rescue_units: number };
export const defaultStaffing: Staffing = { max_ticks: 240, medical_units: 1, rescue_units: 1 };
export const maxCrews = 3;
export type Performative = 'inform' | 'request' | 'query' | 'propose' | 'agree' | 'refuse' | 'confirm';
export const activeScenario = 'johar-town';
export type ScenarioId = typeof activeScenario;
export type Pos = [number, number];

export type Profile = {
  id: Role; code: string; name: string; short: string; model: string; color: string; summary: string;
  prompt: string; perceives: string[]; tools: string[]; memory: string[];
};
export type Relationship = { from: Role; to: Role; type: Performative; summary: string };
export type StreetKind = 'local' | 'arterial' | 'service' | 'path';
export type Road = { a: Pos; b: Pos; kind: StreetKind; path: Pos[] };
export type MapBuilding = { outline: Pos[]; kind: 'house' | 'commercial' | 'expo' | 'mall'; height?: number };
export type MapLand = { outline: Pos[]; kind: 'green' | 'field' | 'parking' | 'campus' | 'university' | 'hospital' | 'residential' | 'water' | 'tree' };
export type MapLabel = { name: string; point: Pos; kind: 'landmark' | 'road' | 'park' | 'university' | 'hospital'; angle?: number };
export type DistrictMap = {
  width: number; height: number; columns: number; points: Pos[]; roads: Road[]; streets: { path: Pos[]; kind: StreetKind }[]; labels: MapLabel[];
  buildings: MapBuilding[]; land: MapLand[]; metersPerUnit: number; license: string; source: string;
  spreadLinks: [Pos, Pos][]; scanMeters: { civilians: number; closures: number };
};
export type Scenario = { id: ScenarioId; name: string; code: string; spread: number; map: DistrictMap };
export type Catalog = {
  roles: Profile[]; protocol: Record<Performative, string>; scheduler: Role[]; dimensions: Pos; ticks: number;
  scenarios: Scenario[]; relationships: Relationship[];
  triage: Record<string, { id: string; label: string; description: string }>;
};
export type Message = {
  id: string; tick: number; sender: Role; receiver: Role; type: Performative; summary: string;
  sender_unit?: UnitId | null; receiver_unit?: UnitId | null;
  correlation_id: string; payload: { topic: string; [key: string]: string | number | Pos | null };
};
export type Trace = { agent: Role; unit?: UnitId | null; tick: number; observations: string[]; rule: string; action: string; outcome: string; evidence: string[] };
export type ActionReference = { name: string; description: string; first_line: number; source: string };
export type AgentReference = Profile & {
  mobility: string; deployment: string; baseline: boolean; schedule_order: number;
  decision_flow: { title: string; description: string }[]; actions: ActionReference[];
  implementation: { path: string; function: string; first_line: number; source: string };
};
export type AgentDirectory = {
  agents: AgentReference[]; relationships: Relationship[]; messages: Message[]; protocol: Catalog['protocol'];
};
export type AgentSection = 'overview' | 'cot' | 'relationships' | 'messages' | 'implementation';
export type Metrics = { evacuated: number; total: number; hazards: number; blocked: number; messages: number; reopened: number; water: number; stock: number };
export type DispatchCall = {
  id: string; kind: 'fire' | 'civilians' | 'closure'; pos: Pos;
  received_tick: number; status: 'queued' | 'investigating' | 'confirmed' | 'clear';
};
export type Frame = {
  end?: { reason: 'complete' | 'partial' | 'stalled' | 'limit' | 'manual'; groups: Record<string, string> };
  tick: number; agents: Partial<Record<UnitId, { pos: Pos; status: string; target: Pos | null; route?: Pos[]; group_id?: string | null }>>;
  fire: { pos: Pos; intensity: number; blocked: boolean; source?: Pos | null }[];
  groups: { id: string; pos: Pos; size: number; severity: number; status: 'trapped' | 'extracted' | 'in_transit' | 'evacuated'; seen: boolean }[];
  shelters: { id: string; pos: Pos; capacity: number; occupancy: number; reserved: number }[];
  alerts?: DispatchCall[];
  metrics: Metrics;
};
export type RunSetup = { scenario: ScenarioId; seed: number; origin?: Pos | null } & Partial<Staffing>;
export type Run = RunSetup & { baseline: boolean; frames: Frame[]; messages: Message[]; traces: Trace[] };
export type LiveStart = { session: string; frame: Frame };
export type TickUpdate = { frame: Frame; messages: Message[]; traces: Trace[] };
export type EvaluationMetric = 'evacuated' | 'exposure' | 'messages' | 'reopened';
export type Evaluation = Partial<Staffing> & {
  scenario: ScenarioId; origin?: Pos | null; trials: number; means: Record<'full' | 'baseline', Record<EvaluationMetric, number>>;
  rows: { seed: number; full: Metrics & { exposure: number; duration: number; reason: string }; baseline: Metrics & { exposure: number; duration: number; reason: string } }[];
};

export const coordinate = ([x, y]: Pos) => `${String.fromCharCode(65 + y)}${String(x + 1).padStart(2, '0')}`;
export const tickLabel = (tick: number) => String(tick).padStart(2, '0');
export function setupQuery({ scenario, seed, origin, medical_units, rescue_units, max_ticks }: RunSetup) {
  const query = new URLSearchParams({ scenario, seed: String(seed) });
  if (max_ticks) query.set('max_ticks', String(max_ticks));
  if (origin) query.set('origin', origin.join(','));
  if (medical_units && medical_units !== 1) query.set('medical_units', String(medical_units));
  if (rescue_units && rescue_units !== 1) query.set('rescue_units', String(rescue_units));
  return query.toString();
}

export const unitRole = (id: UnitId) => id.split('-')[0] as Role;
export const unitCode = (profile: Profile, id: UnitId) => profile.id === id ? profile.code : `${profile.code.split('-')[0]}-${id.split('-')[1].padStart(2, '0')}`;
export type UnitProfile = Omit<Profile, 'id'> & { id: UnitId; role: Role };

export function unitProfiles(profiles: Profile[], frame: Frame): UnitProfile[] {
  return profiles.flatMap(profile => Object.keys(frame.agents).filter(id => unitRole(id as UnitId) === profile.id).map(key => {
    const id = key as UnitId;
    const number = id.split('-')[1];
    return { ...profile, id, role: profile.id, code: unitCode(profile, id),
      name: number ? `${profile.name} ${number}` : profile.name, short: number ? `${profile.short} ${number}` : profile.short };
  }));
}

export const packetLink = (id: string, run: RunSetup) => `/messages?packet=${encodeURIComponent(id)}&${setupQuery(run)}`;
export const agentLink = (id: Role, section: AgentSection = 'overview') => `/agents?agent=${id}${section === 'overview' ? '' : `&section=${section}`}`;
export const agentActionLink = (id: Role, action: string) => `${agentLink(id)}&action=${encodeURIComponent(action)}`;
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
