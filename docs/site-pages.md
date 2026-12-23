# Site pages, SEO and points

What the public pages show, how they are indexed and how points are counted. Back to the [README](../README.md).

## Site pages

### Dates

Every time shows when it was set ("3 min ago", the date after 30 days, the full date on hover). They refresh every
minute while the page is open.

### Home

- **Latest approved times**: one line per player (a `+N` pill counts their other times of the last 24 hours), with
  WR / RR / NR pills.
- **New records**: the latest world, regional and national records (at most 2 per player).

### Activity (`/activity`)

Every approved time that changed the leaderboard: world record (WR), regional record (RR), national record (NR),
personal best, first time on a track. Counters for the last 30 days, filters by type and class, grouped by day, long
runs of the same player folded after 3. Stored in the `activity` table when a time is approved; the times approved
before are replayed once at startup.

- **Regional / national record**: beats or ties the best time of the player's region / country. Improving one's own
  record counts only when other players of that region / country have a time. Region "other" has no RR.

### Time window and proofs

"View" in the leaderboards opens a window with the proof, the lap splits, the combo, the rank and the gap:

| Proof | Shown as |
|---|---|
| YouTube (privacy-enhanced player), Twitch, Streamable, Google Drive, TikTok, Instagram, Medal | Player, loaded only on click |
| Uploaded file, imgur, Gyazo, Discord attachment, X picture (`pbs.twimg.com`), Dropbox, link to an image / video file | Image or video |
| X / Twitter post | No window: “View ↗” opens the post (X cannot be shown inside another site) |
| Other links | Window with a button to open the link |

Each track page also has a **Watch the record** block (record video, its splits and combo).

### Lap splits

Optional when sending a time: 3 laps (7 on Baby Park, `laps` in `src/game/tracks.js`). All laps or none; their sum
must match the time (1 ms of rounding allowed per lap). Shown under the times of a track (best lap of the leaderboard
in purple), in the time window and in the moderators' Discord message.

### Search, sorting and filters

- **Search**: magnifier of the header or the `/` key (top of the menu on phones). Players with approved times
  (`/api/players/search`) and tracks.
- **Sorting**: click a column header (again: reverse, third time: back to the ranking). Tables with `data-sort`.
- **Filters**: text field above the tables (player, country, track), and on track pages "with a video / lap splits /
  combo".

### Game switch

The game button next to the logo (in the menu on phones) opens a window with the Mario Kart games. The list is
`src/game/games.js`: a game with `url: null` is shown as "Coming soon"; give it the address of its leaderboard to open it.

### Mario Kart 8 (`/mk8`, `/fr/mk8`)

The Wii U game has the same pages and features as Mario Kart 8 Deluxe, under `/mk8`: `/mk8/tracks`,
`/mk8/track/water-park/150cc`, `/fr/mk8/players`...

- **Times are never mixed**: leaderboards, rankings, records, statistics, activity, combos, private leaderboards and contests only use the times of their game.
- **Accounts, profiles and badges are shared**: one Discord login, name, country and picture for every game. The badges (and the Discord roles that go with them) count the records and contests of every game; the list of a badge says which game a track is from. The player page shows the times of one game, picked with the buttons under the player's name (`/player/alice`, `/mk8/player/alice`), with the number of times in each.
- **Content of the Wii U only**: 48 tracks (32 + the 16 of its two paid packs, marked "DLC Pass"). The Booster Course Pass and the characters and parts added by Deluxe (Inklings, King Boo, Dry Bones, Bowser Jr....) are not in the lists, and a time sent with one of them is refused (`NOT_IN_MK8` in `src/game/parts.js`).
- The track and part images are the ones of Deluxe. An image named `mk8-<track>` in `public/img/tracks/` replaces the one of a track.
- The legal pages, the contest rules and the admin page stay at the root of the site (`/mk8/terms` redirects to `/terms`).

### Mario Kart 7 (`/mk7`, `/fr/mk7`)

Same rules as Mario Kart 8 (separate times, shared accounts, profiles and badges), with what is special to the 3DS game:

- **32 tracks**, in its own cups (`CUPS_MK7` in `src/game/tracks.js`). The game has no paid content.
- **150cc only**, like its time trials: no class switch on its pages, a 200cc time is refused (`ccs` in `src/game/games.js`).
- **Its own characters and parts** (17 characters, 17 karts, 10 tires, 7 gliders: `PARTS_MK7` in `src/game/parts.js`), with ids like `c-mk7-mario`. A time sent with a part of another game is refused.
- Wuhu Loop, Maka Wuhu and Rainbow Road are one long lap in 3 sections: the lap splits are the 3 sections.
- Images: `mk7-<track>` in `public/img/tracks/` and `c-mk7-<name>`... in `public/img/parts/`. Without them, the image of the same track or part of Deluxe is used when there is one, else a placeholder.

### Mario Kart DS (`/mkds`, `/fr/mkds`)

Same rules as the other games (separate times, shared accounts, profiles and badges), with what is special to the DS game:

- **32 tracks**, in its own cups (`CUPS_MKDS` in `src/game/tracks.js`). The game has no paid content.
- **150cc only**, like its time trials: no class switch on its pages, a 200cc time is refused.
- **A combo is a character and a kart** (12 characters, 36 karts: `PARTS_MKDS` in `src/game/parts.js`), with ids like `c-mkds-mario`: no tires nor glider. Shy Guy is left out, he is only in DS Download Play matches.
- GCN Baby Park has 5 laps (7 in Mario Kart 8), the other tracks 3.
- Images: `mkds-<track>` in `public/img/tracks/` and `c-mkds-<name>`, `b-mkds-<name>` in `public/img/parts/`. Without them, same fallback as Mario Kart 7.

