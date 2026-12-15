from ..world import World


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
        candidates = [(id, len(path) + 2 * sum(pos in world.fire for pos in path)) for id, site in world.sites.items() if site.available >= group.size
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
    world.trace(role, 'Managing capacity', observed, 'Reserve the reachable site with the lowest travel and fire cost with space for the full group.',
                'Respond to transport' if sent else 'Track reservations', f'{len(sent)} responses sent.', sent)
