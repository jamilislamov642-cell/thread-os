<div align="center">

<img src="desktop/assets/logo.svg" alt="Thread OS logo" width="92" height="92">

# Thread OS

**A calm, private, hackable desktop — with a raccoon.**

Eight real apps, global search that finds your notes and files, a shell that works on your own folders,
a focus timer, six hand-drawn themes, and live system widgets. Everything runs locally. Nothing phones home.

[![License: MIT](https://img.shields.io/badge/License-MIT-7cc8ff?style=for-the-badge)](LICENSE)
[![Node 20+](https://img.shields.io/badge/Node-20%2B-43853d?style=for-the-badge&logo=nodedotjs&logoColor=white)](BUILD.md)
[![Zero runtime dependencies](https://img.shields.io/badge/Runtime%20dependencies-0-74e6c0?style=for-the-badge)](#what-makes-it-different)
[![Electron](https://img.shields.io/badge/Electron-desktop-47848f?style=for-the-badge&logo=electron&logoColor=white)](electron/main.cjs)
[![Playwright](https://img.shields.io/badge/Tested%20with-Playwright-2ead33?style=for-the-badge&logo=playwright&logoColor=white)](tests/README.md)
[![Tests passing](https://img.shields.io/badge/Tests-11%20API%20%2B%2015%20UI%20%2B%204%20Electron-93e57f?style=for-the-badge)](#tests-and-what-was-checked)
[![Real screenshots](https://img.shields.io/badge/Screenshots-29%20real%20captures-b4a1ff?style=for-the-badge)](#screenshot-gallery)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ff9ab8?style=for-the-badge)](CONTRIBUTING.md)

[🚀 Quick start](#run-the-desktop-now) · [🖼️ Interactive tour](docs/showcase/index.html) · [📸 Gallery](#screenshot-gallery) · [📖 User guide](docs/USER_GUIDE.md) · [🧱 Build the ISO](#build-the-bootable-os-image)

<br>

![Thread OS desktop](docs/screenshots/threados/desktop.png)

</div>

## Why this exists

macOS and Windows are enormous, closed, and full of things you did not ask for. Thread OS takes the opposite bet:
**a small desktop you can read, change, and trust.** The whole server is dependency-free Node. The whole desktop is
plain ES modules and CSS. Your notes, files, projects, and focus sessions live in folders you can open with any tool.
And yes — there is a floating raccoon named Riff who keeps your favorite apps one click away.

It will not replace your daily driver today. It is, however, a genuinely nicer place to think, write, and tinker.

## What makes it different

| | macOS / Windows | Thread OS |
|:--|:--|:--|
| **Your data** | Synced to vendor clouds by default | Plain local folders: `~/.local/share/threados` and `~/ThreadOS`. No account, no telemetry |
| **Search** | Searches the web and the store first | `Alt+Space` searches **your** notes, files, and projects — and answers math inline, no `eval` |
| **Terminal** | Full OS shell | A safe Thread Shell that runs `ls`, `cat`, `write`, `search`, `calc`, `theme` on your own sandboxed folders |
| **Focus** | Third-party apps and subscriptions | Built-in pomodoro timer with a real session log and daily stats |
| **Hackability** | Closed source | Read every line: zero-dependency server, plain JS/CSS desktop, one Electron wrapper |
| **Weight** | Tens of GB | A few MB of code plus the Electron runtime |
| **Companion** | Clippy, retired | Riff the raccoon, alive and draggable |
| **Honesty** | "It just works" | This README tells you exactly what is tested and what is not |

## The desktop at a glance

<div align="center">

![Workspace](docs/screenshots/threados/workspace.png)

</div>

| Part | What it does |
|:--|:--|
| **Desktop** | Six wallpapers (Aurora, Midnight, Nebula, Graphite, Ember, Glacier) and six accents (Sky, Violet, Mint, Rose, Amber, Orchid). Rounded windows, soft shadows, calm animations you can switch off. |
| **Launcher + global search** | `Alt+Space` from anywhere. Type to filter apps, search notes / files / projects across the whole workspace, or type `12*(3+4)` for an instant answer you can copy. Full keyboard navigation. |
| **Taskbar** | Launcher, eight pinned apps, running-app indicators, live CPU sparkline, network state, clock and date. Reorder and pin from Settings. |
| **Windows** | Move, resize, minimize, maximize, restore, close. `Alt+Tab` cycles. One window per app. |
| **Workspace hub** | Projects (real folders with starter files), recent items, activity trail, quick note, live system card. |
| **Terminal** | Thread Shell: `help`, `ls`, `cd`, `cat`, `mkdir`, `touch`, `write`, `rm`, `notes`, `note`, `projects`, `search`, `calc`, `open`, `theme`, `neofetch`, `history`, Tab completion, ↑↓ history. Real files, sandboxed. |
| **Focus** | 15 / 25 / 45 / 60 minute blocks, animated progress ring, pause/resume, Space shortcut, session log with today and all-time totals. |
| **Browser** | Google search and real websites. Electron embeds pages in the window; the web preview opens a new tab. |
| **Files** | Browse, create, rename, delete, edit text files. Paths are locked inside your Files folder. |
| **Notes** | Create, search, edit, delete. Autosaves to disk. |
| **Calculator** | Mouse + keyboard, percent, sign, backspace, divide-by-zero handling. |
| **System Monitor** | Real CPU with a live glowing graph, per-core meters, memory, uptime, network, system facts. Refreshes every 2 s. |
| **Settings** | Wallpaper, accent, motion, Riff on/off and position, pinned apps and order, live system facts. Saves instantly. |
| **Riff the raccoon** | Floats, blinks, drags. Quick menu: Google, Browser, Files, Notes, Calculator, Terminal, Focus, Settings, Monitor. Hide from the rail or Settings. |

## Screenshot gallery

Every image below is a **real screenshot of the running desktop** — captured by `npm run screenshots` (27 images)
and `npm run test:electron` (`electron.png`), plus one manual Electron Browser capture. Nothing is drawn or edited by hand.
Open the [interactive tour](docs/showcase/index.html) for a filterable, keyboard-navigable version of this gallery.

<details open>
<summary><b>🔎 Launcher &amp; global search</b> — apps, math, and everything you own</summary>
<br>

| | |
|:--:|:--:|
| ![App launcher](docs/screenshots/threados/launcher.png) All apps, keyboard-first | ![Launcher filter](docs/screenshots/threados/launcher-search.png) Filter apps as you type |
| ![Inline math](docs/screenshots/threados/launcher-math.png) `128*(4+2)` → instant answer, click to copy | ![Global search](docs/screenshots/threados/global-search.png) "weekend" finds a note, two files, and a project |

</details>

<details open>
<summary><b>🖥️ The new apps</b> — Terminal and Focus</summary>
<br>

| | |
|:--:|:--:|
| ![Terminal](docs/screenshots/threados/terminal.png) Thread Shell: `neofetch`, real `ls`, `calc`, `notes` | ![Focus](docs/screenshots/threados/focus.png) Focus timer running, with today's stats and session log |

</details>

<details>
<summary><b>📝 Everyday apps</b> — Notes, Files, Calculator, Monitor, Browser</summary>
<br>

| | |
|:--:|:--:|
| ![Notes](docs/screenshots/threados/notes.png) Notes, autosaved | ![Files](docs/screenshots/threados/files.png) Files with the text editor |
| ![Calculator](docs/screenshots/threados/calculator.png) Calculator | ![System Monitor](docs/screenshots/threados/monitor.png) System Monitor, live graph |
| ![Browser](docs/screenshots/threados/browser.png) Browser start page | ![Multitasking](docs/screenshots/threados/multitasking.png) Three windows, one calm desktop |

</details>

<details>
<summary><b>🗂️ Workspace</b> — projects, activity, recent</summary>
<br>

| | |
|:--:|:--:|
| ![Workspace projects](docs/screenshots/threados/workspace.png) Projects are real folders | ![Activity](docs/screenshots/threados/workspace-activity.png) Activity trail |
| ![Recent](docs/screenshots/threados/workspace-recent.png) Recent items | ![Riff menu](docs/screenshots/threados/raccoon.png) Riff's quick menu |

</details>

<details>
<summary><b>⚙️ Settings</b> — appearance, Riff, taskbar, system</summary>
<br>

| | |
|:--:|:--:|
| ![Appearance](docs/screenshots/threados/settings.png) Six wallpapers, six accents | ![Riff settings](docs/screenshots/threados/settings-riff.png) Riff on/off and position |
| ![Taskbar settings](docs/screenshots/threados/settings-taskbar.png) Pin and reorder apps | ![System facts](docs/screenshots/threados/settings-system.png) Live system facts and data paths |

</details>

<details>
<summary><b>🎨 Themes</b> — all six wallpapers</summary>
<br>

| | | |
|:--:|:--:|:--:|
| ![Midnight](docs/screenshots/threados/theme-midnight.png) Midnight · Mint | ![Nebula](docs/screenshots/threados/theme-nebula.png) Nebula · Violet | ![Graphite](docs/screenshots/threados/theme-graphite.png) Graphite · Rose |
| ![Ember](docs/screenshots/threados/theme-ember.png) Ember · Amber | ![Glacier](docs/screenshots/threados/theme-glacier.png) Glacier · Orchid | ![Compact](docs/screenshots/threados/compact-1024.png) Compact 1024×768 layout |

Aurora · Sky is the default — see the hero shot at the top.

</details>

<details>
<summary><b>🪟 Electron session</b> — the real desktop app</summary>
<br>

| | |
|:--:|:--:|
| ![Electron](docs/screenshots/threados/electron.png) Thread OS in Electron | ![Electron Browser](docs/screenshots/threados/electron-browser.png) github.com inside the in-app Browser |

</details>

## Keyboard shortcuts

| Shortcut | Action |
|:--|:--|
| `Alt+Space` | Open / close the launcher from anywhere |
| `↑` `↓` `Enter` `Esc` | Move, open, close in the launcher |
| `Alt+Tab` | Cycle open windows |
| `Esc` | Close launcher, Riff menu, or the widget drawer |
| `Space` (Focus active) | Start / pause the focus timer |
| `Tab` (Terminal) | Complete commands and file names |
| `↑` `↓` (Terminal) | Walk command history |
| `Ctrl+L` (Terminal) | Clear the screen |

## Run the desktop now

You need Node.js 20+ and npm. The Electron session needs a display server (X11/Wayland on Linux; Windows and macOS work for development).

```bash
npm ci
npm run electron        # the real desktop app
```

Or preview the same desktop in any browser:

```bash
npm start               # open http://localhost:3000
```

The web preview runs the full desktop and all apps. Two differences:

- The Browser opens sites in a **new tab** (a normal web page cannot embed other sites). Electron embeds them in the window.
- The power menu appears only in the Thread OS system session.

Your data lives in plain folders:

| What | Default location | Override |
|:--|:--|:--|
| Preferences, notes, projects, recent, activity, focus sessions | `~/.local/share/threados` | `THREADOS_DATA_DIR` |
| Files shown in the Files app | `~/ThreadOS` | `THREADOS_FILES_DIR` |
| Electron browser data | Electron's app data folder | `THREADOS_USER_DATA_DIR` |

See [BUILD.md](BUILD.md) for setup and test commands, and the [user guide](docs/USER_GUIDE.md) for the full tour.

## Build the bootable OS image

The `os/` folder is a complete Debian 12 live-build kit: it packs this desktop and Electron into a bootable ISO that
starts Xorg and opens Thread OS in kiosk mode. BIOS + UEFI, with optional persistence on a labeled ext4 volume.

```bash
npm ci
npm run build:iso       # Docker when available, otherwise sudo + live-build
os/run-qemu.sh          # boot the ISO in QEMU with a persistent data disk
```

Read [os/README.md](os/README.md) first — requirements, persistence, recovery consoles, and limits.

> **Honest status:** the build scripts are written but this environment had no Docker daemon, no root for live-build,
> and no QEMU. **The ISO build and a real VM boot have not been verified.** The desktop, server, and Electron session
> were tested directly and pass.

## Tests and what was checked

```bash
npm test                # backend and storage tests (Node test runner)
npm run test:ui         # real desktop in headless Chromium (Playwright)
npm run test:electron   # real Electron session
npm run screenshots     # regenerate the whole README gallery
```

| Check | Result in this build |
|:--|:--|
| `npm test` | **11 of 11 pass.** Shell + CSP, preferences validation, notes CRUD, sandboxed files (incl. root-level saves), projects, recent/activity, **focus session validation and totals**, **global search with snippets**, live system readings, restart persistence. |
| `npm run test:ui` | **All 15 groups pass.** Boot, launcher math + global search, Calculator, window drag/resize/maximize/minimize, Notes save + reload, Files create/save, Settings (all panes, **Ember/Glacier + Amber/Orchid**), Monitor, Riff menu/drag/hide, Browser targets, Workspace, **Terminal commands on real files**, **Focus start/pause/reset/history**, keyboard shortcuts, zero page errors. |
| `npm run test:electron` | **All 4 groups pass.** Preload bridge, isolated renderer, embedded `<webview>`, clean user agent, pop-ups staying inside the Browser window. |
| `npm run screenshots` | **27 images captured** with sample notes, projects, files, focus sessions, all six wallpapers and accents, every Settings pane, Terminal, Focus, global search, and the compact layout. Zero page or console errors. |
| Layout review | 1440×900, 1024×768, and 1280×720 checked: no horizontal overflow, windows fit above the taskbar. |
| OS helpers | Shell syntax checked; `os/make-data-disk.sh` produced a labeled ext4 image verified with `blkid`. |
| Not verified | ISO build, VM boot, real hardware, disk install, Wi-Fi GUI, GPU acceleration, audio, suspend. |

## Project layout

```text
electron/            Electron main process and safe preload bridge
server/              Zero-dependency local service
  index.js           HTTP server, static files, CSP, API routes (incl. /api/search, /api/focus)
  store.js           Preferences, notes, projects, recent, activity, focus sessions, global search
  files.js           Sandboxed file service with content search
  system.js          Real CPU, memory, uptime, and network sampling
desktop/             Plain ES modules, CSS, SVG, fonts
  index.html         Shell markup, boot screen, Riff artwork
  css/               tokens, base, shell, windows, apps, mascot, responsive
  js/main.js         Boot, polling, taskbar, shortcuts, shared state
  js/window-manager.js
  js/launcher.js     Global search + safe inline math (recursive-descent parser, no eval)
  js/apps/           browser, files, notes, calculator, terminal, focus, monitor, settings
  js/hub.js, mascot.js, charts.js, icons.js, ui.js, api.js, config.js
tests/               API test, UI test, Electron test, screenshot gallery
os/                  Debian live image build kit, session scripts, QEMU runner
docs/                User guide, architecture, interactive showcase, screenshots
```

## Status and limits

**Desktop (tested):** all features above work with real data. The Browser has no tabs/bookmarks/downloads/extensions.
Files has no image viewer; text editing is capped at 256 KB per file. Notes are plain text, no sync. One window per app;
positions are not restored after restart. English only.

**OS layer (not yet verified):** no disk installer; kiosk runs as root with no login/lock screen; Wi-Fi via `nmcli` only;
software rendering by default; no updates mechanism yet. Full list in [os/README.md](os/README.md).

## Documentation

- [BUILD.md](BUILD.md) — install, run, test, build
- [INSTALL.md](INSTALL.md) — desktop session, VM, USB, persistence, recovery
- [ARCHITECTURE.md](ARCHITECTURE.md) — how the pieces fit together
- [docs/USER_GUIDE.md](docs/USER_GUIDE.md) — desktop tour, apps, Riff, settings, shortcuts
- [docs/showcase/index.html](docs/showcase/index.html) — interactive screenshot tour (open locally)
- [os/README.md](os/README.md) — live image build, QEMU, persistence, limits
- [tests/README.md](tests/README.md) — what each test covers

## Legacy v1.5 kernel

This repository used to hold a small text-mode i686 kernel with a VGA shell and TUI demos. That code remains under
`kernel/`, `boot/`, `bootloader/`, `scripts/`, `iso/`, `Makefile`, and old docs (`README.ru.md`, `README.de.md`,
`README.az.md`, `ROADMAP.md`, `docs/screenshot_*.png`). It cannot run a graphical desktop, so the current Thread OS is
built on Debian Linux with Electron instead. The legacy files are kept as history.

## License

MIT. See [LICENSE](LICENSE).