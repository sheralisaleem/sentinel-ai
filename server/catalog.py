from typing import Literal

from pydantic import BaseModel


Role = Literal['command', 'scout', 'medical', 'fire', 'logistics', 'shelter', 'rescue']
Performative = Literal['inform', 'request', 'query', 'propose', 'agree', 'refuse', 'confirm']


class Profile(BaseModel):
    id: Role
    code: str
    name: str
    short: str
    model: str
    color: str
    summary: str
    prompt: str
    perceives: list[str]
    tools: list[str]
    memory: list[str]


def profile(id, code, name, short, model, color, summary, rules, perceives, tools, memory):
    return Profile(id=id, code=code, name=name, short=short, model=model, color=color, summary=summary,
                   prompt=f'You are {name} ({code}) in a discrete urban rescue simulation.\n\n{rules}\n\nReport your selected action, its observable basis, and the outcome using the simulation schema.',
                   perceives=perceives, tools=tools, memory=memory)


PROFILES = [
    profile('command', 'CMD-01', 'Ground Commander', 'Command', 'Goal-based coordinator', '#73aaff',
            'Turns field reports into assignments and keeps responders aligned on the rescue objective.',
            'Read Scout and Suppression field reports. Assign reported groups in severity order. Dispatch Suppression to newly reported fire or road closures. Review responder routes, release unreachable assignments and assign each hazard location once and keep the command post stationary.',
            ['Scout observation reports', 'Reported cell intensity', 'Available responder roles'], ['Dispatch assignment', 'Request suppression'], ['Known civilian reports', 'Dispatched group IDs', 'Reported fire cells']),
    profile('scout', 'UAV-01', 'Scout Drone', 'Scout', 'Reactive emergency responder', '#5be7c0',
            'Responds to simulated emergency calls and sends verified observations to Command.',
            'Increase priority as civilian reports wait. Fly toward the highest-priority open call, using distance to choose among comparable reports. Keep the current call unless a more urgent one comes in. Traverse up to three air links per turn and scan along the way. Observe civilians within 320 meters and fire and road closures within 220 meters. Hold position when the queue empties.',
            ['Fire, civilian and closure reports', 'Civilian proximity', 'Local hazard intensity'], ['Respond to emergency call', 'Report observation'], ['Open and verified calls', 'Current assignment', 'Previously reported civilians and hazards']),
    profile('medical', 'MED-01', 'Medical Unit', 'Medical', 'Knowledge-guided executor', '#64d8ff',
            'Receives extracted civilians, assigns simulated transport priority, and delivers them to shelter.',
            'Stage near Rescue while idle. Prioritize the highest-severity reachable pickup. Retrieve the matching simulated triage card and request space. If the reserved route closes, ask to rebook from the current location. Recheck declined requests after three ticks. In baseline mode, extract dispatched groups and choose a reachable shelter directly.',
            ['Extraction handoffs', 'Local roads and hazard', 'Shelter responses', 'Simulated severity'], ['Route on roads', 'Retrieve triage card', 'Query capacity', 'Rebook shelter', 'Deliver group'], ['Current patient group', 'Latest reservation reply', 'Simulation triage reference']),
    profile('fire', 'FIR-01', 'Fire Suppression Unit', 'Suppression', 'Resource-bounded responder', '#ff9871',
            'Contains fire on assigned road approaches so ground responders can reach civilians.',
            'Choose a short approach and give priority to hazards along responder routes within six extra moves. In custom runs, report nearby active patches once dispatched. Approach from a passable adjacent cell and use one water unit to reduce the fire. Request a refill when water reaches one unit.',
            ['Suppression assignments', 'Nearby active fire', 'Tank level'], ['Route on roads', 'Suppress adjacent cell', 'Report local fire', 'Request refill'], ['Assigned hazard cells', 'Water level', 'Pending refill']),
    profile('logistics', 'LOG-01', 'Logistics Unit', 'Logistics', 'Resource allocation', '#f6c978',
            'Allocates finite refill stock and completes deliveries at the requesting unit’s position.',
            'Follow the fire crew at a distance after its first use of water. Accept refill requests when stock is available. Use passable roads to meet the crew and transfer water only at or adjacent to it. Refuse when stock is exhausted.',
            ['Refill request', 'Recipient position and water level', 'Refill stock'], ['Stage near Suppression', 'Agree or refuse', 'Route on roads', 'Transfer refill'], ['Current recipient', 'Fulfilled request IDs', 'Remaining stock']),
    profile('shelter', 'SHL-01', 'Shelter Coordinator', 'Shelter', 'Capacity and reservations', '#b5a3ff',
            'Reserves space for incoming groups and confirms arrivals against finite capacities.',
            'On a medical capacity query, release any earlier reservation for that group and choose a reachable shelter with enough space, counting two extra steps for each burning junction. Confirm delivery when the group arrives. Refuse when no reachable shelter can take the group.',
            ['Capacity queries', 'Shelter occupancy', 'Incoming reservations'], ['Reserve places', 'Report destination', 'Confirm admission'], ['Reservations by group', 'Occupancy by site', 'Handled query IDs']),
    profile('rescue', 'SAR-01', 'Search and Rescue Crew', 'Rescue', 'Task-oriented explorer', '#f48fb8',
            'Reaches trapped groups on the ground and hands them over to the Medical Unit.',
            'Keep the current assignment while it is reachable. If its route closes, choose the highest-severity reachable dispatched group. Prefer a closer group when it is more urgent or when it has equal urgency and the trip is at least five steps shorter. Extract the group and offer Medical a pickup.',
            ['Dispatched group IDs', 'Trapped group severity', 'Current road closures'], ['Route on roads', 'Extract group', 'Propose medical pickup'], ['Current objective', 'Dispatched targets', 'Completed extractions']),
]

