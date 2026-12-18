# 🏁 MK8DX Times — Mario Kart 8 Deluxe leaderboard

Time trial leaderboard for **Mario Kart 8 Deluxe**: 96 tracks (Booster Course Pass included), 150cc and 200cc,
moderated through a Discord bot. Live at [mk8dxtimes.com](https://mk8dxtimes.com).

![Home](docs/home.png)

| Track leaderboard | Tracks |
|---|---|
| ![Track leaderboard](docs/track.png) | ![Tracks](docs/tracks.png) |
| **Submission form** | **Region rankings** |
| ![Form](docs/submit.png) | ![Regions](docs/regions.png) |

## Contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Installation](#installation)
4. [Production](#production) — systemd, update script
5. [Configuration](#configuration) — environment variables
6. [Discord bot](#discord-bot) — setup, growth statistics, verification, commands, roles, emojis, update reports
7. [Accounts (login with Discord)](#accounts-login-with-discord) — badges, MKCentral
8. [Contests (`/event`)](#contests-event)
9. [Private leaderboards](#private-leaderboards)
10. [Site pages](#site-pages) — time window, lap splits, search, tables, activity, combos
11. [Record announcements](#record-announcements) — webhook, X, Reddit
12. [Images](#images) — tracks, combo parts, previews, share images
13. [Theme and colours](#theme-and-colours)
14. [Importing world records](#importing-world-records)
15. [Admin panel](#admin-panel) — visitor statistics
16. [SEO](#seo)
17. [Points](#points)
18. [Legal and privacy](#legal-and-privacy)
19. [Project structure](#project-structure)
20. [Database](#database)
21. [API and routes](#api-and-routes)
22. [npm scripts](#npm-scripts)

## Features

| Feature | Details |
|---|---|
| Submissions | Track, class, time, proof (link or file up to 50 MB), optional combo, optional lap splits |
| Moderation | Each time is posted on Discord with **✅ Approve** / **❌ Reject** buttons |
| Leaderboards | Per track, players, countries, world regions (deduced from the country), with dates, sortable columns and filters |
| Proofs on the site | “View” opens the time window: proof video or screenshot played on the site, lap splits, combo |
| Search | Players and tracks, from the header (or the `/` key) |
| Activity | Feed of every record (world, regional, national), personal best and first time |
| Combos | Most used combos and parts on the whole site |
| Accounts | Login with Discord, submission follow-up, name and country changes, account deletion |
| History | Record history of each track, personal progression of each player (charts) |
| Contests | 4 contest types run by the bot, with winning codes sent by DM |
| Private leaderboards | One track, a time window, a private link |
| Sharing | Preview image for every page, share images (post / story) for every time |
| Announcements | New top 10 times, national and regional records on a Discord webhook, new records on X and Reddit |
| MKCentral | Badge with the player's MKCentral profile and team, pre-filled name and country |
| Languages | English, and French under `/fr` |
| Statistics | Growth of the Discord server (members, messages, activity, weekly report) and cookieless visitor statistics, on `/admin` |

## Tech stack

| Part | Used |
|---|---|
| Runtime | Node.js **≥ 22** |
| Server | Express 5, server-side rendering (`public/js/shared/render` is shared by the server and the browser, native ES modules, no build step) |
| Database | SQLite through `better-sqlite3` (WAL mode), file `data/leaderboard.db` |
| Uploads | `multer` (disk storage in `uploads/`) |
| Discord | `discord.js` 14 (bot, slash commands, buttons, DMs), plain webhook for announcements |
| Images | `sharp` (optional dependency): preview images, share images, WebP conversion |
| Fonts / flags | Self-hosted: `@fontsource/*`, `flag-icons`, `@fontsource/noto-emoji` |
| Front end | Vanilla JS, no build step. Every module has a version in an import map (cached one year) and is preloaded, except the admin page ones (`admin`, `adminTools`, `adminGrowth`, `charts`), loaded only when an admin opens `/admin` |
| Compression | `compression`: brotli / gzip of every text answer (HTML, JSON, CSS, JS, SVG flags, 404 pages); images and backups are sent as they are |

## Installation

```bash
# Node.js 22 (Debian / Ubuntu)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs fonts-noto-color-emoji   # the font = emojis in colour in the generated images

git clone https://github.com/Zerbaib/mk8dLeaderboard.git && cd mk8dLeaderboard
npm ci
cp .env.example .env     # fill in the variables (see Configuration)
npm start                # http://localhost:3000
```

- `npm run dev`: restarts on every file change.
- `npm run seed`: fake data for local tests (**never in production**).
- Without a Discord bot configured, submissions skip the verification (local tests only).

## Production

### systemd service

```bash
cp deploy/mk8dxtimes.service /etc/systemd/system/   # adjust WorkingDirectory if needed
systemctl daemon-reload && systemctl enable --now mk8dxtimes
journalctl -u mk8dxtimes -f                          # logs
```

The service restarts the site after a crash or a reboot. Without it, search engines get 5xx errors while it is down.

### Update script

`scripts/update.sh` updates the server and the site in one command.

| Step | What it does |
|---|---|
| 1. Server packages | `apt-get update`, `full-upgrade` (keeps config files), `autoremove` |
| 2. Backup | Copy of the database with `better-sqlite3 .backup()` in `/root/backups` (14 kept) |
| 3. Code | `git fetch`, then `git reset --hard origin/main`, with the list of new commits |
| 4. Dependencies | `npm ci --omit=dev` (only when the code changed) |
| 5. Check | Restart, test on `localhost:PORT` (**automatic rollback** if it fails), test of `PUBLIC_URL` in HTTPS, certificate expiry |
| 6. Security | `npm audit`, unattended-upgrades, ufw, reboot needed |

Install it **outside** the repository (it resets the repository while it runs), then run it by hand or with cron:

```bash
curl -fsSL https://raw.githubusercontent.com/Zerbaib/mk8dLeaderboard/main/scripts/update.sh -o /root/update.sh
chmod +x /root/update.sh && /root/update.sh

# every night at 4:00
(crontab -l; echo '0 4 * * * PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin /root/update.sh > /dev/null 2>&1') | crontab -
```

- In a terminal: colours and a scrolling output window. Without a terminal (cron): plain text.
- Log: `/var/log/mk8dxtimes-update.log`, written live (trimmed to 2 MB beyond 5 MB). It is shown on the [admin panel](#admin-panel).
- Can also be started from the admin panel (**Run update now**): it runs with `systemd-run` in its own unit
  `mk8dxtimes-update`, so restarting the site does not kill it.
- Lock (`flock /run/mk8dxtimes-update.lock`): only one run at a time (cron, SSH or admin page).
- Result posted by the bot in the **staff channel** (see [Update reports](#update-reports)).
- Settings at the top of the script: `APP_DIR`, `SERVICE`, `PORT`, `BACKUP_DIR`, `KEEP_BACKUPS`, `LOG`.

## Configuration

All settings are in `.env` (template: `.env.example`). Only `PUBLIC_URL` and the Discord variables are needed to start.

| Variable | Default | Role |
|---|---|---|
| **Site** | | |
| `PORT` | `3000` | HTTP port |
| `PUBLIC_URL` | — | Public address (`https://…`): links, OAuth, images |
| `SITE_NAME` | — | Name shown on the legal pages |
| `DB_PATH` | `data/leaderboard.db` | SQLite database |
| `MAX_UPLOAD_MB` | `50` | Max proof file size |
| `RATE_LIMIT` | `10` | Submissions per IP every 10 min |
| `LOW_DISK_WARNING_MB` | `500` | Hourly log warning under this free space |
| `UPDATE_LOG` | `/var/log/mk8dxtimes-update.log` | Log of the update script, read by `/admin` |
| `BADGE_EMOJIS` | `split` | Badge emojis the bot writes: `split` (long tags cut into several emojis, as big as the text; the single ones are uploaded too, for the members) or `single` (one emoji per badge, long tags on two lines; only these are uploaded). See [Badges](#badges) |
| `MKCENTRAL` | `on` | `off` disables the MKCentral badges and lookups |
| `MKCENTRAL_MAX_PER_HOUR` | `60` | Max requests to MKCentral per hour |
| `MKCENTRAL_CLAIM_MIN_DAYS` | `30` | Minimum age of the MKCentral profile that proves a world record holder (see [below](#world-record-holders-linked-by-mkcentral)) |
| `THEME` | *(auto)* | Force a theme: `default`, `christmas`. Empty = seasonal themes by date |
| `UPDATE_SCRIPT` | `/root/update.sh` | Script started by **Run update now** on `/admin` |
| `BACKUP_DIR` | `/root/backups` | Backups of the update script, listed and downloadable on `/admin` (Server tab) |
| **Discord** | | |
| `DISCORD_TOKEN` | — | Bot token |
| `DISCORD_CHANNEL_ID` | — | Private review channel (also the server where commands are registered) |
| `DISCORD_MOD_ROLE_ID` | — | Reviewer role (otherwise: *Manage Messages* permission) |
| `DISCORD_INVITE_URL` | — | Permanent server invite |
| `DISCORD_BOT_STATUS` | `🚀 go on mk8dxtimes.com` | Bot status |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | — | Login with Discord (OAuth2) |
| `ADMIN_DISCORD_IDS` | — | User IDs allowed on `/admin` and the admin commands (comma-separated) |
| `DISCORD_VERIFIED_ROLE_ID`, `DISCORD_WR_ROLE_ID`, `DISCORD_FORMER_WR_ROLE_ID`, `DISCORD_TOP10_ROLE_ID` | — | Automatic roles |
| `ROLE_SYNC_HOURS` | `48` | Hours between two role syncs |
| `DISCORD_RECORDS_WEBHOOK_URL` | — | Webhook for top 10 announcements |
| `DISCORD_STAFF_CHANNEL_ID` | Community updates channel | Channel for the update reports, the Track of the Week posters and the weekly report |
| `DISCORD_WEEKLY_REPORT` | `on` | `off` stops the Monday report of the Discord growth and visitors in the staff channel |
| **Contests** | | |
| `DISCORD_ANNOUNCE_CHANNEL_ID` | — | Contest announcements |
| `EVENT_REVIEW_HOURS` | `24` | Delay between the end and the draw |
| `AUTO_TRACK_PRIZE`, `AUTO_TRACK_DAYS` | `€15 Nintendo eShop gift card`, `7` | Automatic Track of the Week |
| **X / Reddit** | | |
| `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` | — | Posts on X |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME`, `REDDIT_PASSWORD`, `REDDIT_SUBREDDIT`, `REDDIT_FLAIR_ID` | — | Posts on Reddit |
| `SOCIAL_POST_MAX_RANK` | `1` | Ranks posted (1 = records only) |
| **Legal** | | |
| `LEGAL_SITE_URL` | `PUBLIC_URL` | Address in the legal texts and the absolute URLs |
| `LEGAL_OWNER_NAME`, `LEGAL_OWNER_ADDRESS`, `LEGAL_CONTACT_EMAIL` | — | Publisher |
| `LEGAL_HOST_NAME`, `LEGAL_HOST_ADDRESS` | — | Hosting provider |
| `REJECTED_RETENTION_DAYS` | `30` | Rejected submissions are deleted after this |

## Discord bot

A bot is needed for the buttons (a webhook cannot receive clicks).

### Setup

1. [Developer Portal](https://discord.com/developers/applications) → **New Application** → **Bot** → **Reset Token** → `DISCORD_TOKEN`.
2. **Bot** → **Privileged Gateway Intents** → enable **Server Members Intent** (needed for the roles, contests, the BOOST / SUPPORTER badges and the joins / leaves of the [growth statistics](#discord-growth-statistics)). The bot also asks for the *Guild Messages* and *Guild Voice States* intents, which are not privileged: it counts messages and voice minutes, and never asks for *Message Content*.
3. **OAuth2 → URL Generator**: scopes `bot` + `applications.commands`. Permissions:
   *View Channels, Send Messages, Embed Links, Attach Files, Manage Roles, Manage Server, Manage Expressions*.
4. **Developer Mode** (Settings → Advanced), then right-click → **Copy ID** for the channel, roles and your user.
5. Server settings → **Roles**: put the bot's role **above** the roles it manages.

Slash commands are registered on the server of `DISCORD_CHANNEL_ID` at startup. All bot messages are embeds.

### Discord growth statistics

The bot follows the growth of the server, shown in the **Discord** tab of `/admin` (7, 30 or 90 days, compared with the
period before):

- members (saved every hour: count, members online, boosts), joins and leaves per day;
- messages per day, members who wrote per day, active members in the last 7 days and in the period, *stickiness*
  (active per day ÷ active in the period), minutes in voice channels (AFK channel not counted);
- most active channels (threads count for their channel) and members, busiest hours (UTC) and days of the week;
- new members: still here, left within a day, wrote at least once, wrote in their first week; who invited them
  (from the contest invite tracking).

Only counts are saved, never the content of a message. Counts are kept in memory and written every minute. Counts per
member are deleted after 90 days, daily totals are kept. Nothing is counted before the bot runs this version (no history).

**Weekly report:** every Monday from 08:00 UTC the bot posts a summary of the week in the staff channel
(`DISCORD_STAFF_CHANNEL_ID`): members, joins / leaves, messages, active members, top channel, and the visitors of the
site. **Send the report now** on `/admin` posts it at once. `DISCORD_WEEKLY_REPORT=off` turns it off.

### Player verification

![Verification](docs/verify.png)

| Step | What happens |
|---|---|
| Submit | Time saved, **not** sent to moderators yet; the invite opens in a new tab |
| `/verif` | 6-digit code by DM, valid 10 min |
| Enter the code | The name is linked to the Discord account; the time goes to the review channel |
| Review | DM to the player: approved (with rank) or rejected (with reason) |
| Overtaken | DM to every top 10 player passed by an approved time |

- One Discord account = one player name. Names imported from mkwrs.com are linked by a moderator with `/link`,
  unless MKCentral proves it is them ([details](#world-record-holders-linked-by-mkcentral)).
- Limits: 5 wrong codes per submission, 20 attempts per IP / 10 min, 30 s cooldown on `/verif`.
- Unverified submissions are deleted after 24 h.
- Logged-in players (see [Accounts](#accounts-login-with-discord)) skip this step.

### Commands

| Command | Default permission | Role |
|---|---|---|
| `/verif` | everyone | Get a verification code |
| `/profil [user] [player]` | everyone | Public card of a player (yourself by default): points, ranking, records, top 10 tracks, top 5 times by points (podium emojis), 150cc ⇄ 200cc button for 5 minutes, usable only by the author of the command |
| `/link player user` | Manage Messages | Link a player name to a member |
| `/sync-roles` | Manage Roles | Recompute the roles now |
| `/roles-check user` | Manage Roles | Expected vs actual roles, and what blocks them |
| `/manual-role add\|remove\|list` | Manage Roles | Roles given by hand, never removed by the sync; their badge shows on the site |
| `/emoji emoji name` | Manage Expressions | Add an emoji to the server (custom emoji, ID or image link, max 256 KB) |
| `/event …` | Manage Server | Contests (see [Contests](#contests-event)) |

Members listed in `ADMIN_DISCORD_IDS` can also use the admin commands.

### Automatic roles

| Variable | Given to |
|---|---|
| `DISCORD_VERIFIED_ROLE_ID` | Members linked to a player |
| `DISCORD_WR_ROLE_ID` | Current record holders (ties included), 150cc or 200cc |
| `DISCORD_FORMER_WR_ROLE_ID` | Held a record, holds none now (a lone time on a track does not count) |
| `DISCORD_TOP10_ROLE_ID` | Top 10 on at least one track |
| *(created by the bot)* **MKC** | Players with a visible [MKCentral](#mkcentral-badge) profile |
| *(created by the bot)* **🗺️ Regional record holder** | RR badge: best time of their region on at least one track |
| *(created by the bot)* **🏠 National record holder** | NR badge: best time of their country on at least one track |
| *(created by the bot)* **🏁 Track of the Week Winner** | TOTW badge (kept for good) |
| *(created by the bot)* **📈 Biggest Progress Winner** | PROGRESS badge (kept for good) |
| *(created by the bot)* **🌍 Battle of Countries Champion** | BOC badge (kept for good) |
| *(created by the bot)* **💖 Supporter** | Given **by hand** by the staff (donors); gives the SUPPORTER badge |

The full member list (role sync, booster / supporter badges, server statistics) is read in one request shared by
everyone who needs it at the same time and reused for 60 s: Discord allows that request only about once every 30 s
per server, and when it asks to wait, the bot waits and asks again.

- Verified role: given at once. Other roles: at every sync (`ROLE_SYNC_HOURS`) and when a member joins.
- Members without an account lose the roles at the next sync. Bots are never touched.
- **Badge roles** (one per badge without a `DISCORD_*_ROLE_ID` above, list `BADGE_ROLES` in `src/discord/roles.js`):
  created by the bot at startup when missing (IDs kept in `kv` as `<badge>_role_id`); a role that already has the same
  name (emoji and case ignored) is used instead. Badge colour, no permission, not mentionable, not shown as its own
  group in the member list; these settings are enforced at every start. A new role is placed just above the verified
  role once (then left where the staff moves it); **MKC** is always kept just above the verified role. On servers
  that can show role icons (boost level 2), the badge is set as the role icon (updated when it changes).
- The record roles follow the leaderboards like the badges; the contest roles are kept for good like the badges
  (given at the draw, and to everyone who has the badge at each sync).
- **💖 Supporter** works the other way round: the bot creates it but never gives or removes it; the staff gives it
  on Discord and the SUPPORTER badge follows it. The BOOST badge uses Discord's own booster status (no role created).
- **MKC**: given as soon as an MKCentral profile is found, removed when it disappears. Not available in
  `/manual-role` (the other badge roles are).
- **Roles given by hand = badges**: a badge role (WR, former WR, top 10, RR, NR, TOTW, Progress, BOC) given with
  `/manual-role add`, or **added by hand on Discord** to someone the leaderboard doesn't give it to, becomes a role
  given by hand: kept for good, and its **badge shows on the player page** (no count; bubble "given by the staff").
  Removing it on Discord or with `/manual-role remove` takes both away (unless the leaderboard gives them). Roles the
  bot gives itself are never taken for roles given by hand (needs the Server Members Intent).

### Server emojis

The bot uses these server emojis when they exist (read again every 10 min), else standard emojis:

| Name | Used for |
|---|---|
| `blueShell` | The leader loses the record |
| `redShell` | A top 10 player is passed |
| `first`, `second`, `third` | Podiums |
| `coin` | Contest prizes |
| `150`, `200` | Engine class (also on the `/profil` button) |

Custom emojis only show in embed descriptions and field values (not in titles or footers): the record
announcements use a `##` heading in the description for this reason.

### Update reports

After each run of the [update script](#update-script), the bot posts an embed in the staff channel:

| Title | When |
|---|---|
| ✅ Update check: nothing new | Site and server packages already up to date |
| 🔄 Update installed | New commits (listed) and/or updated packages (listed) |
| ⚠️ Update done with warnings | Warnings listed (reboot needed, certificate expiring…) |
| ❌ Update failed | Errors listed, last log lines, rollback done by the script |

- Channel: the **Community updates** channel of the server (Server settings → Community → Overview), found
  automatically, or `DISCORD_STAFF_CHANNEL_ID`. The bot needs *View Channel* and *Send Messages* there.
- The script restarts the site, so the bot reads the log every 30 s and posts each finished run once
  (last posted run in the `kv` table). On the first start, runs older than 6 h are not posted.

## Accounts (login with Discord)

- OAuth2 with the `identify` scope only (ID, username, avatar). The account is created on the first login.
- Logged-in players submit without `/verif`, follow their submissions, edit their combos, change name (every 7 days) and
  country, create private leaderboards and delete their account (data and files deleted at once).
- Setup: copy the **Client ID / Secret** from **OAuth2**, add the redirect `https://your-domain/auth/discord/callback`
  (must match `PUBLIC_URL`).
- Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` over HTTPS; only a SHA-256 hash of the session id is stored;
  OAuth `state` checked; account changes refused from other origins.
- Cookie banner: accept or refuse (asked again after 6 months). Refusing blocks login only.

### Badges

Badges show under the player's name on the player page and in `/profil`: a tag in slanted racing letters (white
with an outline in the badge's colour) and a count, with no text after them and no pill around them. The count (×2, ×3...) is drawn like a racing game combo counter, stuck to the tag:
metal letters with a gloss and a fine grain, dark outline, slightly tilted, going like the podium from bronze (×2) to
silver (about ×6) and gold (×10 and more) (`.badge-combo` in CSS, colours from `comboColors()` in
`public/js/shared/render/pages/player.js`; plain `×2` text in `/profil`). A player shows every badge they have. Hovering a badge (or tapping it on a phone)
opens a bubble (with the MKCentral name and teams, the region / country of RR / NR) listing what it was won with: the contests (`#2`, track, date) or the tracks (12 newest, then "+ N more").

| Badge | Emojis (`split`) | Shown when | Count |
|---|---|---|---|
| **MKC** (green) | `:MKC_1:` `:MKC_2:` | The player's Discord account has a visible MKCentral profile | — |
| **WR** (gold) | `:WR_1:` `:WR_2:` | The player holds a world record (150cc and 200cc together) | Records held |
| **TOP 10** (blue) | `:TOP10_1:` `:TOP10_2:` | The player is in the world top 10 of a track | Tracks in the top 10 |
| **RR** (purple) | `:RR_1:` | Best time of the player's region on a track (not for the "Other" region) | Regional records |
| **NR** (red) | `:NR_1:` | Best time of the player's country on a track | National records |
| **EX-WR** (grey) | `:EX_WR_1:` `:EX_WR_2:` | One of the player's times was the world record when it was approved, and they lost it since | Records lost |
| **TOTW** (orange) | `:TOTW_1:` `:TOTW_2:` | Won a Track of the Week (every winning place when there are several) | Wins |
| **BOC** (teal) | `:BOC_1:` `:BOC_2:` | Scored points for the winning country of a Battle of Countries | Wins |
| **PROGRESS** (pink) | `:PROGRESS_1:` to `_3:` | Won a Biggest Progress | Wins |
| **BOOST** (Nitro pink) | `:BOOST_1:` `:BOOST_2:` | The player's Discord account boosts the server (hover: since when) | — |
| **SUPPORTER** (red) | `:SUPPORTER_1:` to `_4:` | The player's Discord account has the `💖 Supporter` role (hover: since when) | — |

- **Records badges** (WR, TOP 10, RR, NR, EX-WR) are live: they follow the leaderboards.
- **Discord badges** (BOOST, SUPPORTER) are read from the server by the bot (`src/discord/perks.js`, table
  `discord_perks`): from every member at start and at each role sync, and live when a member's boost or roles change
  or when they leave. Needs the **Server Members Intent** (Discord setup above). To thank a donor, give them the `💖 Supporter` role on Discord:
  the badge appears at once (and goes away when the role is removed).
- **Contest badges** (TOTW, BOC, PROGRESS) are given when the results are drawn and **kept for good** (table
  `player_badges`, filled in `src/modules/events.js`); each new win adds one to the count. Contests that ended before the
  badges existed gave theirs at the first start (winners only: for a past Battle of Countries, only its top
  contributor was stored). Invites contests give no badge. Deleting a player deletes their badges.

**Adding a badge:** an entry in `BADGES` in `src/modules/badges.js` (its `get()` returns the data for a player, or `null`),
its emojis with `node scripts/assets/badge-icon.js <id>` (or no argument to redraw them all), and its tooltip in
`BADGE_TITLES` in `public/js/shared/render/pages/player.js`.

**Discord emojis.** Discord shows emojis in a small square (22px in a message), where a long tag would be tiny. Each
badge is drawn two ways in `public/img/badges/`, and `BADGE_EMOJIS` chooses which ones the bot writes in its messages:

| `BADGE_EMOJIS` | Files | Emojis | In `/profil` |
|---|---|---|---|
| `split` (default) | `<id>-1.png`, `<id>-2.png`... | The tag at the size of the text, cut into squares put side by side (cuts between letters), always numbered: `TOTW_1` + `TOTW_2`, `PROGRESS_1` to `_3`, `RR_1`. The single ones below are uploaded too, so the members can write a badge in one emoji (`:WR:`, `:TOTW:`). 34 emoji slots in all | Exactly like a word |
| `single` | `<id>.png` | The whole tag in one square, long tags on two lines (`TOP/10`, `PRO/GRESS`); named exactly like the badge. Only these are uploaded: 11 slots | Smaller |

The bot (needs **Manage Expressions**) uploads the emojis, replaces one when its file changes, renames one when its
name changes, and removes the ones it made that the badges don't use any more (switching `BADGE_EMOJIS` cleans up by
itself after a restart); an emoji of the same name that the bot didn't upload is left alone. The emojis it writes are
uploaded first, so they are the ones that get a slot when the server is nearly full; an emoji that can't be uploaded
is skipped (logged) without stopping the others. In `/profil` each badge
has its own line (its emojis, then its text and count, e.g. `:TOTW_1::TOTW_2: ×2`), so Discord never wraps a tag;
without the emojis, it shows the badge's `fallback` emoji. `<id>.png` is also the icon of the badge's role.

**Logo emojis.** The bot also uploads the site logo, handy in announcements (files in `public/img/emojis/`, drawn by
`node scripts/assets/logo-emoji.js` from `public/logo.png`; run it again when the logo changes):

| Emoji | What |
|---|---|
| `:MK8DXTimes:` | The stopwatch alone |
| `:MK8DXTimes_1:` to `_5:` | The "MK8DX Times" text (white and yellow, dark outline: readable on light Discord too), cut into squares |

Full logo: `:MK8DXTimes::MK8DXTimes_1::MK8DXTimes_2::MK8DXTimes_3::MK8DXTimes_4::MK8DXTimes_5:` (no spaces). With
the badge emojis that makes 40 emoji slots used by the bot.

### Profile pictures

On their account page, a player can choose a profile picture: their **Discord avatar**, their **MKCentral profile
picture** or an **image they upload** (PNG, JPEG, WebP or GIF, max 8 MB). `src/modules/avatars.js` copies it to
`uploads/avatars/<player id>.webp` (256x256, cropped to a square), so visitors never load anything from Discord or
MKCentral. A Discord picture follows the avatar at each login, an MKCentral one at each MKCentral refresh (7 days); it
goes if the avatar or the MKCentral profile does. Shown on the player page, in its preview image and as the `/profil`
thumbnail; without one, the initial (and the Discord avatar in `/profil`). Admins see a **Remove picture** button on
player pages (moderation). Deleted with the account.

### MKCentral badge

Players whose Discord account is linked on [MKCentral](https://mkcentral.com) get a badge on their player page
(click → MKC profile; the MKC name and up to **two MK8DX teams**, 150cc and 200cc when they differ, in its bubble;
in `/profil`: name → profile, each team → its team page). Nothing to configure.

| Step | Details |
|---|---|
| Lookup | `GET mkcentral.com/api/registry/players?discord_id=<id>`, then `/players/<mkc id>` for the teams (MK8DX rosters, 150cc first, the same team once, 2 at most) |
| When | At login (3 s max, so the setup form is pre-filled), then every 10 min for 5 linked players whose profile is missing or older than 7 days |
| Cache | Pages, badges, form and Discord role read the `mkc_profiles` table only, never MKCentral. A profile (or "no profile") is asked again after 7 days |
| Limits | `MKCENTRAL_MAX_PER_HOUR` requests per hour in total (default 60); one request at a time per account; after an error, 429 or 5xx: pause of 30 min, doubled up to 6 h (`Retry-After` respected) |
| Admin | `/admin` shows the profiles found, accounts not checked yet, requests of the last hour and the pause |
| Hidden | Hidden, shadow or banned MKC profiles show no badge |
| Storage | Table `mkc_profiles` (also "no profile"), deleted with the account or by `npm run delete-player` |
| New account | Player name and country pre-filled from the MKC profile (can be changed) |
| Off switch | `MKCENTRAL=off` |

The registry API is public but not documented: errors are ignored and the site works without it.

### World record holders linked by MKCentral

mkwrs.com gives a name and a country, never an account, so an imported name normally needs a moderator (`/link`).
When someone picks such a name (account setup, or `/verif` code of a submission), the site asks MKCentral
(`?name=<name>`, up to 4 pages) and links it **without `/link`** only if all of these hold:

- exactly **one** MKCentral profile has this exact name (case ignored; hidden profiles count too, so a homonym blocks it);
- it is visible, **linked to this same Discord account** (MKCentral checks the Discord accounts itself);
- it has the **same country** as on mkwrs.com;
- it is at least `MKCENTRAL_CLAIM_MIN_DAYS` days old (default 30: a profile made just for the claim is refused);
- the Discord account has no other player name yet.

Otherwise (no profile, homonyms, other country, MKCentral unreachable…) the usual message asks for a moderator and
`/link` works as before. Each automatic link is told in the [staff channel](#update-reports) with the MKC profile, so a
moderator can check it (and fix it with `/link`). Code: `provesImported` in `src/modules/mkc.js`.
On the 52 world record holders of December 2026: 11 would be linked this way, 16 have homonyms on MKCentral,
18 have no MKCentral profile with their name.

## Contests (`/event`)

| Type | Winner |
|---|---|
| 🏁 Track of the Week | Fastest approved time on the track/class during the contest (tie: first sent) |
| 📈 Biggest Progress | Most points gained (150cc + 200cc) |
| 🤝 Invitation Contest | Most invited members who joined, linked an account and have an approved time |
| 🌍 Battle of Countries | Country with the most points gained; prize to its top contributor |

| Command | Role |
|---|---|
| `/event start type days prize [track cc winners]` | Start a contest |
| `/event status` | Running contests and auto mode |
| `/event end id` / `draw id` / `cancel id` | Close now / draw now / cancel |
| `/event auto on\|off` | Automatic Track of the Week (random track and class, never the same track twice in a row) |
| `/event poster id` | Post the posters of a Track of the Week in the staff channel again |

**Track of the Week posters**: each time a Track of the Week starts (by hand or automatic), the bot posts two posters
(English + French, 1080×1350) in the [staff channel](#update-reports): track picture, 150cc/200cc icon, end date, prize,
how to enter. Ready to share on the social networks. Drawn by `src/images/totwPoster.js` (sharp, no browser).
The 150cc / 200cc icons (Nintendo artwork, not in git) are downloaded once from the Super Mario Wiki, their yellow
background removed, and kept in `data/cc-icons/150cc.png` and `200cc.png` (a file placed there by hand is used as it is;
without them, the class is written in text only).

Life cycle: end date → submissions closed → `EVENT_REVIEW_HOURS` later, draw → results posted, a **unique winning code**
by DM to each winner (copy to the admins) → the contest's badge and its [badge role](#automatic-roles), kept for good
(the Invitation contest, which has no badge, moves its `🤝 Top Recruiter` role to the new winners).

Public pages: `/events`, `/events/<id>` (live standings), `/events/rules`.

## Private leaderboards

- Created from the account page: one track and class, 1 h to 30 days, start now or later.
- Limits: one running or planned at a time, 5 per day.
- Link `/private/<CODE>` (not indexed, own preview image). Times go through normal moderation and also count publicly.
- Ranking: best approved time per player sent during the window (tie: first sent). Chart of the first place over time.
- At the end, the creator gets the podium by DM. They can end it early or delete it.

## Site pages

### Dates

Every time shows when it was set ("3 min ago", the date after 30 days, the full date on hover). They refresh every
minute while the page is open.

### Home

- **Latest approved times**: one line per player (a `+N` pill counts their other times of the last 24 hours), with
  WR / RR / NR pills.
- **New records**: the latest world, regional and national records (at most 2 per player).

### Activity (`/activity`)

Every approved time that changed the leaderboard: world record (WR), regional record (RR), national record (NR),
personal best, first time on a track. Counters for the last 30 days, filters by type and class, grouped by day, long
runs of the same player folded after 3. Stored in the `activity` table when a time is approved; the times approved
before are replayed once at startup.

- **Regional / national record**: beats or ties the best time of the player's region / country. Improving one's own
  record counts only when other players of that region / country have a time. Region "other" has no RR.

### Time window and proofs

"View" in the leaderboards opens a window with the proof, the lap splits, the combo, the rank and the gap:

| Proof | Shown as |
|---|---|
| YouTube (privacy-enhanced player), Twitch, Streamable, Google Drive, TikTok, Instagram, Medal | Player, loaded only on click |
| Uploaded file, imgur, Gyazo, Discord attachment, X picture (`pbs.twimg.com`), Dropbox, link to an image / video file | Image or video |
| X / Twitter post | No window: “View ↗” opens the post (X cannot be shown inside another site) |
| Other links | Window with a button to open the link |

Each track page also has a **Watch the record** block (record video, its splits and combo).

### Lap splits

Optional when sending a time: 3 laps (7 on Baby Park, `laps` in `src/game/tracks.js`). All laps or none; their sum
must match the time (1 ms of rounding allowed per lap). Shown under the times of a track (best lap of the leaderboard
in purple), in the time window and in the moderators' Discord message.

### Search, sorting and filters

- **Search**: magnifier of the header or the `/` key (top of the menu on phones). Players with approved times
  (`/api/players/search`) and tracks.
- **Sorting**: click a column header (again: reverse, third time: back to the ranking). Tables with `data-sort`.
- **Filters**: text field above the tables (player, country, track), and on track pages "with a video / lap splits /
  combo".

### Combos (`/combos`)

Most used full combos (times, share, players, records, average points) and parts (characters, bodies, tires,
gliders), in 150cc or 200cc, for all times, the top 10 times or the records only. The best time of each player on
each track counts once, when it was sent with its combo.

## Record announcements

### Discord webhook

- Posted when an approved time **enters the top 10** and improves the player's best: rank, progress, gap, players
  passed, proof, share image.
- Also posted for a **national record** (blue, with the flag) or a **regional record** (purple), even outside the
  top 10: previous record and gap.
- Setup: channel → **Integrations** → **Webhooks** → copy the URL into `DISCORD_RECORDS_WEBHOOK_URL`.
- Queue: 2 s between messages, never pings.
- Test: `npm run test-webhook` (connection) or `npm run test-webhook -- --record` (example marked `[TEST]`).

### X and Reddit (optional)

New records (and ties) are posted with a link to the track page. Each network is on when its keys are set.

- **X**: app on [developer.x.com](https://developer.x.com) with **Read and write** (generate the access token after).
- **Reddit**: **script** app on [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps). Only post in a subreddit you moderate.
- `npm run test-social`: checks the keys without posting.

## Images

| Image | Source | Details |
|---|---|---|
| Track images | `npm run download-track-images` | 96 icons from the Super Mario Wiki → `public/img/tracks/` (WebP, ~1.4 MB) |
| Combo parts | `npm run download-part-images` | 129 icons → `public/img/parts/` (WebP, ~620 KB) |
| Page previews | `src/images/og.js` → `/og/<page>.png` | 1200×630, made on the fly, cached 1 day |
| Share images | `src/images/share.js` → `/share/<id>.png?format=post\|story&lang=en\|fr` | 1080×1350 or 1080×1920 |
| Track of the Week posters | `src/images/totwPoster.js` → staff channel | 1080×1350, English + French, see [Contests](#contests-event) |

- Track and part images are **ignored by git** (Nintendo property): copy them to the server. They are picked up within
  2 min; a placeholder shows when one is missing. Your own images: `public/img/tracks/<track-id>.webp|jpg|png…`
  (list in `public/img/tracks/README.md`).
  Images still in the old folders `public/tracks/` and `public/parts/` are copied into `public/img/` at start
  (the old folders can then be deleted); old image links (`/tracks/…`, `/parts/…`, `/badges/…`) redirect to `/img/`.
- Emojis in generated images: the colour system font (`fonts-noto-color-emoji`) when it really draws in colour,
  else the bundled one-colour Noto Emoji. The log says which: `[og] Emojis in the images: …`.
- Discord caches link previews per URL: add `?v=2` to a link to force a new preview.

## Theme and colours

All the colours live in **one block** in `public/css/theme.css` (`/* ===== 0. Theme */`). The rest of the
stylesheet only uses these variables, so changing a few values re-themes the whole site.

| Variable | Used for |
|---|---|
| `--bg` `--bg-2` `--card` `--card-2` `--line` | Surfaces, from darkest to lightest, and borders |
| `--text` `--text-2` `--muted` | Main text, paragraphs and labels, hints |
| `--red` `--red-2` `--yellow` `--blue` `--green` | Buttons, highlights and 150/200cc, links and focus, success |
| `--glow-1` `--glow-2` (+ `-strength`) | Coloured glow at the top of the page |
| `--gold` `--silver` `--bronze` `--medal-*` | Podium and ranks 1-3 |
| `--discord` `--instagram` | Other brands (official colours, leave as they are) |
| `--font` `--font-title` `--radius` | Fonts and rounded corners |

- Tints (hover, alerts, pills, shadows) are mixed from these colours with `color-mix()`: no `rgba()` to update.
- `src/config/theme.js` reads the `#hex` values of this block, so the **preview and share images** and the mobile browser
  colour (`theme-color`) follow the CSS. Keep those variables as plain `#hex`. New colours = new image URLs, so
  Discord, X... fetch the new previews by themselves.
- Other palettes that were tried are listed in a comment in the theme block (graphite, night blue, violet).

**Seasonal themes.** A block `:root[data-theme="<name>"] { ... }` in `public/css/themes/<name>.css` lists only the colours that change
(plus optional decorations scoped to `[data-theme="<name>"]`). The server puts `data-theme` on `<html>` while the season
lasts; the dates are in `SEASONS` in `src/config/theme.js` (server local time). Images and `theme-color` follow too.

| Theme | Active | Look |
|---|---|---|
| `christmas` | Dec 1, 0:00 → Dec 26, 4:00 (the nightly update) | Fir green, Christmas red and gold, candy-cane stripe, light snow, 🎄 next to the logo |

`THEME=christmas` in `.env` forces a theme (to test it), `THEME=default` turns seasonal themes off.
- The styles are in `public/css/` (theme, seasonal themes, base, components, pages), in numbered sections listed at
  the top of `theme.css`. The server puts them together in that order and inlines them in every page.

## Importing world records

`npm run import-wrs` imports the current 150cc / 200cc world records from [mkwrs.com](https://mkwrs.com/mk8dx/)
as approved times (reviewer `mkwrs.com import`).

| Option | Effect |
|---|---|
| `-- --dry-run` | Show without writing |
| `-- --announce` | Also post on the webhook the records that beat or tie an existing time (not on the first import) |

Running it again only adds new records. Credit mkwrs.com and ask before importing regularly.
The same import (and a dry run) can be started from the admin panel, Bot tab.

## Admin panel

`/admin`, only for `ADMIN_DISCORD_IDS` (404 for everyone else, API included; every change also needs the same origin).
Eight tabs (`/admin?tab=…`), and every change is written in the admin log.

| Tab | Content |
|---|---|
| Overview | Logged-in players, accounts, times, storage, **server update** (button, live log, previous runs), charts, latest accounts and submissions |
| Times | Search by `#number`, player, Discord name or track (+ status). The full time: proof player, Discord, review, activity (WR / RR / NR / PB), other times of the player there, history. **Edit** track, class, time, lap splits, proof link, combo, comment. **Approve / reject** a pending time (same DMs, announcements and roles as the Discord buttons; the review message on Discord is updated). **Back to pending** (back in the review channel with its buttons), **announce again**, **delete** |
| Players | Search by name, `#number` or Discord ID. **Rename** (no 7-day wait), **country**, **link / unlink** a Discord account, **badges given by hand** (WR, former WR, top 10, RR, NR, contests: same as `/manual-role`, needs a linked Discord), **merge** into another player (times, contest badges, Discord account moved, then the player is deleted), **delete** (like `npm run delete-player`) |
| Bot | Bot connected, roles configured, last role sync (**Sync roles now**). Records channel: configured or not, **test message**, **announce a time again**, last 30 announcements with Discord's error when one failed. X / Reddit: on / off and last posts. mkwrs.com: imported records, **dry run** and **import now** |
| Moderation | Suspicious times (more than 2% faster than the best time of the other players, or lap splits that do not add up; the player's best time only, imported records skipped), duplicates, **dead proof link check** (in the background; YouTube through its oEmbed answer, X cannot be checked), approved times without proof, proof files missing on the disk, admin log (filterable) |
| Discord | Growth of the Discord server, counted by the bot: see [Discord growth statistics](#discord-growth-statistics) |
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

## SEO

- Server-side rendering: complete HTML without JavaScript, then navigation without reload (`/api/page`).
- Clean URLs: `/track/wii-rainbow-road/200cc`, `/player/zerbaib`, `/players?cc=200`… Old links (`/#/…`, `/player/12`,
  `/private#CODE`) are redirected.
- Per page: title, description, canonical, Open Graph / Twitter image, `hreflang` en/fr.
- schema.org: `WebSite`, `Organization`, `BreadcrumbList`, `ItemList`, `ProfilePage`.
- `/sitemap.xml` (with last modification dates) and `/robots.txt`.
- French pages under `/fr` with the official French track names. Legal texts are English only (French pages not indexed).
- Then: add the site to [Google Search Console](https://search.google.com/search-console) with the sitemap.

## Points

Only the **best approved time** per player, track and class counts.

```
points = 1000 × record time ÷ player time        (record holder = 1000)
```

- Players: sum over all tracks. Countries / regions: sum of their players.
- Country → region mapping: `src/game/countries.js`.

## Legal and privacy

- Terms of Use, Privacy Policy (GDPR) and Legal Notice are filled from the `LEGAL_*` variables (placeholders in yellow
  until set). A starting point for an EU fan site, not legal advice.
- Acceptance checked server-side on every submission.
- IP addresses: memory only (rate limiting), never stored.
- Rejected submissions and files deleted after `REJECTED_RETENTION_DAYS`.
- No third-party requests: fonts and flags are self-hosted, no third-party analytics (the [visitor statistics](#visitor-statistics) are cookieless and self-hosted, described in the Privacy Policy, as the Discord counts). Proof players (YouTube, Twitch…) load only
  when the visitor clicks play (said in the Privacy Policy); a YouTube cover image loads when a time window opens.
- Erasure request: `npm run delete-player -- "Player name"`.

## Project structure

No build step: the server is CommonJS (Node 22), the browser code is native ES modules served as they are.

```
src/
  server.js             Starts the site: app, Discord bot, background jobs
  app.js                Builds the Express app (middlewares + routes) without starting it (also used by the tests)
  config/
    paths.js            Folders of the project (public, uploads, data…)
    env.js              PORT and PUBLIC_URL from .env
    legal.js            Legal information shown on the site (.env)
    theme.js            Site colours read from public/css (for the generated images), seasonal themes
  game/                 Mario Kart data: tracks (en + fr), combo parts, countries and regions, track image sources
  db/                   SQLite: connection (schema, migrations), time, submissions, leaderboards, activity, accounts,
                        roles, admin (stats), adminTools (admin page tools + admin log)
  routes/               Express routes: static files, leaderboards, images, contests, private leaderboards,
                        submissions, admin (admin page API), pages (+ auth.js: Discord login, account; helpers.js)
  views/
    template.html       HTML shell
    pages.js            Server-side rendering, sitemap, robots, preview URLs, script versions (import map)
    site.js             Data every page needs + the renderer
    styles.js           Puts public/css together (inlined in the pages)
  modules/              Features: badges, contests (events), private leaderboards, profile pictures (avatars), MKCentral,
                        discordStats (Discord growth), analytics (visitor statistics)
  discord/              Bot: index (start), review (moderator messages, DMs), approval (what follows a review, from
                        Discord or the admin page), interactions, commands, roles, emojis,
                        embeds, events (/event), profile (/profil), perks (booster / supporter badges), updateNotify,
                        staff (staff channel), growth (Discord counts + weekly report)
  images/               Generated images: page previews (og), share images, Track of the Week posters, track image lookup
  integrations/         Record announcements (webhook), X and Reddit (social), mkwrs.com parser
  ops/                  Disk usage + WAL checkpoint (storage), update log, purge of old submissions, error log
public/
  js/shared/render/     Page rendering shared by the server and the browser (en/fr): core, context, pages/*
  js/app/               Browser: main (start), nav, router, submit, account, share, cookies, admin (+ adminTools, adminGrowth: tabs; charts),
                        analytics (visitor statistics),
                        badges,
                        time (time window), search, tables (sorting, filters)
  css/                  theme.css (colours), themes/ (seasonal), base, components, pages
  img/                  badges, logos, tracks and parts (the last two: not in git, see Images)
  favicon.png, logo.png, og-image.png
scripts/
  admin/                delete-player, set-combo, import-mkwrs
  assets/               badge-icon, logo-emoji, download-track-images, download-part-images
  dev/                  seed, test-webhook, test-social
  update.sh             Server + site update (see Update script)
deploy/                 systemd service
test/                   Automated tests (npm test), run by GitHub Actions on every push to main and every pull request
```

## Database

SQLite, WAL mode. Tables are created and migrated at startup.

| Table | Content |
|---|---|
| `players` | Player names, country, linked Discord ID |
| `submissions` | Times, proof, combo, lap splits (JSON), status (`pending` / `approved` / `rejected`), review |
| `activity` | What each approved time changed (WR, RR, NR, personal best, first time) and the previous record |
| `sessions` | Login sessions (SHA-256 of the id) |
| `verification_codes` | `/verif` codes |
| `country_regions` | Country → region |
| `manual_roles` | Roles given by hand (with `/manual-role` or on Discord); their badges show on the site |
| `kv` | Small settings (auto contest mode, last role sync, last update reported, last announcements and posts…) |
| `admin_log` | Reviews (Discord buttons included) and changes made on the admin page: who, what, on which time / player |
| `events`, `event_snapshots`, `event_winners`, `invite_joins` | Contests |
| `private_boards` | Private leaderboards |
| `mkc_profiles` | MKCentral profiles found from the Discord IDs (badge, teams) |
| `dstat_daily`, `dstat_user_day`, `dstat_channel_day`, `dstat_hour`, `dstat_members` | Discord growth: daily totals, counts per member (90 days), per channel, per hour, joins / leaves / first message |
| `an_views`, `an_events` | Visitor statistics: page views (with time spent) and actions (13 months) |

Backup: the update script makes one before each update. By hand:
`node -e "require('better-sqlite3')('data/leaderboard.db').backup('backup.db')"`.

## API and routes

| Route | Description |
|---|---|
| `GET /api/page?path=…` | Data of a page (navigation without reload) |
| `GET /api/leaderboard/track/:id?cc=&country=&region=` | Track leaderboard |
| `GET /api/leaderboard/players\|countries\|regions?cc=` | Rankings |
| `GET /api/players/:id`, `/api/players/search?q=` | Player profile, player search |
| `GET /api/records`, `/api/recent`, `/api/stats`, `/api/meta` | Records, latest times, stats, site data |
| `GET /api/share/:id` | Data of the share window |
| `GET /api/time/:id` | Data of the time window (proof, lap splits, combo, best laps of the track) |
| `GET /api/private/:code` | Private leaderboard |
| `POST /api/submissions` | Submit a time (multipart) |
| `POST /api/submissions/:id/verify` | Enter the `/verif` code |
| `GET /api/me`, `POST /api/account/*` | Account (login required, same origin) |
| `GET /api/admin/stats`, `/api/admin/update-log` | Admin panel overview (admins only) |
| `POST /api/admin/update/start` | Start the update script (admins only, same origin) |
| `GET /api/admin/subs`, `/api/admin/sub/:id`; `POST /api/admin/sub/:id/edit\|approve\|reject\|unapprove\|delete\|announce` | Admin: times |
| `GET /api/admin/players`, `/api/admin/player/:id`; `POST /api/admin/player/:id/rename\|country\|discord\|badge\|merge\|delete` | Admin: players |
| `GET /api/admin/bot`; `POST /api/admin/bot/test-webhook\|sync-roles\|import-wrs` | Admin: bot and announcements |
| `GET /api/admin/moderation`, `/api/admin/log`; `POST /api/admin/moderation/check-links` | Admin: moderation |
| `GET /api/admin/server`, `/api/admin/backup/new`, `/api/admin/backup/file/:name`; `POST /api/admin/errors/clear`, `/api/admin/cleanup/orphans\|rejected` | Admin: server |
| `GET /api/admin/discord?days=`; `POST /api/admin/discord/report` | Admin: Discord growth, weekly report now |
| `GET /api/admin/visitors?days=` | Admin: visitor statistics |
| `POST /api/a` | Visitor statistics (page view, time spent, action); 204 |
| `GET /og/*.png`, `/share/:id.png` | Generated images |
| `GET /auth/discord`, `/auth/discord/callback`, `POST /auth/logout` | Login |
| `GET /sitemap.xml`, `/robots.txt` | SEO |

## npm scripts

| Script | Role |
|---|---|
| `npm start` / `npm run dev` | Start / start with auto-restart |
| `npm test` | Automated tests: times, points and leaderboards, rate limit, every page (en + fr), the JSON API and submissions, on a temporary database with no Discord bot. Also run by GitHub Actions (`.github/workflows/test.yml`) |
| `npm run seed` | Fake data (local only) |
| `npm run import-wrs` | Import world records from mkwrs.com |
| `npm run download-track-images` | Track images (`-- --force` to download all again) |
| `npm run download-part-images` | Combo part images |
| `npm run test-webhook` | Test the records webhook |
| `npm run test-social` | Check the X / Reddit keys |
| `npm run delete-player -- "Name"` | Delete all of a player's data |
| `npm run set-combo -- <id> tires=azure-roller` | Fix the combo of a time (`character=` `body=` `tires=` `glider=`, by id or name; the id alone shows it). The submission id is in the Discord review message and in `/api/leaderboard/track/<track>?cc=` |

## License

**Source-available, not open source** ([LICENSE](LICENSE)). You may read the code, modify it, run it on your own
machine to develop and test, and propose your changes to this project (fork, pull request). Any other use, commercial
or not (hosting it, running a copy of the site or the bot, distributing it, using the MK8DX Times name or logo), needs
written permission from the author. Contributions can be used by the project under any terms. Dependencies, fonts and
flags keep their own licenses; Mario Kart content belongs to Nintendo (fan project, not affiliated).
