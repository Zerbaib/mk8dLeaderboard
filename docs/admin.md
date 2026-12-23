# Admin panel

The `/admin` page and the visitor statistics. Back to the [README](../README.md).

`/admin`, only for `ADMIN_DISCORD_IDS` (404 for everyone else, API included; every change also needs the same origin).
Eight tabs (`/admin?tab=…`), and every change is written in the admin log.

| Tab | Content |
|---|---|
| Overview | Logged-in players, accounts, times, storage, **server update** (button, live log, previous runs), charts, latest accounts and submissions |
| Times | Search by `#number`, player, Discord name or track (+ status). The full time: proof player, Discord, review, activity (WR / RR / NR / PB), other times of the player there, history. **Edit** track, class, time, lap splits, proof link, combo, comment. **Approve / reject** a pending time (same DMs, announcements and roles as the Discord buttons; the review message on Discord is updated). **Back to pending** (back in the review channel with its buttons), **announce again**, **delete** |
| Players | Search by name, `#number` or Discord ID. **Rename** (no 7-day wait), **country**, **link / unlink** a Discord account, **badges given by hand** (WR, former WR, top 10, RR, NR, contests: same as `/manual-role`, needs a linked Discord), **merge** into another player (times, contest badges, Discord account moved, then the player is deleted), **delete** (like `npm run delete-player`) |
| Bot | Bot connected, roles configured, last role sync (**Sync roles now**). Records channel: configured or not, **test message**, **announce a time again**, last 30 announcements with Discord's error when one failed. X / Reddit: on / off and last posts. mkwrs.com: imported records, **check** (changes nothing) and **import now**, for every game of the site, in the background (about 2 minutes) |
| Moderation | Suspicious times (more than 2% faster than the best time of the other players, or lap splits that do not add up; the player's best time only, imported records skipped), duplicates, **dead proof link check** (in the background; YouTube through its oEmbed answer, X cannot be checked), approved times without proof, proof files missing on the disk, admin log (filterable) |
| Discord | Growth of the Discord server, counted by the bot: see [Discord growth statistics](discord-bot.md#discord-growth-statistics) |
| Visitors | Audience of the site: see [Visitor statistics](#visitor-statistics) |
| Server | Backups of the update script (`BACKUP_DIR`) to download, **a backup made now**, errors and warnings of the site (kept in `data/errors.jsonl`, survive restarts), cleanup: proof files no time uses any more, rejected times older than N days |

After a change to approved times (edit of the time / track / class, back to pending, delete, merge, country), the
activity feed is replayed and the leaderboard roles are synced again 20 s later.

### Visitor statistics

Self-made and cookieless (no third-party tool, nothing stored on the device, no consent banner needed). The browser
(`public/js/app/analytics.js`) sends to `POST /api/a`: the page viewed, the time spent on it while the tab is visible
(every 30 s and when the page is left), and a few actions: search opened and result picked, time window, proof video,
share, proof link, Discord login, Discord invite, language, sorting, filters, submit form started / sent / error.

- A visitor is `sha256(daily random key + IP + browser)`: the IP is never stored and the key is deleted the next day,
  so a visitor cannot be followed from one day to the next (someone who comes back on two days counts twice).
- Kept: page, address (`?cc=` only), referring domain (or `utm_source`), device / browser / system family, language,
  country (`CF-IPCountry` header, when behind Cloudflare), logged in or not.
- Not counted: browsers with Do Not Track or Global Privacy Control, bots (user agent), admins, admin pages. At most
  600 messages per visitor per day.
- A visit ends after 30 minutes without activity. Data is deleted after 13 months.

The **Visitors** tab (7 / 30 / 90 days, compared with the period before) shows visitors, visits, pages viewed, people on
the site now (5 min), average and median visit length, pages per visit, visits left at once (one page, under 10 s),
charts per day and per hour, visit lengths, actions, pages with the average time spent, the submit funnel, most viewed
addresses, entry pages, referrers, searches, devices, countries, browsers, systems and languages.