RELATIONSHIPS = [
    ('scout', 'command', 'inform', 'Report civilians, visible fire, and blocked cells'),
    ('command', 'rescue', 'request', 'Assign a trapped group'),
    ('command', 'medical', 'request', 'Assign a baseline extraction'),
    ('command', 'fire', 'request', 'Assign a hazard approach'),
    ('rescue', 'medical', 'propose', 'Offer an extracted group for pickup'),
    ('medical', 'rescue', 'agree', 'Accept a pickup handoff'),
    ('medical', 'shelter', 'query', 'Ask for places for a group'),
    ('shelter', 'medical', 'inform', 'Reserve places and return a destination'),
    ('shelter', 'medical', 'refuse', 'Decline when no places are available'),
    ('shelter', 'medical', 'confirm', 'Confirm an admitted group'),
    ('fire', 'logistics', 'request', 'Request a water refill'),
    ('logistics', 'fire', 'agree', 'Accept the refill request'),
    ('logistics', 'fire', 'refuse', 'Decline when supplies are exhausted'),
    ('logistics', 'fire', 'confirm', 'Confirm the supply transfer'),
    ('fire', 'command', 'inform', 'Report nearby fire and reopened roads'),
]

PROTOCOL = {
    'inform': 'Reports an observation, state change, or answer.',
    'request': 'Asks a recipient to perform an action.',
    'query': 'Asks for information needed to make a decision.',
    'propose': 'Offers a handoff or course of action.',
    'agree': 'Accepts an outstanding request or proposal.',
    'refuse': 'Declines a request and reports the constraint.',
    'confirm': 'Reports that a requested outcome was completed.',
}

TRIAGE = {
    3: {'id': 'SIM-03', 'label': 'Priority 1', 'description': 'Highest simulated urgency. Reserve transport first.'},
    2: {'id': 'SIM-02', 'label': 'Priority 2', 'description': 'Standard assisted transport when a seat is available.'},
    1: {'id': 'SIM-01', 'label': 'Priority 3', 'description': 'Lower simulated urgency. Transport after higher priorities.'},
}
