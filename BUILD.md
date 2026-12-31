# BUILD.md

This guide covers how to set up, run, test, and build Thread OS.

## 1. Development desktop

### Requirements

- Linux x86_64 with X11 or Wayland for the Electron session (the web preview works anywhere with Node.js).
- Node.js 20 or newer and npm. This build was tested with Node 24.
- Network access to install npm packages and the Playwright browser for tests.
- On Linux, Electron needs common desktop libraries such as `libgtk-3-0`, `libnss3`, `libgbm1`, `libasound2`, `libxss1`, `libxtst6`, and `libatspi2.0-0`. A normal desktop install already has them.

### Install

```bash
npm ci
```

`npm ci` runs the Electron install script and downloads the Electron 45 binary for this platform. If the binary is missing, run:

```bash
node node_modules/electron/install.js
```

### Run the web preview

```bash
npm start
```

Open `http://localhost:3000`. The preview serves the full desktop, the local API, and the apps. In this mode the Browser opens sites in a new tab. The power menu stays hidden.

Useful server settings:

| Variable | Default | Meaning |
|:--|:--|:--|
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Listen address. The Electron app always uses `127.0.0.1` with a random port. |
| `THREADOS_DATA_DIR` | `~/.local/share/threados` | Preferences, notes, projects, recent, activity |
| `THREADOS_FILES_DIR` | `~/ThreadOS` | Files and folders shown in Files |

### Run the Electron session

```bash
npm run electron
```

The Electron main process starts its own local Thread OS service on `127.0.0.1` with a random port, then opens a frameless window at 1440×900.

| Variable | Default | Meaning |
|:--|:--|:--|
| `THREADOS_WIDTH`, `THREADOS_HEIGHT` | `1440`, `900` | Window size |
| `THREADOS_KIOSK=1` | off | Full-screen kiosk mode |
| `THREADOS_DISABLE_GPU=1` | off | Software rendering, more stable in VMs |
| `THREADOS_ALLOW_POWER=1` | off | Enables the Restart and Shut down buttons |
| `THREADOS_USER_DATA_DIR` | Electron default | Persistent browser data folder |
| `THREADOS_DATA_DIR`, `THREADOS_FILES_DIR` | same as above | Data folders |
| `THREADOS_PORT` | random | Local service port (loopback only) |

`electron/main.cjs` enforces these rules:

- The main window has `contextIsolation: true` and `nodeIntegration: false`. It may only stay on its own local URL.
- The `<webview>` used by Browser can only load `http:` and `https:`. Preload, Node, and the Electron sandbox are removed from the guest.
- Links that request a new window are cancelled and sent to the Browser app, which opens them in the same webview. No extra OS windows appear.
- The webview uses the `persist:threados-browser` partition and a plain Chromium user agent.
- The power IPC only works when the parent process sets `THREADOS_ALLOW_POWER=1` before Electron starts.
- `electron/preload.cjs` exposes only `isElectron`, `canPower`, `platform`, `versions`, `openExternal`, `power`, and `onOpenUrl`.

## 2. Tests

Install the Playwright Chromium browser once:

```bash
npx playwright install chromium
# Debian/Ubuntu if system libraries are missing:
# npx playwright install --with-deps chromium
```

Then run:

```bash
npm test
npm run test:ui
npm run test:electron
npm run screenshots
```

### Backend and storage tests — `npm test`

Uses Node's built-in test runner on a temporary data folder and file folder. No browser or network is needed.

1. Data path overrides with environment variables.
2. Health, HTML shell, CSP header, static asset, path traversal, and missing API route.
3. Preference defaults, validation, ranges, and saving.
4. Notes create, read, update, delete, and activity entries.
5. Files sandbox, folder/file create, text save, rename, conflict, delete, and root protection.
6. Projects make real folders with starter files; invalid names, duplicates, and deletion.
7. Recent items, duplicate handling, clearing recent and activity, workspace counts.
8. Focus sessions validate whole-minute input, log totals and today's stats, record activity, and clear.
9. Global search finds notes, files, and projects with snippets, validates empty queries, and returns zero for no matches.
10. Live system endpoint shape and ranges.
11. A second service instance restarting on the same folders still sees saved preferences, notes, files, and projects.

### Desktop UI test — `npm run test:ui`

Starts a private server on a random port with temporary folders, launches headless Chromium at 1440×900, and drives the real desktop:

1. Boot screen clears; clock, CPU reading, CPU graph, RAM, network, pinned apps, and Workspace load.
2. Launcher search opens Calculator; `12 + 34 = 46` and divide-by-zero show correct results.
3. Taskbar opens Notes; focus, drag, resize, maximize, restore, and minimize all change real window geometry and state.
4. Notes creates a note, waits for the saved state, checks the server, reloads the whole page, and confirms the note is still there.
5. Files creates `Documents/journey.md`, saves text, checks the file on disk through the API, and checks the activity log.
6. Settings changes wallpaper and accent, checks that the swatches and accent circles render with colour, toggles motion and Riff, moves Riff's X slider, unpins and re-pins Calculator, and checks system facts and storage paths.
7. System Monitor shows live CPU, memory, uptime, cores, facts, a graph, and a growing sample count.
8. Riff opens the quick menu with all nine shortcuts, drags to a new position, saves it, hides from the rail, and returns.
9. Browser sends a Google search, GitHub quick link, and typed domain to `window.open` with the right URLs; Riff's Google shortcut does the same. The test replaces `window.open` with a recorder so it runs without pop-ups or internet.
10. Workspace creates `UI Study`, verifies `README.md` and `notes.md` exist in its folder, and checks Recent and Activity.
11. Launcher answers `12*(3+4)` inline and searches notes, files, and projects for "Welcome".
12. Terminal runs `calc`, `pwd`, `mkdir`, `write`, `cat`, `ls`, and `theme` on real files, rejects unknown commands, and exits.
13. Focus starts, pauses, and resets a 15-minute block and shows a saved session's stats and history.
14. Settings applies the Ember and Glacier wallpapers with the Amber and Orchid accents, then restores Aurora/Sky.
15. `Alt+Space` opens the launcher, `Escape` closes it, and there are no page or console errors.

