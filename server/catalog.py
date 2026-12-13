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
            'Read Scout Drone reports. Assign trapped targets in descending severity and break ties by arrival order. Dispatch the rescue crew when available. Request fire suppression when a reported route crosses a dangerous cell. Keep the command post stationary.',
            ['Scout observation reports', 'Reported cell intensity', 'Available responder roles'], ['Dispatch assignment', 'Request suppression'], ['Known civilian reports', 'Dispatched group IDs', 'Reported fire cells']),
    profile('scout', 'UAV-01', 'Scout Drone', 'Scout', 'Reactive explorer', '#5be7c0',
            'Surveys the district from above and reports newly located civilians and dangerous cells.',
            'Traverse the patrol waypoints in order. Observe civilian groups within three grid steps and hazardous cells within two. Report newly detected groups and cells to Ground Commander once. Aircraft may cross a closed road cell.',
            ['Patrol waypoints', 'Civilian proximity', 'Local hazard intensity'], ['Fly one grid step', 'Report observation'], ['Reported civilian IDs', 'Reported hazardous cells', 'Patrol index']),
    profile('medical', 'MED-01', 'Medical Unit', 'Medical', 'Knowledge-guided executor', '#64d8ff',
            'Receives extracted civilians, assigns simulated transport priority, and delivers them to shelter.',
            'Prioritize the highest-severity available group. Retrieve the matching simulated triage card to classify transport priority. Ask Shelter Coordinator about capacity and follow the reservation. Recheck declined requests after three ticks. Use passable ground cells. In baseline mode, extract dispatched groups directly.',
            ['Extraction handoffs', 'Local roads and hazard', 'Shelter responses', 'Simulated severity'], ['Route on roads', 'Retrieve triage card', 'Query capacity', 'Deliver group'], ['Current patient group', 'Reservation replies', 'Simulation triage reference']),
    profile('fire', 'FIR-01', 'Fire Suppression Unit', 'Suppression', 'Resource-bounded responder', '#ff9871',
            'Contains fire on assigned road approaches so ground responders can reach civilians.',
            'Select the closest active assigned hazard. Move to a passable adjacent cell and spend one water unit to lower its intensity. Request a refill when water reaches one unit. Wait at the current cell when a refill is pending and the tank is empty.',
            ['Suppression assignments', 'Nearby hazard intensity', 'Tank level'], ['Route on roads', 'Suppress adjacent cell', 'Request refill'], ['Assigned hazard cells', 'Water level', 'Pending refill']),
    profile('logistics', 'LOG-01', 'Logistics Unit', 'Logistics', 'Resource allocation', '#f6c978',
            'Allocates finite refill stock and completes deliveries at the requesting unit’s position.',
            'Accept the latest unanswered refill request if supplies are available. Route toward the requesting unit using passable cells. Transfer up to three water units when within one grid step. Refuse when stock is exhausted.',
            ['Refill request', 'Recipient position', 'Refill stock'], ['Agree or refuse', 'Route on roads', 'Transfer refill'], ['Current recipient', 'Fulfilled request IDs', 'Remaining stock']),
    profile('shelter', 'SHL-01', 'Shelter Coordinator', 'Shelter', 'Capacity and reservations', '#b5a3ff',
            'Reserves space for incoming groups and confirms arrivals against finite capacities.',
            'On a medical capacity query, rank shelters by available space and current travel distance. Reserve enough places for the entire group or refuse when no shelter can accept it. Confirm delivery when the group arrives.',
            ['Capacity queries', 'Shelter occupancy', 'Incoming reservations'], ['Reserve places', 'Report destination', 'Confirm admission'], ['Reservations by group', 'Occupancy by site', 'Handled query IDs']),
    profile('rescue', 'SAR-01', 'Search and Rescue Crew', 'Rescue', 'Task-oriented explorer', '#f48fb8',
            'Reaches trapped groups on the ground and hands them over to the Medical Unit.',
            'Select the highest-severity dispatched trapped group. Take the shortest passable ground route. Extract at the group cell and propose a pickup to the Medical Unit. Wait and reconsider on the next tick if roads disconnect.',
            ['Dispatched group IDs', 'Trapped group severity', 'Current road closures'], ['Route on roads', 'Extract group', 'Propose medical pickup'], ['Current objective', 'Dispatched targets', 'Completed extractions']),
]

RELATIONSHIPS = [
    ('scout', 'command', 'inform', 'Report civilians and blocked cells'),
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
    ('fire', 'command', 'inform', 'Report a reopened cell'),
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
