# Sentinel AI implementation plan

This is one integrated build. The simulation, browser views, and verification share the same typed records from the start.

## Build prompts

| Workstream | Implementation prompt |
| --- | --- |
| Simulation | Build a reproducible urban rescue model with a seeded hazard, a road graph, civilian state, route validity, seven specialized roles, and explicit effects applied by the simulation. Evaluate decisions through a LangGraph tick graph. |
| Agent inspection | Render the actual role instruction, observations, applicable rules, selected action, and result for every role. Show tool boundaries, agent memory, and typed relationships. Explain the trace as a structured decision record. |
| Communication | Record each message with performative, sender, receiver, tick, correlation identifier, and typed payload. Visualize participant relationships and replay concrete exchanges. |
| Desktop UI | Design a 1920 × 1080 mission console around the operational map. Use translucent chrome, restrained color, animated SVG signals, and keyboard-operable controls. |
| Evaluation | Compare paired seeded runs with full and baseline rosters. Surface evacuation counts, hazard exposure, and communication volume with definitions and reproducible settings. |
| Verification | Run backend checks and a production build. Walk through the map, all seven agent profiles, message filtering, replay controls, and evaluation in a desktop browser. |

## Design system

Ink `#0a111c`, midnight glass `#111b29`, slate `#26364a`, fog `#a1b0c2`, signal mint `#58e7c1`, and heat amber `#ff9868`. Use Space Grotesk for headings, Inter for interface text, and a monospace face for ticks, agent IDs, and payloads. Keep navigation, titles, and readings left aligned.

```text
┌ Sidebar ┐ ┌ Persistent scenario controls and run status ───────────────────────┐
│ Operate │ │ Title and action controls                                         │
│ Inspect │ │ Consequential mission metrics                                     │
│ Message │ │ Live schematic map                     │ Agent roster             │
│ Evaluate│ │ Timeline and latest signal             │ System events            │
└─────────┘ └───────────────────────────────────────────────────────────────────┘
```

The animated city diagram anchors Operations. Agent Lab uses a registry and inspection surface. Message Flow uses a network, filters, and packet detail. Evaluation is a paired experiment surface. Use motion on changing hazards, active signal connections, and playback, with reduced-motion support.
