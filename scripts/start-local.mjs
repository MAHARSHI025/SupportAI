import { execFileSync } from 'node:child_process';

// This command is specific to the optional Windows development setup.
// MongoDB starts independently as a Windows service.
if (process.platform !== 'win32') {
  throw new Error('Start your native services directly, then run pnpm db:check.');
}

const start = `
cd /
pg_ctlcluster 16 main status >/dev/null || pg_ctlcluster 16 main start
service redis-server status >/dev/null || service redis-server start
pg_isready -h 127.0.0.1 -p 5433 -U supportflow -d supportflow
`;
execFileSync('wsl.exe', ['-d', 'SupportFlow-Alpha', '-u', 'root', '--exec', 'bash', '-se'], {
  input: start,
  stdio: ['pipe', 'inherit', 'inherit'],
  timeout: 60000,
});
