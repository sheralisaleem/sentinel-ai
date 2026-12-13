import { coordinate, type Frame, type Message, type Pos, type Run } from './model';

const checkpointTopics = [
  ['civilian_sighting', 'First sighting'],
  ['road_reopened', 'Road reopens'],
  ['pickup_offer', 'Rescue handoff'],
  ['admission_confirmed', 'Shelter arrival'],
] as const;

const priority = ['admission_confirmed', 'road_reopened', 'pickup_offer', 'pickup_accepted', 'water_delivered',
  'civilian_sighting', 'road_blocked', 'capacity_reserved', 'capacity_denied', 'extract_group', 'suppress_fire'];

export const sameCell = (a: Pos, b: Pos) => a[0] === b[0] && a[1] === b[1];

export function indexMission(run: Run) {
  const packets = new Map<number, Message[]>();
  const firstByTopic = new Map<string, Message>();
  for (const packet of run.messages) {
    const list = packets.get(packet.tick);
    if (list) list.push(packet);
    else packets.set(packet.tick, [packet]);
    if (!firstByTopic.has(packet.payload.topic)) firstByTopic.set(packet.payload.topic, packet);
  }
  const rank = (packet: Message) => {
    const index = priority.indexOf(packet.payload.topic);
    return index < 0 ? priority.length : index;
  };
  for (const list of packets.values()) list.sort((a, b) => rank(a) - rank(b));
  const checkpoints = checkpointTopics.flatMap(([topic, label]) => {
    const packet = firstByTopic.get(topic);
    return packet ? [{ label, packet }] : [];
  }).sort((a, b) => a.packet.tick - b.packet.tick);

  return { packets, checkpoints };
}

export function describeChanges(frame: Frame, previous?: Frame) {
  if (!previous) return [];
  const previousCells = new Map(previous.fire.map(cell => [coordinate(cell.pos), cell]));
  const fireCells = new Map(frame.fire.map(cell => [coordinate(cell.pos), cell]));
  const opened = [...previousCells].filter(([id, cell]) => cell.blocked && !fireCells.get(id)?.blocked).map(([id]) => id);
  const closed = [...fireCells].filter(([id, cell]) => cell.blocked && !previousCells.get(id)?.blocked).map(([id]) => id);
  const ignited = [...fireCells.keys()].filter(id => !previousCells.has(id));
  const cleared = [...previousCells.keys()].filter(id => !fireCells.has(id));
  const evacuated = frame.metrics.evacuated - previous.metrics.evacuated;
  return [
    evacuated > 0 ? `${evacuated} ${evacuated === 1 ? 'person reached' : 'people reached'} shelter` : '',
    opened.length ? `Road reopened at ${opened.join(', ')}` : '',
    closed.length ? `Road closed at ${closed.join(', ')}` : '',
    ignited.length ? `Fire spread to ${ignited.join(', ')}` : '',
    cleared.length ? `Fire cleared at ${cleared.join(', ')}` : '',
  ].filter(Boolean);
}
