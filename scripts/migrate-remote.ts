import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

function loadEnvFileIfPresent(filePath: string) {
  if (!existsSync(filePath)) return;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFileIfPresent(path.resolve('.env.prod')); // optional: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID

Object.assign(process.env, {
  NODE_ENV: 'production',
  PAYLOAD_REMOTE_D1: 'true',
  PAYLOAD_RUN_MIGRATIONS: 'true',
});

async function main() {
  const { getPayload } = await import('payload');
  const { default: config } = await import('../src/payload.config');

  const payload = await getPayload({ config });
  try {
    console.log('[migrate:remote] Remote D1 migrations are up to date.');
  } finally {
    await payload.db.destroy?.();
  }
}

main().catch((err) => {
  console.error('[migrate:remote] Failed:', err);
  process.exit(1);
});
