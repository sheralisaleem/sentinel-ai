from ..districts import CIVILIAN_SCAN, CLOSURE_SCAN, distance
from ..world import World, cell


def scout(world: World):
    role = 'scout'
    agent = world.agents[role]
    world.receive_calls()
    open_calls = [call for call in world.calls.values() if call.status in {'queued', 'investigating'}]
    for call in open_calls:
        if (call.kind == 'closure' and not world.blocked(call.pos)
                or call.kind == 'fire' and call.pos not in world.fire):
            call.status = 'clear'
    pending = [call for call in open_calls if call.status != 'clear']
    active = world.calls.get(world.active_call)
    def urgency(call):
        return call.priority + (1 + (world.tick - call.received_tick) // 5 if call.kind == 'civilians' else 0)

    target = min(pending, key=lambda call: (-urgency(call), len(world.path(agent.pos, call.pos, airborne=True)),
                                            call.received_tick, call.id), default=None)
    if active in pending and target and urgency(active) >= urgency(target):
        target = active
    if target is None:
        world.active_call = None
        agent.target = None
        return world.trace(role, 'On standby', ['No open emergency calls'], 'Wait for dispatch when the queue is empty.',
                           'Hold position', 'Ready for the next emergency call.')
    if active in pending and active is not target:
        active.status = 'queued'
    target.status = 'investigating'
    world.active_call = target.id
    flight = world.path(agent.pos, target.pos, airborne=True)
    outcome = world.move(role, target.pos, airborne=True, steps=3)
    scan_points = flight[:4] or [agent.pos]
    reports = []
    for group in world.groups.values():
        if not group.seen and any(distance(pos, group.pos) <= CIVILIAN_SCAN for pos in scan_points):
            message = world.send(role, 'command', 'inform', f'{group.size} civilians located at {cell(group.pos)}',
                                 'civilian_sighting', group_id=group.id, location=group.pos, people=group.size, severity=group.severity)
            group.seen = True
            reports.append(message.id)
    for pos, intensity in world.fire.items():
        if all(distance(sample, pos) > CLOSURE_SCAN for sample in scan_points):
            continue
        if world.blocked(pos) and pos not in world.reported_fire:
            message = world.send(role, 'command', 'inform', f'Blocked road detected at {cell(pos)}',
                                 'road_blocked', location=pos, intensity=round(intensity, 2))
            world.reported_fire.add(pos)
            world.observed_fire.add(pos)
            reports.append(message.id)
        elif intensity >= .49 and pos not in world.observed_fire:
            message = world.send(role, 'command', 'inform', f'Active fire spotted at {cell(pos)}',
                                 'fire_sighting', location=pos, intensity=round(intensity, 2))
            world.observed_fire.add(pos)
            reports.append(message.id)
    for call in pending:
        if (call.kind == 'civilians' and world.groups[call.group_id].seen
                or call.kind == 'fire' and call.pos in world.observed_fire
                or call.kind == 'closure' and call.pos in world.reported_fire):
            call.status = 'confirmed'
    if target.status != 'investigating':
        world.active_call = None
    subject = {'fire': 'fire', 'civilians': 'civilian', 'closure': 'road closure'}[target.kind]
    world.trace(role, f'Investigating {subject}', [f'Reported {subject} at {cell(target.pos)}',
                f'{len(pending)} open calls before the scan'], 'Raise the priority of waiting civilian calls and break ties by distance.',
                f'Investigate {subject} alert', f'{outcome} Sent {len(reports)} new reports.', reports)
