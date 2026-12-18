# Installation and production

Run the site locally, then on a server with systemd and the update script. Back to the [README](../README.md).

## Installation

```bash
# Node.js 22 (Debian / Ubuntu)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs fonts-noto-color-emoji   # the font = emojis in colour in the generated images

git clone https://github.com/Zerbaib/mk8dLeaderboard.git && cd mk8dLeaderboard
npm ci
cp .env.example .env     # fill in the variables (see Configuration)
npm start                # http://localhost:3000
```

- `npm run dev`: restarts on every file change.
- `npm run seed`: fake data for local tests (**never in production**).
- Without a Discord bot configured, submissions skip the verification (local tests only).

## Production

### systemd service

```bash
cp deploy/mk8dxtimes.service /etc/systemd/system/   # adjust WorkingDirectory if needed
systemctl daemon-reload && systemctl enable --now mk8dxtimes
journalctl -u mk8dxtimes -f                          # logs
```

The service restarts the site after a crash or a reboot. Without it, search engines get 5xx errors while it is down.

### Update script

`scripts/update.sh` updates the server and the site in one command.

| Step | What it does |
|---|---|
| 1. Server packages | `apt-get update`, `full-upgrade` (keeps config files), `autoremove` |
| 2. Backup | Copy of the database with `better-sqlite3 .backup()` in `/root/backups` (14 kept) |
| 3. Code | `git fetch`, then `git reset --hard origin/main`, with the list of new commits |
| 4. Dependencies | `npm ci --omit=dev` (only when the code changed) |
| 5. Check | Restart, test on `localhost:PORT` (**automatic rollback** if it fails), test of `PUBLIC_URL` in HTTPS, certificate expiry |
| 6. Security | `npm audit`, unattended-upgrades, ufw, reboot needed |

Install it **outside** the repository (it resets the repository while it runs), then run it by hand or with cron:

```bash
curl -fsSL https://raw.githubusercontent.com/Zerbaib/mk8dLeaderboard/main/scripts/update.sh -o /root/update.sh
chmod +x /root/update.sh && /root/update.sh

# every night at 4:00
(crontab -l; echo '0 4 * * * PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin /root/update.sh > /dev/null 2>&1') | crontab -
```

- In a terminal: colours and a scrolling output window. Without a terminal (cron): plain text.
- Log: `/var/log/mk8dxtimes-update.log`, written live (trimmed to 2 MB beyond 5 MB). It is shown on the [admin panel](admin.md#admin-panel).
- Can also be started from the admin panel (**Run update now**): it runs with `systemd-run` in its own unit
  `mk8dxtimes-update`, so restarting the site does not kill it.
- Lock (`flock /run/mk8dxtimes-update.lock`): only one run at a time (cron, SSH or admin page).
- Result posted by the bot in the **staff channel** (see [Update reports](discord-bot.md#update-reports)).
- Settings at the top of the script: `APP_DIR`, `SERVICE`, `PORT`, `BACKUP_DIR`, `KEEP_BACKUPS`, `LOG`.
