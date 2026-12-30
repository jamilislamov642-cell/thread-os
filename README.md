# Thread OS

Thread OS is a Linux-based desktop operating system. It opens into a midnight-navy desktop with a bottom taskbar, a searchable app launcher, six built-in apps, live system widgets, and **Riff**, a small floating raccoon who keeps your favorite apps close.

![Thread OS desktop](docs/screenshots/threados/desktop.png)

## What you get

| Part | What it does |
|:--|:--|
| **Desktop** | Aurora, Midnight, Nebula, and Graphite wallpapers. Sky, Violet, Mint, and Rose accents. Rounded windows with soft shadows and short, calm animations. |
| **Taskbar** | Launcher button, pinned apps, running-app indicators, open windows, system status, live CPU sparkline, network state, clock, and date. |
| **App launcher** | Search all apps, move with arrow keys, press Enter to open. `Alt+Space` opens it from anywhere. |
| **Windows** | Move, resize, minimize, maximize, restore, and close. One window per app. Click the taskbar to switch or restore. `Alt+Tab` cycles windows. |
| **Workspace** | Projects list, recent items, and activity. A new project makes a real folder with starter files. Quick note and live activity sit on the right. |
| **Riff the raccoon** | Floats and blinks on the desktop. Click for a quick menu: Google, Browser, Files, Notes, Calculator, Settings, and Monitor. Drag to move. Hide or show from Settings or the left rail. |
| **Browser** | Google search and real websites. In the Electron session, pages load inside the app window. Pop-ups stay in the same window. |
| **Files** | Browse local folders. Create, rename, delete, and edit text files. Paths are locked inside your Files folder. |
| **Notes** | Create, search, edit, and delete notes. Changes save to disk by themselves. |
| **Settings** | Wallpaper, accent, motion, Riff on/off and position, pinned apps and their order, and live system facts. Changes save right away. |
| **Calculator** | Mouse and keyboard input, percentages, sign change, backspace, divide-by-zero handling. |
| **System Monitor** | Real CPU usage with a live glowing line graph, per-core meters, memory use, uptime, network, and system facts. Refreshes every two seconds. |

## Screenshots

Every image below is a real screenshot of the running desktop. `npm run screenshots` captures the browser-preview images with sample notes, projects, and files in temporary folders. `npm run test:electron` captures `electron.png`; `electron-browser.png` shows github.com loaded inside the in-app Browser of the real Electron session. Nothing is drawn or edited by hand.

| | |
|:--:|:--:|
| ![App launcher](docs/screenshots/threados/launcher.png) App launcher | ![Launcher search](docs/screenshots/threados/launcher-search.png) Search in the launcher |
| ![Notes](docs/screenshots/threados/notes.png) Notes with a saved note | ![Files](docs/screenshots/threados/files.png) Files with the text editor |
| ![Calculator](docs/screenshots/threados/calculator.png) Calculator | ![System Monitor](docs/screenshots/threados/monitor.png) System Monitor with live readings |
| ![Browser](docs/screenshots/threados/browser.png) Browser start page | ![Multitasking](docs/screenshots/threados/multitasking.png) Notes, Monitor, and Calculator open together |
| ![Workspace](docs/screenshots/threados/workspace.png) Workspace projects | ![Workspace activity](docs/screenshots/threados/workspace-activity.png) Workspace activity |
| ![Workspace recent](docs/screenshots/threados/workspace-recent.png) Workspace recent items | ![Riff quick menu](docs/screenshots/threados/raccoon.png) Riff quick menu |
| ![Settings appearance](docs/screenshots/threados/settings.png) Settings: appearance | ![Settings Riff](docs/screenshots/threados/settings-riff.png) Settings: Riff |
| ![Settings taskbar](docs/screenshots/threados/settings-taskbar.png) Settings: taskbar | ![Settings system](docs/screenshots/threados/settings-system.png) Settings: system |
| ![Midnight theme](docs/screenshots/threados/theme-midnight.png) Midnight wallpaper with Mint accent | ![Nebula theme](docs/screenshots/threados/theme-nebula.png) Nebula wallpaper with Violet accent |
| ![Graphite theme](docs/screenshots/threados/theme-graphite.png) Graphite wallpaper with Rose accent | ![Compact layout](docs/screenshots/threados/compact-1024.png) Compact 1024×768 layout |
| ![Thread OS in Electron](docs/screenshots/threados/electron.png) Thread OS in the Electron session | ![Browser inside Electron](docs/screenshots/threados/electron-browser.png) A real site inside the Electron Browser |

