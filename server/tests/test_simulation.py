import unittest

from fastapi.testclient import TestClient

from server.api import app, live_runs, simulate
from server.catalog import PROFILES, RELATIONSHIPS
from server.districts import NETWORKS
from server.world import ACTIVE, BASELINE_ROLES, Message


class SimulationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.world = simulate('ember', 47)
        cls.client = TestClient(app)

    def test_seeded_replay_and_every_role_has_a_trace(self):
        replay = simulate('ember', 47)
        self.assertEqual(replay.frames, self.world.frames)
        self.assertEqual(replay.messages, self.world.messages)
        self.assertEqual(len(self.world.frames), 49)
        for profile in PROFILES:
            ticks = [trace.tick for trace in self.world.traces if trace.agent == profile.id]
            self.assertEqual(ticks, list(range(1, 49)))
            self.assertTrue(profile.prompt and profile.perceives and profile.tools)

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

    def test_live_ticks_match_recording_and_retry_is_idempotent(self):
        created = self.client.post('/api/sessions', json={'scenario': 'ember', 'seed': 47})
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

    def test_ground_units_use_distinct_roads_and_harbor_bridges(self):
        signatures = []
        for district, (network, artwork) in NETWORKS.items():
            signatures.append({frozenset((road['a'], road['b'])) for road in artwork['roads']})
            columns = artwork['columns']
            for road in artwork['roads']:
                a, b = road['a'], road['b']
                p, q = (artwork['points'][y * columns + x] for x, y in (a, b))
                if a[0] == b[0]:
                    self.assertEqual(p[0], q[0])
                if a[1] == b[1]:
                    self.assertEqual(p[1], q[1])
            snapshot = simulate(district, 47)
            for before, after in zip(snapshot.frames, snapshot.frames[1:]):
                for role, state in after['agents'].items():
                    if role == 'scout':
                        continue
                    old_pos = before['agents'][role]['pos']
                    if old_pos != state['pos']:
                        self.assertIn(state['pos'], network[old_pos])
        self.assertEqual(len({frozenset(signature) for signature in signatures}), 3)
        harbor = NETWORKS['harbor'][1]
        crossing = [road for road in harbor['roads'] if (road['a'][0] < 7) != (road['b'][0] < 7)]
        self.assertEqual(len(crossing), 3)
        self.assertTrue(all(road['kind'] == 'bridge' for road in crossing))

    def test_agent_reference_covers_roles_and_protocol_without_starting_a_run(self):
        existing_runs = set(live_runs)
        response = self.client.get('/api/agent-directory')
        self.assertEqual(response.status_code, 200)
        directory = response.json()
        self.assertEqual(set(live_runs), existing_runs)
        self.assertEqual({entry['id'] for entry in directory['agents']}, {profile.id for profile in PROFILES})
        for entry in directory['agents']:
            self.assertEqual(entry['baseline'], entry['id'] in BASELINE_ROLES)
            self.assertEqual(entry['schedule_order'], ACTIVE.index(entry['id']) + 1)
            source = entry['implementation']
            self.assertIn(f"def {entry['id']}(world: World):", source['source'])
            self.assertGreater(source['first_line'], 0)
        messages = [Message.model_validate(message) for message in directory['messages']]
        self.assertEqual({(message.sender, message.receiver, message.type) for message in messages},
                         {(sender, receiver, type) for sender, receiver, type, _ in RELATIONSHIPS})
        self.assertTrue(all(message.correlation_id in {sample.id for sample in messages} for message in messages))


if __name__ == '__main__':
    unittest.main()
