import { eventFromPacket } from './mission-events';
import type { Message, Run } from './model';

const chapters = [
  { id: 'sighting', label: 'Sighting', topic: 'civilian_sighting' },
  { id: 'rescue', label: 'Rescue', topic: 'pickup_offer' },
  { id: 'transport', label: 'Transport', topic: 'pickup_accepted' },
  { id: 'arrival', label: 'Shelter arrival', topic: 'admission_confirmed' },
] as const;

const narrationTopics = new Set<string>([...chapters.map(chapter => chapter.topic), 'extract_group', 'capacity_check', 'capacity_reserved', 'capacity_denied']);

export function presenterStory(run: Run, tick: number) {
  // Once a group is sighted, follow that same group for the rest of the demo.
  const sighting = run.messages.find(message => message.payload.topic === 'civilian_sighting' && typeof message.payload.group_id === 'string');
  const group = sighting?.payload.group_id;
  const messages = group ? run.messages.filter(message => message.payload.group_id === group) : [];
  const eventFor = (message: Message) => eventFromPacket(message, run.frames[message.tick]);
  const list = chapters.map(chapter => {
    const message = messages.find(item => item.payload.topic === chapter.topic);
    return { ...chapter, event: message && eventFor(message) };
  });
  const reached = list.findLast(chapter => chapter.event && chapter.event.tick <= tick);
  const packet = messages.findLast(message => message.tick <= tick && narrationTopics.has(message.payload.topic));
  const latest = packet && eventFor(packet);
  const anchor = reached?.event;
  const current = reached?.id === 'sighting' ? anchor : latest;
  const related = current?.id === anchor?.id ? latest : anchor;
  const admission = list[3].event;
  const firstArrival = run.messages.find(message => message.tick <= tick && message.payload.topic === 'admission_confirmed');
  return {
    chapters: list,
    group: reached ? group : undefined,
    reached,
    current,
    related: related?.id !== current?.id ? related : undefined,
    arrival: admission && admission.tick <= tick ? admission : undefined,
    firstArrival: firstArrival && eventFor(firstArrival),
  };
}

export type PresenterStory = ReturnType<typeof presenterStory>;
