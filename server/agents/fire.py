from ..districts import CLOSURE_SCAN, SPREAD_LINKS, distance
from ..world import World, cell


def fire(world: World):
    agent = world.agents['fire']
    hazards = [pos for pos in world.fire_reports if world.fire.get(pos, 0) > 0.3]
    evidence = []
    if world.fire_reports:
        for pos, intensity in sorted(world.fire.items()):
            if pos not in world.assigned_fire and intensity >= 0.45 and distance(agent.pos, pos) <= CLOSURE_SCAN:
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

    def score(pair):
        target_pos, approach_pos = pair
        intensity = world.fire[target_pos]
        unburned_spread = sum(1 for n in SPREAD_LINKS[target_pos] if n not in world.fire) if intensity >= 0.50 else 0
        near_people_or_shelter = (
            any(distance(target_pos, g.pos) <= CLOSURE_SCAN for g in world.groups.values() if g.status != 'evacuated')
            or any(distance(target_pos, s.pos) <= CLOSURE_SCAN for s in world.sites.values())
        )
        return (
            len(world.path(agent.pos, approach_pos))
            - 8 * (target_pos in world.priority_roads)
            - 3.5 * min(4, unburned_spread)
            - 3 * (0.55 <= intensity < 0.68)
            - 2.5 * (intensity >= 0.68)
            - 4 * near_people_or_shelter,
            target_pos,
        )

    candidates = [
        (h, neighbor)
        for h in hazards
        for neighbor in world.neighbors(h)
        if not world.blocked(neighbor) and world.path(agent.pos, neighbor)
    ]
    urgent_priority = any(
        h in world.priority_roads and len(world.path(agent.pos, neighbor)) <= 3
        for h, neighbor in candidates
    )
    adjacent = [
        (h, agent.pos)
        for h in hazards
        if agent.pos in world.neighbors(h) and world.fire[h] >= 0.55
    ]
    if adjacent and not urgent_priority:
        pos, approach = min(adjacent, key=score)
    else:
        pos, approach = min(candidates, key=score, default=(None, None))
    if pos is None or approach is None:
        return world.trace('fire', 'Replanning', observed, 'Require a reachable adjacent cell.', 'Hold position',
                           'All assigned approaches are disconnected.', evidence)
    if agent.pos != approach:
        return world.trace('fire', 'En route', observed,
                           'Prioritize evacuation closures, active spread fronts, and fires near civilians or shelters.',
                           'Approach fire', world.move('fire', approach), evidence)
    previous = world.fire[pos]
    agent.target = pos
    world.water -= 1
    level = previous - 0.68
    if level <= 0.30:
        world.fire.pop(pos)
    else:
        world.fire[pos] = level
    if previous >= 0.68 and not world.blocked(pos):
        world.formerly_blocked.add(pos)
        evidence.append(world.send('fire', 'command', 'inform', f'Road reopened at {cell(pos)}', 'road_reopened',
                                   location=pos, intensity=round(max(0, level), 2)).id)
    splash_targets = (set(world.neighbors(approach)) | set(SPREAD_LINKS[pos])) - {pos}
    cooled = 0
    for nearby in sorted(splash_targets):
        if nearby not in world.fire:
            continue
        prior = world.fire[nearby]
        reduced = prior - 0.24
        if reduced <= 0.25:
            world.fire.pop(nearby)
        else:
            world.fire[nearby] = reduced
        cooled += 1
        if prior >= 0.68 and not world.blocked(nearby):
            world.formerly_blocked.add(nearby)
            evidence.append(world.send('fire', 'command', 'inform', f'Road reopened at {cell(nearby)}', 'road_reopened',
                                       location=nearby, intensity=round(max(0, reduced), 2)).id)
    suffix = f' Thermal break cooled {cooled} adjacent fire(s).' if cooled else ''
    world.trace('fire', 'Suppressing', observed,
                'Spend one unit of water for direct knockdown and adjacent thermal-break cooling.',
                f'Suppress {cell(pos)}',
                f'Intensity reduced from {previous:.2f} to {world.fire.get(pos, 0):.2f}.{suffix}', evidence)
