# Configuration

Every `.env` variable. Back to the [README](../README.md).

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
| `BADGE_EMOJIS` | `split` | Badge emojis the bot writes: `split` (long tags cut into several emojis, as big as the text; the single ones are uploaded too, for the members) or `single` (one emoji per badge, long tags on two lines; only these are uploaded). See [Badges](accounts.md#badges) |
| `MKCENTRAL` | `on` | `off` disables the MKCentral badges and lookups |
| `MKCENTRAL_MAX_PER_HOUR` | `60` | Max requests to MKCentral per hour |
| `MKCENTRAL_CLAIM_MIN_DAYS` | `30` | Minimum age of the MKCentral profile that proves a world record holder (see [below](accounts.md#world-record-holders-linked-by-mkcentral)) |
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
