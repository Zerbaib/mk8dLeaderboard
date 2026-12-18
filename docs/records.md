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

`npm run import-wrs` imports the current 150cc / 200cc world records from [mkwrs.com](https://mkwrs.com/mk8dx/)
as approved times (reviewer `mkwrs.com import`).

| Option | Effect |
|---|---|
| `-- --dry-run` | Show without writing |
| `-- --announce` | Also post on the webhook the records that beat or tie an existing time (not on the first import) |

Running it again only adds new records. Credit mkwrs.com and ask before importing regularly.
The same import (and a dry run) can be started from the admin panel, Bot tab.
