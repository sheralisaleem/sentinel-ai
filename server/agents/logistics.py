from ..world import World


def logistics(world: World):
    role = 'logistics'
    agent = world.agents[role]
    observed = [f'{world.stock} units in reserve', f'{int(world.refill is not None)} active refill requests']
    if world.refill is None:
        if world.water <= 2 and world.stock:
            recipient = world.agents['fire'].pos
            route = world.path(agent.pos, recipient)
            if len(route) > 2:
                return world.trace(role, 'Staging supplies', observed, 'Shadow Suppression whenever water drops below full so refills arrive rapidly.',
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
