from functools import lru_cache
from inspect import getsourcelines

from .catalog import PROFILES, PROTOCOL, RELATIONSHIPS, Performative, Role
from .policies import POLICIES
from .world import ACTIVE, BASELINE_ROLES, Message, Payload


MOBILITY: dict[Role, str] = {
    'command': 'Stationary command post',
    'scout': 'Airborne patrol',
    'medical': 'Ground transport',
    'fire': 'Ground response vehicle',
    'logistics': 'Ground supply vehicle',
    'shelter': 'Stationary coordinator',
    'rescue': 'Ground rescue crew',
}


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
    example(12, 12, 'shelter', 'medical', 'inform', '5 places reserved at North Haven', 'capacity_reserved', thread=11,
            group_id='C-01', location=(1, 1), people=5, site_id='North Haven'),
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
)


@lru_cache(maxsize=1)
def agent_reference():
    entries = []
    for profile in PROFILES:
        policy = POLICIES[profile.id]
        lines, first_line = getsourcelines(policy)
        entries.append({
            **profile.model_dump(),
            'mobility': MOBILITY[profile.id],
            'baseline': profile.id in BASELINE_ROLES,
            'schedule_order': ACTIVE.index(profile.id) + 1,
            'implementation': {'path': 'server/policies.py', 'function': policy.__name__,
                               'first_line': first_line, 'source': ''.join(lines).rstrip()},
        })
    return {
        'agents': entries,
        'relationships': [{'from': sender, 'to': receiver, 'type': performative, 'summary': purpose}
                          for sender, receiver, performative, purpose in RELATIONSHIPS],
        'messages': [message.model_dump(mode='json', exclude_none=True) for message in MESSAGE_EXAMPLES],
        'protocol': PROTOCOL,
    }