### Mario Kart Wii (`/mkwii`, `/fr/mkwii`)

Same rules as the other games (separate times, shared accounts, profiles and badges), with what is special to the Wii game:

- **32 tracks**, in its own cups (`CUPS_MKWII` in `src/game/tracks.js`), 3 laps each. The game has no paid content.
- **150cc only**, like its time trials: no class switch on its pages, a 200cc time is refused.
- **A combo is a character and a vehicle** (25 characters, 18 karts and 18 bikes: `PARTS_MKWII` in `src/game/parts.js`), with ids like `c-mkwii-mario`: no tires nor glider. `bikes` in `src/game/games.js` makes the texts say "vehicle" instead of "kart".
- **Sizes**: a character only drives the 12 vehicles of its size (small, medium, large). The form only offers those, and a combo of two sizes is refused. A Mii can be of any size, so it can have any vehicle; its outfits A and B are one entry.
- Images: `mkwii-<track>` in `public/img/tracks/` and `c-mkwii-<name>`, `b-mkwii-<name>` in `public/img/parts/`. Without them, same fallback as Mario Kart 7.

### Mario Kart World (`/mkworld`, `/fr/mkworld`)

Same rules as the other games (separate times, shared accounts, profiles and badges), with what is special to the Switch 2 game:

- **48 tracks** (`CUPS_MKWORLD` in `src/game/tracks.js`): the 30 of its 8 cups, then the 18 its free updates added to the time trials, in two groups that are not cups: "SNES Tracks" (10, version 1.8.0) and "New Routes" (8, "Mario Bros. Circuit 2"..., version 1.9.0). The updates are free: no "DLC Pass" mark.
- Crown City and Peach Stadium are each in two cups of the game but have one time trial: listed once, so the Shell and Special Cups have 3 tracks here.
- **150cc only**, like its time trials: no class switch on its pages, a 200cc time is refused.
- **Laps** (`LAPS_MKWORLD`): 3, but 5 on the SNES tracks, Koopa Troopa Beach, Koopa Troopa Beach 2 and Airship Fortress 2, 6 sections on DK Spaceport and 4 on Rainbow Road.
- **A combo is a character and a vehicle** (50 characters, 40 vehicles: `PARTS_MKWORLD` in `src/game/parts.js`), with ids like `c-mkworld-mario`. Any character drives any vehicle. The outfits have the same stats: one entry per character.
- French names are the ones of this version of the game when they changed ("Galion de Wario", `FR_MKWORLD`).
- Images: `mkworld-<track>` in `public/img/tracks/` and `c-mkworld-<name>`, `b-mkworld-<name>` in `public/img/parts/`. Without them, the SNES tracks and Sky-High Sundae use the image of Deluxe when there is one, the others a placeholder.

### App on the home screen

The site can be installed like an app: it opens full screen, with its own icon.

- **Android**: menu of Chrome, "Install app" or "Add to home screen".
- **iPhone / iPad**: Share button, "Add to Home Screen".
- **Computer**: install icon in the address bar of Chrome or Edge.

The app opens on the game and in the language of the page it was installed from, under the name of that game ("MK7
Times"). Each game that opens gets its own manifest by itself (`src/routes/app.js`).

The service worker (`src/views/sw.js`) only saves a "No connection" page. Pages, times and images are never kept by it, so
the leaderboards are always up to date. It needs HTTPS (or `localhost`).

The icons (`public/img/icons/`) are drawn from `assets/logo-icon.svg` by `node scripts/assets/app-icons.js`; the iPhone uses
`public/apple-touch-icon.png`. An installed app belongs to its domain: people have to install it again if the site moves
to another one.

### Combos (`/combos`)

Most used full combos (times, share, players, records, average points) and parts (characters, bodies, tires,
gliders), in 150cc or 200cc, for all times, the top 10 times or the records only. The best time of each player on
each track counts once, when it was sent with its combo.

## SEO

- Server-side rendering: complete HTML without JavaScript, then navigation without reload (`/api/page`).
- Clean URLs: `/track/wii-rainbow-road/200cc`, `/player/zerbaib`, `/players?cc=200`… Old links (`/#/…`, `/player/12`,
  `/private#CODE`) are redirected.
- Per page: title, description, canonical, Open Graph / Twitter image, `hreflang` en/fr.
- schema.org: `WebSite`, `Organization`, `BreadcrumbList`, `ItemList`, `ProfilePage`.
- `/sitemap.xml` (with last modification dates) and `/robots.txt`. The sitemap is built from the database at each request: the pages of
  every open game of `src/game/games.js` (tracks, rankings, player profiles, contests), in English and French. Nothing to update by hand.
- French pages under `/fr` with the official French track names. Legal texts are English only (French pages not indexed).
- Then: add the site to [Google Search Console](https://search.google.com/search-console) with the sitemap.

## Points

Only the **best approved time** per player, track and class counts.

```
points = 1000 × record time ÷ player time        (record holder = 1000)
```

- Players: sum over all tracks. Countries / regions: sum of their players.
- Country → region mapping: `src/game/countries.js`.
