import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { resolve } from 'node:path';

const ready = async () =>
  fetch('http://127.0.0.1:8025/readyz', { signal: AbortSignal.timeout(1200) })
    .then((r) => r.ok)
    .catch(() => false);
if (!(await ready())) {
  const bundled = resolve('.local/mailpit/mailpit.exe');
  const binary = process.platform === 'win32' && existsSync(bundled) ? bundled : 'mailpit';
  const server = spawn(
    binary,
    ['--listen', '127.0.0.1:8025', '--smtp', '127.0.0.1:1025', '--max', '100'],
    { windowsHide: true, detached: true, stdio: 'ignore' },
  );
  let failed = false;
  server.on('error', () => {
    failed = true;
  });
  server.unref();
  for (let i = 0; i < 25 && !failed && server.exitCode === null; i++) {
    if (await ready()) break;
    await wait(200);
  }
  if (!(await ready()))
    throw Error('Install Mailpit on PATH or in .local/mailpit before starting local email.');
}
console.log('Local inbox at http://127.0.0.1:8025');
