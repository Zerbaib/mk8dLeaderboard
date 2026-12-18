# Legal and privacy

Legal pages, what is stored and for how long. Back to the [README](../README.md).

- Terms of Use, Privacy Policy (GDPR) and Legal Notice are filled from the `LEGAL_*` variables (placeholders in yellow
  until set). A starting point for an EU fan site, not legal advice.
- Acceptance checked server-side on every submission.
- IP addresses: memory only (rate limiting), never stored.
- Rejected submissions and files deleted after `REJECTED_RETENTION_DAYS`.
- No third-party requests: fonts and flags are self-hosted, no third-party analytics (the [visitor statistics](admin.md#visitor-statistics) are cookieless and self-hosted, described in the Privacy Policy, as the Discord counts). Proof players (YouTube, Twitch…) load only
  when the visitor clicks play (said in the Privacy Policy); a YouTube cover image loads when a time window opens.
- Erasure request: `npm run delete-player -- "Player name"`.
