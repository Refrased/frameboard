# Frameboard by Refrased

> Your bookmarks, framed as boards — a free, local-only new tab.

**Your new tab, but make it a workspace.** Visual bookmark boards over
cinematic dark wallpapers — free, open source, local-only, and about **653 KB**
total. Paid bookmark managers ship 55 MB extensions, want a subscription, an
account, and permission to read every site you visit. Frameboard wants none of
that: no account, no cloud, no telemetry, no remote requests. Vanilla
HTML/CSS/JS — no frameworks, no webfonts, nothing to phone home with.

Made by [Refrased](https://refrased.dev) · MIT · ⭐ star it if it earns a spot
on your new tab

![Frameboard Center Stage](docs/screenshots/arrangement-center-stage.png)

## Why

- **Free forever.** MIT licensed, no premium tier, no trial countdown.
- **~653 KB.** The whole extension, wallpaper included. Idle CPU is zero —
  the service worker sleeps until you quick-save something.
- **Local-only.** Your boards live in `chrome.storage.local` on your machine.
  Frameboard makes zero network requests of its own and cannot read your history
  or page content. No all-sites permission, ever.
- **Actually pretty.** Dark cinematic themes, animated GIF/video wallpapers,
  cursor glow, glass boards — without the 55 MB bloat.

## Install

### Load unpacked (available now)

1. Download `frameboard.zip` from this repo's
   [Releases](../../releases) page (or clone this repo) and extract it
   to a folder you'll keep, e.g. `Documents\frameboard`. Chrome loads the
   extension from that folder, so don't delete it afterwards.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the extracted folder (the one containing
   `manifest.json`).
5. Open a new tab. Starter boards (Dev / Watch / Daily) are seeded — rename
   or delete anything.
6. Grey bar at the bottom? That's Chrome's footer (added in Chrome 138 under
   every extension new tab) — no extension can remove it, but you can:
   right-click the bar → **Hide footer on New Tab page**, or Customize
   Chrome → Footer → turn off **Show footer on New Tab page**. One time, gone
   for good.

**Updating:** replace the folder's files with the new version, then hit the
reload icon on the extension card in `chrome://extensions`. Your boards
survive updates — they live in Chrome storage, not in the folder.

**Uninstall:** remove it from `chrome://extensions` (that also deletes its
local storage). Export a backup first (Settings → Export backup) if you want
to keep your boards.

### Chrome Web Store

Coming soon. Until then, Load unpacked above is the official route — same
code, auditable in this repo.

## Features

- **Lottie micro-animations** — original empty-board, success-check, trash and footer-hint animations (bundled Lottie JSON + a ~4 KB local player, lazy-loaded, zero network, reduced-motion aware).

- **Pages + boards + links** — add / rename / delete, drag to reorder, drag
  links between boards
- **Quick save** — toolbar popup (pick a board), `Ctrl+Shift+Y` straight to
  Inbox, or right-click → "Save page/link to Frameboard Inbox"
- **Smart search** — filters as you type, scope toggle (all pages / this
  page), exact-match mode; `/` focuses it, Enter opens the first match,
  no match = Google search, Esc closes
- **8 arrangements** — Center Stage (default: page bar on top, boards in
  left + right stacks, centre left empty so your wallpaper subject shows),
  Corners, Bottom Row, Left Rail, Right Rail, Top Shelf, Split, Full Grid.
  Press `a` to cycle. Arrangements combine with any style below.
- **Bento boards, 18 shape layouts** — boards size themselves by link count
  (wide rectangles, tall columns, small squares) in a dense bento grid, and
  the shape is the style: Sleek (organic glass blobs), Minimal (plain text,
  no cards), Brutal (sharp rectangles, hard shadows), Circles (oval boards,
  round tiles), Pills (capsule boards + chips), Blocks (rectangle tiles),
  Neon (glowing blobs), Paper (soft light rectangles), Terminal (sharp mono
  green-on-black), Aurora (iridescent gradient glass), Mono (black/white),
  Candy (pastel), Ocean (teal wave glass), Sunset (warm gradients), Retro
  (70s cream/brown/orange), Sketch (hand-drawn notebook), Wireframe
  (blueprint outlines), and Random
  (re-rolls layout + wallpaper + accent every new tab; **Surprise me** rolls
  once and keeps it). Same boards/features in every layout; `l` cycles
- **Wallpaper gallery** — 9 bundled wallpapers (knight, anime, space, cozy,
  minimal and more) plus 4 CSS-gradient themes, or **your own image, animated
  GIF, or MP4/WebM loop**, with a dim slider and 5 accent colors. Animated
  wallpapers pause when the tab is hidden; battery-saver toggle freezes them
  entirely
- **Import anything** — existing Chrome bookmarks in one click, or a link
  file: Chrome's exported bookmarks `.html`, or a `.txt`/`.md` URL list
  (Markdown headings become boards). Duplicates are skipped and counted
