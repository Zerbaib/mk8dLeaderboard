# Discord bot

Bot setup, growth statistics, player verification, commands, roles, emojis and update reports. Back to the [README](../README.md).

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

![Verification](verify.png)

| Step | What happens |
|---|---|
| Submit | Time saved, **not** sent to moderators yet; the invite opens in a new tab |
| `/verif` | 6-digit code in a reply only the player sees (by DM if they turned them on), valid 10 min |
| Enter the code | The name is linked to the Discord account; the time goes to the review channel |
| Review | DM to the player: approved (with rank), or rejected (with reason, if turned on) |
| Overtaken | DM (if turned on) to every top 10 player passed by an approved time |

- One Discord account = one player name. Names imported from mkwrs.com are linked by a moderator with `/link`,
  unless MKCentral proves it is them ([details](accounts.md#world-record-holders-linked-by-mkcentral)).
- Limits: 5 wrong codes per submission, 20 attempts per IP / 10 min, 30 s cooldown on `/verif`.
- Unverified submissions are deleted after 24 h.
- Logged-in players (see [Accounts](accounts.md#accounts-login-with-discord)) skip this step.

### Private messages

| Message | Sent |
|---|---|
| Time approved, winning code of a contest (and its copy to the admins), podium of a private leaderboard | Always |
| `/verif` code, time waiting for review, time rejected, passed or tied in a top 10 | Only if the player turned them on (**off by default**) |

Each player turns the optional ones on or off for themselves with `/dm` (table `dm_optin`). Turning them on sends a
first message, so the player knows at once if their DMs are closed. In the code, optional messages go through
`notify()` and the others through `dm()` (`src/discord/review.js`).

### Commands

| Command | Default permission | Role |
|---|---|---|
| `/verif` | everyone | Get a verification code |
| `/dm [mode]` | everyone | Turn the optional [private messages](#private-messages) of the bot on or off for yourself (off by default); without `mode`, shows the current setting |
| `/profil [user] [player]` | everyone | Public card of a player (yourself by default): points, ranking, records, top 10 tracks, top 5 times by points (podium emojis), 150cc ⇄ 200cc button for 5 minutes, usable only by the author of the command |
| `/link player user` | Manage Messages | Link a player name to a member |
| `/sync-roles` | Manage Roles | Recompute the roles now |
| `/roles-check user` | Manage Roles | Expected vs actual roles, and what blocks them |
| `/manual-role add\|remove\|list` | Manage Roles | Roles given by hand, never removed by the sync; their badge shows on the site |
| `/emoji emoji name` | Manage Expressions | Add an emoji to the server (custom emoji, ID or image link, max 256 KB) |
| `/event …` | Manage Server | Contests (see [Contests](contests.md#contests-event)) |

Members listed in `ADMIN_DISCORD_IDS` can also use the admin commands.

### Automatic roles

| Variable | Given to |
|---|---|
| `DISCORD_VERIFIED_ROLE_ID` | Members linked to a player |
| `DISCORD_WR_ROLE_ID` | Current record holders (ties included), 150cc or 200cc |
| `DISCORD_FORMER_WR_ROLE_ID` | Held a record, holds none now (a lone time on a track does not count) |
| `DISCORD_TOP10_ROLE_ID` | Top 10 on at least one track |
| *(created by the bot)* **MKC** | Players with a visible [MKCentral](accounts.md#mkcentral-badge) profile |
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

After each run of the [update script](installation.md#update-script), the bot posts an embed in the staff channel:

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