## Run the desktop now

You need Node.js 20 or newer, npm, and a Linux x86_64 desktop session (X11 or Wayland). The Electron session needs a display server, like any desktop app.

```bash
npm ci
npm run electron
```

`npm ci` downloads the Electron runtime. If it is missing after install, run `node node_modules/electron/install.js`.

You can also preview the same desktop in a normal web browser:

```bash
npm start
# open http://localhost:3000
```

The web preview runs the full desktop and all apps. Two things differ:

- The Browser opens sites in a **new browser tab**, because a normal web page cannot embed other sites. The Electron session embeds pages inside the Browser window.
- The power menu appears only in the Thread OS system session.

Your data lives in plain folders on your computer:

| What | Default location | Override |
|:--|:--|:--|
| Preferences, notes, projects, recent items, activity | `~/.local/share/threados` | `THREADOS_DATA_DIR` |
| Files shown in the Files app | `~/ThreadOS` | `THREADOS_FILES_DIR` |
| Electron browser data (cookies, site storage) | Electron's app data folder | `THREADOS_USER_DATA_DIR` |

See [BUILD.md](BUILD.md) for setup details and test commands, and [docs/USER_GUIDE.md](docs/USER_GUIDE.md) for how to use the desktop.

## Build the bootable OS image

The `os/` folder contains a complete Debian 12 live-build setup. It packs this desktop and the Electron runtime into a bootable ISO that starts Xorg and opens Thread OS in kiosk mode. The image supports BIOS and UEFI boot and can keep your data on a labeled ext4 volume.

```bash
npm ci
npm run build:iso          # uses Docker when available, otherwise sudo + live-build
os/run-qemu.sh             # boot the ISO in QEMU with a persistent data disk
```

Read [os/README.md](os/README.md) before you build. It explains the requirements, the persistence disk, recovery consoles, and the limits.

> **Status of the OS image:** the build scripts are written, but this environment could not run them: it had no Docker daemon, no root access to install live-build, and no QEMU. **The ISO build and a real VM boot have not been verified yet.** The first run on a Docker host or a Debian/Ubuntu host with root may need small fixes. The desktop, server, and Electron session were tested directly and do pass.

## Tests and what was checked

```bash
npm test              # backend and storage tests
npm run test:ui       # real desktop in headless Chromium
npm run test:electron # real Electron session; needs a display (or Xvfb)
npm run screenshots   # capture the README gallery from the real desktop
```

| Check | Result in this build |
|:--|:--|
| `npm test` | **9 of 9 pass.** Static shell, CSP, API validation, notes, sandboxed files, projects, recent/activity, live system readings, and data surviving a service restart. |
| `npm run test:ui` | **All 11 groups pass.** Boot, launcher, calculator, window focus/drag/resize/maximize/minimize, Notes save + reload, Files create/save, Settings, Monitor, Riff menu/drag/hide, Browser targets, Workspace, keyboard shortcuts, and zero page errors. |
| `npm run test:electron` | **All 4 groups pass.** Preload bridge, isolated renderer, embedded `<webview>`, clean browser user agent, and pop-up links staying inside the same Browser window. Run under Xvfb on a headless host. |
| `npm run screenshots` | **21 images captured.** Real desktop scenes with sample notes, projects, files, recent items, activity, all four wallpapers, all four accents, every Settings pane, and the compact layout. Zero page or console errors. |
| Layout review | Screenshots reviewed at 1440×900. Layouts at 1024×768 and 1280×720 were also opened and checked: no horizontal overflow, windows fit above the taskbar. |
| OS helpers | Shell syntax checked. `os/make-data-disk.sh` created a 256 MB ext4 image with label `THREADOS-DATA` and `blkid` read it back. |
| Not verified | ISO build, VM boot, real hardware boot, disk install, Wi-Fi setup, GPU acceleration, audio, and suspend. |

