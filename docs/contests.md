# Contests and private leaderboards

The `/event` contests and the private leaderboards players create. Back to the [README](../README.md).

## Contests (`/event`)

| Type | Winner |
|---|---|
| 🏁 Track of the Week | Fastest approved time on the track/class during the contest (tie: first sent) |
| 📈 Biggest Progress | Most points gained (150cc + 200cc) |
| 🤝 Invitation Contest | Most invited members who joined, linked an account and have an approved time |
| 🌍 Battle of Countries | Country with the most points gained; prize to its top contributor |

| Command | Role |
|---|---|
| `/event start type days prize [track cc winners game]` | Start a contest. `game`: Mario Kart 8 Deluxe by default; a Track of the Week uses the game of its track |
| `/event status` | Running contests and auto mode |
| `/event end id` / `draw id` / `cancel id` | Close now / draw now / cancel |
| `/event auto on\|off` | Automatic Track of the Week (random track and class, never the same track twice in a row) |
| `/event poster id` | Post the posters of a Track of the Week in the staff channel again |

**Track of the Week posters**: each time a Track of the Week starts (by hand or automatic), the bot posts two posters
(English + French, 1080×1350) in the [staff channel](discord-bot.md#update-reports): track picture, 150cc/200cc icon, end date, prize,
how to enter. Ready to share on the social networks. Drawn by `src/images/totwPoster.js` (sharp, no browser).
The 150cc / 200cc icons (Nintendo artwork, not in git) are downloaded once from the Super Mario Wiki, their yellow
background removed, and kept in `data/cc-icons/150cc.png` and `200cc.png` (a file placed there by hand is used as it is;
without them, the class is written in text only).

Life cycle: end date → submissions closed → `EVENT_REVIEW_HOURS` later, draw → results posted, a **unique winning code**
by DM to each winner (copy to the admins) → the contest's badge and its [badge role](discord-bot.md#automatic-roles), kept for good
(the Invitation contest, which has no badge, moves its `🤝 Top Recruiter` role to the new winners).

Public pages: `/events`, `/events/<id>` (live standings), `/events/rules`.

## Private leaderboards

- Created from the account page: one track and class, 1 h to 30 days, start now or later.
- Limits: one running or planned at a time, 5 per day.
- Link `/private/<CODE>` (not indexed, own preview image). Times go through normal moderation and also count publicly.
- Ranking: best approved time per player sent during the window (tie: first sent). Chart of the first place over time.
- At the end, the creator gets the podium by DM. They can end it early or delete it.
