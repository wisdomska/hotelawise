// Starts the built Worker locally (wrangler dev, no account needed) and requests a page with a
// cookie. @opennextjs/cloudflare 1.20.18 (via @opennextjs/aws 4.2.0) crashed every request that
// carried any cookie with error 1101, which only real browsers send (DECISIONS D-61).
// Run after `pnpm cf:build`: node scripts/check-worker-cookies.mjs
import { spawn } from 'node:child_process';

const port = 8799;
const dev = spawn('pnpm', ['exec', 'wrangler', 'dev', '--env', 'preview', '--local', '--ip', '127.0.0.1', '--port', String(port)], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
let log = '';
dev.stdout.on('data', (d) => (log += d));
dev.stderr.on('data', (d) => (log += d));
const stop = (code) => {
  dev.kill('SIGTERM');
  process.exit(code);
};

const url = `http://127.0.0.1:${port}/api/health`;
for (let i = 0; i < 60; i++) {
  if (
    await fetch(url).then(
      (r) => r.ok,
      () => false,
    )
  )
    break;
  await new Promise((r) => setTimeout(r, 2000));
}
const plain = await fetch(url).then(
  (r) => r.status,
  () => 0,
);
const withCookie = await fetch(url, { headers: { cookie: 'aw.check=1; other=2' } }).then(
  (r) => r.status,
  () => 0,
);
console.log(`/api/health without cookie: ${plain}, with cookie: ${withCookie}`);
if (plain !== 200 || withCookie !== 200) {
  console.error(`\nWorker cookie check failed. wrangler output:\n${log.slice(-3000)}`);
  stop(1);
}
console.log('Worker cookie check passed.');
stop(0);
