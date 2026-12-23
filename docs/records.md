# Record announcements and imports

Discord webhook, X and Reddit posts, and the mkwrs.com import. Back to the [README](../README.md).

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

## Importing world records

`npm run import-wrs` imports the current world records of every game of the site from [mkwrs.com](https://mkwrs.com/)
as approved times (reviewer `mkwrs.com import`).

| Game | Records read |
|---|---|
| Mario Kart World | 150cc, tracks of the free updates included |
| Mario Kart 8 Deluxe | 150cc and 200cc |
| Mario Kart 8 (Wii U) | 150cc, DLC tracks included (mkwrs.com has no 200cc for this game) |
| Mario Kart 7 | Without glitches (the separate "Glitch" table is not read) |
| Mario Kart DS | Overall records, every technique allowed (3 laps, not the best laps) |
| Mario Kart Wii | Overall records, shortcuts allowed (the "Non-Shortcut" table is not read) |

No tool-assisted time (TAS) is imported: only the tables above are read, and a row marked as TAS is left out and listed.

One page per game, 20 s apart (the crawl delay asked by the site): about 2 minutes. A game that cannot be read does not
stop the others, and a track without a record on the page is listed with a `!`. The tables, and the track names that
differ from ours, are in `PAGES` of `src/integrations/mkwrs.js`.

| Option | Effect |
|---|---|
| `-- --dry-run` | Show without writing |
| `-- --game mk7` | Only this game (`mkworld`, `mk8dx`, `mk8`, `mk7`, `mkds`, `mkwii`) |
| `-- --game mk7 --file page.html` | Read a saved copy of the page instead of downloading it |
| `-- --announce` | Also post on the webhook the records that beat or tie an existing time (not on the first import) |

Running it again only adds new records. Credit mkwrs.com and ask before importing regularly.
The same import (and a dry run) can be started from the admin panel, Bot tab.
