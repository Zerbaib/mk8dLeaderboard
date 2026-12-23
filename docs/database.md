# Database

SQLite tables and backups. Back to the [README](../README.md).

SQLite, WAL mode. Tables are created and migrated at startup.

| Table | Content |
|---|---|
| `players` | Player names, country, linked Discord ID |
| `submissions` | Times, proof, combo, lap splits (JSON), status (`pending` / `approved` / `rejected`), review |
| `track_games` | Game of each track (rebuilt at startup from `src/game/tracks.js`): keeps the times of the games apart |
| `activity` | What each approved time changed (WR, RR, NR, personal best, first time) and the previous record |
| `sessions` | Login sessions (SHA-256 of the id) |
| `verification_codes` | `/verif` codes |
| `country_regions` | Country → region |
| `manual_roles` | Roles given by hand (with `/manual-role` or on Discord); their badges show on the site |
| `dm_optin` | Discord accounts that turned on the optional private messages of the bot (`/dm`) |
| `kv` | Small settings (auto contest mode, last role sync, last update reported, last announcements and posts…) |
| `admin_log` | Reviews (Discord buttons included) and changes made on the admin page: who, what, on which time / player |
| `events`, `event_snapshots`, `event_winners`, `invite_joins` | Contests (`events.game`: the game they are played on) |
| `private_boards` | Private leaderboards |
| `mkc_profiles` | MKCentral profiles found from the Discord IDs (badge, teams) |
| `dstat_daily`, `dstat_user_day`, `dstat_channel_day`, `dstat_hour`, `dstat_members` | Discord growth: daily totals, counts per member (90 days), per channel, per hour, joins / leaves / first message |
| `an_views`, `an_events` | Visitor statistics: page views (with time spent) and actions (13 months) |

Backup: the update script makes one before each update. By hand:
`node -e "require('better-sqlite3')('data/leaderboard.db').backup('backup.db')"`.
