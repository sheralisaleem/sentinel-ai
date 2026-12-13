from .catalog import TRIAGE
from .world import World, cell, distance

PATROL = ((7, 2), (9, 5), (4, 5), (2, 2), (5, 1))


def scout(world: World):
    agent = world.agents['scout']
    target = PATROL[world.patrol % len(PATROL)]
    outcome = world.move('scout', target, airborne=True)
    if agent.pos == target:
        world.patrol += 1
    reports = []
    for group in world.groups.values():
        if not group.seen and distance(agent.pos, group.pos) <= 3:
            message = world.send('scout', 'command', 'inform', f'{group.size} civilians located at {cell(group.pos)}',
                                 'civilian_sighting', group_id=group.id, location=group.pos, people=group.size, severity=group.severity)
            group.seen = True
            reports.append(message.id)
    for pos in world.fire:
        if world.blocked(pos) and pos not in world.reported_fire and distance(agent.pos, pos) <= 2:
            message = world.send('scout', 'command', 'inform', f'Blocked road detected at {cell(pos)}',
                                 'road_blocked', location=pos, intensity=round(world.fire[pos], 2))
            world.reported_fire.add(pos)
            reports.append(message.id)
    world.trace('scout', 'Surveying', [f'Patrol waypoint {cell(target)}', 'Observation range: three cells for civilians, two for closures'],
                'Report each newly observed group or blocked cell once.', 'Survey from the air',
                f'{outcome} Sent {len(reports)} new reports.', reports)


def command(world: World):
    discoveries = [m for m in world.inbox('command', 'civilian_sighting') if m.payload.group_id not in world.dispatched]
    closures = [m for m in world.inbox('command', 'road_blocked') if m.payload.location not in world.assigned_fire]
    dispatched = []
    role = 'medical' if world.baseline else 'rescue'
    for report in sorted(discoveries, key=lambda m: -(m.payload.severity or 0)):
        group = world.groups[report.payload.group_id]
        world.dispatched.add(group.id)
        dispatched.append(world.send('command', role, 'request', f'Extract {group.id} at {cell(group.pos)}',
                                     'extract_group', reply=report, group_id=group.id, location=group.pos, severity=group.severity).id)
    if not world.baseline:
        for report in closures:
            pos = report.payload.location
            if pos is not None:
                world.assigned_fire.add(pos)
                world.fire_reports.append(pos)
                dispatched.append(world.send('command', 'fire', 'request', f'Clear fire at {cell(pos)}',
                                             'suppress_fire', reply=report, location=pos).id)
    world.trace('command', 'Coordinating', [f'{len(discoveries)} new civilian reports', f'{len(closures)} outstanding closure reports'],
                'Prioritize severity, assign specialist roles, and keep the command post stationary.',
                'Send dispatches' if dispatched else 'Monitor inbox', f'{len(dispatched)} assignments issued.', dispatched)


def fire(world: World):
    agent = world.agents['fire']
    hazards = [pos for pos in world.fire_reports if world.fire.get(pos, 0) > 0.3]
    evidence = []
    water_before = world.water
    if world.refill is None and world.water <= 1:
        world.refill = world.send('fire', 'logistics', 'request', 'Water refill requested', 'refill_water',
                                  location=agent.pos, amount=3 - world.water)
        evidence.append(world.refill.id)
    observed = [f'{water_before} water units', f'{len(hazards)} assigned active hazards']
    if world.water == 0 or not hazards:
        agent.target = None
        waiting = world.water == 0
        return world.trace('fire', 'Awaiting refill' if waiting else 'On standby', observed,
                           'Wait without water or an assigned hazard.', 'Hold position',
                           'Refill pending.' if waiting else 'No active assignment.', evidence)
    pos, approach = min(((pos, neighbor) for pos in hazards for neighbor in world.neighbors(pos)
                         if not world.blocked(neighbor) and world.path(agent.pos, neighbor)),
                        key=lambda pair: len(world.path(agent.pos, pair[1])), default=(None, None))
    if pos is None or approach is None:
        return world.trace('fire', 'Replanning', observed, 'Require a reachable adjacent cell.', 'Hold position',
                           'All assigned approaches are disconnected.', evidence)
    if agent.pos != approach:
        return world.trace('fire', 'En route', observed, 'Take the shortest passable route to an assigned hazard.',
                           'Approach fire', world.move('fire', approach), evidence)
    previous = world.fire[pos]
    agent.target = pos
    world.water -= 1
    level = previous - 0.47
    if level <= 0.25:
        world.fire.pop(pos)
    else:
        world.fire[pos] = level
    if previous >= 0.68 and not world.blocked(pos):
        world.formerly_blocked.add(pos)
        evidence.append(world.send('fire', 'command', 'inform', f'Road reopened at {cell(pos)}', 'road_reopened',
                                   location=pos, intensity=round(max(0, level), 2)).id)
    world.trace('fire', 'Suppressing', observed, 'Spend one unit of water from an adjacent cell.',
                f'Suppress {cell(pos)}', f'Intensity reduced from {previous:.2f} to {world.fire.get(pos, 0):.2f}.', evidence)


