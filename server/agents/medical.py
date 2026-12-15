from ..catalog import TRIAGE
from ..world import World


def medical(world: World, role: str = 'medical'):
    agent = world.agents[role]
    active = world.groups.get(agent.group_id)
    if active and active.status != 'in_transit' and not world.path(agent.pos, active.pos):
        agent.group_id = None
    if agent.group_id is None:
        claimed = world.claimed_groups(role)
        eligible = [g for g in world.groups.values() if g.id not in claimed and (g.status == 'extracted' or
                    (world.baseline and g.status == 'trapped' and g.id in world.dispatched)) and world.path(agent.pos, g.pos)
                    and world.can_claim(role, g)]
        if eligible:
            agent.group_id = max(eligible, key=lambda g: (g.severity, -len(world.path(agent.pos, g.pos)) if world.medical_units > 1 else 0)).id
    if agent.group_id is None:
        # Stage without claiming a group. A real pickup offer always takes priority.
        incoming = [world.groups[key] for key in (world.agents[u].group_id for u in world.units.get('rescue', ()))
                    if key and key not in world.staging and world.path(agent.pos, world.groups[key].pos)]
        if incoming:
            target = min(incoming, key=lambda g: (world.pickup_distance(role, g.pos), -g.severity))
            world.staging.add(target.id)
            return world.trace(role, 'Staging for pickup', [f'Rescue assigned to {target.id}'],
                               'Approach an active assignment while waiting for a confirmed handoff.',
                               f'Stage near {target.id}', world.move(role, target.pos))
        agent.target = None
        return world.trace(role, 'On standby', ['No pickup available'], 'Wait for an extraction handoff.', 'Hold position', 'Unit available.')
    group = world.groups[agent.group_id]
    card = TRIAGE[group.severity]
    observed = [f'{group.id}: {group.size} civilians', f'{card["label"]} · {card["description"]}']
    evidence = [card['id']]
    if group.status != 'in_transit':
        if agent.pos != group.pos:
            return world.trace(role, 'En route', observed, 'Reach the selected pickup via a passable route.',
                               f'Approach {group.id}', world.move(role, group.pos), evidence)
        group.status = 'in_transit'
        if not world.baseline:
            offer = next(m for m in world.inbox(role, 'pickup_offer', shared=True) if m.payload.group_id == group.id)
            evidence.append(world.send(role, offer.sender_unit or offer.sender, 'agree', f'Picked up {group.id}', 'pickup_accepted', reply=offer, group_id=group.id).id)
            evidence.append(world.send(role, 'shelter', 'query', f'Check {group.size} shelter places', 'capacity_check',
                                       group_id=group.id, people=group.size, location=agent.pos, severity=group.severity).id)
        return world.trace(role, 'Transporting', observed, 'Retrieve the severity card and secure places for the group.',
                           f'Collect {group.id}', 'Group aboard; waiting for a destination.' if not world.baseline else 'Group aboard.', evidence)
    latest_query = None
    if world.baseline:
        candidates = [id for id, site in world.sites.items() if site.available >= group.size and world.path(agent.pos, site.pos)]
        destination = min(candidates, key=lambda id: len(world.path(agent.pos, world.sites[id].pos)), default=None)
    else:
        latest_query = next((m for m in reversed(world.inbox('shelter', 'capacity_check')) if m.payload.group_id == group.id), None)
        reply = next((m for m in reversed(world.inbox(role, 'capacity_reserved'))
                      if latest_query and m.correlation_id == latest_query.id), None)
        destination = reply.payload.site_id if reply else None
        if reply:
            evidence.append(reply.id)
    if destination is None:
        denial = next((m for m in reversed(world.inbox(role, 'capacity_denied')) if m.payload.group_id == group.id), None)
        if denial and latest_query and denial.correlation_id == latest_query.correlation_id and world.tick - denial.tick >= 3:
            retry = world.send(role, 'shelter', 'query', f'Recheck {group.size} shelter places', 'capacity_check',
                               group_id=group.id, people=group.size, location=agent.pos, severity=group.severity)
            evidence.extend([denial.id, retry.id])
            return world.trace(role, 'Awaiting capacity', observed, 'Retry a declined query after three ticks.',
                               'Recheck capacity', 'Requested an updated shelter destination.', evidence)
        return world.trace(role, 'Awaiting capacity', observed, 'Require a shelter with enough places.', 'Hold transport', 'Awaiting a matching destination.', evidence)
    site = world.sites[destination]
    if not world.path(agent.pos, site.pos):
        agent.target = None
        rebook = world.send(role, 'shelter', 'query', 'Request a new shelter route', 'capacity_check',
                            group_id=group.id, people=group.size, severity=group.severity, location=agent.pos,
                            site_id=destination, reason='Reserved route blocked')
        return world.trace(role, 'Replanning', observed, 'Request another reachable shelter if the reserved route closes.',
                           'Rebook shelter', 'Requested a new destination for the group aboard.', [*evidence, rebook.id])
    if agent.pos != site.pos:
        return world.trace(role, 'Transporting', [*observed, f'Destination: {destination}'], 'Follow a route to the assigned shelter.',
                           f'Transport {group.id}', world.move(role, site.pos), evidence)
    site.reserved.pop(group.id, None)
    site.occupancy += group.size
    group.status = 'evacuated'
    group.pos = site.pos
    agent.group_id = None
    world.trace(role, 'Handoff complete', observed, 'Admit only when the group reaches its shelter.',
                f'Admit {group.id}', f'{group.size} civilians evacuated to {destination}.', evidence)
