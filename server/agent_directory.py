from functools import lru_cache
from inspect import getfile, getsourcelines
from pathlib import Path
from textwrap import dedent

from .agents import POLICIES
from .catalog import PROFILES, PROTOCOL, RELATIONSHIPS, Performative, Role
from .world import ACTIVE, BASELINE_ROLES, Message, Payload


MOBILITY: dict[Role, str] = {
    'command': 'Stationary command post',
    'scout': 'Airborne emergency response',
    'medical': 'Ground transport',
    'fire': 'Ground response vehicle',
    'logistics': 'Ground supply vehicle',
    'shelter': 'Stationary coordinator',
    'rescue': 'Ground rescue crew',
}

DEPLOYMENT: dict[Role, str] = {
    'command': 'Uses the normal post when it is clear of the selected incident. If the post is too close, Command stages at a nearby road junction before the run.',
    'scout': 'Starts on the incident approach. The opening fire report is the first call received, and later calls can come from across the district.',
    'medical': 'The first unit starts in its regular service area or moves to a clear road near an incident. Additional units stage near relief points.',
    'fire': 'Starts three road links from the reported origin when that approach is available. Suppression acts on Scout reports relayed by Command.',
    'logistics': 'Starts farther back on the same approach as Suppression, with access to the crew for later refills.',
    'shelter': 'Keeps its normal post unless the selected incident occupies that shelter. It can reserve places at any reachable shelter.',
    'rescue': 'The first crew starts in its regular service area or shifts away from a nearby incident. Additional crews stage near relief points.',
}

DECISION_FLOW: dict[Role, tuple[tuple[str, str], ...]] = {
    'command': (
        ('Read new reports', 'Check Scout reports for groups without an assignment and for newly sighted fires or closures.'),
        ('Prioritize people', 'Assign higher-severity groups first to Rescue, or to Medical in the baseline run.'),
        ('Dispatch Suppression', 'In the full roster, send Suppression once per reported location, including fire found before a road closes.'),
    ),
    'scout': (
        ('Choose a call', 'Fly toward the most urgent fire, civilian, or closure call. Keep the current assignment unless a higher-priority call arrives. Wait in place when the queue is empty.'),
        ('Scan nearby streets', 'Look for civilians within 320 meters. Fire and road closures are visible within 220 meters.'),
        ('Verify and report', 'Send newly observed groups, fires and closures to Command. Resolve matching calls during the scan.'),
    ),
    'medical': (
        ('Choose a pickup', 'Stage near active rescues when idle. Keep a reachable pickup or claim the highest-severity eligible group within reach. Let a closer available Medical unit take the case when present.'),
        ('Collect the group', 'Follow open roads to the pickup, read the simulated triage card, and ask Shelter for enough places.'),
        ('Confirm a destination', 'Wait for a reservation and retry a declined request after three ticks. In the baseline run, choose a reachable shelter directly.'),
        ('Complete the handoff', 'Request a new reservation from the current location if the assigned route closes. Count the group after arrival.'),
    ),
    'fire': (
        ('Check assignments and water', 'Scan for nearby unassigned active fires to report to Command, check assigned hazards, and request a refill when water reaches one unit.'),
        ('Score containment targets', 'Rank reachable approaches by travel distance, evacuation closures, unburned spread fronts, and proximity to civilians or shelters, suppressing urgent adjacent fires immediately.'),
        ('Knock down and cool front', 'Spend one water unit for primary knockdown plus thermal-break over-spray on adjacent fire cells, notifying Command whenever a road reopens.'),
    ),
    'logistics': (
        ('Shadow Suppression', 'Proactively shadow Suppression whenever its tank drops below full so water stays within two road links, and accept refill requests when stock remains.'),
        ('Find the fire crew', 'Route to the crew’s current junction or a reachable neighboring junction.'),
        ('Deliver water', 'Transfer enough water to fill the tank, limited by remaining stock, and confirm the delivery.'),
    ),
    'shelter': (
        ('Read the capacity request', 'Use the group size and Medical’s current location to look for a reachable shelter with enough space.'),
        ('Reserve a reachable option', 'Release the group’s earlier reservation when rebooking, then weigh travel time and fire along open routes to shelters with space.'),
        ('Confirm the arrival', 'When the group’s status changes to evacuated, send Medical one admission confirmation.'),
    ),
    'rescue': (
        ('Choose an assignment', 'Keep a reachable assignment or claim an unassigned group. Let a closer available Rescue crew take new cases. Switch to a closer urgent case or save five steps at equal urgency.'),
        ('Reach the group', 'Follow open roads to the chosen group and check again on the next tick if all routes close.'),
        ('Hand off to Medical', 'Mark the group as extracted and send Medical its location, size, and severity for pickup.'),
    ),
}

