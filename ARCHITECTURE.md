# ARCHITECTURE.md

Thread OS is built in layers. Each layer has one job, and the layers talk through small, clear interfaces.

```text
┌─────────────────────────────────────────────────────────────────────┐
│ OS layer (os/, Debian 12 live image — recipe, not yet boot-tested)  │
│  live-boot → systemd → threados-session.service → Xorg on tty1     │
│  optional ext4 volume labeled THREADOS-DATA → /var/lib/threados     │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ starts
┌───────────────────────────────▼─────────────────────────────────────┐
│ Electron wrapper (electron/main.cjs, electron/preload.cjs)         │
│  • starts the local service on 127.0.0.1:<random port>              │
│  • frameless BrowserWindow → http://127.0.0.1:<port>/               │
│  • IPC: open-external, power, open-url (popup routing)              │
│  • locked-down <webview> for the Browser app                        │
└───────────────┬───────────────────────────────┬─────────────────────┘
                │ loads desktop                 │ same-origin fetch
┌───────────────▼─────────────────┐   ┌─────────▼─────────────────────┐
│ Desktop UI (desktop/)           │   │ Local service (server/)       │
│  index.html + css/ + js/        │──▶│  http server + JSON API       │
│  window manager, apps, Riff,    │   │  store.js  files.js system.js │
│  hub, launcher, charts          │◀──│  no npm dependencies          │
└─────────────────────────────────┘   └─────────┬─────────────────────┘
                                                │ reads/writes
                                      ┌─────────▼─────────────────────┐
                                      │ Data folder + Files folder    │
                                      │ JSON files, user files/folders│
                                      └───────────────────────────────┘
```

## 1. Why this foundation

A desktop operating system needs a mature kernel, display stack, network stack, and browser engine. Building those from scratch would take years and would not produce a dependable daily system. Thread OS therefore uses:

- **Debian Linux** as the OS foundation: kernel, Xorg, systemd, NetworkManager, firmware, and drivers.
- **Electron (Chromium)** as both the desktop renderer and the embedded browser engine. One Chromium build runs the shell and the Browser `<webview>`, so there is no second engine to ship or patch.
- **A small local Node service** with no third-party packages for data and system readings. It runs inside Electron, and it can also run alone for browser preview and tests.

The result is a distinctive Thread OS experience on top of a reliable base. The project does not pretend its own kernel can run this desktop. The earlier text-mode i686 kernel is kept only as legacy history (see the end of this file).

## 2. Local service (`server/`)

`server/index.js` exports `createThreadServer({ dataDir, filesDir })` and starts a local HTTP server. When run directly (`npm start`), it listens on `PORT` (default 3000) and `HOST` (default `0.0.0.0`). Electron always calls `listen({ port: 0, host: '127.0.0.1' })`, which picks a free loopback port that no other machine can reach.

### Modules

| File | Role |
|:--|:--|
| `server/index.js` | Routing, static files, request limits, error mapping, CSP header, server lifecycle |
| `server/store.js` | Preferences, notes, recent items, activity, projects, focus sessions, global search, workspace summary |
| `server/files.js` | Sandboxed file service: list, read, write, mkdir, create file, rename, delete, count, content search |
| `server/system.js` | CPU delta sampler, memory, network interfaces, default route, host facts |
| `server/errors.js` | `HttpError` with status codes |

### API

Every API request and response uses JSON. Errors are `{ "error": "message" }` with the right HTTP status.

| Method | Route | Purpose |
|:--|:--|:--|
| GET | `/api/health` | Service name, version, uptime |
| GET | `/api/system` | Live CPU, memory, network, OS facts, storage paths |
| GET, PATCH | `/api/preferences` | Read or save preferences (validated field by field) |
| GET, POST | `/api/notes` | List or create notes |
| PUT, DELETE | `/api/notes/:id` | Update or delete a note |
| GET, DELETE | `/api/files?path=` | List a folder or delete a file/folder |
| GET, PUT | `/api/files/content` | Read text file or save text content |
| POST | `/api/files/folder` | Create a folder |
| POST | `/api/files/file` | Create a text file |
| POST | `/api/files/rename` | Rename a file or folder |
| GET | `/api/workspace` | Projects, recent, activity, and counts |
| POST | `/api/projects` | Create a project and its real folder with starter files |
| DELETE | `/api/projects/:id` | Delete a project and its folder |
| POST, DELETE | `/api/recent` | Add a recent item or clear the list |
| DELETE | `/api/activity` | Clear activity history |
| GET | `/api/search?q=` | Global search across notes, files, and projects with snippets |
| GET, POST, DELETE | `/api/focus` | Read focus stats, log a finished session, or clear history |

File operations record activity entries, so the Workspace Activity tab shows real note, file, and project changes.

### Validation and limits

- Request bodies are JSON objects and are limited to 1 MB.
- Names reject `/ \ : * ? " < > |`, control characters, leading/trailing issues, and `.`/`..`.
- Text files are limited to 256 KB; notes to 200,000 characters; the quick note to 4,000.
- Preferences are validated against fixed lists: wallpapers, accents, known app IDs. Riff's position is clamped.
- Project names are trimmed, stripped of control characters, and rejected if empty, longer than 40 characters, or containing reserved filename characters. The UI input also uses `maxlength="40"`.

