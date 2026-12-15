# Sentinel AI

**An agent-based emergency response simulator set in Johar Town, Lahore.**

Start a fire on a mapped street and follow the response from the first emergency call to the last shelter intake. A Scout verifies reports, Command dispatches specialists, Rescue and Medical hand off civilian groups, and Suppression and Logistics work to reopen roads. Every move, dispatch, and admission can be inspected in the recording.

![Sentinel AI Operations showing Medical following a street route toward the Shaukat Khanum roadside intake, with emergency calls, evacuation stages, and the response team visible around the map.](docs/operations.png)

[Quick start](#quick-start) · [Live demo](#run-a-live-demo) · [Agent roles](#agent-roles) · [Experiments](#run-an-experiment) · [Architecture](#architecture) · [API](#api) · [Map data](#map-data-and-attribution)

## Quick start

Install **Node.js 22+** with npm, **Python 3.11+**, and [uv](https://docs.astral.sh/uv/getting-started/installation/). Run these commands in a terminal.

```sh
git clone https://github.com/sheralisaleem/sentinel-ai.git
cd sentinel-ai
npm ci
uv sync --locked
npm run dev
```

Open [Operations on localhost](http://localhost:3000). The launcher starts Next.js on port **3000** and FastAPI on port **8000**. Press `Ctrl+C` in the terminal to stop both services. The simulator uses local policies and bundled map assets, so it needs no API keys or external map tiles.

For a production build, run `npm run build` and then `npm start`. See [howtorun.md](howtorun.md) for setup, alternate ports, and troubleshooting.

## What you can do

| View | What to explore |
| --- | --- |
| [Operations](http://localhost:3000/) | Choose a fire origin, start the live simulation, track the emergency call queue and shelter capacity, and follow individual crews across the district. |
| **Presenter mode** | Start a separate live run inside Operations. Follow one civilian group through sighting, rescue, transport, and shelter arrival. Use the saved replay of the same setup if the live run stalls. |
| [Agent Lab](http://localhost:3000/agents) | Browse all seven roles, their observations and memory, decision flow, relationships, and example messages. Select an available action to see what it does and the Python excerpt that implements it. |
| [Message Flow](http://localhost:3000/messages) | Replay one civilian group's handoff as an animated sequence diagram using the current run settings. Play or step through individual messages, open the full log, or inspect the selected packet and its conversation. |
| [Evaluation](http://localhost:3000/evaluation) | Run paired experiments, replay a full and baseline run on a shared timeline, compare metrics across seeds, and export a CSV. |

Operations interpolates movement between recorded ticks, animates the spreading fire and evacuation handoffs, and adds readable event popups as new information arrives. On a wide district view, emergency calls and evacuation status sit beside the city. When space is limited, at closer zooms, or in 3D, open **Calls & evacuation** on the map. Choose **Light**, **Dark**, or **System** from the theme menu. The interface also supports reduced motion.

### Map and playback controls

| Control | What it does |
| --- | --- |
| **Fullscreen** and **Mission panel** | Use the controls beside the run status to enter fullscreen or expand the map by hiding the panel. Press Escape to exit fullscreen. Presenter mode includes the narration and chapter controls in fullscreen. |
| **3D view** | Drag to rotate or use the Orbit and Tilt sliders. Shift-drag to pan. Select **2D map** to return to the north-up overview. The 3D view needs WebGL. Fire placement and Agent view use the 2D surface. |
| **Run settings** | Choose a random seed and 1–3 Rescue crews and 1–3 Medical units before starting. Extra crews get separate map positions, assignments, and decision traces. |
| **Set fire origin** | Pick a location on the map. The simulator snaps to a modeled road position and uses it as the opening report. **Use default** restores the preset incident sites. |
| **Response area** and **UCP** | Frame the response deployments or zoom in on the University of Central Punjab campus. Drag to pan. With keyboard focus on the map, the arrow keys pan or move the fire-origin cursor. |
| **Cinema** and **Signals** | Follow the action automatically or inspect messages drawn between agents. Blue shows reports, amber shows requests and offers, green shows acceptance, red shows refusal and purple shows confirmation. |
| **End run** and **Results** | Finish at the selected tick, or let the simulation stop automatically. Review group handoffs, activity, and resources. Select a tick to replay it or download the full JSON report. |
| **Start run**, **Pause run**, and the timeline | Let the exercise advance continuously, step through recorded ticks, or replay it. Playback ranges from 0.5× to 16×. The speaker button controls the opening alert sound. |
| **Auto focus** and **Agent view** | Select a responder to follow its route and inspect its current decision. **Agent view** shows that unit’s reported locations and messages at its turn. |
| **Why this decision** and **Trace outcome** | See the observed inputs, applied rule, selected action, and result. Follow linked packets or milestone steps back to the policy that produced them. |

## Run a live demo

Allow **4–6 minutes** for the walkthrough.

1. **0:00–0:45** · Open Operations with seed **47**, the preset fire sites, and one Rescue and one Medical unit. Point out UCP, the three roadside shelter intakes, and the call queue. Show **Set fire origin** if you want to demonstrate a different starting incident.
2. **0:45–2:00** · Select **Start demo**. Follow the Scout’s first reports and the handoff from Rescue to Medical. Explain how the calls, unit routes, and shelter reservations appear as the agents act.
3. **2:00–3:00** · Revisit a recorded chapter and open **Show outcome trace**. Walk from the Scout’s observation through the dispatch, pickup offer, capacity reservation, and confirmed arrival for the featured group.
4. **3:00–4:00** · Open Scout or Medical in **Agent Lab**. Select an action and show the exact policy code. Use **Why this decision** in Operations to connect that rule to a particular tick.
5. **4:00–5:00** · Switch to **Evaluation** and play the same seed in both rosters. Compare evacuations, closures reopened, hazard exposure, and message volume.

Presenter mode uses the currently configured seed, fire origin, and crew counts. Chapters appear as the featured group reaches each stage. If it stalls, **Use saved replay** continues from a recording of the same setup. **Exit demo** returns to the original Operations session.

All six groups start on main roads at positions fixed across seeds. C-03 starts about 79 metres from a preset fire. With a custom origin, the closest group keeps its position if it is within 120 metres and off the fire itself. Otherwise, it starts at the nearest available main-road point, which can be farther than 120 metres.

With the default setup at seed 47, the Scout finds **C-01** at tick 1. Rescue offers pickup and Medical reserves space at tick 7. Shelter confirms five arrivals at Shaukat Khanum at tick 13.

## Agent roles

The full response has **7–11 units**, with one unit in each of five coordinating or support roles and configurable Rescue and Medical teams. The role prompts in Agent Lab describe the rules implemented by the Python policies. The decision traces are structured records of those policies in action.

| Role | What it observes | What it does |
| --- | --- | --- |
| **Scout Drone** · `UAV-01` | Open emergency calls and civilians, fires, or closures within local scan range | Flies to the highest-priority report, verifies what it can see, and informs Command. Holds position when the queue is empty. |
| **Ground Commander** · `CMD-01` | Verified reports and previously issued assignments | Dispatches rescuers in severity order and assigns Suppression to newly reported hazards. |
| **Fire Suppression Unit** · `FIR-01` | Assigned fire sites, road access, and tank level | Approaches from an open neighboring junction, uses water, reports reopened roads, and requests refills. |
| **Logistics Unit** · `LOG-01` | Refill requests, the fire crew’s location, and remaining stock | Finds a reachable meeting point and delivers water from finite reserves. |
| **Search and Rescue Crew** · `SAR-01` | Dispatched groups, severity, route access, and peer claims | Reaches and extracts a uniquely assigned group, then offers it to Medical for pickup. |
| **Medical Unit** · `MED-01` | Pickup offers, simulated priorities, roads, and shelter replies | Claims a pickup, collects the group, requests places, and rebooks if the reserved route closes. |
| **Shelter Coordinator** · `SHL-01` | Capacity queries, occupancy, reserved places, and arrivals | Reserves a reachable roadside intake with space and confirms admission after arrival. |

The Scout is dispatched by simulated fire, civilian, and closure reports. It can traverse up to three air links each turn. Its scan sees civilians within **320 m** and fires or road closures within **220 m**. Ground units travel over the district’s road graph. A fire with intensity **0.68** or higher blocks entry at its junction, which can force units to detour or request a different shelter.

### Follow an evacuation

```mermaid
sequenceDiagram
    participant Scout
    participant Command
    participant Rescue
    participant Medical
    participant Shelter
    Scout->>Command: Inform · report civilians
    Command->>Rescue: Request · extract the group
    Rescue->>Medical: Propose · group ready for pickup
    Medical->>Rescue: Agree · pickup accepted
    Medical->>Shelter: Query · reserve places
    Shelter->>Medical: Inform · return the destination
    Shelter->>Medical: Confirm · group admitted after arrival
```

Groups progress from **trapped** to **extracted**, **in transport**, and **evacuated**. Reservations hold places for a group until the chosen destination changes or the group arrives. The evacuation count rises only when the group reaches shelter.

Packets contain a tick, sender, receiver, performative, topic, payload, and correlation ID. The performatives are `inform`, `request`, `query`, `propose`, `agree`, `refuse`, and `confirm`. Role IDs identify policy types. Individual crew IDs identify participants when several crews share a role.

## Run an experiment

**Evaluation** compares two configurations on consecutive seeds. Each pair shares the initial map, ignition setup, and civilian groups.

| Configuration | Composition and rules |
| --- | --- |
| **Full response** | All seven role types with the configured Rescue and Medical counts. Extraction, transport, suppression, resupply, and capacity coordination use specialist handoffs. |
| **Three-role baseline** | One Command, one Scout, and one Medical unit. Medical handles extraction and chooses a reachable shelter directly. |

Set the seed, crew counts, and optional fire origin in Operations. Open Evaluation, choose **2–24 trial pairs**, and select **Run trials**. Select a seed in **Paired replay** to inspect both districts at the same tick. **Export CSV** includes the scenario, seed, origin, roster, crew counts, and outcomes.

| Measure | Definition |
| --- | --- |
| **Civilians evacuated** | Number of people admitted to a shelter by the final tick. |
| **Hazard cell-ticks** | Sum of active fire sites from tick 1 through each roster’s last tick. A fire active for several ticks contributes once each tick. |
| **Messages exchanged** | Number of typed packets sent during the run. |
| **Road cells reopened** | Number of distinct junctions recorded as reopened by suppression. |

The paired experiment changes both roster composition and coordination rules. To isolate staffing, compare two **full** runs with the same seed and origin and vary just one crew count.

Runs end at full evacuation, after 24 ticks without evacuation progress, or at the configured safety limit (default 240, range 1–480, API parameter `max_ticks`). Progress includes a change in group or shelter state, a road reopening, or Rescue or Medical movement. When no remaining group has an accessible route or sufficient space and no clearance resources remain, the report marks the result as partial. Other inactivity is labelled stalled. Manually ending a run keeps only the selected prefix in the current browser. Message Flow and Evaluation generate independent recordings from the setup.

Paired replay holds a finished roster on its last frame. Cumulative counts depend on run duration, which is included alongside the ending reason in the CSV. The same seed, configuration, map revision, and policy version reproduce the same recording. Changing playback speed changes how the recording is presented.

### Reproducible example

These results use seed **47**, the preset fire origins, and 24 civilians.

| Roster | End tick | Evacuated | First arrival | Hazard cell-ticks | Roads reopened | Messages |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full · 1 Rescue and 1 Medical | 223 | 21 | Tick 13 | 10800 | 7 | 327 |
| Full · 3 Rescue and 3 Medical | 95 | 24 | Tick 13 | 1554 | 7 | 120 |
| Three-role baseline | 240 | 21 | Tick 13 | 21226 | 0 | 318 |

The larger team reaches all six groups. In the other two runs no ground route remains to C-03. These outcomes describe this specific simulated setup.

## Architecture

```mermaid
flowchart LR
    UI["Next.js and React dashboard"] <-->|"Frames, packets, traces"| API["FastAPI"]
    UI --> Render["Three.js city and SVG overlays"]
    API --> Graph["LangGraph tick scheduler"]
    Graph --> World["Seeded world state"]
    Graph --> Policies["Python agent policies"]
    Map["Bundled Johar Town assets"] --> World
    Map --> Render
```

The backend owns the simulation state. Each tick advances the hazard, runs **Scout → Command → Suppression → Logistics → Rescue → Medical → Shelter**, then records a snapshot. Multiple Rescue or Medical units take their turns within their role’s stage. The browser uses the snapshots and route geometry to animate the city and draws its charts, inboxes, and traces from the same recording.

| Path | Where to make changes |
| --- | --- |
| [server/districts.py](server/districts.py) | Scenario setup, street and air networks, shelter placement, and incident deployment. |
| [server/world.py](server/world.py) | State, seeded fire spread, route search, emergency calls, and frame serialization. |
| [server/agents/](server/agents/) | One Python module per agent role, with its decisions and actions. The package registry wires them into the tick scheduler. |
| [server/catalog.py](server/catalog.py) and [server/agent_directory.py](server/agent_directory.py) | Role profiles, packet relationships, simulated triage cards, and Agent Lab code excerpts. |
| [server/api.py](server/api.py) | LangGraph schedule, live sessions, recordings, and paired evaluation. |
| [app/simulation.tsx](app/simulation.tsx) and [app/model.ts](app/model.ts) | Browser run state, playback, and API record types. |
| [app/city-map.tsx](app/city-map.tsx), [app/city-scene.ts](app/city-scene.ts), and [app/fire-layer.tsx](app/fire-layer.tsx) | City rendering, unit markers, routes, landmarks, and fire effects. |
| [public/maps/](public/maps/) and [scripts/](scripts/) | Bundled map sources and import scripts, plus the local app launcher. |

The stack uses **TypeScript, Next.js, React, Three.js, and SVG** for the UI and **Python, FastAPI, Uvicorn, Pydantic, and LangGraph** for the simulation. Live sessions are held in the API process. The app can regenerate recordings from their run settings after a restart.

## API

The API listens on `http://127.0.0.1:8000` by default. The frontend proxies `/api/*` to it. Open [interactive API docs](http://127.0.0.1:8000/docs) while the server is running.

| Method and path | Response |
| --- | --- |
| `GET /api/health` | Service health. |
| `GET /api/catalog` | Scenario, map, roles, scheduler, and communication protocol. |
| `GET /api/agent-directory` | Agent Lab profiles, relationships, example packets, and policy excerpts. |
| `POST /api/sessions` | New live session ID and initial frame. |
| `POST /api/sessions/{session}/tick` | Requested frame, messages, and decision traces. Steps must arrive in order. Retrying an already recorded step returns the same result. |
| `GET /api/run` | Complete recording for the supplied seed, origin, and crew counts. Add `baseline=true` for the three-role run. |
| `GET /api/evaluate` | Full and baseline metrics for each matched seed, plus averages. |

For a complete recording, paste this URL in a browser while the simulator is running.

```text
http://localhost:3000/api/run?scenario=johar-town&seed=47&medical_units=2&rescue_units=2
```

To step a live session from PowerShell, create it with the same options and request tick 1.

```powershell
$api = 'http://127.0.0.1:8000/api'
$settings = @{ scenario = 'johar-town'; seed = 47; medical_units = 2; rescue_units = 2 } | ConvertTo-Json
$run = Invoke-RestMethod -Uri "$api/sessions" -Method Post -ContentType 'application/json' -Body $settings
$tick = Invoke-RestMethod -Uri "$api/sessions/$($run.session)/tick" -Method Post -ContentType 'application/json' -Body '{"tick":1}'
$tick.traces
```

Seeds range from **0 to 1,000,000**. A custom origin is a modeled road position `[x, y]` in a session JSON body, or `origin=x,y` in a recording or evaluation URL. Use the map picker to choose a valid origin.

## Development and verification

```sh
uv run python -m unittest discover -s server/tests -v
npm run typecheck
npm run build
```

The backend suite checks seeded replay, live tick retries, packet routing and correlation, fire spread, emergency-call dispatch, parallel crew assignment, road travel, shelter capacity, and rebooking around closures. Browser checks for a UI change should cover live playback, route alignment, narrow layouts, both themes, and reduced motion where applicable.

If you run the services separately, start the API with `uv run uvicorn server.api:app --host 127.0.0.1 --port 8000`. Set `SENTINEL_API_ORIGIN` before starting or building Next.js to point it at an existing API. Setting the variable also tells the launcher to skip starting its own backend. See [howtorun.md](howtorun.md) for the full run guide.

## Map data and attribution

The north-up map covers part of **Johar Town, Lahore**, including Lahore Expo Centre, Emporium Mall, Khokhar Chowk, the **University of Central Punjab**, and **Shaukat Khanum Memorial Cancer Hospital**. West Relief Point, Shaukat Khanum, and East Relief Point have simulated capacities of **10, 10, and 8** and are served by main-road intakes. The Shaukat Khanum intake sits on **Firdousi Avenue** beside the campus.

The simulation uses **3,751 road positions** joined by **5,097 links**. Street geometry, mapped outlines, and landmarks come from **OpenStreetMap** under the ODbL. A separate layer from **Microsoft Global ML Building Footprints** supplies additional building detections under CDLA Permissive 2.0. The browser uses Three.js where WebGL is available and can fall back to 2D street geometry. See the [map data README](public/maps/README.md) for sources, terms, and reproduction commands.

Sentinel AI is a classroom simulation. Its fire spread, severity values, shelter capacities, and intake locations are exercise assumptions. The model uses discrete, bidirectional road links and stylized building heights. Its outputs describe the behavior of the modeled policies under those assumptions.
