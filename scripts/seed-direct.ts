// `npm run seed:direct` — idempotently seeds roles, test accounts, starter pages, and globals
// straight into the local Miniflare D1 database.
// Production mode stops the dev schema push and runs pending migrations.
Object.assign(process.env, { NODE_ENV: 'production' });

import { createLocalReq, getPayload } from 'payload';

import config from '../src/payload.config';
import { seed } from '../src/cms/seed';

const payload = await getPayload({ config });
const exit = async (code: number) => {
  await payload.db.destroy?.();
  process.exit(code);
};

try {
  const includeTestUsers = process.env['SEED_TEST_USERS'] !== 'false';
  const result = await seed(payload, await createLocalReq({}, payload), { includeTestUsers });
  console.warn(
    `Seeded D1 (roles=${result.rolesEnsured}, createdUsers=${result.createdUsers.length}, existingUsers=${result.existingUsers.length}, createdHomePage=${result.createdHomePage}).`,
  );
  await exit(0);
} catch (error) {
  console.error('Seeding failed:', error);
  await exit(1);
}