### File sandbox

`files.js` resolves every path under the real path of the Files folder:

1. Backslashes become `/`; leading and trailing slashes are removed.
2. Any `.` or `..` segment is rejected.
3. The resolved absolute path must stay inside the Files root.
4. Existing paths are resolved with `realpath`; a symlink that points outside the root is rejected.
5. Symbolic links are skipped in folder lists and cannot be deleted through the API.

The Files root itself cannot be renamed or deleted.

### Storage format

- `preferences.json` — one object: wallpaper, accent, animations, pinnedApps, quickNote, raccoon `{ enabled, x, y }`.
- `notes.json` — array of `{ id, title, body, createdAt, updatedAt }`.
- `projects.json` — array of `{ id, name, type, description, folder, createdAt, updatedAt }`. A seeded `Welcome` project exists on first run.
- `recent.json` — up to 10 items, de-duplicated by app + path/note ID/title.
- `activity.json` — up to 40 items; identical file/note events within 45 seconds are merged.
- `focus.json` — up to 100 finished focus sessions `{ id, label, minutes, completedAt }`; the API returns the newest 12 plus today/all-time totals.
- Files folder — initial `Welcome.md`, `Projects/Welcome/README.md`, and `Documents`, `Downloads`, `Pictures` folders.

Writes use a temporary file plus rename for JSON, so a crash does not leave half-written JSON. If a JSON file is corrupt, the service logs the problem and falls back to defaults.

### Live system readings

`system.js` samples CPU times from `os.cpus()` and compares with the previous sample to get real usage per core and overall. Memory comes from `os.totalmem()` and `os.freemem()`. Network interfaces come from `os.networkInterfaces()`, and the default route is read from `/proc/net/route`. No readings are simulated. The first sample has no previous CPU baseline and reports 0.

## 3. Desktop UI (`desktop/`)

The UI has no framework, bundler, or build step. `desktop/index.html` loads CSS files and ES modules directly. The service serves them with a strict CSP.

### Boot and state

`js/main.js` owns the shared state:

- `preferences` (saved through the API and broadcast to listeners),
- the live system sample and the last 48 CPU values,
- app launching, recent recording, and workspace refresh,
- the clock, quick note autosave, and light polling every two seconds.

Boot shows the inline boot screen, fetches health and preferences, applies wallpaper/accent/motion before showing the desktop, then mounts the WindowManager, hub, mascot, and launcher. A failed service call shows a clear boot error with a Try again button.

### Window manager

`js/window-manager.js` keeps one window per app. It handles:

- default geometry clamped to the viewport above the taskbar,
- focus and z-order with active/inactive classes,
- drag from the title bar (also pulls a maximized window back to its old size),
- resize from edges and corners with minimum sizes,
- maximize/restore, minimize with animation, and close with cleanup,
- `Alt+Tab` focus cycling and viewport resize handling.

Each app module exports `mount(root, ctx, host)` and returns an optional cleanup function. `ctx` gives apps `updatePreferences`, `openApp`, `recordRecent`, system state, network label, and preference/system listeners. `host` gives `setTitle`, `close`, and `focus`. If an app throws while mounting, the window manager shows an in-window error card instead of breaking the desktop.

### Apps

| Module | Notes |
|:--|:--|
| `js/apps/browser.js` | Start page, Google search, quick links, address bar, history buttons. Electron: creates one `<webview>` and listens for navigation events. Web preview: uses `window.open` and explains the difference. |
| `js/apps/files.js` | Places sidebar, breadcrumbs, filter, list, details/editor preview. Text save updates the list and records recent. |
| `js/apps/notes.js` | Sidebar with search, list, and an autosaving editor (650 ms debounce). The saved-in-memory note is only replaced after the server confirms a write, so typing during a request cannot mark unsaved text as saved. |
| `js/apps/settings.js` | Appearance, Riff, Taskbar, and System tabs. Controls call `ctx.updatePreferences`; the server is the source of truth. |
| `js/apps/calculator.js` | Immediate-execution calculator with 14-digit input guard, grouped display, keyboard support when its window is active. |
| `js/apps/terminal.js` | Thread Shell: a safe command line over the real files/notes/projects/search APIs. Tab completion, command history, `neofetch`, `calc` (shared math parser), `theme`, and `open`. No host shell access. |
| `js/apps/focus.js` | Pomodoro timer with an SVG progress ring, pause/resume/reset, Space shortcut, chime, and a session log persisted through `/api/focus`. The timer survives window close/reopen within a session. |
| `js/apps/monitor.js` | Cards, per-core bars, facts, and a 48-sample CPU graph. |

`js/hub.js` renders Workspace (projects, recent, activity), creates and deletes projects, opens files/folders/notes/uploads from recent items, and refreshes periodically. `js/launcher.js` handles app filtering, global search across notes/files/projects via `/api/search`, a safe recursive-descent math parser for inline answers (no `eval`), arrow-key selection over the combined result list, and the guarded power menu. `js/charts.js` draws SVG graphs using inline CSS variables so accent changes update them at once.

