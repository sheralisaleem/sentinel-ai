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

1. In **Operations**, select **Start run**. Use **Pause run** and the tick controls to inspect individual decisions and messages.
2. Select a marker on the map to follow that agent. Expand **Decision trace** to see its observations, applied rule, and evidence.
3. Open **Agent Lab** to browse profiles, example packets, role prompts, and Python policies without starting a run.
4. Use the district menu to try a different street network or repeat a scenario with the same seed. Use **Evaluation** to compare the full and baseline rosters.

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