# Each entry names the first and last lines of an excerpt in the role's actual policy.
ACTION_REFERENCES: dict[Role, dict[str, tuple[str, str, str]]] = {
    'command': {
        'Dispatch assignment': ('Assign the highest-severity reported groups to a responder first.',
                                'for report in sorted(discoveries', "'extract_group', reply=report"),
        'Request suppression': ('Dispatch the Fire Suppression Unit to a reported fire or closure.',
                                'for report in hazards:', "'suppress_fire', reply=report"),
    },
    'scout': {
        'Respond to emergency call': ('Choose an urgent open call and fly toward its reported location.',
                                      'target = min(pending,', 'scan_points = flight[:4]'),
        'Report observation': ('Tell Command about locally observed civilians, fire, and road closures.',
                               'for group in world.groups.values():', 'Sent {len(reports)}'),
    },
    'medical': {
        'Route on roads': ('Drive toward the pickup using the shortest passable ground route.',
                          'if agent.pos != group.pos:', "f'Approach {group.id}', world.move"),
        'Retrieve triage card': ('Read the simulated transport priority for the selected group’s severity.',
                                'card = TRIAGE[group.severity]', "evidence = [card['id']]"),
        'Query capacity': ('Ask Shelter to reserve enough places for everyone in the group.',
                           "evidence.append(world.send(role, 'shelter', 'query'", "group_id=group.id, people=group.size, location=agent.pos, severity=group.severity).id)"),
        'Rebook shelter': ('Request another shelter when the reserved route is blocked.',
                           'if not world.path(agent.pos, site.pos):', "'Rebook shelter', 'Requested a new destination for the group aboard.'"),
        'Deliver group': ('Count the civilians as evacuated when the vehicle reaches the assigned shelter.',
                          'site.reserved.pop(group.id, None)', 'agent.group_id = None'),
    },
    'fire': {
        'Route on roads': ('Move along open roads to the highest-priority containment approach.',
                           'if agent.pos != approach:', "'Approach fire', world.move"),
        'Suppress adjacent cell': ('Spend one water unit for direct knockdown plus thermal-break over-spray on adjacent burning cells.',
                                   'previous = world.fire[pos]', 'world.fire[nearby] = reduced'),
        'Report local fire': ('Report nearby unassigned active fire patches to Command once dispatch is underway.',
                              'if world.fire_reports:', 'evidence.append(report.id)'),
        'Request refill': ('Ask Logistics for water when the tank has one unit or less.',
                           'if world.refill is None and world.water <= 1:', 'evidence.append(world.refill.id)'),
    },
    'logistics': {
        'Stage near Suppression': ('Proactively shadow the fire crew whenever its tank is below full.',
                                   'if world.water <= 2 and world.stock:', "'Stage near Suppression', world.move"),
        'Agree or refuse': ('Accept a new refill request when water remains in reserve, or decline it.',
                            'if world.logistics_job != request:', "'refill_accepted', reply=request).id)"),
        'Route on roads': ('Find an open route to the crew or a junction next to it.',
                           "recipient = world.agents['fire'].pos", "'Deliver refill', world.move"),
        'Transfer refill': ('Top up Suppression’s tank with the available stock and confirm delivery.',
                            'amount = min(world.stock, 3 - world.water)', "reply=request, amount=amount, location=recipient).id)"),
    },
    'shelter': {
        'Reserve places': ('Replace an earlier reservation with places at the reachable shelter with the shortest low-risk route.',
                           'for site in world.sites.values():', 'site.reserved[group.id] = group.size'),
        'Report destination': ('Tell Medical where to go, or explain that no shelter can take the group.',
                               'if candidates:', "reply=request, group_id=group.id, reason='Capacity or route constraint')"),
        'Confirm admission': ('Confirm once that an evacuated group reached shelter.',
                              "if group.status == 'evacuated'", 'world.admissions.add(group.id)'),
    },
    'rescue': {
        'Route on roads': ('Use passable ground roads to reach the assigned group.',
                          'if agent.pos != group.pos:', "f'Approach {group.id}', world.move"),
        'Extract group': ('Mark the civilians as extracted after Rescue reaches their location.',
                          "group.status = 'extracted'", 'agent.group_id = None'),
        'Propose medical pickup': ('Send Medical the group’s location, size, and severity for pickup.',
                                    "assignment = next(m for m in world.inbox(role, 'extract_group', shared=True)", 'group_id=group.id, people=group.size, location=group.pos, severity=group.severity)'),
    },
}


def action_reference(name: str, reference: tuple[str, str, str], lines: list[str], first_line: int):
    description, opening, closing = reference
    start = next(index for index, line in enumerate(lines) if opening in line)
    end = next(index for index in range(start, len(lines)) if closing in lines[index])
    return {'name': name, 'description': description, 'first_line': first_line + start,
            'source': dedent(''.join(lines[start:end + 1])).rstrip()}


def example(number: int, tick: int, sender: Role, receiver: Role, type: Performative,
            summary: str, topic: str, *, thread: int | None = None, **fields) -> Message:
    return Message(id=f'MSG-{number:04}', tick=tick, sender=sender, receiver=receiver, type=type,
                   summary=summary, correlation_id=f'MSG-{thread or number:04}',
                   payload=Payload(topic=topic, **fields))


