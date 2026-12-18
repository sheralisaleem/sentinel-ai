import unittest
from math import dist
from pathlib import Path
from random import Random
from textwrap import dedent

from fastapi.testclient import TestClient

from server.agents.medical import medical
from server.agents.scout import scout
from server.agents.shelter import shelter
from server.api import app, live_runs, simulate
from server.catalog import PROFILES, RELATIONSHIPS
from server.districts import NETWORKS, SCENARIO_ID, SPREAD_LINKS, arterial_cells, artwork, distance, point
from server.world import ACTIVE, BASELINE_ROLES, Message, World


class SimulationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.world = simulate(SCENARIO_ID, 47)
        cls.client = TestClient(app)

    def test_main_road_groups_and_nearby_fire(self):
        anchors = [group['pos'] for group in self.world.frames[0]['groups']]
        for origin in (None, *anchors, (14, 14)):
            world = World(SCENARIO_ID, 23, False, origin, medical_units=3, rescue_units=3)
            positions = [group.pos for group in world.groups.values()]
            self.assertEqual(len(set(positions)), 6)
            self.assertTrue(set(positions).issubset(arterial_cells))
            self.assertTrue(set(positions).isdisjoint(world.fire))
            self.assertTrue(set(positions).isdisjoint(agent.pos for agent in world.agents.values()))
            self.assertLessEqual(sum(a != b for a, b in zip(anchors, positions)), int(origin is not None))
            nearest = min(distance(p, f) for p in positions for f in world.fire)
            available = set(arterial_cells) - set(world.fire) - {s.pos for s in world.sites.values()}
            self.assertLessEqual(nearest, max(120, min(distance(p, f) for p in available for f in world.fire)))

    def test_seeded_replay_and_every_role_has_a_trace(self):
        replay = simulate(SCENARIO_ID, 47)
        self.assertEqual(replay.frames, self.world.frames)
        self.assertEqual(replay.messages, self.world.messages)
        self.assertGreater(self.world.tick, 48)
        self.assertIn('end', self.world.frames[-1])
        for profile in PROFILES:
            ticks = [trace.tick for trace in self.world.traces if trace.agent == profile.id]
            self.assertEqual(ticks, list(range(1, self.world.tick + 1)))
            self.assertTrue(profile.prompt and profile.perceives and profile.tools)

    def test_complete_and_same_tick_handoff(self):
        world = simulate(SCENARIO_ID, 47, medical_units=3, rescue_units=3)
        self.assertEqual(world.frames[-1]['end'], {'reason': 'complete', 'groups': {}})
        self.assertLess(world.tick, world.limit)
        self.assertEqual(world.frames[-1]['metrics']['evacuated'], 24)
        offers = {p.payload.group_id: p.tick for p in world.messages if p.payload.topic == 'pickup_offer'}
        self.assertTrue(any(p.payload.topic == 'pickup_accepted' and offers[p.payload.group_id] == p.tick
                            for p in world.messages))

    def test_stalled_and_unreachable(self):
        world = World(SCENARIO_ID, 47, False)
        world.tick = 24
        world.finish_tick()
        self.assertEqual(world.frames[-1]['end']['reason'], 'stalled')

        isolated = World(SCENARIO_ID, 47, False)
        for group in isolated.groups.values():
            group.seen = True
            if group.id != 'C-03':
                group.status = 'evacuated'
        for neighbor in isolated.neighbors(isolated.groups['C-03'].pos):
            isolated.fire[neighbor] = 0.9
        isolated.water = 0
        isolated.stock = 0
        isolated.frames = [isolated.snapshot()]
        isolated.tick = 24
        isolated.finish_tick()
        self.assertEqual(isolated.frames[-1]['end']['reason'], 'partial')
        self.assertIn('No open route', isolated.frames[-1]['end']['groups']['C-03'])

        # Smarter fire containment keeps routes open on seed=47 and cuts fire spread sharply vs baseline.
        baseline = simulate(SCENARIO_ID, 47, baseline=True)
        self.assertEqual(self.world.frames[-1]['end']['reason'], 'complete')
        self.assertEqual(self.world.frames[-1]['metrics']['evacuated'], 24)
        self.assertLess(self.world.frames[-1]['metrics']['hazards'], baseline.frames[-1]['metrics']['hazards'] // 4)

    def test_terminal_retry_and_limit(self):
        session = self.client.post('/api/sessions', json={'max_ticks': 3}).json()['session']
        url = f'/api/sessions/{session}/tick'
        for tick in range(1, 4):
            result = self.client.post(url, json={'tick': tick}).json()
        self.assertEqual(result['frame']['end']['reason'], 'limit')
        self.assertEqual(self.client.post(url, json={'tick': 3}).json(), result)
        self.assertEqual(self.client.post(url, json={'tick': 4}).status_code, 409)
        self.assertEqual(self.client.post('/api/sessions', json={'max_ticks': 0}).status_code, 422)

    def test_live_conversations_have_valid_routes_and_payloads(self):
        packets = {packet.id: packet for packet in self.world.messages}
        allowed = {(sender, receiver, type) for sender, receiver, type, _ in RELATIONSHIPS}
        for packet in packets.values():
            self.assertIn((packet.sender, packet.receiver, packet.type), allowed)
            self.assertIn(packet.correlation_id, packets)
            self.assertLessEqual(packets[packet.correlation_id].tick, packet.tick)
        topics = {packet.payload.topic for packet in packets.values()}
        self.assertTrue({'road_blocked', 'road_reopened', 'water_delivered', 'pickup_offer', 'capacity_reserved', 'admission_confirmed'} <= topics)
        for trace in self.world.traces:
            for id in trace.evidence:
                if id.startswith('MSG-'):
                    self.assertIn(id, packets)

    def test_resources_and_shelter_capacity(self):
        evacuees = 0
        for frame in self.world.frames:
            self.assertIn(frame['metrics']['water'], range(4))
            self.assertGreaterEqual(frame['metrics']['stock'], 0)
            self.assertGreaterEqual(frame['metrics']['evacuated'], evacuees)
            evacuees = frame['metrics']['evacuated']
            for site in frame['shelters']:
                self.assertLessEqual(site['occupancy'] + site['reserved'], site['capacity'])
            self.assertEqual(sum(site['occupancy'] for site in frame['shelters']), evacuees)
        self.assertGreater(evacuees, 0)

    def test_response_covers_the_district_and_reaches_shaukat_khanum(self):
        initial = self.world.frames[0]
        deployment = [point(item['pos']) for kind in ('fire', 'shelters', 'groups') for item in initial[kind]]
        xs, ys = zip(*deployment)
        self.assertGreater(max(xs) - min(xs), artwork['width'] * .5)
        self.assertGreater(max(ys) - min(ys), artwork['height'] * .4)
        final = self.world.frames[-1]
        self.assertTrue(all(group['seen'] for group in final['groups']))
        hospital = next(site for site in final['shelters'] if site['id'] == 'Shaukat Khanum')
        self.assertGreater(hospital['occupancy'], 0)
        for site in initial['shelters']:
            approaches = [road['kind'] for road in artwork['roads'] if site['pos'] in (tuple(road['a']), tuple(road['b']))]
            self.assertIn('arterial', approaches, site['id'])
            if site['id'] == hospital['id']:
                self.assertEqual(set(approaches), {'arterial'})
        boundary = next(area['outline'] for area in artwork['land'] if area['kind'] == 'hospital')
        self.assertLess(min(dist(point(hospital['pos']), corner) for corner in boundary), 10)
        arrivals = [trace for trace in self.world.traces if trace.agent == 'medical'
                    and trace.action.startswith('Admit ') and hospital['id'] in trace.outcome]
        self.assertTrue(arrivals)
        for arrival in arrivals:
            self.assertEqual(self.world.frames[arrival.tick]['agents']['medical']['pos'], hospital['pos'])

    def test_http_catalog_run_validation_and_paired_evaluation(self):
        self.assertEqual(self.client.get('/api/health').json(), {'status': 'ok'})
        self.assertEqual(len(self.client.get('/api/catalog').json()['roles']), 7)
        self.assertEqual(self.client.get('/api/run', params={'seed': -1}).status_code, 422)
        baseline = self.client.get('/api/run', params={'baseline': 'true'}).json()
        self.assertEqual(set(baseline['frames'][-1]['agents']), {'command', 'scout', 'medical'})
        evaluation = self.client.get('/api/evaluate', params={'seed': 47, 'trials': 2}).json()
        rows = evaluation['rows']
        self.assertEqual([row['seed'] for row in rows], [47, 48])
        for roster in ('full', 'baseline'):
            actual = sum(row[roster]['evacuated'] for row in rows) / 2
            self.assertEqual(evaluation['means'][roster]['evacuated'], actual)
        near_limit = self.client.get('/api/evaluate', params={'seed': 1000000, 'trials': 2}).json()
        self.assertEqual([row['seed'] for row in near_limit['rows']], [999999, 1000000])
        for row in near_limit['rows']:
            for name, baseline in (('full', False), ('baseline', True)):
                recording = self.client.get('/api/run', params={'seed': row['seed'], 'baseline': baseline}).json()
                self.assertEqual(row[name]['evacuated'], recording['frames'][-1]['metrics']['evacuated'])

    def test_live_ticks_match_recording_and_retry_is_idempotent(self):
        created = self.client.post('/api/sessions', json={'scenario': SCENARIO_ID, 'seed': 47})
        self.assertEqual(created.status_code, 201)
        starting = created.json()
        self.assertEqual(starting['frame']['tick'], 0)
        self.assertEqual(starting['frame']['metrics']['messages'], 0)
        url = f"/api/sessions/{starting['session']}/tick"
        self.assertEqual(self.client.post(url, json={'tick': 2}).status_code, 409)
        recorded = self.client.get('/api/run').json()
        for tick in range(1, 49):
            update = self.client.post(url, json={'tick': tick}).json()
            self.assertEqual(update['frame'], recorded['frames'][tick])
            self.assertEqual(update['messages'], [packet for packet in recorded['messages'] if packet['tick'] == tick])
            self.assertEqual(update['traces'], [trace for trace in recorded['traces'] if trace['tick'] == tick])
            if tick == 1:
                self.assertEqual(self.client.post(url, json={'tick': tick}).json(), update)

    def test_configured_crews_work_in_parallel_and_replay_with_the_same_identity(self):
        staffing = {'medical_units': 3, 'rescue_units': 3}
        start = self.client.post('/api/sessions', json=staffing).json()
        run = self.client.get('/api/run', params=staffing).json()
        self.assertEqual(start['frame'], run['frames'][0])
        roster = run['frames'][0]['agents']
        self.assertEqual(len(roster), 11)
        self.assertEqual(len({tuple(agent['pos']) for agent in roster.values()}), 11)
        self.assertIn('medical-3', roster)
        self.assertIn('rescue-3', roster)
        update = self.client.post(f"/api/sessions/{start['session']}/tick", json={'tick': 1}).json()
        self.assertEqual(update['frame'], run['frames'][1])
        self.assertEqual({trace['unit'] or trace['agent'] for trace in update['traces']}, set(roster))
        self.assertGreaterEqual(max(sum(group['status'] == 'in_transit' for group in frame['groups'])
                                    for frame in run['frames']), 2)
        for frame in run['frames']:
            for role in ('medical', 'rescue'):
                claims = [agent['group_id'] for unit, agent in frame['agents'].items()
                          if unit.startswith(role) and agent['group_id']]
                self.assertEqual(len(claims), len(set(claims)))
            for site in frame['shelters']:
                self.assertLessEqual(site['reserved'] + site['occupancy'], site['capacity'])
        packets = run['messages']
        self.assertTrue(any(packet['sender_unit'] for packet in packets))
        self.assertTrue(any(packet['receiver_unit'] for packet in packets if packet['payload']['topic'] == 'capacity_reserved'))
        self.assertEqual(self.client.post('/api/sessions', json={'rescue_units': 0}).status_code, 422)
        self.assertEqual(self.client.get('/api/run', params={'medical_units': 4}).status_code, 422)
        baseline = self.client.get('/api/run', params={**staffing, 'baseline': True}).json()
        self.assertEqual(set(baseline['frames'][0]['agents']), BASELINE_ROLES)

    def test_custom_fire_origin_is_shared_by_live_runs_and_replays(self):
        origin = self.world.frames[0]['agents']['scout']['pos']
        query = ','.join(map(str, origin))
        start = self.client.post('/api/sessions', json={'origin': origin})
        self.assertEqual(start.status_code, 201)
        session = start.json()
        self.assertEqual([cell['pos'] for cell in session['frame']['fire']], [list(origin)])
        self.assertEqual(session['frame']['metrics']['hazards'], 1)
        repeat = self.client.get('/api/run', params={'origin': query}).json()
        self.assertEqual(repeat['origin'], list(origin))
        self.assertEqual(repeat['frames'][0], session['frame'])
        update = self.client.post(f"/api/sessions/{session['session']}/tick", json={'tick': 1}).json()
        self.assertEqual(update['frame'], repeat['frames'][1])
        self.assertEqual(self.client.get('/api/run').json()['frames'][0]['metrics']['hazards'], 4)
        baseline = self.client.get('/api/run', params={'origin': query, 'baseline': True}).json()
        self.assertEqual(baseline['frames'][0]['fire'], repeat['frames'][0]['fire'])
        evaluation = self.client.get('/api/evaluate', params={'origin': query, 'trials': 2}).json()
        self.assertEqual(evaluation['origin'], list(origin))
        for roster, recording in [('full', repeat), ('baseline', baseline)]:
            self.assertEqual(evaluation['rows'][0][roster]['hazards'], recording['frames'][-1]['metrics']['hazards'])
        self.assertEqual(self.client.post('/api/sessions', json={'origin': [-1, 500]}).status_code, 422)
        self.assertEqual(self.client.get('/api/run', params={'origin': '999,999'}).status_code, 422)
        self.assertEqual(self.client.get('/api/run', params={'origin': 'invalid'}).status_code, 422)

    def test_selected_fire_spreads_through_existing_patches(self):
        origin = (14, 14)
        run = simulate(SCENARIO_ID, 47, baseline=True, origin=origin)
        self.assertEqual([patch['pos'] for patch in run.frames[0]['fire']], [origin])
        new_patches = []
        for previous, frame in zip(run.frames, run.frames[1:]):
            burning = {patch['pos'] for patch in previous['fire']}
            added = [patch for patch in frame['fire'] if patch['pos'] not in burning]
            self.assertLessEqual(len(added), 1)
            for patch in added:
                source = patch['source']
                self.assertIn(source, burning)
                self.assertIn(patch['pos'], {*SPREAD_LINKS[source], *run.roads[source]})
            new_patches.extend(added)
        self.assertEqual(new_patches[0]['source'], origin)
        self.assertTrue(any(patch['source'] != origin for patch in new_patches))
        self.assertGreater(len(run.frames[12]['fire']), 2)
        cleared = World(SCENARIO_ID, 47, False, origin)
        cleared.fire.clear()
        cleared.advance_hazard()
        self.assertFalse(cleared.fire)

    def test_random_incidents_receive_a_local_scout_and_ground_response(self):
        network, _ = NETWORKS[SCENARIO_ID]
        rng = Random(223901)
        for col, row in ((0, 0), (1, 0), (0, 1), (1, 1)):
            candidates = [pos for pos in sorted(network) if
                          int(point(pos)[0] * 2 / artwork['width']) == col and
                          int(point(pos)[1] * 2 / artwork['height']) == row]
            origin = rng.choice(candidates)
            with self.subTest(origin=origin):
                run = simulate(SCENARIO_ID, rng.randrange(1_000_001), origin=origin)
                deployed = [agent['pos'] for agent in run.frames[0]['agents'].values()]
                self.assertNotIn(origin, deployed)
                self.assertEqual(len(set(deployed)), len(ACTIVE))
                self.assertEqual(run.frames[1]['agents']['scout']['target'], origin)
                self.assertTrue(any(trace.agent == 'scout' and trace.tick == 1 and trace.action == 'Investigate fire alert' for trace in run.traces))
                report = next(message for message in run.messages if message.sender == 'scout'
                              and message.payload.location == origin and message.payload.topic in {'fire_sighting', 'road_blocked'})
                dispatch = next(message for message in run.messages if message.payload.topic == 'suppress_fire' and message.payload.location == origin)
                self.assertEqual(dispatch.correlation_id, report.id)
                self.assertLessEqual(dispatch.tick, 3)
                self.assertTrue(any(frame['agents']['fire']['status'] == 'Suppressing' for frame in run.frames[1:9]))
                self.assertNotIn(origin, run.fire)

    def test_scout_uses_simulated_calls_and_holds_when_the_queue_is_empty(self):
        world = World(SCENARIO_ID, 47, False)
        world.fire.clear()
        world.calls.clear()
        # Start outside C-01's scan radius so its tick-2 call precedes discovery.
        world.agents['scout'].pos = world.sites['West Relief Point'].pos
        initial = world.agents['scout'].pos
        scout(world)
        self.assertEqual(world.agents['scout'].pos, initial)
        self.assertIsNone(world.agents['scout'].target)
        self.assertEqual(world.traces[-1].action, 'Hold position')

        world.tick = 1
        closure = max(world.roads, key=lambda pos: len(world.path(initial, pos, airborne=True)))
        world.fire[closure] = .9
        scout(world)
        self.assertEqual(world.agents['scout'].target, closure)
        self.assertEqual(world.traces[-1].action, 'Investigate road closure alert')

        world.tick = 2
        scout(world)
        group = world.groups['C-01']
        self.assertEqual(world.agents['scout'].target, group.pos)
        self.assertEqual(world.traces[-1].action, 'Investigate civilian alert')
        for _ in range(20):
            if group.seen:
                break
            scout(world)
        self.assertTrue(group.seen)
        self.assertEqual(world.calls[group.id].status, 'confirmed')
        self.assertTrue(any(message.payload.group_id == group.id and message.payload.topic == 'civilian_sighting'
                            for message in world.messages))
        world.fire.clear()
        scout(world)
        self.assertEqual(next(call.status for call in world.calls.values() if call.kind == 'closure'), 'clear')
        self.assertIsNone(world.agents['scout'].target)

    def test_medical_rebooks_when_an_assigned_shelter_route_closes(self):
        world = World(SCENARIO_ID, 47, False)
        group = world.groups['C-01']
        group.status = 'in_transit'
        world.agents['medical'].group_id = group.id
        destination = 'Shaukat Khanum'
        first = world.sites[destination]
        first.reserved[group.id] = group.size
        world.fire = {first.pos: .9}
        pickup = world.send('medical', 'shelter', 'query', 'Check places', 'capacity_check', group_id=group.id,
                            people=group.size, location=world.agents['medical'].pos)
        world.queries.add(pickup.id)
        world.send('shelter', 'medical', 'inform', 'Places reserved', 'capacity_reserved', reply=pickup,
                   group_id=group.id, site_id=destination, location=first.pos)
        medical(world)
        rebook = world.messages[-1]
        self.assertEqual(rebook.payload.reason, 'Reserved route blocked')
        self.assertNotEqual(rebook.correlation_id, pickup.id)
        shelter(world)
        self.assertNotIn(group.id, first.reserved)
        replacement = world.messages[-1]
        self.assertEqual(replacement.payload.topic, 'capacity_reserved')
        self.assertNotEqual(replacement.payload.site_id, destination)
        self.assertEqual(replacement.correlation_id, rebook.id)
        medical(world)
        self.assertEqual(world.agents['medical'].target, replacement.payload.location)

    def test_johar_town_is_the_active_map_and_ground_units_follow_its_roads(self):
        self.assertEqual([item['id'] for item in self.client.get('/api/catalog').json()['scenarios']], [SCENARIO_ID])
        for retired in ('crosswind', 'harbor', 'ember'):
            self.assertEqual(self.client.post('/api/sessions', json={'scenario': retired, 'seed': 47}).status_code, 422)
        network, artwork = NETWORKS[SCENARIO_ID]
        self.assertIn('OpenStreetMap', artwork['source'])
        campus = next(label for label in artwork['labels'] if label['kind'] == 'university')
        self.assertEqual(campus['name'], 'University of Central Punjab')
        self.assertTrue(any(area['kind'] == 'university' for area in artwork['land']))
        west, south, east, north = artwork['bounds']
        x, y = campus['point']
        self.assertAlmostEqual(west + x * (east - west) / artwork['width'], 74.268, places=3)
        self.assertAlmostEqual(north - y * (north - south) / artwork['height'], 31.447, places=3)
        columns = artwork['columns']
        for road in artwork['roads']:
            a, b = road['a'], road['b']
            p, q = (artwork['points'][y * columns + x] for x, y in (a, b))
            self.assertEqual(road['path'][0], p)
            self.assertEqual(road['path'][-1], q)
        for before, after in zip(self.world.frames, self.world.frames[1:]):
            for role, state in after['agents'].items():
                old_pos = before['agents'][role]['pos']
                if role == 'scout' or old_pos == state['pos']:
                    continue
                self.assertIn(state['pos'], network[old_pos])
                self.assertEqual(state['route'][0], state['pos'])
                for current, following in zip(state['route'], state['route'][1:]):
                    self.assertIn(following, network[current])

    def test_agent_reference_covers_roles_and_protocol_without_starting_a_run(self):
        existing_runs = set(live_runs)
        response = self.client.get('/api/agent-directory')
        self.assertEqual(response.status_code, 200)
        directory = response.json()
        self.assertEqual(set(live_runs), existing_runs)
        self.assertEqual({entry['id'] for entry in directory['agents']}, {profile.id for profile in PROFILES})
        for entry in directory['agents']:
            self.assertTrue(entry['deployment'])
            self.assertEqual(entry['baseline'], entry['id'] in BASELINE_ROLES)
            self.assertEqual(entry['schedule_order'], ACTIVE.index(entry['id']) + 1)
            source = entry['implementation']
            self.assertEqual(source['path'], f"server/agents/{entry['id']}.py")
            self.assertIn(f"def {entry['id']}(world: World", source['source'])
            self.assertGreater(source['first_line'], 0)
            policy_path = Path(__file__).resolve().parents[2] / source['path']
            module = policy_path.read_text(encoding='utf-8').splitlines()
            offset = source['first_line'] - 1
            self.assertEqual(source['source'].splitlines(), module[offset:offset + len(source['source'].splitlines())])
            self.assertGreaterEqual(len(entry['decision_flow']), 3)
            self.assertEqual([action['name'] for action in entry['actions']], entry['tools'])
            for action in entry['actions']:
                self.assertTrue(action['description'].endswith('.'))
                offset = action['first_line'] - source['first_line']
                lines = action['source'].splitlines()
                excerpt = source['source'].splitlines()[offset:offset + len(lines)]
                self.assertGreater(len(lines), 1)
                self.assertEqual(action['source'], dedent('\n'.join(excerpt)).rstrip())
        messages = [Message.model_validate(message) for message in directory['messages']]
        self.assertEqual({(message.sender, message.receiver, message.type) for message in messages},
                         {(sender, receiver, type) for sender, receiver, type, _ in RELATIONSHIPS})
        self.assertTrue(all(message.correlation_id in {sample.id for sample in messages} for message in messages))

    def test_mcp_manifest_tools_resources_guardrails_and_benchmark(self):
        manifest_resp = self.client.get('/api/mcp/manifest')
        self.assertEqual(manifest_resp.status_code, 200)
        manifest = manifest_resp.json()
        self.assertEqual(manifest['protocolVersion'], '2025-03-26')
        self.assertEqual(manifest['serverInfo']['name'], 'sentinel-abm-mcp')
        self.assertEqual(len(manifest['tools']), 5)
        self.assertEqual(len(manifest['resources']), 4)
        self.assertEqual(len(manifest['prompts']), 3)

        # 1. inspect_agent_cot
        cot_resp = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'inspect_agent_cot',
            'arguments': {'seed': 47, 'agent': 'fire', 'tick': 6},
        })
        self.assertEqual(cot_resp.status_code, 200)
        cot = cot_resp.json()
        self.assertEqual(cot['jsonrpc'], '2.0')
        self.assertEqual([s['stage'] for s in cot['result']['steps']],
                         ['Perceive', 'Memory', 'Guardrail', 'Reasoning', 'Action', 'FIPA'])

        # 2. evaluate_guardrails
        guard_resp = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'evaluate_guardrails',
            'arguments': {'seed': 47},
        })
        self.assertEqual(guard_resp.status_code, 200)
        guard = guard_resp.json()['result']
        self.assertEqual(guard['total'], 7)
        self.assertEqual(guard['passed'], 7)
        self.assertTrue(guard['all_passed'])

        # 3. inspect_agent_memory
        mem_resp = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'inspect_agent_memory',
            'arguments': {'seed': 47, 'agent': 'command', 'tick': 8},
        })
        self.assertEqual(mem_resp.status_code, 200)
        mem = mem_resp.json()['result']
        self.assertEqual(set(mem.keys()) >= {'working', 'episodic', 'semantic', 'blackboard'}, True)

        # 4. query_shortest_route
        route_example = next(t['exampleArgs'] for t in manifest['tools'] if t['name'] == 'query_shortest_route')
        route_resp = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'query_shortest_route',
            'arguments': route_example,
        })
        self.assertEqual(route_resp.status_code, 200)
        route = route_resp.json()['result']
        self.assertTrue(route['reachable'])
        self.assertGreater(route['hops'], 0)
        self.assertGreater(route['distance_meters'], 0)

        # 5. check_shelter_capacity
        shelter_resp = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'check_shelter_capacity',
            'arguments': {'seed': 47, 'tick': 12},
        })
        self.assertEqual(shelter_resp.status_code, 200)
        self.assertEqual(len(shelter_resp.json()['result']['shelters']), 3)

        # All 4 MCP resources
        for resource in manifest['resources']:
            res_resp = self.client.post('/api/mcp/call', json={
                'method': 'resources/read', 'uri': resource['uri'],
            })
            self.assertEqual(res_resp.status_code, 200, resource['uri'])
            self.assertEqual(res_resp.json()['result']['uri'], resource['uri'])

        # Guardrail 422 rejections (unknown agent, out-of-range tick, negative seed, unknown URI)
        bad_agent = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'inspect_agent_cot',
            'arguments': {'seed': 47, 'agent': 'Rogue-Agent', 'tick': 5},
        })
        self.assertEqual(bad_agent.status_code, 422)
        self.assertIn('guardrail', bad_agent.json())

        bad_tick = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'inspect_agent_cot',
            'arguments': {'seed': 47, 'agent': 'fire', 'tick': 999},
        })
        self.assertEqual(bad_tick.status_code, 422)

        bad_seed = self.client.post('/api/mcp/call', json={
            'method': 'tools/call', 'name': 'evaluate_guardrails',
            'arguments': {'seed': -5},
        })
        self.assertEqual(bad_seed.status_code, 422)

        bad_uri = self.client.post('/api/mcp/call', json={
            'method': 'resources/read', 'uri': 'sentinel://forbidden/secret',
        })
        self.assertEqual(bad_uri.status_code, 422)

        # Reasoning benchmark endpoint
        bench_resp = self.client.get('/api/course/reasoning-benchmark', params={'seed': 47})
        self.assertEqual(bench_resp.status_code, 200)
        bench = bench_resp.json()
        self.assertEqual(bench['seed'], 47)
        self.assertEqual(bench['full_roster']['evacuated'], 24)
        self.assertGreater(bench['deltas']['exposure_reduction_pct'], 80.0)


if __name__ == '__main__':
    unittest.main()