def logistics(world: World):
    role = 'logistics'
    agent = world.agents[role]
    observed = [f'{world.stock} units in reserve', f'{int(world.refill is not None)} active refill requests']
    if world.refill is None:
        agent.target = None
        return world.trace(role, 'On standby', observed, 'Wait for a refill request.', 'Hold position', 'Truck available.')
    evidence = []
    request = world.refill
    if world.logistics_job != request:
        world.logistics_job = request
        if not world.stock:
            message = world.send(role, 'fire', 'refuse', 'Refill unavailable', 'water_unavailable', reply=request, reason='Supply stock exhausted')
            return world.trace(role, 'Out of stock', observed, 'Decline when stock is exhausted.', 'Refuse refill', 'No reserve water.', [message.id])
        evidence.append(world.send(role, 'fire', 'agree', 'Refill accepted', 'refill_accepted', reply=request).id)
    if not world.stock:
        return world.trace(role, 'Out of stock', observed, 'A declined request has no delivery to perform.',
                           'Hold position', 'No reserve water.')
    recipient = world.agents['fire'].pos
    approaches = world.neighbors(recipient)
    if agent.pos != recipient and agent.pos not in approaches:
        target = min((pos for pos in [recipient, *approaches] if world.path(agent.pos, pos)),
                     key=lambda pos: len(world.path(agent.pos, pos)), default=recipient)
        return world.trace(role, 'Resupplying', observed, 'Rendezvous within one cell of the recipient.',
                           'Deliver refill', world.move(role, target), evidence)
    amount = min(world.stock, 3 - world.water)
    world.stock -= amount
    world.water += amount
    world.refill = None
    evidence.append(world.send(role, 'fire', 'confirm', f'Delivered {amount} water units', 'water_delivered',
                               reply=request, amount=amount, location=recipient).id)
    world.trace(role, 'Delivered', observed, 'Transfer stock only after rendezvous.', 'Transfer water',
                f'Tank level restored to {world.water}.', evidence)


def rescue(world: World):
    role = 'rescue'
    queued = [g for g in world.groups.values() if g.id in world.dispatched and g.status == 'trapped']
    observed = [f'{len(queued)} dispatched trapped groups', f'Current cell {cell(world.agents[role].pos)}']
    if not queued:
        world.agents[role].target = None
        return world.trace(role, 'On standby', observed, 'Wait until a trapped group is assigned.', 'Hold position', 'Crew available.')
    group = next((g for g in queued if g.id == world.rescue_group), max(queued, key=lambda g: g.severity))
    world.rescue_group = group.id
    observed.append(f'{group.id} severity {group.severity}, location {cell(group.pos)}')
    if world.agents[role].pos != group.pos:
        return world.trace(role, 'Locating group', observed, 'Follow the shortest passable route to the assigned group.',
                           f'Approach {group.id}', world.move(role, group.pos))
    group.status = 'extracted'
    world.rescue_group = None
    assignment = next(m for m in world.inbox(role, 'extract_group') if m.payload.group_id == group.id)
    message = world.send(role, 'medical', 'propose', f'{group.id} ready for pickup', 'pickup_offer', reply=assignment,
                         group_id=group.id, people=group.size, location=group.pos, severity=group.severity)
    world.trace(role, 'Extracting', observed, 'Propose a medical handoff after extraction.', f'Extract {group.id}',
                f'{group.size} civilians ready for assisted transport.', [message.id])


