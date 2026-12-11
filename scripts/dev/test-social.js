// Checks the X and Reddit keys of .env WITHOUT posting anything, and shows what a record post looks like.
//   npm run test-social
require('dotenv').config();
const social = require('../../src/integrations/social');

async function main() {
  console.log(`Settings: ${social.status()}`);
  const sub = { track_id: 'mario-circuit', cc: 150, time_ms: 118235, player_name: 'Example', country: 'FR' };
  const t = social.texts(sub, { rank: 1, tiedWith: [], previousRecord: { time_ms: 119400 } });
  console.log(`\nExample X post:\n${t.x}\n\nExample Reddit title:\n${t.redditTitle}\n`);
  if (!/^https:\/\//.test(process.env.PUBLIC_URL || '')) console.log('⚠️  PUBLIC_URL must be the https address of the site, otherwise nothing is posted.');

  if (social.xEnabled()) {
    const url = 'https://api.x.com/2/users/me';
    const res = await fetch(url, { headers: { Authorization: social.oauthHeader('GET', url) } });
    const body = await res.json().catch(() => ({}));
    console.log(res.ok ? `✅ X: keys OK, posting as @${body.data?.username}` : `❌ X: HTTP ${res.status} ${body.detail || body.title || ''}`);
  } else console.log('X: not configured (X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET)');

  if (social.redditEnabled()) {
    const user = process.env.REDDIT_USERNAME;
    const res = await fetch('https://www.reddit.com/api/v1/access_token', {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString('base64')}`,
        'User-Agent': `server:mk8dxtimes-records:1.0 (by /u/${user})`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'password', username: user, password: process.env.REDDIT_PASSWORD }),
    });
    const body = await res.json().catch(() => ({}));
    console.log(body.access_token ? `✅ Reddit: login OK as u/${user}, posts will go to r/${process.env.REDDIT_SUBREDDIT.replace(/^\/?r\//i, '')}`
      : `❌ Reddit: login failed (HTTP ${res.status} ${body.error || ''}) — check the app id/secret, username and password (no 2FA on the bot account)`);
  } else console.log('Reddit: not configured (REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USERNAME, REDDIT_PASSWORD, REDDIT_SUBREDDIT)');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
