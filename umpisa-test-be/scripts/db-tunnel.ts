// Opens the tunnel to the umpisa database on the server:
// 127.0.0.1:DB_PORT (this machine) -> db.rnine.dev -> MySQL.
// Downloads the cloudflared program on first run.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { bin, install } from 'cloudflared';

try {
  process.loadEnvFile(); // reads .env from the folder you run npm in
} catch {
  // no .env: fall back to variables already set in the shell
}

const { DB_PORT = '3307', CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET } = process.env;
if (!CF_ACCESS_CLIENT_ID || !CF_ACCESS_CLIENT_SECRET) {
  console.error('db-tunnel: set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET in .env');
  process.exit(1);
}

if (!existsSync(bin)) {
  console.log('db-tunnel: downloading cloudflared...');
  await install(bin);
}

const tunnel = spawn(
  bin,
  ['access', 'tcp', '--hostname', 'db.rnine.dev', '--url', `127.0.0.1:${DB_PORT}`],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      TUNNEL_SERVICE_TOKEN_ID: CF_ACCESS_CLIENT_ID,
      TUNNEL_SERVICE_TOKEN_SECRET: CF_ACCESS_CLIENT_SECRET,
    },
  },
);
console.log(`db-tunnel: MySQL on 127.0.0.1:${DB_PORT}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => tunnel.kill(signal));
tunnel.on('exit', (code) => process.exit(code ?? 0));