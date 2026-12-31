# Thread OS tests

Four entry points cover the local service, the desktop UI, the Electron wrapper, and the README screenshot gallery.

| Command | File | Needs | Covers |
|:--|:--|:--|:--|
| `npm test` | `tests/api.test.mjs` | Node.js | API, preferences, notes, files sandbox, projects, recent/activity, focus sessions, global search, live system data, restart persistence |
| `npm run test:ui` | `tests/ui.test.mjs` | Node.js, Playwright Chromium | Real desktop in headless Chromium at 1440×900; writes screenshots |
| `npm run test:electron` | `tests/electron.test.mjs` | Electron, a display or Xvfb | Preload bridge, renderer isolation, webview, user agent, pop-up routing |
| `npm run screenshots` | `tests/screenshots.mjs` | Node.js, Playwright Chromium | Captures the 27 browser-preview images in the README gallery from the real desktop |

Setup:

```bash
npm ci
npx playwright install chromium
npm test
npm run test:ui
npm run test:electron
npm run screenshots
```

## How the tests isolate data

- `tests/api.test.mjs` creates a temporary `data` and `files` folder for one server instance, plus a separate pair of folders for the restart-persistence test. Nothing touches your real Thread OS data.
- `tests/ui.test.mjs` starts `server/index.js` as a child process on a random free port with temporary folders, launches its own Chromium, and removes the folders at the end. It replaces `window.open` with a recorder so the Browser wiring test needs no internet or pop-up permission.
- `tests/electron.test.mjs` starts Electron with temporary data, files, and user-data folders. The Browser webview loads the local `/api/health` endpoint, so the test works offline. The pop-up routing test opens the same local endpoint with a query string from inside the guest.
- `tests/screenshots.mjs` starts its own server on a random free port with temporary folders. It fills them with sample notes, projects, files, focus sessions, recent items, and activity, then drives the real desktop and removes the folders at the end. Your real Thread OS data is never used.

If `tools/lib/libnss3.so` exists in the repository, the UI and Electron tests add the local `tools/` libraries and share folders to the environment. That folder was used only on the authoring sandbox and is ignored by git.

## Electron test display

On a normal desktop, `npm run test:electron` works directly. On a headless Linux machine:

```bash
Xvfb :98 -screen 0 1440x900x24 &
DISPLAY=:98 npm run test:electron
```

Electron needs Xvfb, `xauth`, XKB data, and its usual GTK/NSS libraries. Without `DISPLAY` or `WAYLAND_DISPLAY`, the test prints a skip notice and exits 0.

## Screenshots

`npm run screenshots` writes the README gallery to `docs/screenshots/threados/` at 1440×900:

- `desktop.png`
- `launcher.png`, `launcher-search.png`, `launcher-math.png`, `global-search.png`
- `terminal.png`, `focus.png`
- `notes.png`, `files.png`, `calculator.png`, `monitor.png`, `browser.png`
- `workspace.png`, `workspace-activity.png`, `workspace-recent.png`
- `raccoon.png`, `multitasking.png`
- `settings.png`, `settings-riff.png`, `settings-taskbar.png`, `settings-system.png`
- `theme-midnight.png`, `theme-nebula.png`, `theme-graphite.png`, `theme-ember.png`, `theme-glacier.png`
- `compact-1024.png`

`npm run test:electron` writes `electron.png`, taken with the same sample content as the browser gallery. `electron-browser.png` is a manual screenshot of `https://github.com/` loaded inside the in-app Browser of the Electron session, so running the tests does not overwrite it.

`npm run test:ui` also writes the eleven images it uses (`desktop`, `notes`, `files`, `settings`, `monitor`, `raccoon`, `browser`, `workspace`, `launcher-search`, `terminal`, `focus`) with its test data. Run `npm run screenshots` after it to restore the sample-content versions used in the README.

Older `docs/screenshot_*.png` files belong to the legacy v1.5 kernel and are not produced by these scripts.

## What the tests do not cover

- Building or booting `dist/threados.iso` (see `os/README.md`).
- Real hardware, Wi-Fi, GPU acceleration, audio, or suspend.
- Public internet Google searches in automated runs. A manual Electron run loaded `example.com` and `google.com`; in the authoring datacenter Google showed a cookie-consent page, and a manual headless Google search redirected to Google's anti-bot page.
- Visual pixel comparison. Screenshots are saved for review; the layout was also checked at 1024×768 and 1280×720 by hand.

## Notes for maintainers

- Tests use `node:assert/strict` and `node:test` only; no extra test framework is installed.
- `tests/ui.test.mjs` uses the window manager's real controls and real pointer events for drag and resize. If you change element IDs or `data-*` hooks in `desktop/`, update the selectors in the UI test.
- The server test uses an in-memory process with real file writes. Keep using `createThreadServer({ dataDir, filesDir })` for tests rather than starting the default server.