Screenshots are written to `docs/screenshots/threados/`.

If `tools/lib/libnss3.so` exists in the repository, the test adds `tools/lib` and `tools/root/usr/share` to Chromium's environment. That folder was used only on the headless authoring machine. It is ignored by git and not needed on a normal desktop.

### Electron session test — `npm run test:electron`

This test launches the real Electron wrapper with Playwright:

1. Preload bridge exists, `require` and `process` are absent from the page, and power is hidden without `THREADOS_ALLOW_POWER`.
2. The Browser loads a local Thread OS health endpoint inside a `<webview>`. The test checks the guest URL, that there is exactly one webview and one window, and that the guest user agent has no Electron or Thread OS token.
3. `window.open(..., '_blank')` from inside the guest is routed back into the same webview. The address bar follows it and no extra window is created.
4. No page errors occur.

The test needs a display. On a headless Linux machine, start Xvfb and pass its display:

```bash
Xvfb :98 -screen 0 1440x900x24 &
DISPLAY=:98 npm run test:electron
```

Xvfb needs `xauth` and XKB data. Without `DISPLAY` or `WAYLAND_DISPLAY`, the test prints a skip notice and exits with code 0.

### Screenshot gallery — `npm run screenshots`

Captures the 27 browser-preview images used in the README. The script starts a private server with temporary folders, fills them with sample notes, projects, files, focus sessions, recent items, and activity, then drives the real desktop in headless Chromium at 1440×900. It covers the launcher (apps, inline math, global search), Calculator, Notes, Files with its editor, Workspace tabs, System Monitor, Browser, Terminal, Focus, Riff's quick menu, a multitasking window layout, every Settings pane, all six wallpapers with their accents, and a 1024×768 compact layout. `electron.png` comes from `npm run test:electron`; `electron-browser.png` is a manual screenshot of github.com loaded in the Electron Browser. Run this script after `npm run test:ui` so the README images keep the sample content.

## 3. Build the bootable live image

The build uses Debian 12 `live-build` and is wrapped in `os/build-iso.sh`.

```bash
npm run build:iso
```

- **Docker path (recommended):** if Docker is installed and running, the script builds `os/Dockerfile.build` and runs the build in a privileged Debian 12 container. This works from Linux, macOS, or Windows, but the mounted Electron runtime must be the Linux x86_64 one. Run `npm ci` on Linux, or set `THREADOS_ELECTRON_DIST` to a Linux Electron dist folder.
- **Native path:** without Docker, the script uses root or `sudo` and needs `live-build`, `debootstrap`, and the host tools listed in [os/README.md](os/README.md).

Outputs:

```text
dist/threados.iso
dist/threados.iso.sha256
```

Then boot it in QEMU:

```bash
os/run-qemu.sh
```

Install QEMU first: `sudo apt-get install -y qemu-system-x86` on Debian/Ubuntu.

### Verification status of the image build

The image build and VM boot were **not run** in the environment where this project was assembled. That machine had no Docker daemon, no root access for live-build or loop mounts, and no QEMU binary. The scripts were syntax-checked, and `os/make-data-disk.sh` was run to confirm the ext4 persistence image with label `THREADOS-DATA`. The first real build may still reveal live-build or bootloader issues. See [os/README.md](os/README.md) for details and recovery steps.

## 4. Authoring environment notes

The project needs no build step: the desktop is plain HTML, CSS, and ES modules served directly by `server/index.js`. Editing files under `desktop/`, `server/`, or `electron/` is enough; reload the page or restart Electron.

`.gitignore` excludes `node_modules/`, `tools/`, `dist/`, `*.iso`, `*.img`, and build output. `tools/` held extracted test libraries and binaries on the authoring machine (a patched Xvfb, local shared libraries, and Chromium binaries). It is not part of Thread OS and can be removed at any time.

## 5. Troubleshooting

| Problem | Fix |
|:--|:--|
| `Electron runtime not found` | Run `npm ci`, then `node node_modules/electron/install.js`. |
| Electron exits with a missing library error | Install your desktop's Electron dependencies. On Debian/Ubuntu: `sudo apt install libgtk-3-0 libnss3 libgbm1 libasound2 libxss1 libxtst6 libatspi2.0-0`. |
| Electron fails on a headless server | Start a display first, for example `Xvfb :98 -screen 0 1440x900x24 &`, then `DISPLAY=:98 npm run electron`. |
| `npm run test:ui` says the browser is missing | Run `npx playwright install chromium` (or with `--with-deps`). |
| Port 3000 is in use | Run `PORT=3100 npm start`. |
| Data looks wrong after experiments | Stop the app and delete the data folders listed in [INSTALL.md](INSTALL.md#data-backup-and-reset). |
| Google shows a consent or "unusual traffic" page | That is Google's response to the network or IP address. Try another network or sign-in state. |
| The ISO build stops inside `lb build` | Read the last `[threados-build]` lines. Re-run the build; `os/build-iso-inner.sh` always recreates `dist/iso-work` so stale chroot state is not reused. |
