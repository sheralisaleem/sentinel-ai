import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';

const origin = 'http://127.0.0.1:8000';
const processes = new Set();
let shuttingDown = false;

function finish(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = code;
  for (const child of processes) child.kill();
}

function launch(command, args) {
  const child = spawn(command, args, { stdio: 'inherit' });
  processes.add(child);
  child.on('error', error => { console.error(error.message); finish(1); });
  child.on('exit', code => { processes.delete(child); finish(code ?? 1); });
}

process.on('SIGINT', () => finish(0));
process.on('SIGTERM', () => finish(0));

if (!process.env.SENTINEL_API_ORIGIN) {
  launch('uv', ['run', 'uvicorn', 'server.api:app', '--host', '127.0.0.1', '--port', '8000']);
  let healthy = false;
  for (let attempt = 0; attempt < 240 && !shuttingDown; attempt++) {
    healthy = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(500) }).then(response => response.ok).catch(() => false);
    if (healthy) break;
    await setTimeout(250);
  }
  if (!healthy && !shuttingDown) { console.error('The simulation API did not start.'); finish(1); }
}

if (!shuttingDown) launch(process.execPath, ['node_modules/next/dist/bin/next', process.argv[2] ?? 'dev', ...process.argv.slice(3)]);
