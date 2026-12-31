# Contributing to Frameboard

Thanks for helping keep new tabs free, fast, and private.

## The three rules (they are the product)

1. **Lightweight.** Vanilla HTML/CSS/JS, no frameworks, no webfonts, no
   build step. Idle cost stays zero: event-driven only, no polling, no alarms.
2. **Local-only.** No accounts, no servers, no analytics, no network requests
   from the extension. User data never leaves the machine.
3. **Minimal permissions.** New permissions need a hard justification in the
   PR description and a README table entry. Host permissions / all-sites
   access will not be merged.

## Dev setup

No install needed. Load the folder unpacked (`chrome://extensions` →
Developer mode → Load unpacked), edit, hit reload on the extension card.

Pure logic lives in `core.js` and is shared by the new tab, popup, service
worker, and tests. UI code lives in `newtab.js` / `popup.js` / `background.js`.

```sh
node tests/core.test.js   # must pass; add tests for new core logic
for f in *.js; do node --check "$f"; done
```

## Pull requests

- One change per PR; describe what and why, note any permission or storage
  schema change (settings additions go through `defaultSettings()` +
  `ensureSettings()` so old installs migrate cleanly).
- Match the existing style: ES5-ish vanilla JS, no dependencies, comments
  explain *why*, especially around performance and privacy.
- Animated/heavy features need a pause path (hidden tab, reduced motion,
  battery saver) and a size cap.
- Don't bundle third-party wallpapers/assets or hotlink them. Bundled
  wallpapers are originals listed in the `WALLPAPERS` config in `core.js`.

## Issues

Use the templates. For bugs: Chrome version, steps, expected vs actual, and
whether it happens with a fresh profile. Never paste your backup JSON or
bookmark exports into an issue — they contain your links.

## Renaming / forking

Product name is a single source of truth (`BRAND` in `core.js`); the few
static strings are listed in `docs/RENAME.md`. Forks must keep the MIT license
notice.
