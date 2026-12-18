# Accounts and badges

Login with Discord, badges, profile pictures and MKCentral. Back to the [README](../README.md).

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
`/link` works as before. Each automatic link is told in the [staff channel](discord-bot.md#update-reports) with the MKC profile, so a
moderator can check it (and fix it with `/link`). Code: `provesImported` in `src/modules/mkc.js`.
On the 52 world record holders of December 2026: 11 would be linked this way, 16 have homonyms on MKCentral,
18 have no MKCentral profile with their name.
