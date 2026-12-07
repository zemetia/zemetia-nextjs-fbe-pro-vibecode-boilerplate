// `npm run seed:direct` — seeds an empty site straight into the local Miniflare D1 database.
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

const { totalDocs } = await payload.count({ collection: 'pages', overrideAccess: true });
if (totalDocs > 0) {
  console.error('Content already exists — seeding only runs on an empty site.');
  await exit(1);
}

try {
  await seed(payload, await createLocalReq({}, payload));
  console.warn('Seeded.');
  await exit(0);
} catch (error) {
  console.error('Seeding failed:', error);
  await exit(1);
}
