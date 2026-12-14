from ..world import World, cell


def rescue(world: World, role: str = 'rescue'):
    agent = world.agents[role]
    claimed = world.claimed_groups(role)
    queued = [g for g in world.groups.values() if g.id in world.dispatched and g.id not in claimed and g.status == 'trapped']
    observed = [f'{len(queued)} available trapped groups', f'Current cell {cell(agent.pos)}']
    if not queued:
        agent.group_id = None
        agent.target = None
        return world.trace(role, 'On standby', observed, 'Wait until a trapped group is assigned.', 'Hold position', 'Crew available.')
    reachable = [g for g in queued if world.path(agent.pos, g.pos)]
    if agent.group_id not in {g.id for g in reachable}:
        agent.group_id = None
    if not reachable:
        agent.target = None
        return world.trace(role, 'Replanning', observed, 'Require a passable route to the assigned group.',
                           'Check for another rescue', 'No assigned group is currently reachable.')
    available = [g for g in reachable if g.id == agent.group_id or world.can_claim(role, g)]
    if not available:
        agent.target = None
        return world.trace(role, 'On standby', observed, 'Let a closer available crew take the assignment.',
                           'Hold position', 'Available to take the next assignment.')
    position = agent.pos
    prefer_nearby = world.origin is not None or world.rescue_units > 1
    preferred = max(available, key=lambda g: (g.severity, -len(world.path(position, g.pos)) if prefer_nearby else 0))
    group = next((g for g in reachable if g.id == agent.group_id), preferred)
    if world.origin is not None and preferred.id != group.id:
        saving = len(world.path(position, group.pos)) - len(world.path(position, preferred.pos))
        if saving >= (3 if preferred.severity == group.severity else 1):
            group = preferred
    agent.group_id = group.id
    observed.append(f'{group.id} severity {group.severity}, location {cell(group.pos)}')
    if agent.pos != group.pos:
        return world.trace(role, 'Locating group', observed, 'Follow the shortest passable route to the assigned group.',
                           f'Approach {group.id}', world.move(role, group.pos))
    group.status = 'extracted'
    agent.group_id = None
    assignment = next(m for m in world.inbox(role, 'extract_group', shared=True) if m.payload.group_id == group.id)
    message = world.send(role, 'medical', 'propose', f'{group.id} ready for pickup', 'pickup_offer', reply=assignment,
                         group_id=group.id, people=group.size, location=group.pos, severity=group.severity)
    world.trace(role, 'Extracting', observed, 'Propose a medical handoff after extraction.', f'Extract {group.id}',
                f'{group.size} civilians ready for assisted transport.', [message.id])
