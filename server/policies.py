from .catalog import TRIAGE
from .districts import CIVILIAN_SCAN, CLOSURE_SCAN, distance
from .world import World, cell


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
    target = min(pending, key=lambda call: (-call.priority, len(world.path(agent.pos, call.pos, airborne=True)),
                                            call.received_tick, call.id), default=None)
    if active in pending and target and active.priority >= target.priority:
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
                f'{len(pending)} open calls before the scan'], 'Respond to the most urgent call, then the nearest among similar calls.',
                f'Investigate {subject} alert', f'{outcome} Sent {len(reports)} new reports.', reports)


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
        for report in hazards:
            pos = report.payload.location
            if pos is not None and pos not in world.assigned_fire:
                world.assigned_fire.add(pos)
                world.fire_reports.append(pos)
                dispatched.append(world.send('command', 'fire', 'request', f'Clear fire at {cell(pos)}',
                                             'suppress_fire', reply=report, location=pos).id)
    world.trace('command', 'Coordinating', [f'{len(discoveries)} new civilian reports', f'{len(hazards)} outstanding hazard reports'],
                'Prioritize severity, assign specialist roles, and keep the command post stationary.',
                'Send dispatches' if dispatched else 'Monitor inbox', f'{len(dispatched)} assignments issued.', dispatched)


def fire(world: World):
    agent = world.agents['fire']
    hazards = [pos for pos in world.fire_reports if world.fire.get(pos, 0) > 0.3]
    evidence = []
    if world.origin is not None and world.fire_reports:
        for pos, intensity in world.fire.items():
            if pos not in world.assigned_fire and intensity >= .49 and distance(agent.pos, pos) <= CLOSURE_SCAN:
                report = world.send('fire', 'command', 'inform', f'Suppression spotted fire at {cell(pos)}',
                                    'fire_sighting', location=pos, intensity=round(intensity, 2))
                evidence.append(report.id)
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
        if world.origin is not None and world.water == 2 and world.stock:
            recipient = world.agents['fire'].pos
            route = world.path(agent.pos, recipient)
            if len(route) > 2:
                return world.trace(role, 'Staging supplies', observed, 'Follow at a distance after the first water use.',
                                   'Stage near Suppression', world.move(role, recipient))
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


def shelter(world: World):
    role = 'shelter'
    queries = [m for m in world.inbox(role, 'capacity_check') if m.id not in world.queries]
    observed = [f'{id}: {site.available} places available' for id, site in world.sites.items()]
    sent = []
    for request in queries:
        payload = request.payload
        group = world.groups[payload.group_id]
        for site in world.sites.values():
            site.reserved.pop(group.id, None)
        candidates = [(id, len(path)) for id, site in world.sites.items() if site.available >= group.size
                      and (path := world.path(payload.location, site.pos))]
        if candidates:
            id, _ = min(candidates, key=lambda item: item[1])
            site = world.sites[id]
            site.reserved[group.id] = group.size
            message = world.send(role, request.sender_unit or request.sender, 'inform', f'{group.size} places reserved at {id}', 'capacity_reserved',
                                 reply=request, group_id=group.id, people=group.size, site_id=id, location=site.pos)
        else:
            message = world.send(role, request.sender_unit or request.sender, 'refuse', 'No reachable shelter with space', 'capacity_denied',
                                 reply=request, group_id=group.id, reason='Capacity or route constraint')
        sent.append(message.id)
        world.queries.add(request.id)
    for group in world.groups.values():
        if group.status == 'evacuated' and group.id not in world.admissions:
            request = next(m for m in reversed(world.inbox(role, 'capacity_check')) if m.payload.group_id == group.id)
            sent.append(world.send(role, request.sender_unit or request.sender, 'confirm', f'{group.id} admitted', 'admission_confirmed',
                                   reply=request, group_id=group.id, people=group.size, location=group.pos).id)
            world.admissions.add(group.id)
    world.trace(role, 'Managing capacity', observed, 'Reserve the nearest reachable site with space for the full group.',
                'Respond to transport' if sent else 'Track reservations', f'{len(sent)} responses sent.', sent)


POLICIES = {f.__name__: f for f in (scout, command, fire, logistics, rescue, medical, shelter)}