def medical(world: World):
    role = 'medical'
    agent = world.agents[role]
    if world.medical_group is None:
        eligible = [g for g in world.groups.values() if g.status == 'extracted' or
                    (world.baseline and g.status == 'trapped' and g.id in world.dispatched)]
        if eligible:
            world.medical_group = max(eligible, key=lambda g: g.severity).id
    if world.medical_group is None:
        agent.target = None
        return world.trace(role, 'On standby', ['No pickup available'], 'Wait for an extraction handoff.', 'Hold position', 'Unit available.')
    group = world.groups[world.medical_group]
    card = TRIAGE[group.severity]
    observed = [f'{group.id}: {group.size} civilians', f'{card["label"]} · {card["description"]}']
    evidence = [card['id']]
    if group.status != 'in_transit':
        if agent.pos != group.pos:
            return world.trace(role, 'En route', observed, 'Reach the selected pickup via a passable route.',
                               f'Approach {group.id}', world.move(role, group.pos), evidence)
        group.status = 'in_transit'
        if not world.baseline:
            offer = next(m for m in world.inbox(role, 'pickup_offer') if m.payload.group_id == group.id)
            evidence.append(world.send(role, 'rescue', 'agree', f'Picked up {group.id}', 'pickup_accepted', reply=offer, group_id=group.id).id)
            evidence.append(world.send(role, 'shelter', 'query', f'Check {group.size} shelter places', 'capacity_check',
                                       group_id=group.id, people=group.size, location=agent.pos, severity=group.severity).id)
        return world.trace(role, 'Transporting', observed, 'Retrieve the severity card and secure places for the group.',
                           f'Collect {group.id}', 'Group aboard; waiting for a destination.' if not world.baseline else 'Group aboard.', evidence)
    if world.baseline:
        candidates = [id for id, site in world.sites.items() if site.available >= group.size and world.path(agent.pos, site.pos)]
        destination = min(candidates, key=lambda id: len(world.path(agent.pos, world.sites[id].pos)), default=None)
    else:
        reply = next((m for m in world.inbox(role, 'capacity_reserved') if m.payload.group_id == group.id), None)
        destination = reply.payload.site_id if reply else None
        if reply:
            evidence.append(reply.id)
    if destination is None:
        denial = next((m for m in reversed(world.inbox(role, 'capacity_denied')) if m.payload.group_id == group.id), None)
        latest_query = next((m for m in reversed(world.inbox('shelter', 'capacity_check')) if m.payload.group_id == group.id), None)
        if denial and latest_query and denial.correlation_id == latest_query.correlation_id and world.tick - denial.tick >= 3:
            retry = world.send(role, 'shelter', 'query', f'Recheck {group.size} shelter places', 'capacity_check',
                               group_id=group.id, people=group.size, location=agent.pos, severity=group.severity)
            evidence.extend([denial.id, retry.id])
            return world.trace(role, 'Awaiting capacity', observed, 'Retry a declined query after three ticks.',
                               'Recheck capacity', 'Requested an updated shelter destination.', evidence)
        return world.trace(role, 'Awaiting capacity', observed, 'Require a shelter with enough places.', 'Hold transport', 'Awaiting a matching destination.', evidence)
    site = world.sites[destination]
    if agent.pos != site.pos:
        return world.trace(role, 'Transporting', [*observed, f'Destination: {destination}'], 'Follow a route to the assigned shelter.',
                           f'Transport {group.id}', world.move(role, site.pos), evidence)
    site.reserved.pop(group.id, None)
    site.occupancy += group.size
    group.status = 'evacuated'
    group.pos = site.pos
    world.medical_group = None
    world.trace(role, 'Handoff complete', observed, 'Admit only when the group reaches its shelter.',
                f'Admit {group.id}', f'{group.size} civilians evacuated to {destination}.', evidence)


def shelter(world: World):
    role = 'shelter'
    queries = [m for m in world.inbox(role, 'capacity_check') if m.id not in world.queries]
    observed = [f'{id}: {site.available} places available' for id, site in world.sites.items()]
    sent = []
    for request in queries:
        payload = request.payload
        group = world.groups[payload.group_id]
        candidates = [(id, len(path)) for id, site in world.sites.items() if site.available >= group.size
                      and (path := world.path(payload.location, site.pos))]
        if candidates:
            id, _ = min(candidates, key=lambda item: item[1])
            site = world.sites[id]
            site.reserved[group.id] = group.size
            message = world.send(role, 'medical', 'inform', f'{group.size} places reserved at {id}', 'capacity_reserved',
                                 reply=request, group_id=group.id, people=group.size, site_id=id, location=site.pos)
        else:
            message = world.send(role, 'medical', 'refuse', 'No reachable shelter with space', 'capacity_denied',
                                 reply=request, group_id=group.id, reason='Capacity or route constraint')
        sent.append(message.id)
        world.queries.add(request.id)
    for group in world.groups.values():
        if group.status == 'evacuated' and group.id not in world.admissions:
            request = next(m for m in reversed(world.inbox(role, 'capacity_check')) if m.payload.group_id == group.id)
            sent.append(world.send(role, 'medical', 'confirm', f'{group.id} admitted', 'admission_confirmed',
                                   reply=request, group_id=group.id, people=group.size, location=group.pos).id)
            world.admissions.add(group.id)
    world.trace(role, 'Managing capacity', observed, 'Reserve the nearest reachable site with space for the full group.',
                'Respond to transport' if sent else 'Track reservations', f'{len(sent)} responses sent.', sent)


POLICIES = {f.__name__: f for f in (scout, command, fire, logistics, rescue, medical, shelter)}
