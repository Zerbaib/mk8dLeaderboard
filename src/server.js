require('dotenv').config({ quiet: true });
require('./ops/errorLog').install(); // errors and warnings kept for the admin page
// Starts the site: routes (src/app.js, src/routes), Discord bot (src/discord), background jobs
const { PORT } = require('./config/env');
const discord = require('./discord');
const webhook = require('./integrations/webhook');
const { createApp } = require('./app');

createApp().then((app) => {
  // Background jobs
  require('./ops/purge').start(); // rejected / never verified submissions
  setInterval(() => { try { require('./modules/analytics').purge(); } catch { /* next time */ } }, 24 * 3600000).unref(); // visitor statistics: 13 months
  require('./modules/mkc').start(); // MKCentral badges: profiles of the players linked to Discord, refreshed every 7 days
  require('./ops/storage').startChecks(); // empties the WAL file every hour, warns when the disk is almost full

  app.listen(PORT, () => {
    console.log(`🏁 MK8DX Leaderboard running on http://localhost:${PORT}`);
    console.log(`[webhook] Record announcements: ${webhook.isEnabled() ? 'enabled' : 'disabled (DISCORD_RECORDS_WEBHOOK_URL not set)'}`);
    console.log(`[social] Automatic posts: ${require('./integrations/social').status()}`);
    discord.start().catch((e) => console.error('[discord] Could not connect:', e.message));
  });
}).catch((e) => {
  console.error('[pages] Could not load the page renderer:', e);
  process.exit(1);
});
