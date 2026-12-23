# API and routes

Every HTTP route of the site. Back to the [README](../README.md).

| Route | Description |
|---|---|
| `GET /api/page?path=…` | Data of a page (navigation without reload) |
| `GET /api/leaderboard/track/:id?cc=&country=&region=` | Track leaderboard |
| `GET /api/leaderboard/players\|countries\|regions?cc=` | Rankings |
| `GET /api/players/:id`, `/api/players/search?q=` | Player profile, player search |
| `GET /api/records`, `/api/recent`, `/api/stats`, `/api/meta` | Records, latest times, stats, site data |
| `?game=mk8`, `?game=mk7`, `?game=mkds`, `?game=mkwii`, `?game=mkworld` on the rankings, players, records, recent, stats and meta routes | Mario Kart 8 (Wii U), Mario Kart 7 (3DS), Mario Kart DS, Mario Kart Wii or Mario Kart World instead of Mario Kart 8 Deluxe; their track ids start with `mk8-` / `mk7-` / `mkds-` / `mkwii-` / `mkworld-` |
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
| `GET /api/admin/bot/import-wrs` | Admin: progress of the world record check or import (runs in the background) |
| `GET /api/admin/moderation`, `/api/admin/log`; `POST /api/admin/moderation/check-links` | Admin: moderation |
| `GET /api/admin/server`, `/api/admin/backup/new`, `/api/admin/backup/file/:name`; `POST /api/admin/errors/clear`, `/api/admin/cleanup/orphans\|rejected` | Admin: server |
| `GET /api/admin/discord?days=`; `POST /api/admin/discord/report` | Admin: Discord growth, weekly report now |
| `GET /api/admin/visitors?days=` | Admin: visitor statistics |
| `POST /api/a` | Visitor statistics (page view, time spent, action); 204 |
| `GET /og/*.png`, `/share/:id.png` | Generated images |
| `GET /auth/discord`, `/auth/discord/callback`, `POST /auth/logout` | Login |
| `GET /sitemap.xml`, `/robots.txt` | SEO |
| `GET /manifest.webmanifest` (also under `/fr`, `/mk8`, `/fr/mk8`...), `/sw.js`, `/offline`, `/fr/offline` | [App on the home screen](site-pages.md#app-on-the-home-screen) |
