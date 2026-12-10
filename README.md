# 🏁 MK8DX Times — Mario Kart 8 Deluxe leaderboard

A time trial leaderboard for **Mario Kart 8 Deluxe** (150cc and 200cc, all 96 tracks including the Booster Course Pass).

- Players submit their times through a form (player name, country, track, engine class, time, proof as a **link** or an **uploaded file**).
- After submitting, the player confirms it's them on **Discord**: a tab opens with the server invite, they type `/verif`,
  the bot DMs them a 6-digit code and they enter it on the site. Their player name is then linked to their Discord account.
- Each verified submission is posted on **Discord** with two buttons: **✅ Approve** / **❌ Reject** (with an optional reason).
- Only approved times appear on the leaderboards: **per track**, **players**, **countries** and **world regions**
  (Europe, North America, South America, Asia, Africa, Oceania — deduced automatically from the player's country).
- Data is stored in a **SQLite** database (`data/leaderboard.db`).
- Includes **Terms of Use**, **Privacy Policy** (GDPR), **Legal Notice** and a "How points work" page.
- **Combos** (optional character, body, tires and glider, picked from icons) shown next to each time, with the best combos of each track.
- **Record history** of each track and the **personal progression** of each player, with charts.
- A **French version** of the whole site under `/fr`.
- A custom **preview image** for each page on Discord, X, Reddit…, and optional **automatic posts of new records on X and Reddit**.

![Home](docs/home.png)

| Track leaderboard | Tracks |
|---|---|
| ![Track leaderboard](docs/track.png) | ![Tracks](docs/tracks.png) |
| **Submission form** | **Region rankings** |
| ![Form](docs/submit.png) | ![Regions](docs/regions.png) |

## Setup

Requires **Node.js 22 or later** (`better-sqlite3` does not support older versions). On Debian/Ubuntu:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
```

Recommended: a colour emoji font, so the emojis typed by the players (🔥, 🏁…) show in colour in the preview and
share images (without it, the site uses a one-colour emoji font from `npm install`):

```bash
apt install -y fonts-noto-color-emoji
```

```bash
npm install
cp .env.example .env   # then fill in the variables
npm start              # http://localhost:3000
```

To try it with fake data: `npm run seed` (do not run it in production).

### Update script

`scripts/update.sh` updates the server packages and the site in one go, with a scrolling output window: database
backup, `git reset` to `origin/main`, `npm ci`, restart, check on the local port and on the public HTTPS address
(with the certificate expiry), automatic rollback if the site does not answer, and a security summary. Copy it out
of the repository before running it (it resets the repository while it runs):

```bash
curl -fsSL https://raw.githubusercontent.com/Zerbaib/mk8dLeaderboard/main/scripts/update.sh -o /root/update.sh
chmod +x /root/update.sh && /root/update.sh
```

Every run (nightly cron or by hand) is written to `/var/log/mk8dxtimes-update.log`. The admin page shows the last
run (result, warnings, full log) and the previous ones; set `UPDATE_LOG` in `.env` if the log is somewhere else.

### Keep it running (systemd)

Run the site as a service rather than in an SSH session, so it restarts by itself after a crash or a reboot
(otherwise search engines get 5xx errors whenever it is stopped):

```bash
cp deploy/mk8dxtimes.service /etc/systemd/system/     # adjust WorkingDirectory if the project is elsewhere
systemctl daemon-reload
systemctl enable --now mk8dxtimes
journalctl -u mk8dxtimes -f                            # logs
git pull && npm ci && systemctl restart mk8dxtimes   # update
```

## Search engines (SEO)

Every page is rendered on the server, so search engines receive the complete content (no JavaScript needed),
and the browser then navigates between pages without reloading.

- Real addresses: `/tracks`, `/track/wii-rainbow-road/200cc`, `/players?cc=200`, `/player/zerbaib`, `/countries`, `/regions`…
  Old player links like `/player/12` are redirected to the player's name.
  Old links like `/#/track/big-blue` are redirected automatically.
- Each page has its own title, description and canonical URL
  (e.g. *"Wii Rainbow Road 200cc World Record – Mario Kart 8 Deluxe"*, with the current record in the description).
- Social previews (Open Graph / Twitter cards): each page gets its own 1200×630 image, made on the fly by `src/og.js`
  (`/og/track/big-blue/150cc.png`: track image, record time and holder; player pages: points and records; contests: prize).
  The images are cached in memory and by browsers for a day; `public/og-image.png` is used if one cannot be made.
- Private leaderboards (`src/privateBoards.js`): any player logged in with Discord can create one from the account page,
  on one track and engine class, starting now or later, for 1 hour to 30 days (one running or planned at a time, 5 per day).
  It gets a link `/private/<CODE>` (old `/private#CODE` links are redirected). Times sent through the link go through the usual
  moderation and count on the public leaderboard and on the private one (best approved time per player sent during the
  leaderboard; tie: the first sent wins). The page is not indexed but has its own social preview; the moderators see the
  private leaderboard in the Discord review message, and the creator gets the podium by Discord DM when it ends.
  The page shows the evolution of the first place during the contest (chart with hours, and table).
  The creator can end it early or delete it (its times stay on the public leaderboard).
- Share button on every approved time (podium, track and player tables, account page): it opens a window with an image
  of the time made by `src/shareImage.js` (`/share/<id>.png?format=post|story&lang=en|fr`: 1080×1350 for posts, 1080×1920
  for stories), to download or send with the phone's share menu (Instagram, Snapchat, TikTok…), plus buttons for X, Instagram (Story or Post) and TikTok (image sent to the phone, or downloaded),
  Facebook, Reddit, WhatsApp and Bluesky. `/api/share/<id>` gives the time, rank and gap used by the window.
- French version: every page also exists under `/fr` (`/fr/track/big-blue/150cc`…), with `hreflang` links between the
  two versions (also in the sitemap) and a language switch in the header and the footer. The legal texts and the contest
  rules are only written in English: their French pages show a notice and are not indexed. Track and cup names use the official names of the French version of the game (`src/tracks.js`); the track search accepts both languages.
- Structured data (schema.org): `WebSite`, `Organization`, `BreadcrumbList`, `ItemList` (track leaderboards), `ProfilePage` (players).
- `/sitemap.xml` (all pages, with the date of the last approved time) and `/robots.txt`.

The absolute URLs (canonical, sitemap, previews) use `LEGAL_SITE_URL`, or `PUBLIC_URL` if it is not set:
set it to your real address (e.g. `https://mk8dxtimes.com`).

Then add the site to [Google Search Console](https://search.google.com/search-console) and submit `https://your-domain/sitemap.xml`.

## Track images

Track cards (`/tracks`) show an image on top, and the track picker of the submission form shows a thumbnail next to each track.
**`npm run download-track-images`** downloads the 96 in-game course icons (288×162) from the Super Mario Wiki into
`public/tracks/`, converted to WebP (~1.4 MB in total) when the optional `sharp` package is installed. It only fetches the
missing images (`-- --force` to download them all again) and waits 1 s between downloads.

You can also put your own images in `public/tracks/`, named with the track id (e.g. `wii-rainbow-road.jpg`): the full list
of names is in `public/tracks/README.md`. Formats: `.webp`, `.avif`, `.jpg`, `.jpeg`, `.png`, ideally 16:9.

- New images are picked up within 2 minutes, without restarting. A missing image shows a placeholder in the cup colours.
- The images are **ignored by git** (they are not published with the code): copy them to the server directly.
- Track screenshots belong to Nintendo. When images are present, the Terms of Use and the Legal Notice say so automatically.

## Combo images

Players can add their combo (character, body, tires, glider) to a time, on the submission form or later on their account
page. **`npm run download-part-images`** downloads the 129 part icons from the Super Mario Wiki into `public/parts/`
(WebP, ~620 KB). Like the track images, they are ignored by git, picked up within 2 minutes, and a missing icon shows
the first letters of the part's name. The list of parts is in `src/parts.js`.

## Record history and progression

Each track page shows how its record went down over time (chart and table), and each player page shows the player's
personal bests on each track. Both are built from the approved submissions: nothing to configure.

## Importing the current world records

`npm run import-wrs` downloads the current 150cc and 200cc world records from [mkwrs.com](https://mkwrs.com/mk8dx/)
and adds them to the database as approved times (player, country, time, date of the record, video link as proof).

- `npm run import-wrs -- --dry-run` shows what would be added without changing anything.
- Running it again only adds new records, so you can run it regularly to follow new WRs.
- Imported times are marked as reviewed by `mkwrs.com import`.
- `npm run import-wrs -- --announce` also posts the imported records on the records webhook (see below), but only those
  that beat or tie a time already in the database. Do the **first** import without `--announce` (otherwise ~190 messages).

The data belongs to mkwrs.com: credit them and ask their maintainers before importing regularly.

## Accounts (login with Discord)

Players can log in on `/account` with their Discord account (OAuth2, `identify` scope only: Discord ID, username, avatar).
The account is created automatically on the first login; the player then chooses a player name and a country
(or gets back the name they already verified with `/verif`).

Logged-in players:

- submit times **without `/verif`**: the submission goes straight to the moderators, with their Discord account shown;
- follow their submissions (pending / approved / rejected) on their account page;
- change their player name (once every 7 days, all their times follow) and their country;
- delete their account: profile, all times (approved ones included) and proof files are deleted immediately.

Players without an account can still submit with the `/verif` code, as before.

Setup:

1. Developer Portal → your application → **OAuth2**: copy the **Client ID** and **Client Secret** into
   `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`.
2. In the same page, **Redirects** → add `https://your-domain/auth/discord/callback` (it must match `PUBLIC_URL` exactly).

Cookies: a banner asks visitors to **accept or refuse** cookies on their first visit (asked again after 6 months,
"Cookie settings" link in the footer). Refusing keeps browsing and `/verif` submissions working, but blocks login
(it needs the session cookie), logs out a logged-in player and stops remembering the player name in the form.

Security: the session cookie is `HttpOnly`, `SameSite=Lax` and `Secure` over https; only a hash of the session id is stored;
the OAuth `state` is checked; account changes are refused when the request comes from another website.

## Automatic Discord roles

The bot can manage four roles (each one optional):

| Role | Who gets it |
|---|---|
| `DISCORD_VERIFIED_ROLE_ID` | every member whose Discord account is linked to a player (`/verif`, login on the site, or `/link`) |
| `DISCORD_WR_ROLE_ID` | current record holder (rank 1, ties included) on at least one track, 150cc or 200cc |
| `DISCORD_FORMER_WR_ROLE_ID` | held a record but holds none now. Imported world records (mkwrs.com) always count; a time submitted on the site only counts if another player had a time on the track meanwhile (being alone is not a record) |
| `DISCORD_TOP10_ROLE_ID` | in the top 10 of at least one track, 150cc or 200cc |

- The verified role is given **right away** when an account is linked, and removed when the account is deleted.
- When someone **joins the server** and already has an account with times, they get all their roles immediately.
- The leaderboard roles are **recomputed every `ROLE_SYNC_HOURS` hours** (48 by default): a player who drops from 9th to 11th
  loses the Top 10 role at the next sync. Moderators can run the sync at any time with **`/sync-roles`**. If a member does not get a role, **`/roles-check user`** shows what the site expects, what the member has, and what blocks it (role above the bot, wrong ID, member not on the server...).
- Members without a linked account lose these roles at the next sync; bots are never touched.
- **Roles given by hand** with **`/manual-role add user:@member role:<role>`** are never removed by the sync — useful for a
  former world record holder whose record is not in the site's history. `/manual-role remove` gives the decision back to
  the sync, `/manual-role list` shows them. Needs the "Manage Roles" permission (or being in `ADMIN_DISCORD_IDS`).
- **Server emojis in the bot messages**: if the server has emojis named `blueShell`, `redShell`, `first`, `second`,
  `third`, `coin`, `150` and `200`, the bot uses them (record taken from the leader, top 10 players passed, podiums,
  contest prizes, engine class). Without them, it falls back to standard emojis. The list is read again every 10 minutes.
- **`/emoji emoji:<emoji> name:<name>`** (admins): adds an emoji to the server under the given name. The emoji can be a
  custom emoji from another server (typed with Nitro, animated ones included), its ID, or an image link (max 256 KB).
  The bot needs the "Manage Expressions" permission.

Setup:

1. Developer Portal → your application → **Bot** → **Privileged Gateway Intents** → enable **Server Members Intent**.
   (Without it the bot still starts, but without automatic roles, and says so in the console.)
2. Give the bot the **Manage Roles** permission, and in Server settings → **Roles**, drag the bot's role **above** the 4 roles.
3. Copy each role ID (Developer Mode → right-click the role → Copy Role ID) into `.env`.

## Contests (/event)

Four contest types, started from Discord by an admin (Manage Server permission or `ADMIN_DISCORD_IDS`):

| Type | Winner |
|---|---|
| 🏁 Track of the Week | fastest approved time on the chosen track/class, submitted during the contest (tie: first submitted) |
| 📈 Biggest Progress | most points gained (150cc + 200cc) during the contest, with at least one approved time in the period |
| 🤝 Invitation Contest | most members invited with the player's own Discord invite, who joined during the contest, linked an account and have an approved time |
| 🌍 Battle of Countries | country whose players gained the most points; the prize goes to its top contributor, all its contributors get the role |

- `/event start type days prize [track cc winners]` starts a contest and posts it in `DISCORD_ANNOUNCE_CHANNEL_ID`.
- `/event status`, `/event end id` (close submissions now), `/event draw id` (draw now), `/event cancel id`.
- **Automatic Track of the Week**: `/event auto on` starts one right away (or when the running one closes), then a new
  one every week as soon as the previous one closes: random track (never the same track twice in a row), random engine
  class, prize `AUTO_TRACK_PRIZE` (default `€15 Nintendo eShop gift card`), `AUTO_TRACK_DAYS` days (default 7).
  `/event auto off` stops it (the current one still runs until its end). `/event status` shows whether it is on.
  Ending or cancelling an automatic one starts the next one within a minute while it is on.
- Fully automatic: at the end date submissions close (announcement), then after `EVENT_REVIEW_HOURS` (24 h) the results are drawn,
  announced, and each winner gets a **unique winning code** by DM. The admins get the same codes by DM.
- The bot creates one role per contest type (e.g. "🏁 Track of the Week Winner") and moves it to the latest winners.
- Public pages: `/events`, `/events/<id>` (live standings, winners) and the official rules `/events/rules` (English + French).

The bot needs **Manage Roles**, **Manage Server** (to read invites for the invitation contest) and the Server Members Intent.

## Admin panel

`/admin` shows the site statistics to the Discord accounts listed in `ADMIN_DISCORD_IDS` (comma-separated user IDs).
For everyone else the page does not exist (404).

- logged-in players: online now (active in the last 5 minutes), active in 24 h, logins in 24 h, open sessions;
- accounts: total, new in 24 h / 7 days / 30 days, latest accounts with their last activity;
- times: submitted in 24 h / 7 days, awaiting review, not verified yet, approved, rejected;
- charts of times submitted and new accounts per day (30 days), most submitted tracks, latest submissions.

- storage: free disk space, database size (and its WAL file), proof files size.

There are no visitor analytics: only logged-in players are counted, from their session.
To find your Discord user ID: Discord → Settings → Advanced → **Developer Mode**, then right-click your name → **Copy User ID**.

## Record announcements (webhook)

Every time an approved time **enters the top 10** of a track (and improves the player's best time), a message is posted
on a Discord webhook: player, time, rank, progress (`#7 → #3` or new entry), gap to the record, players overtaken, proof
and a link to the track page. A new record (or a tied record) has its own message with the previous record and the gap.
Times outside the top 10 are never announced.

1. In Discord: channel settings → **Integrations** → **Webhooks** → **New Webhook** → **Copy Webhook URL**.
2. Put it in `.env`: `DISCORD_RECORDS_WEBHOOK_URL=https://discord.com/api/webhooks/...`

Announcements are sent when a moderator clicks **Approve**, and by `npm run import-wrs -- --announce`.

To test it without touching the database:

- `npm run test-webhook` posts a "webhook connected" message;
- `npm run test-webhook -- --record` posts an example top 10 announcement, marked `[TEST]`.

When the site starts, the log shows `[webhook] Record announcements: enabled` (or why it is disabled),
and each announcement is logged as `[webhook] Announced: ...`.
Messages are queued 2 s apart to respect Discord's rate limit, and never ping anyone.

## Automatic posts on X and Reddit (optional)

When a moderator approves a **new world record** (or a tie), it can also be posted on X and on a subreddit, with a link
to the track page (whose preview image shows the record). Each network is enabled only when its keys are in `.env`;
`PUBLIC_URL` must be your `https://` address.

- **X**: create an app on [developer.x.com](https://developer.x.com) with **Read and write** permissions, then put its
  4 keys in `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` (generate the access token *after* setting the permissions).
- **Reddit**: create a **script** app on [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps) with the bot account,
  then set `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME`, `REDDIT_PASSWORD` and `REDDIT_SUBREDDIT`
  (optionally `REDDIT_FLAIR_ID`). Only post in **a subreddit you moderate** (e.g. your own): automatic posts in other
  subreddits break their rules.
- `SOCIAL_POST_MAX_RANK=3` also posts new #2 and #3 times (default 1: records only).

`npm run test-social` checks the keys (it logs in, but posts nothing) and shows an example of each text.
The startup log shows `[social] Automatic posts: X on, Reddit on (r/...)`.

## Discord bot setup

Interactive buttons require a **bot** (a plain webhook cannot receive button clicks).

1. Go to <https://discord.com/developers/applications> → **New Application**.
2. **Bot** tab → **Reset Token** → copy the token into `DISCORD_TOKEN`.
3. **OAuth2 → URL Generator**: tick `bot` **and `applications.commands`**, then the permissions
   *View Channels*, *Send Messages*, *Embed Links*, *Attach Files*. Open the generated URL to invite the bot to your server.
4. In Discord, enable **Developer Mode** (Settings → Advanced), right-click the review channel → **Copy Channel ID** → `DISCORD_CHANNEL_ID`.
   Make this channel **private** (moderators only): it contains unpublished submissions.
5. (Optional) Right-click the moderator role → **Copy Role ID** → `DISCORD_MOD_ROLE_ID`.
   Without it, anyone with the **Manage Messages** permission can review.
6. Set `PUBLIC_URL` to the public address of the site (proof files too large for Discord are linked there).
7. Create a **permanent invite** to your server (Invite people → Edit invite link → Expire after: Never) and put it in `DISCORD_INVITE_URL`.
   It is opened in a new tab when someone submits a time.

No privileged intent is needed. The slash commands are registered automatically on the server of `DISCORD_CHANNEL_ID` when the bot starts.

### Player verification

![Verification](docs/verify.png)

| Step | What happens |
|---|---|
| Submit | The time is saved but **not** sent to the moderators yet. A tab opens on `DISCORD_INVITE_URL` (only until the player's first successful verification). |
| `/verif` | The bot DMs a 6-digit code, valid 10 minutes (if DMs are closed, the code is shown only to the player in the channel). |
| Enter the code | The submission is linked to the Discord account and posted in the review channel, with the account shown. |
| Code accepted | The player receives a DM: "your time is waiting for a moderator". |
| Review | The player receives a DM when the time is approved (with their rank if they enter the top 10) or rejected. |
| Overtaken | When an approved time enters the top 10 of a track, every top 10 player it overtakes gets a DM with their new rank ("you're now #5 (was #4)", "your record was beaten", "you dropped out of the top 10"). Players tied get a DM too. |

Rules: the first verified submission links the player name to the Discord account. Afterwards only that account can submit
under that name, and one Discord account can only have one player name. Names imported from mkwrs.com are protected:
a moderator links them with **`/link player:<name> user:<@member>`** (also used to fix any link).

Protections: 5 wrong codes per submission, 20 attempts per IP every 10 minutes, a 30 s cooldown on `/verif`.
Unverified submissions are deleted after 24 hours. Without a configured bot (local tests), submissions skip verification.

## Legal pages

The Terms of Use, Privacy Policy and Legal Notice are filled in from your `.env`.
**Before going live**, set `LEGAL_OWNER_NAME`, `LEGAL_OWNER_ADDRESS`, `LEGAL_CONTACT_EMAIL`, `LEGAL_HOST_NAME` and `LEGAL_HOST_ADDRESS`:
until they are set, placeholders are highlighted in yellow on the pages.

The texts are a solid starting point for a free, non-commercial fan site run from the EU (France), but they are not legal advice — have them reviewed if your situation is different.

What the code does to match the Privacy Policy:

- explicit acceptance of the Terms / Privacy Policy is required to submit (checked server-side);
- IP addresses are only kept in memory for rate limiting, never stored;
- rejected submissions and their files are deleted automatically after `REJECTED_RETENTION_DAYS` (default 30);
- fonts and flags are self-hosted: no request to Google Fonts or any third-party CDN, no cookies, no analytics;
- erasure requests: `npm run delete-player -- "Player name"` deletes a player, all their submissions and proof files.

## Environment variables

| Variable | Description |
|---|---|
| `PORT` | HTTP port (default 3000) |
| `PUBLIC_URL` | Public URL of the site |
| `SITE_NAME` | Site name shown on the legal pages |
| `DISCORD_TOKEN` | Bot token |
| `DISCORD_CHANNEL_ID` | Channel where submissions are posted for review |
| `DISCORD_MOD_ROLE_ID` | Role allowed to review (optional) |
| `DISCORD_BOT_STATUS` | Bot status text (default `🚀 go on mk8dxtimes.com`) |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Login with Discord (OAuth2) |
| `ADMIN_DISCORD_IDS` | Discord user IDs allowed to open `/admin` |
| `DISCORD_VERIFIED_ROLE_ID`, `DISCORD_WR_ROLE_ID`, `DISCORD_FORMER_WR_ROLE_ID`, `DISCORD_TOP10_ROLE_ID` | Roles given automatically (optional) |
| `DISCORD_ANNOUNCE_CHANNEL_ID` | Channel where contests and their results are announced |
| `EVENT_REVIEW_HOURS` | Time between the end of a contest and its draw (default 24) |
| `AUTO_TRACK_PRIZE`, `AUTO_TRACK_DAYS` | Prize and duration of the automatic Track of the Week (default `€15 Nintendo eShop gift card`, 7 days) |
| `ROLE_SYNC_HOURS` | Hours between two role syncs (default 48) |
| `LOW_DISK_WARNING_MB` | A warning is logged every hour when less than this is free (default 500) |
| `DISCORD_RECORDS_WEBHOOK_URL` | Webhook where new records are announced (optional) |
| `DISCORD_INVITE_URL` | Public invite shown on the Terms page (optional) |
| `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` | Automatic posts of new records on X (optional) |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME`, `REDDIT_PASSWORD`, `REDDIT_SUBREDDIT`, `REDDIT_FLAIR_ID` | Automatic posts on your subreddit (optional) |
| `SOCIAL_POST_MAX_RANK` | Ranks posted on X/Reddit (default 1 = records only) |
| `LEGAL_SITE_URL` | Site address shown in the Terms of Use (defaults to `PUBLIC_URL`) |
| `LEGAL_OWNER_NAME`, `LEGAL_OWNER_ADDRESS`, `LEGAL_CONTACT_EMAIL` | Publisher information |
| `LEGAL_HOST_NAME`, `LEGAL_HOST_ADDRESS` | Hosting provider information |
| `REJECTED_RETENTION_DAYS` | Days before rejected submissions are deleted (default 30) |
| `DB_PATH` | SQLite database path (default `data/leaderboard.db`) |
| `MAX_UPLOAD_MB` | Max proof file size (default 50) |
| `RATE_LIMIT` | Max submissions per IP every 10 minutes (default 10) |

## Points

For each track and engine class, only a player's **best approved time** counts.

- Points = `1000 × record time ÷ player time` (the record holder gets 1,000 points).
- **Players**: sum of points across all tracks.
- **Countries / regions**: sum of the points of their players.
  The country → region mapping is in `src/countries.js` (North America includes Central America and the Caribbean; Asia includes the Middle East; Turkey and the Caucasus are in Europe).

## Project structure

```
src/server.js             Express API, submissions (uploads via multer), HTML pages
src/pages.js              Server-side rendering, sitemap.xml, robots.txt
src/auth.js               Login with Discord, sessions, account API
src/template.html         HTML shell of every page
src/db.js                 SQLite schema and leaderboard queries
src/discord.js            Discord bot: posts submissions, Approve/Reject buttons
src/tracks.js             The 96 tracks
src/parts.js              Combo parts (characters, bodies, tires, gliders)
src/og.js                 Preview images of the pages (1200×630 PNG)
src/social.js             Automatic posts on X and Reddit
src/countries.js          Countries and their world region
public/render.js          Page rendering shared by the server and the browser, in English and French (incl. legal pages)
public/app.js             Browser: navigation, filters, submission form, Discord verification
scripts/seed.js           Demo data
scripts/delete-player.js  Erasure of a player's data
```

## API

| Route | Description |
|---|---|
| `GET /api/page?path=/track/big-blue/150cc` | Data of a page (used for navigation without reload) |
| `POST /api/submissions` | Submit a time (multipart) |
| `GET /api/leaderboard/track/:id?cc=150&country=FR&region=europe` | Track leaderboard |
| `GET /api/leaderboard/players?cc=150&region=north-america` | Player rankings |
| `GET /api/leaderboard/countries?cc=150` | Country rankings |
| `GET /api/leaderboard/regions?cc=150` | Region rankings |
| `GET /api/players/:id` | Player profile |
