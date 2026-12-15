from ..districts import CLOSURE_SCAN, distance
from ..world import World, cell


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
                        key=lambda pair: (len(world.path(agent.pos, pair[1])) - 6 * (pair[0] in world.priority_roads), pair[0]), default=(None, None))
    if pos is None or approach is None:
        return world.trace('fire', 'Replanning', observed, 'Require a reachable adjacent cell.', 'Hold position',
                           'All assigned approaches are disconnected.', evidence)
    if agent.pos != approach:
        return world.trace('fire', 'En route', observed, 'Prioritize closures on evacuation routes within six extra moves.',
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
