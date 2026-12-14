# How to run Sentinel AI

## Requirements

- [Node.js](https://nodejs.org/) 22 or later with npm.
- Python 3.11 or later and [uv](https://docs.astral.sh/uv/getting-started/installation/) on your `PATH`.

Sentinel AI runs locally with seeded simulation policies and requires no API keys.

## Start the development server

From the repository root, run:

```sh
npm ci
uv sync --locked
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The launcher starts Next.js on port 3000 and FastAPI on port 8000. Press `Ctrl+C` in the terminal to stop them.

## Try a run

1. In **Operations**, select **Set fire origin** and click the map to start from one location on the modeled road network. **Start run** sounds the fire alert and sends the Scout directly to the report. Use the speaker in the playback controls to mute the alert. **Use default** restores the preset fire sites.
2. Select a milestone or event popup to open its **Outcome trace**. Click any step to jump to the relevant tick and inspect its rule, action, and result. Select an agent and switch to **Agent view** to inspect its route and reports.
3. Open **Agent Lab** to browse profiles, example packets, role prompts, and Python policies without starting a run.
4. Open **Run settings** to set a seed, one to three Rescue crews, and one to three Medical units. In **Evaluation**, select a seed and use **Play comparison** to replay the full and baseline runs together.
5. Open **Message Flow** to replay a civilian group's messages from the current run settings. Use **Play** or **Next message** to follow each transfer, or select **All messages** to see the full recording. Message replay has its own position and controls.

The Johar Town map is bundled and needs no map API key or external tile requests. It uses 3D rendering when WebGL is available and switches to the same street geometry in 2D otherwise.

**Emergency calls** shows open and resolved simulated reports. Select the Scout’s assignment to follow its route. **Evacuation** tracks people waiting for rescue, ready for pickup, in transport, and at shelter. Wide overviews place these panels beside the map, and narrower or zoomed views place them below it.

## Present a live demo

Choose a seed and crew counts in **Run settings**, then select **Start demo** in Operations. The Sighting, Rescue, Transport, and Shelter arrival chapters become available when the featured group reaches each stage. Click a recorded chapter to revisit it, or let playback continue through the handoffs. Select **Show outcome trace** to connect the arrival back to the Scout’s report.

Once **Use saved replay** becomes available, you can continue from a recording of the same run setup if the live run stalls. **Exit demo** returns to your original Operations run.

## Production build

```sh
npm run build
npm start
```

To run the frontend on a different port, for example 3001, pass `npm run dev -- --port 3001` or `npm start -- --port 3001`.

## Check the installation

```sh
uv run python -m unittest discover -s server/tests
npm run typecheck
```

The [API health endpoint](http://127.0.0.1:8000/api/health) should report `{"status":"ok"}` while the app is running. [Interactive API docs](http://127.0.0.1:8000/docs) are also available.

If the launcher reports a port conflict, stop the app currently using that port and retry. If it cannot find `uv`, check `uv --version` in a new terminal after installation.
