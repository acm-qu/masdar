// Scheduled jobs, run by cPanel cron with the app's env file:
//   node --env-file=<shared/.env> scripts/cron.js hourly   rebuild /data/*.json (refreshes download counts)
//   node --env-file=<shared/.env> scripts/cron.js daily    delete abandoned upload chunks (> 24h old)
import { readdir, stat, rm } from 'fs/promises';
import path from 'path';
import { buildStaticData } from '../public/services/buildStaticData.js';
import { closePool } from '../public/services/pgService.js';

const job = process.argv[2];

if (job === 'hourly') {
  await buildStaticData();
} else if (job === 'daily') {
  const dir = process.env.INCOMING_DIR;
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const f of await readdir(dir)) {
    const file = path.join(dir, f);
    if ((await stat(file)).mtimeMs < cutoff) await rm(file, { force: true });
  }
} else {
  console.error('Usage: node scripts/cron.js hourly|daily');
  process.exitCode = 1;
}
await closePool();
