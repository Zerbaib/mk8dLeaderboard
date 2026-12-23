# 🏁 MK8DX Times — Mario Kart 8 Deluxe leaderboard

Time trial leaderboard for **Mario Kart 8 Deluxe** (and **Mario Kart 8** on Wii U, at `/mk8`, **Mario Kart 7** on 3DS, at `/mk7`, **Mario Kart DS**, at `/mkds`, **Mario Kart Wii**, at `/mkwii`, and **Mario Kart World** on Switch 2, at `/mkworld`): 96 tracks (Booster Course Pass included), 150cc and 200cc,
moderated through a Discord bot. Live at [mk8dxtimes.com](https://mk8dxtimes.com).

![Home](docs/home.png)

| Track leaderboard | Tracks |
|---|---|
| ![Track leaderboard](docs/track.png) | ![Tracks](docs/tracks.png) |
| **Submission form** | **Region rankings** |
| ![Form](docs/submit.png) | ![Regions](docs/regions.png) |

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
| App | Can be installed on the home screen of phones and computers |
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

## Quick start

```bash
git clone https://github.com/Zerbaib/mk8dLeaderboard.git && cd mk8dLeaderboard
npm ci
cp .env.example .env     # fill in PUBLIC_URL and the Discord variables
npm start                # http://localhost:3000
```

Node.js 22 or newer. `npm run dev` restarts on every change, `npm run seed` adds fake data (local only). Server setup,
systemd and the update script: [Installation and production](docs/installation.md).

## Documentation

| Doc | What is in it |
|---|---|
| [Installation and production](docs/installation.md) | Local install, systemd service, update script |
| [Configuration](docs/configuration.md) | Every `.env` variable |
| [Discord bot](docs/discord-bot.md) | Setup, growth statistics, player verification, commands, automatic roles, server emojis, update reports |
| [Accounts and badges](docs/accounts.md) | Login with Discord, badges and their emojis, profile pictures, MKCentral |
| [Contests and private leaderboards](docs/contests.md) | `/event` contests, Track of the Week posters, private leaderboards |
| [Site pages, SEO and points](docs/site-pages.md) | Home, activity, time window and proofs, lap splits, search, combos, SEO, points formula |
| [Record announcements and imports](docs/records.md) | Discord webhook, X and Reddit, mkwrs.com import |
| [Images and theme](docs/images-and-theme.md) | Track and part images, generated images, colours, seasonal themes |
| [Admin panel](docs/admin.md) | `/admin` tabs, visitor statistics |
| [Legal and privacy](docs/privacy.md) | Legal pages, what is stored and for how long |
| [Development](docs/development.md) | Project structure (`src/`, `public/`, `scripts/`), npm scripts |
| [Database](docs/database.md) | SQLite tables, backups |
| [API and routes](docs/api.md) | Every HTTP route |

## License

**Source-available, not open source** ([LICENSE](LICENSE)). You may read the code, modify it, run it on your own
machine to develop and test, and propose your changes to this project (fork, pull request). Any other use, commercial
or not (hosting it, running a copy of the site or the bot, distributing it, using the MK8DX Times name or logo), needs
written permission from the author. Contributions can be used by the project under any terms. Dependencies, fonts and
flags keep their own licenses; Mario Kart content belongs to Nintendo (fan project, not affiliated).
