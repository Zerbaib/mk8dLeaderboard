# Development

Project structure and npm scripts. Back to the [README](../README.md).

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
  game/                 Mario Kart data: tracks (en + fr), games of the game switch, combo parts, countries and regions, track image sources
  db/                   SQLite: connection (schema, migrations), time, submissions, leaderboards, activity, accounts,
                        roles, admin (stats), adminTools (admin page tools + admin log)
  routes/               Express routes: static files, leaderboards, images, contests, private leaderboards,
                        submissions, admin (admin page API), app (installed app: manifests, service worker), pages (+ auth.js: Discord login, account; helpers.js)
  views/
    template.html       HTML shell
    offline.html, sw.js Page shown without a connection, and the service worker that shows it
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
                        time (time window), search, games (game window), tables (sorting, filters)
  css/                  theme.css (colours), themes/ (seasonal), base, components, pages
  img/                  badges, icons (installed app), logos, tracks and parts (the last two: not in git, see Images)
  favicon.png, logo.png, og-image.png
scripts/
  admin/                delete-player, set-combo, import-mkwrs
  assets/               badge-icon, logo-emoji, app-icons, download-track-images, download-part-images
  dev/                  seed, test-webhook, test-social
  update.sh             Server + site update (see Update script)
deploy/                 systemd service
test/                   Automated tests (npm test), run by GitHub Actions on every push to main and every pull request
```

## npm scripts

| Script | Role |
|---|---|
| `npm start` / `npm run dev` | Start / start with auto-restart |
| `npm test` | Automated tests: times, points and leaderboards, rate limit, every page (en + fr), the JSON API and submissions, on a temporary database with no Discord bot. Also run by GitHub Actions (`.github/workflows/test.yml`) |
| `npm run seed` | Fake data (local only) |
| `npm run import-wrs` | Import the world records of every game from mkwrs.com ([options](records.md#importing-world-records)) |
| `npm run download-track-images` | Track images (`-- --force` to download all again) |
| `npm run download-part-images` | Combo part images |
| `npm run test-webhook` | Test the records webhook |
| `npm run test-social` | Check the X / Reddit keys |
| `npm run delete-player -- "Name"` | Delete all of a player's data |
| `npm run set-combo -- <id> tires=azure-roller` | Fix the combo of a time (`character=` `body=` `tires=` `glider=`, by id or name; the id alone shows it). The submission id is in the Discord review message and in `/api/leaderboard/track/<track>?cc=` |
