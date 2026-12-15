import { coordinate, type Frame, type Message, type Pos, type Role, type UnitId, unitRole, type Run } from './model';

export type EventKind = 'fire' | 'safety' | 'rescue' | 'dispatch' | 'supply';
export type MissionEvent = { id: string; tick: number; kind: EventKind; label: string; title: string; detail?: string; actor?: UnitId; position?: Pos; packet?: Message };

const checkpoints = [
  ['civilian_sighting', 'First sighting'], ['road_reopened', 'Road reopens'],
  ['pickup_offer', 'Rescue handoff'], ['admission_confirmed', 'Shelter arrival'],
] as const;

const packetKinds: Record<string, EventKind> = {
  admission_confirmed: 'safety', road_reopened: 'safety', road_blocked: 'fire', pickup_offer: 'rescue', pickup_accepted: 'rescue',
  civilian_sighting: 'rescue', fire_sighting: 'fire', suppress_fire: 'dispatch', extract_group: 'dispatch', capacity_check: 'dispatch',
  capacity_reserved: 'safety', capacity_denied: 'dispatch', water_delivered: 'supply', water_unavailable: 'supply',
  refill_water: 'supply', refill_accepted: 'supply',
};

const packetPriority = ['admission_confirmed', 'pickup_offer', 'road_reopened', 'pickup_accepted', 'civilian_sighting',
  'water_delivered', 'capacity_denied', 'capacity_reserved', 'water_unavailable', 'extract_group', 'suppress_fire',
  'road_blocked', 'fire_sighting', 'refill_water', 'refill_accepted', 'capacity_check'];
const packetRank = new Map(packetPriority.map((topic, index) => [topic, index]));

export const sameCell = (a: Pos, b: Pos) => a[0] === b[0] && a[1] === b[1];
export const cellKey = (pos: Pos) => pos.join(',');

type EventCopy = Pick<MissionEvent, 'label' | 'title' | 'detail'>;

function describePacket(packet: Message, frame?: Frame): EventCopy {
  const { topic, people, group_id, site_id, location, amount } = packet.payload;
  const cell = Array.isArray(location) ? ` at ${coordinate(location)}` : '';
  const shelter = typeof site_id === 'string' ? site_id : frame?.shelters.find(site => Array.isArray(location) && sameCell(site.pos, location))?.id;
  const group = typeof group_id === 'string' ? `group ${group_id}` : 'the group';
  const groupTitle = group[0].toUpperCase() + group.slice(1);
  const peopleCount = typeof people === 'number' ? people : frame?.groups.find(item => item.id === group_id)?.size;
  const civilians = peopleCount === undefined ? 'Civilians' : `${peopleCount} ${peopleCount === 1 ? 'person' : 'people'}`;
  const beds = typeof peopleCount === 'number' ? `${peopleCount} shelter ${peopleCount === 1 ? 'place' : 'places'}` : 'Shelter places';
  const water = typeof amount === 'number' ? `${amount} ${amount === 1 ? 'unit' : 'units'} of water` : 'water';
  switch (topic) {
    case 'admission_confirmed': return { label: 'Shelter arrival', title: `${civilians} reached ${shelter ?? 'shelter'}`,
      detail: `${groupTitle} is now counted as evacuated.` };
    case 'civilian_sighting': return { label: 'Scout sighting', title: `The Scout spotted ${civilians.toLowerCase()}${cell}`, detail: `Command now knows where to send help for ${group}.` };
    case 'pickup_offer': return { label: 'Pickup ready', title: `${groupTitle} is ready for medical pickup${cell}`, detail: 'Rescue freed the group and shared its location for pickup.' };
    case 'pickup_accepted': return { label: 'Medical pickup', title: `Medical picked up ${group}`, detail: `${civilians} boarded the Medical Unit for transport.` };
    case 'road_reopened': return { label: 'Road reopened', title: `The road${cell} is open again`, detail: 'Suppression reduced the fire enough for ground units to pass.' };
    case 'road_blocked': return { label: 'Closure reported', title: `The Scout found a blocked road${cell}`, detail: 'Command received the location so it can assign a crew to clear the route.' };
    case 'fire_sighting': return { label: 'Fire sighting', title: `${packet.sender === 'fire' ? 'Suppression' : 'The Scout'} found an active fire${cell}`, detail: 'Command can send Suppression while the road is still open.' };
    case 'suppress_fire': return { label: 'Fire crew dispatched', title: `Command sent Suppression to the fire${cell}`, detail: 'The crew will look for an open road next to the fire.' };
    case 'extract_group': return { label: 'Rescue assigned', title: `Command sent ${packet.receiver === 'medical' ? 'Medical' : 'Rescue'} to ${group}${cell}`, detail: 'The crew received the trapped group’s location and severity.' };
    case 'capacity_check': return packet.payload.reason === 'Reserved route blocked'
      ? { label: 'Shelter route blocked', title: `Medical requested a new route for ${group}`, detail: 'Shelter will release the old reservation and look for a reachable destination.' }
      : { label: 'Capacity request', title: `Medical asked for ${beds.toLowerCase()}`, detail: `Shelter will look for a reachable site for ${group}.` };
    case 'capacity_reserved': return { label: 'Shelter reserved', title: `${beds[0].toUpperCase()}${beds.slice(1)} reserved${shelter ? ` at ${shelter}` : ''}`, detail: `Medical has a destination for ${group}.` };
    case 'capacity_denied': return { label: 'Shelter unavailable', title: `No reachable shelter could take ${group}`, detail: 'Medical will wait and check again after three ticks.' };
    case 'refill_water': return { label: 'Water requested', title: `Suppression asked for ${water}`, detail: 'The fire crew is running low and shared its position with Logistics.' };
    case 'refill_accepted': return { label: 'Refill accepted', title: 'Logistics accepted the water request', detail: 'Water is available for delivery once the units meet.' };
    case 'water_delivered': return { label: 'Refill delivered', title: `Suppression received ${water}${cell}`, detail: 'Logistics transferred water from the remaining reserves.' };
    case 'water_unavailable': return { label: 'Reserves empty', title: 'Logistics has no water left to deliver', detail: 'Suppression received the refusal and must work with its remaining water.' };
    default: return { label: 'Agent message', title: packet.summary };
  }
}

