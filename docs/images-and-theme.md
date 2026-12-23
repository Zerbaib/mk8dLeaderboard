# Images and theme

Track and part images, generated images, colours and seasonal themes. Back to the [README](../README.md).

## Images

| Image | Source | Details |
|---|---|---|
| Track images | `npm run download-track-images` | 96 icons of Mario Kart 8 Deluxe, 48 of Mario Kart World, and 32 screenshots each of Mario Kart 7, Mario Kart DS and Mario Kart Wii from the Super Mario Wiki → `public/img/tracks/` (WebP, ~2 MB) |
| Combo parts | `npm run download-part-images` | 379 icons (51 of them for Mario Kart 7, 48 for Mario Kart DS, 61 for Mario Kart Wii, 90 for Mario Kart World) → `public/img/parts/` (WebP, ~850 KB) |
| Page previews | `src/images/og.js` → `/og/<page>.png` | 1200×630, made on the fly, cached 1 day |
| Share images | `src/images/share.js` → `/share/<id>.png?format=post\|story&lang=en\|fr` | 1080×1350 or 1080×1920 |
| Track of the Week posters | `src/images/totwPoster.js` → staff channel | 1080×1350, English + French, see [Contests](contests.md#contests-event) |

- Track and part images are **ignored by git** (Nintendo property): copy them to the server. They are picked up within
  2 min; a placeholder shows when one is missing. Your own images: `public/img/tracks/<track-id>.webp|jpg|png…`
  (list in `public/img/tracks/README.md`).
  Images still in the old folders `public/tracks/` and `public/parts/` are copied into `public/img/` at start
  (the old folders can then be deleted); old image links (`/tracks/…`, `/parts/…`, `/badges/…`) redirect to `/img/`.
- Emojis in generated images: the colour system font (`fonts-noto-color-emoji`) when it really draws in colour,
  else the bundled one-colour Noto Emoji. The log says which: `[og] Emojis in the images: …`.
- Discord caches link previews per URL: add `?v=2` to a link to force a new preview.

## Theme and colours

All the colours live in **one block** in `public/css/theme.css` (`/* ===== 0. Theme */`). The rest of the
stylesheet only uses these variables, so changing a few values re-themes the whole site.

| Variable | Used for |
|---|---|
| `--bg` `--bg-2` `--card` `--card-2` `--line` | Surfaces, from darkest to lightest, and borders |
| `--text` `--text-2` `--muted` | Main text, paragraphs and labels, hints |
| `--red` `--red-2` `--yellow` `--blue` `--green` | Buttons, highlights and 150/200cc, links and focus, success |
| `--glow-1` `--glow-2` (+ `-strength`) | Coloured glow at the top of the page |
| `--gold` `--silver` `--bronze` `--medal-*` | Podium and ranks 1-3 |
| `--discord` `--instagram` | Other brands (official colours, leave as they are) |
| `--font` `--font-title` `--radius` | Fonts and rounded corners |

- Tints (hover, alerts, pills, shadows) are mixed from these colours with `color-mix()`: no `rgba()` to update.
- `src/config/theme.js` reads the `#hex` values of this block, so the **preview and share images** and the mobile browser
  colour (`theme-color`) follow the CSS. Keep those variables as plain `#hex`. New colours = new image URLs, so
  Discord, X... fetch the new previews by themselves.
- Other palettes that were tried are listed in a comment in the theme block (graphite, night blue, violet).

**Seasonal themes.** A block `:root[data-theme="<name>"] { ... }` in `public/css/themes/<name>.css` lists only the colours that change
(plus optional decorations scoped to `[data-theme="<name>"]`). The server puts `data-theme` on `<html>` while the season
lasts; the dates are in `SEASONS` in `src/config/theme.js` (server local time). Images and `theme-color` follow too.

| Theme | Active | Look |
|---|---|---|
| `christmas` | Dec 1, 0:00 → Dec 26, 4:00 (the nightly update) | Fir green, Christmas red and gold, candy-cane stripe, light snow, 🎄 next to the logo |

`THEME=christmas` in `.env` forces a theme (to test it), `THEME=default` turns seasonal themes off.
- The styles are in `public/css/` (theme, seasonal themes, base, components, pages), in numbered sections listed at
  the top of `theme.css`. The server puts them together in that order and inlines them in every page.
