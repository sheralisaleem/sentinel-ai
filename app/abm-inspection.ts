import { cellKey, eventFromPacket, sameCell, type MissionEvent } from './mission-events';
import { type Frame, type Message, type Pos, type Role, type UnitId, unitRole, type Run } from './model';

const senderActions: Record<string, string> = {
  civilian_sighting: 'Report observation', fire_sighting: 'Report observation', road_blocked: 'Report observation', extract_group: 'Dispatch assignment',
  suppress_fire: 'Request suppression', road_reopened: 'Suppress adjacent cell', refill_water: 'Request refill',
  refill_accepted: 'Agree or refuse', water_unavailable: 'Agree or refuse', water_delivered: 'Transfer refill',
  pickup_offer: 'Propose medical pickup', capacity_check: 'Query capacity', capacity_reserved: 'Reserve places',
  capacity_denied: 'Report destination', admission_confirmed: 'Confirm admission',
};

export type OutcomeStep = { event: MissionEvent; role?: Role; action?: string };

export function outcomeSteps(run: Run, outcome: MissionEvent): OutcomeStep[] {
  if (!outcome.packet) return [{ event: outcome, role: outcome.actor && unitRole(outcome.actor) }];
  const { packet } = outcome;
  const { group_id: group, location } = packet.payload;
  const end = run.messages.findIndex(message => message.id === packet.id);
  const available = end >= 0 ? run.messages.slice(0, end + 1) : [packet];
  const related = available.filter(message => {
    if (group) return message.payload.group_id === group;
    if (message.correlation_id === packet.correlation_id) return true;
    return packet.payload.topic === 'road_reopened' && ['fire_sighting', 'road_blocked', 'suppress_fire'].includes(message.payload.topic) &&
      Array.isArray(location) && Array.isArray(message.payload.location) && sameCell(location, message.payload.location);
  });
  return related.flatMap(message => {
    const event = eventFromPacket(message, run.frames[message.tick]);
    const action = message.payload.reason === 'Reserved route blocked' ? 'Rebook shelter'
      : message.payload.topic === 'fire_sighting' && message.sender === 'fire' ? 'Report local fire' : senderActions[message.payload.topic];
    const step: OutcomeStep = { event, role: message.sender, action };
    if (message.payload.topic !== 'admission_confirmed') return [step];
    const delivery = run.traces.find(trace => trace.agent === 'medical' && trace.tick === message.tick && trace.action === `Admit ${group}`);
    if (!delivery) return [step];
    return [{ role: 'medical', action: 'Deliver group', event: {
      id: `${message.id}-delivery`, tick: message.tick, kind: 'safety', label: 'Medical handoff',
      title: 'Medical delivered the group', detail: delivery.outcome, actor: delivery.unit ?? 'medical', position: event.position,
    } }, step];
  });
}

export type KnownLocation = { position: Pos; label: string; kind: 'group' | 'road' | 'shelter' | 'assignment' };

export function agentKnowledge(run: Run, frame: Frame, role: UnitId, scheduler: Role[]) {
  const base = unitRole(role);
  const turn = scheduler.indexOf(base);
  const receives = (message: Message) => (message.receiver_unit ?? message.receiver) === role || (message.receiver === base &&
    (base === 'rescue' && message.payload.topic === 'extract_group' || base === 'medical' && message.payload.topic === 'pickup_offer'));
  const relevant = run.messages.filter(message => message.tick <= frame.tick && ((message.sender_unit ?? message.sender) === role ||
    (receives(message) && (message.tick < frame.tick || scheduler.indexOf(message.sender) < turn))));
  const locations = new Map<string, KnownLocation>();
  if (base === 'scout') {
    for (const call of frame.alerts ?? []) {
      if (call.status !== 'queued' && call.status !== 'investigating') continue;
      const label = call.kind === 'civilians' ? 'Civilian call' : call.kind === 'fire' ? 'Fire call' : 'Closure call';
      locations.set(`call:${call.id}`, { position: call.pos, kind: 'assignment', label });
    }
  }
  for (const message of relevant) {
    const { topic, location, group_id, people, site_id } = message.payload;
    if (typeof group_id === 'string' && (topic === 'pickup_accepted' || topic === 'admission_confirmed')) locations.delete(`group:${group_id}`);
    if (!Array.isArray(location)) continue;
    const cell = cellKey(location);
    if (topic === 'road_reopened') { locations.delete(`road:${cell}`); locations.delete(`fire:${cell}`); continue; }
    if (topic === 'fire_sighting' || topic === 'suppress_fire' && !locations.has(`road:${cell}`)) {
      locations.set(`fire:${cell}`, { position: location, kind: 'assignment', label: 'Reported fire' });
    }
    if (topic === 'road_blocked') {
      locations.delete(`fire:${cell}`);
      locations.set(`road:${cell}`, { position: location, kind: 'road', label: 'Reported closure' });
    }
    if (typeof group_id === 'string' && ['civilian_sighting', 'extract_group', 'pickup_offer'].includes(topic)) {
      locations.set(`group:${group_id}`, { position: location, kind: 'group', label: typeof people === 'number' ? `${people} people reported` : group_id });
    }
    if (topic === 'capacity_reserved' && typeof site_id === 'string') {
      locations.set(`shelter:${site_id}`, { position: location, kind: 'shelter', label: `${site_id} reservation` });
    }
    if (topic === 'capacity_check' && message.payload.reason === 'Reserved route blocked' && typeof site_id === 'string') locations.delete(`shelter:${site_id}`);
    if (['refill_water', 'water_delivered'].includes(topic)) {
      locations.set('refill', { position: location, kind: 'assignment', label: topic === 'water_delivered' ? 'Water delivered' : 'Refill requested' });
    }
  }
  const received = relevant.filter(receives).slice(-4).reverse();
  return { role, locations: [...locations.values()], received };
}

export type AgentKnowledge = ReturnType<typeof agentKnowledge>;

export function turningPoints(run: Run) {
  const frames = run.frames;
  const arrival = frames.find(frame => frame.metrics.evacuated > 0);
  const reopening = run.messages.find(message => message.payload.topic === 'road_reopened');
  const peak = frames.reduce((best, frame) => frame.metrics.hazards > (best?.metrics.hazards ?? 0) ? frame : best, frames[0]);
  return [
    ...(reopening ? [{ tick: reopening.tick, label: 'First road reopened' }] : []),
    ...(arrival ? [{ tick: arrival.tick, label: `First shelter arrival · ${arrival.metrics.evacuated} safe` }] : []),
    ...(peak?.metrics.hazards ? [{ tick: peak.tick, label: `Peak fire · ${peak.metrics.hazards} active sites` }] : []),
  ].sort((a, b) => a.tick - b.tick);
}

export function packetLocation(packet: Message, frame?: Frame): Pos | undefined {
  if (Array.isArray(packet.payload.location)) return packet.payload.location;
  return frame?.agents[packet.sender_unit ?? packet.sender]?.pos;
}
