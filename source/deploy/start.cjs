// Startup file registered in cPanel "Setup Node.js App" (Node 24, URL masdar.qu.acm.org/api).
// It stays put; each start loads whatever release `current` points at, so a deploy is:
// flip the symlink, then touch tmp/restart.txt next to this file.
process.loadEnvFile('/home/quhosting/apps/masdar/shared/.env');
// The app is ESM ("type": "module"), so it's loaded with dynamic import().
import('/home/quhosting/apps/masdar/current/source/server.js').catch((err) => {
  console.error(err);
  process.exit(1);
});