### Riff the raccoon

`js/mascot.js` positions Riff by percentage of the viewport. Clicking opens a quick menu placed above or below Riff and kept inside the viewport. Dragging moves Riff within limits and saves `{ x, y }` to preferences. Riff is hidden by `raccoon.enabled` and can be toggled from Settings or the rail. The artwork is inline SVG in `desktop/index.html` with separate float, tail, and blink animations; `prefers-reduced-motion` and the "Desktop animations" setting stop motion. Riff's layer sits above app windows and below the launcher, quick menu, taskbar, and toasts.

### Styling

- `tokens.css` — palette, spacing, radii, fonts, shadows, accent variables.
- `base.css` — reset, typography, buttons, inputs, switches, focus rings.
- `shell.css` — wallpaper, rail, Workspace hub, side widgets, launcher, taskbar, toasts.
- `windows.css` — window frame, title bar, controls, resize handles, animations.
- `apps.css` — app layouts.
- `mascot.css` — Riff and quick menu.
- `responsive.css` — breakpoints at 1240, 1100, 920, 740, and 480 px, plus short-screen rules. Below 920 px the side widgets become a drawer. Below 740 px the rail moves above the taskbar.

Fonts (Inter and Space Grotesk) are bundled locally, so Thread OS does not fetch fonts from the network.

## 4. Electron wrapper and security

`electron/main.cjs` is CommonJS because Electron's entry points are CommonJS; the package itself is an ES module project for the server and tests.

- `app.requestSingleInstanceLock()` prevents two desktops from opening at once.
- The local service is started in-process with a random loopback port.
- The window is frameless, 1440×900 by default, with kiosk and fullscreen enabled in the live image.
- Main window navigation is restricted to its own local URL. `window.open` from the shell is denied; HTTP(S) links go to `shell.openExternal`.
- `will-attach-webview` strips preload, Node integration, and the sandbox from guest settings; only `http:`/`https:`/`about:blank` sources are accepted.
- `did-attach-webview` installs a window-open handler that sends HTTP(S) pop-up targets to the shell as `threados:open-url`. `browser.js` navigates the same webview, so a single Browser window handles pop-ups. This is covered by `npm run test:electron`.
- The webview partition `persist:threados-browser` gets a user agent without Electron or app tokens. Permission requests from web pages (camera, microphone, geolocation, notifications) are denied.
- `preload.cjs` exposes a small bridge through `contextBridge`. Power actions only work when `THREADOS_ALLOW_POWER=1` is set before Electron starts. `openExternal` returns a clear error result when no system browser exists.
- In the live image, `THREADOS_USER_DATA_DIR` points Electron's user data at the persistent data volume.

**Known security limit:** the live image runs the whole kiosk session as root with `--no-sandbox`. This suits a single-user live desktop, not a multi-user or hostile environment.

## 5. OS layer (`os/`)

`os/build-iso.sh` chooses Docker or native root and calls `os/build-iso-inner.sh`, which:

1. Runs `lb config` for Debian bookworm amd64, `iso-hybrid`, bootloaders `syslinux,grub-efi`, systemd, `live-boot`, kernel flavour `amd64`, archive areas `main contrib non-free-firmware`.
2. Adds `package-lists/threados.list.chroot` for the running system and `threados-build.list.binary` for bootloader/build tools that should not stay in the live root filesystem.
3. Copies `os/rootfs/` plus the app (`desktop/`, `server/`, `electron/`, `package.json`) and Electron runtime into `/opt/threados` in the image.
4. Runs `lb build`, copies the resulting hybrid ISO to `dist/threados.iso`, and writes its SHA-256.

At boot, `threados-session.service` conflicts with `getty@tty1` and runs `/usr/local/bin/threados-session` on tty1. That script waits up to 10 seconds for a `THREADOS-DATA` volume, mounts it at `/var/lib/threados` if found, exports data paths plus `THREADOS_KIOSK=1`, `THREADOS_ALLOW_POWER=1`, and `THREADOS_DISABLE_GPU=1`, then `exec`s `xinit` with `/usr/local/lib/threados/threados-client`. That client starts Electron with `--no-sandbox --disable-gpu --disable-dev-shm-usage`. Xorg only listens on the local display (`-nolisten tcp`).

`os/run-qemu.sh` creates the ext4 data image with label `THREADOS-DATA` if it is missing and boots the ISO with KVM when available, otherwise TCG software emulation.

This layer was **not built or booted** in the authoring environment. See [os/README.md](os/README.md) for the exact status and limits.

## 6. Legacy v1.5 kernel

Earlier work in this repository produced a 32-bit text-mode kernel (`kernel/`, `boot/`, `bootloader/`, `scripts/`, `iso/`, `Makefile`) with its own bootloader, scheduler, shell, and VGA interface. It had no graphics stack, network stack, or browser engine, so it could not support the Thread OS desktop vision. It is left untouched as history and is not part of the current build. Old documents under `docs/` (such as `docs/ARCHITECTURE.md` and `docs/screenshot_*.png`) and old translated READMEs describe that kernel.