A separate Electron run loaded `https://example.com/` and `https://www.google.com/` inside the embedded Browser and confirmed the webview user agent looks like plain Chromium. Google showed its French cookie-consent page in this datacenter. Google can also send automated or datacenter IP addresses to its anti-bot page; that comes from Google, not Thread OS.

## Project layout

```text
electron/            Electron main process and safe preload bridge
server/              Zero-dependency local service: API, storage, files, system readings
  index.js           HTTP server, static files, CSP, API routes
  store.js           Preferences, notes, recent items, activity, projects
  files.js           Sandboxed file service
  system.js          Real CPU, memory, uptime, and network sampling
desktop/             Desktop user interface (plain ES modules, CSS, SVG, fonts)
  index.html         Shell markup, boot screen, Riff artwork
  css/               Design tokens, shell, windows, apps, mascot, responsive rules
  js/main.js         Boot, polling, taskbar, shortcuts, shared state
  js/window-manager.js
  js/apps/           browser, files, notes, settings, calculator, monitor
  js/hub.js, mascot.js, launcher.js, charts.js, icons.js, ui.js, api.js, config.js
  assets/            Thread OS logo, Riff SVG, Inter and Space Grotesk fonts
tests/               API test, UI test, Electron test, screenshot gallery
os/                  Debian live image build kit, session scripts, QEMU runner
docs/                User guide and screenshots (threados/ holds the README gallery)
```

## Status and limits

**Thread OS desktop (tested):**

- All core desktop features listed above work and use real data. Nothing is simulated.
- The Browser uses Electron's embedded Chromium webview. Pages are real websites. Tab management, bookmarks, downloads, extensions, and password storage are not included. The "open in system browser" button needs a default browser on the host.
- Files browses images but has no image viewer or editor. Text editing is limited to 256 KB per file.
- Notes and rich text are plain text only. There is no sync or sharing.
- One window per app. Window positions are not restored after restart.
- The desktop is English-only.

**Operating system layer (not yet verified):**

- **No disk installer.** The live image runs from an ISO or USB drive. It does not install itself to an internal disk yet. A labeled `THREADOS-DATA` partition keeps files, notes, preferences, and browser data between boots.
- **Kiosk runs as root.** There is no login screen, user account, lock screen, or disk encryption. This is a single-user live session.
- **Wi-Fi has no graphical setup.** Wired DHCP works. Wi-Fi firmware and NetworkManager are included, but you must connect with `nmcli` from a recovery console.
- **Software rendering by default** so virtual machines work. GPU acceleration, audio, suspend, printers, Bluetooth, and multi-monitor setup are not configured.
- **No updates yet.** Rebuild the image to update Thread OS.

See [os/README.md](os/README.md) for the full list.

## Documentation

- [BUILD.md](BUILD.md) — install dependencies, run, test, build the image
- [INSTALL.md](INSTALL.md) — run as a desktop session, boot in a VM, write a USB drive, persistence, recovery
- [ARCHITECTURE.md](ARCHITECTURE.md) — how the desktop, server, Electron wrapper, and OS layer fit together
- [docs/USER_GUIDE.md](docs/USER_GUIDE.md) — desktop tour, apps, Riff, settings, shortcuts
- [os/README.md](os/README.md) — live image build, QEMU, persistence, limits
- [tests/README.md](tests/README.md) — what each test covers

## Legacy v1.5 kernel

This repository used to hold a small text-mode i686 kernel with a VGA shell and TUI demos. That code remains under `kernel/`, `boot/`, `bootloader/`, `scripts/`, `iso/`, `Makefile`, and old docs such as `docs/ARCHITECTURE.md`, `docs/screenshot_*.png`, `README.ru.md`, `README.de.md`, `README.az.md`, `ROADMAP.md`, and `CONTRIBUTING.md`. It cannot run a graphical desktop or a real web browser, so the current Thread OS is built on Debian Linux with Electron instead. The legacy files are not used by Thread OS and are kept as history.

## License

MIT. See [LICENSE](LICENSE).