- **Open in Incognito** per link, open-all per board (asks first over 10)
- **Privacy blur** (`p`) for screen-sharing
- **Trash** with restore, auto-purges after 30 days
- **Export / import** JSON backup — your data is never locked in
- **Keyboard-first** — `n` new link, `b` new board, `p` privacy,
  `l` cycle layout style, `a` cycle arrangement, `1`–`9` switch page, `/` search
- Clock, date, greeting; favicons from Chrome's local cache with letter-tile
  fallback; cursor glow that's transform-only and respects reduced-motion

## Permissions — and why each one exists

| Permission | Why |
|---|---|
| `bookmarks` | Only for the one-click "Import Chrome bookmarks" button. Never read otherwise. |
| `storage` | Save your boards/settings in `chrome.storage.local` on this machine. |
| `favicon` | Show site icons from Chrome's local favicon cache (no network fetch by Frameboard). |
| `contextMenus` | The right-click "Save to Frameboard Inbox" entries. |
| `activeTab` | Read the current tab's title/URL only when you click the toolbar button, press the shortcut, or use the context menu. |

No host permissions, no `tabs` permission, no scripting, no alarms, no
notifications. Even "Open in Incognito" needs no extra permission — it uses
`chrome.windows`, and only works if you've allowed the extension in Incognito
at `chrome://extensions`.

## RAM / CPU — honest numbers

Designed for a thermally suffering laptop:

- **Idle cost: effectively zero.** The MV3 service worker is event-driven
  (context menu / shortcut / install) and Chrome terminates it when idle.
  No polling, no alarms, no background timers.
- **New tab page:** one ordinary Chrome tab, ~75 KB of HTML/CSS/JS and a
  small DOM. Expect roughly **30–60 MB** in Chrome's Task Manager, most of
  which is Chrome's per-tab renderer baseline any page pays. Bundled image wallpapers decode to ~6 MB each;
  gradient themes (the default) cost almost nothing.
- **Animated wallpapers are the one real cost** — a GIF or video loop decodes
  frames continuously while visible. That's why there are size caps (GIF
  25 MB, video 50 MB), a warning over 8 MB GIFs, auto-pause when the tab is
  hidden, and a battery-saver toggle that freezes animation to a still frame.
  WebM loops are usually ~10× smaller than the same GIF.
- **CPU while open:** ~0% idle with a static/gradient wallpaper. The clock
  ticks once a minute (paused when hidden), animations are CSS
  transform/opacity only, the cursor glow moves via `requestAnimationFrame`
  on mousemove only, and `prefers-reduced-motion` disables motion. No WebGL,
  no particles, no backdrop-filter.
- **Disk:** ~660 KB installed, wallpapers included.

Verify it yourself: **Shift+Esc** opens Chrome's Task Manager. Open a new tab
and watch the Frameboard rows; the service-worker row disappears entirely when
it's asleep — that's the point.

## Privacy

- Boards, pages, links, trash, settings: `chrome.storage.local`, this machine
  only. Custom wallpaper: IndexedDB, same Chrome profile.
- Zero network requests, zero analytics, zero accounts. Nothing to breach,
  nothing to sell, nothing to sunset.
- Export a JSON backup from Settings any time and take your data with you.

## FAQ

**Does it sync across devices?**
Not via a server — that's the point. Export/import JSON moves your boards
anywhere. A bring-your-own-token sync may come later if people ask; it will
never require an account with us, because there is no "us" server.

**Why does Load unpacked warn about Developer mode?**
That's Chrome's standard notice for extensions installed outside the Web
Store. The code is right here — read it. Web Store listing is coming.

**Incognito button says blocked?**
Enable **Allow in incognito** for Frameboard at `chrome://extensions`, then
retry. Chrome requires that opt-in per extension.

**My GIF wallpaper is heavy. Help?**
Convert it to WebM (same loop, a fraction of the size), or turn on
Settings → Battery saver to freeze it to a still frame.

**Can I use my own wallpaper?**
Yes — image, GIF, MP4 or WebM from Settings. Static images are downscaled to
max 1920px before storing; GIF/video are stored as-is so they animate.

**Where do I get wallpapers?**
Settings → Get wallpapers links free sources: [Wallhaven](https://wallhaven.cc)
(anime/dark/minimal), [Unsplash](https://unsplash.com) (photography), and
[Pexels](https://www.pexels.com) (photos + free stock video loops). Download
a file there, then upload it as a custom wallpaper. Frameboard bundles only its
own defaults and fetches nothing itself — no hotlinking, no scraping.

**Firefox / Edge / Brave / Arc?**
Any Chromium browser should work via Load unpacked. Firefox needs a manifest
port — contributions welcome.

## Development

Pure logic lives in `core.js` (shared by the new tab, popup, service worker,
and tests). The product name is a single source of truth: `BRAND` in
`core.js` (see `docs/RENAME.md` for the few static strings).

```sh
node tests/core.test.js   # 16 tests, no dependencies
```

CI runs the tests on every push/PR; pushing a `v*` tag builds
`frameboard.zip` and attaches it to a GitHub Release.

## Contributing

Issues and PRs welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Keep it
lightweight, local-only, and permission-minimal; those are the product.

## License

MIT © 2026 Refrased