# Illustrative conversations use the same envelope and payload fields as live messages.
MESSAGE_EXAMPLES = (
    example(1, 1, 'scout', 'command', 'inform', '5 civilians located at C08', 'civilian_sighting',
            group_id='C-01', location=(7, 2), people=5, severity=3),
    example(2, 1, 'scout', 'command', 'inform', 'Blocked road detected at D06', 'road_blocked',
            location=(5, 3), intensity=.78),
    example(3, 1, 'command', 'rescue', 'request', 'Extract C-01 at C08', 'extract_group', thread=1,
            group_id='C-01', location=(7, 2), severity=3),
    example(4, 1, 'command', 'fire', 'request', 'Clear fire at D06', 'suppress_fire', thread=2,
            location=(5, 3)),
    example(5, 3, 'fire', 'command', 'inform', 'Road reopened at D06', 'road_reopened',
            location=(5, 3), intensity=.31),
    example(6, 4, 'fire', 'logistics', 'request', 'Water refill requested', 'refill_water',
            location=(4, 3), amount=2),
    example(7, 4, 'logistics', 'fire', 'agree', 'Refill accepted', 'refill_accepted', thread=6),
    example(8, 6, 'logistics', 'fire', 'confirm', 'Delivered 2 water units', 'water_delivered', thread=6,
            location=(4, 3), amount=2),
    example(9, 8, 'rescue', 'medical', 'propose', 'C-01 ready for pickup', 'pickup_offer', thread=1,
            group_id='C-01', location=(7, 2), people=5, severity=3),
    example(10, 12, 'medical', 'rescue', 'agree', 'Picked up C-01', 'pickup_accepted', thread=1, group_id='C-01'),
    example(11, 12, 'medical', 'shelter', 'query', 'Check 5 shelter places', 'capacity_check',
            group_id='C-01', location=(7, 2), people=5, severity=3),
    example(12, 12, 'shelter', 'medical', 'inform', '5 places reserved at Shaukat Khanum', 'capacity_reserved', thread=11,
            group_id='C-01', location=(1, 1), people=5, site_id='Shaukat Khanum'),
    example(13, 22, 'shelter', 'medical', 'confirm', 'C-01 admitted', 'admission_confirmed', thread=11,
            group_id='C-01', location=(1, 1), people=5),
    example(14, 31, 'medical', 'shelter', 'query', 'Check 4 shelter places', 'capacity_check',
            group_id='C-02', location=(4, 5), people=4, severity=2),
    example(15, 31, 'shelter', 'medical', 'refuse', 'No reachable shelter with space', 'capacity_denied', thread=14,
            group_id='C-02', reason='Capacity or route constraint'),
    example(16, 36, 'fire', 'logistics', 'request', 'Water refill requested', 'refill_water', location=(6, 4), amount=3),
    example(17, 36, 'logistics', 'fire', 'refuse', 'Refill unavailable', 'water_unavailable', thread=16,
            reason='Supply stock exhausted'),
    example(18, 1, 'command', 'medical', 'request', 'Extract C-01 at C08', 'extract_group', thread=1,
            group_id='C-01', location=(7, 2), severity=3),
    example(19, 1, 'scout', 'command', 'inform', 'Active fire spotted at M17', 'fire_sighting', location=(16, 12), intensity=.49),
    example(20, 14, 'medical', 'shelter', 'query', 'Request a new shelter route', 'capacity_check',
            group_id='C-01', location=(6, 3), people=5, severity=3, site_id='Shaukat Khanum', reason='Reserved route blocked'),
    example(21, 5, 'fire', 'command', 'inform', 'Suppression spotted fire at M18', 'fire_sighting', location=(17, 12), intensity=.63),
)


@lru_cache(maxsize=1)
def agent_reference():
    entries = []
    project_root = Path(__file__).resolve().parents[1]
    for profile in PROFILES:
        policy = POLICIES[profile.id]
        lines, first_line = getsourcelines(policy)
        path = Path(getfile(policy)).resolve().relative_to(project_root).as_posix()
        entries.append({
            **profile.model_dump(),
            'mobility': MOBILITY[profile.id],
            'deployment': DEPLOYMENT[profile.id],
            'baseline': profile.id in BASELINE_ROLES,
            'schedule_order': ACTIVE.index(profile.id) + 1,
            'decision_flow': [{'title': title, 'description': description} for title, description in DECISION_FLOW[profile.id]],
            'actions': [action_reference(name, ACTION_REFERENCES[profile.id][name], lines, first_line) for name in profile.tools],
            'implementation': {'path': path, 'function': policy.__name__,
                               'first_line': first_line, 'source': ''.join(lines).rstrip()},
        })
    return {
        'agents': entries,
        'relationships': [{'from': sender, 'to': receiver, 'type': performative, 'summary': purpose}
                          for sender, receiver, performative, purpose in RELATIONSHIPS],
        'messages': [message.model_dump(mode='json', exclude_none=True) for message in MESSAGE_EXAMPLES],
        'protocol': PROTOCOL,
    }