export function eventFromPacket(packet: Message, frame?: Frame): MissionEvent {
  const { topic } = packet.payload;
  const arrival = topic === 'admission_confirmed';
  return {
    id: packet.id, tick: packet.tick, kind: packetKinds[topic] ?? 'dispatch', ...describePacket(packet, frame),
    actor: arrival || (packet.type === 'request' && (topic === 'extract_group' || topic === 'suppress_fire')) ? packet.receiver_unit ?? packet.receiver : packet.sender_unit ?? packet.sender,
    position: Array.isArray(packet.payload.location) ? packet.payload.location : undefined, packet,
  };
}

function environmentalEvents(frame: Frame, previous: Frame, packets: Message[], traces: Run['traces']): MissionEvent[] {
  const previousCells = new Map(previous.fire.map(cell => [cellKey(cell.pos), cell]));
  const fireCells = new Map(frame.fire.map(cell => [cellKey(cell.pos), cell]));
  const closed = frame.fire.filter(cell => cell.blocked && !previousCells.get(cellKey(cell.pos))?.blocked);
  const cleared = previous.fire.filter(cell => !fireCells.has(cellKey(cell.pos)));
  const evacuated = frame.metrics.evacuated - previous.metrics.evacuated;
  const result: MissionEvent[] = [];
  if (evacuated > 0 && !packets.some(packet => packet.payload.topic === 'admission_confirmed')) {
    const site = frame.shelters.find(shelter => shelter.occupancy > (previous.shelters.find(old => old.id === shelter.id)?.occupancy ?? 0));
    result.push({ id: `evacuated-${frame.tick}`, tick: frame.tick, kind: 'safety', label: 'Shelter arrival', title: `${evacuated} ${evacuated === 1 ? 'person' : 'people'} reached ${site?.id ?? 'shelter'}`, position: site?.pos, actor: traces.find(trace => trace.action.startsWith('Admit '))?.unit ?? 'medical' });
  }
  if (closed.length) result.push({ id: `closure-${frame.tick}`, tick: frame.tick, kind: 'fire', label: 'Road closed', position: closed[0].pos,
    title: closed.length === 1 ? `Fire blocked the road at ${coordinate(closed[0].pos)}` : `Fire blocked ${closed.length} road junctions`, detail: 'Ground units must go around the affected roads.' });
  if (cleared.length) result.push({ id: `cleared-${frame.tick}`, tick: frame.tick, kind: 'safety', label: 'Fire extinguished', actor: 'fire', position: cleared[0].pos,
    title: cleared.length === 1 ? `The fire at ${coordinate(cleared[0].pos)} is out` : `The crew put out ${cleared.length} fires` });
  return result;
}

export function indexMission(run: Run) {
  const packets = new Map<number, Message[]>();
  const firstByTopic = new Map<string, Message>();
  for (const packet of run.messages) {
    const list = packets.get(packet.tick);
    if (list) list.push(packet);
    else packets.set(packet.tick, [packet]);
    if (!firstByTopic.has(packet.payload.topic)) firstByTopic.set(packet.payload.topic, packet);
  }
  const traces = new Map<number,Run['traces']>();
  for (const trace of run.traces) {
    if (!traces.has(trace.tick)) traces.set(trace.tick, []);
    traces.get(trace.tick)!.push(trace);
  }
  const moments = new Map<number, MissionEvent[]>();
  for (const frame of run.frames.slice(1)) {
    const current = packets.get(frame.tick) ?? [];
    const notable = current.filter(packet => Object.hasOwn(packetKinds, packet.payload.topic));
    notable.sort((a, b) => (packetRank.get(a.payload.topic) ?? Infinity) - (packetRank.get(b.payload.topic) ?? Infinity));
    const updates = environmentalEvents(frame, run.frames[frame.tick - 1], current, traces.get(frame.tick) ?? []);
    const actions = notable.map(packet => eventFromPacket(packet, frame));
    const lead = notable.filter(packet => packet.payload.topic === 'admission_confirmed' || packet.payload.topic === 'pickup_offer').length;
    const events = [...actions.slice(0, lead), ...updates, ...actions.slice(lead)];
    if (events.length) moments.set(frame.tick, events);
  }
  return {
    moments,
    checkpoints: checkpoints.map(([topic, label]) => {
      const packet = firstByTopic.get(topic);
      return { label, event: packet && eventFromPacket(packet, run.frames[packet.tick]) };
    }),
  };
}

const focusOrder: Role[] = ['medical', 'rescue', 'fire', 'logistics', 'scout'];

export function directorRole(frame: Frame, previous: Frame | undefined, event?: MissionEvent): UnitId | undefined {
  if (!previous) return undefined;
  return event?.actor ?? focusOrder.flatMap(role => (Object.keys(frame.agents) as UnitId[]).filter(id => unitRole(id) === role)).find(role => {
    const current = frame.agents[role];
    const old = previous.agents[role];
    return current && old && !sameCell(current.pos, old.pos);
  }) ?? 'command';
}
