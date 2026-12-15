from ..world import World, cell


def command(world: World):
    discoveries = [m for m in world.inbox('command', 'civilian_sighting') if m.payload.group_id not in world.dispatched]
    hazards = [m for m in world.messages if m.receiver == 'command'
               and m.payload.topic in {'road_blocked', 'fire_sighting'} and m.payload.location not in world.assigned_fire]
    dispatched = []
    role = 'medical' if world.baseline else 'rescue'
    for report in sorted(discoveries, key=lambda m: -(m.payload.severity or 0)):
        group = world.groups[report.payload.group_id]
        world.dispatched.add(group.id)
        dispatched.append(world.send('command', role, 'request', f'Extract {group.id} at {cell(group.pos)}',
                                     'extract_group', reply=report, group_id=group.id, location=group.pos, severity=group.severity).id)
    if not world.baseline:
        # Review last tick's routes before the units choose their next move.
        world.priority_roads = {pos for unit, state in world.frames[-1]['agents'].items()
                                if unit.startswith(('rescue', 'medical')) for pos in state['route']}
        stranded = [g.id for g in world.groups.values() if g.id in world.dispatched and g.status != 'evacuated'
                    and world.explain(g).startswith('No open route')]
        for unit, agent in world.agents.items():
            if unit.startswith(('rescue', 'medical')) and agent.group_id:
                group = world.groups[agent.group_id]
                if group.status != 'in_transit' and not world.path(agent.pos, group.pos):
                    agent.group_id = None
        for report in hazards:
            pos = report.payload.location
            if pos is not None and pos not in world.assigned_fire:
                world.assigned_fire.add(pos)
                world.fire_reports.append(pos)
                dispatched.append(world.send('command', 'fire', 'request', f'Clear fire at {cell(pos)}',
                                             'suppress_fire', reply=report, location=pos).id)
    world.trace('command', 'Coordinating', [f'{len(discoveries)} new civilian reports', f'{len(hazards)} outstanding hazard reports',
                                        *([] if world.baseline else [f'Route unavailable for {key}' for key in stranded])],
                'Prioritize severity, assign specialist roles, and keep the command post stationary.',
                'Send dispatches' if dispatched else 'Monitor inbox', f'{len(dispatched)} assignments issued.', dispatched)
