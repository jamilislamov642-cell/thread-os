# Thread OS user guide

Thread OS opens straight into the desktop. You do not need a terminal for daily work.

## The desktop at a glance

```text
┌────┬──────────────────────────────────────────────┬──────────────────┐
│    │  Workspace hub (projects, recent, activity)  │  Quick note      │
│ R  │                                              ├──────────────────┤
│ a  │        App windows open over this area       │  System activity │
│ i  │                                              │  live CPU, RAM,  │
│ l  │                                              │  network         │
├────┴──────────────────────────────────────────────┴──────────────────┤
│ Launcher · pinned/running apps            network · CPU · clock/date │
└───────────────────────────────────────────────────────────────────────┘
```

Riff the raccoon floats on the desktop. By default Riff sits in the lower-right area, clear of the taskbar.

- **Top bar (left rail):** logo/launcher button at the top, then Workspace, Browser, Files, Notes, Calculator, Terminal, Focus, System Monitor, and Settings. A paw button at the bottom hides or shows Riff.
- **Workspace:** the central hub. It stays behind app windows. Click its rail icon to minimize open apps and return to it.
- **Right column:** Quick note (saves as you type, up to 4,000 characters) and System activity. On narrower windows the column becomes a slide-out drawer, opened by the taskbar's panel button.
- **Bottom taskbar:** launcher button, pinned apps, running apps that are not pinned, a widgets button on narrow screens, network state, a CPU sparkline, and the time and date. Click the time/network area to open System Monitor.

## Starting apps

- Click the **Thread logo** in the rail or the **launcher button** on the taskbar, or press `Alt+Space`.
- Type part of an app name or description, for example `calc` or `notes`.
- The launcher also searches your **notes, files, and projects** across the whole workspace, and shows grouped results under Notes, Files, and Projects. Click a result to open it in the right app.
- Type a math expression such as `12*(3+4)` for an **instant answer**; press Enter or click it to copy the result to the clipboard. The parser supports `+ - * / ^ ( )` and never uses `eval`.
- Use `↑` and `↓` to pick, then press `Enter`.
- Press `Esc` or click outside to close the launcher.
- Single-click icons in the rail or taskbar to open or focus an app.

The launcher lists these apps: Workspace, Browser, Files, Notes, Calculator, Terminal, Focus, System Monitor, and Settings.

## Windows

| Action | How |
|:--|:--|
| Move | Drag the title bar. Dragging a maximized window pulls it back to its old size and keeps it under the pointer. |
| Resize | Drag any edge or corner. Each app has a minimum size. |
| Maximize / restore | Click the square button, or double-click the title bar. |
| Minimize | Click the minus button. Click the app's taskbar button to bring it back. |
| Close | Click the X. Unsaved work is saved or flushed where the app supports it (Notes, Files, quick note). |
| Switch apps | Click the taskbar icon of another app, click a visible window, or press `Alt+Tab`. |

Each app opens only one window. If it is already open, launching it again focuses and restores it. If an app asks to open a specific item (for example "Open in Files" on a project), the open window navigates to that item.

Window and taskbar states:

- The active window has a brighter border and its taskbar icon is highlighted.
- Inactive open windows are dimmer.
- Running apps have a small indicator on their taskbar icon.
- Minimized apps stay in the taskbar with a dimmed indicator.

## Workspace hub

The Workspace has three tabs:

- **Projects:** shows project cards. Each card lists the type, file count, creation time, and an "Open in Files" button. Use the **New project** button or the form's **Create** button to make a project. Enter a name, choose a type (Starter, Writing, or Design), and press Create. Thread OS creates a real folder under `Projects/<name>` with two starter files:
  - Starter: `README.md`, `ideas.md`
  - Writing: `README.md`, `notes.md`
  - Design: `README.md`, `palette.md`
- **Recent:** apps, notes, files, folders, and websites you opened recently. Click an item to reopen it. Use the clear button to empty the list; your files and notes stay.
- **Activity:** a short trail of real changes: created, updated, and deleted notes; created, saved, renamed, and deleted files; created and deleted projects. Use the clear button to empty the trail only.

The left column also shows counts for Local files and Saved notes. They link to Files and Notes. The form shows clear errors for empty names, duplicate names, and characters that are not allowed.

## Riff the raccoon

Riff is a small floating companion drawn in gray, charcoal, and blue with a dark eye mask.

- **Click Riff** to open the quick menu: Google, Browser, Files, Notes, Calculator, Terminal, Focus, Settings, and Monitor. Each opens the real app. Google opens Browser at `https://www.google.com/`.
- **Drag Riff** to move. Riff stays inside the desktop and the new position is saved.
- **Keyboard:** press `Tab` until Riff has focus, then `Enter` or `Space` to open or close the menu. `Esc` closes the menu.
- **Hide or show:** open the menu and choose **Tuck away**, click the paw button at the bottom of the rail, or use **Settings → Riff → Show Riff on the desktop**. The rail paw and Settings switch bring Riff back.
- **Bobbing, tail, and blinking** run gently. They stop when you turn off desktop animations, when your system asks for reduced motion, and while you drag Riff.

Riff floats above app windows so the shortcuts stay one click away. Move Riff somewhere clear, or hide Riff if you prefer an empty desktop.

## Apps

### Browser

- Type a website address, like `example.com`, or search words, like `thread os wallpaper`, into the Google search box on the start page or the address bar at the top.
- In the **Electron session**, the page loads inside the Browser window. The badge reads **IN APP**.
  - Back, Forward, Reload, and Home work with real page history.
  - Links that try to open a new tab or window open in the same Browser window instead. No extra windows appear.
  - A failed page shows a clear error with a **Try again** button.
  - The external-link button asks the system to open the current page in the default system browser. If none is installed, a message explains that pages open in the window instead.
- In the **web preview** (`npm start`), the badge reads **NEW TAB** and sites open in a new browser tab. Allow pop-ups for the preview if your browser blocks them.
- Quick links: Google, YouTube, GitHub, Wikipedia, and jynza.cc.
- Only `http:` and `https:` pages can load. Typed addresses without a scheme get `https://`. Anything else is treated as a Google search.
- Google can show a cookie-consent or "unusual traffic" page on some networks. That comes from Google.
- Visited pages appear in Workspace → Recent.

### Files

- The left sidebar lists **Places**: Files (root), Documents, Projects, Downloads, and Pictures.
- Click a folder to select it; double-click (or use **Open folder**) to enter. Use the breadcrumb path or the up arrow to go back.
- Type in **Filter files** to filter the current folder.
- **New folder** and **New file** ask for a name in a small dialog. New text files open in the editor right away.
- Select a text file to see and edit its content in the right preview pane. The Save button and `Ctrl+S` / `Cmd+S` save changes. The state label shows Saved, Unsaved changes, Saving, or Not saved.
- **Rename** and **Delete** act on the selected item. Delete asks for confirmation and cannot be undone.
- Folders are deleted with everything inside them, after a confirmation.
- Text files are limited to 256 KB. Binary files, including images, can be listed but not opened as text. Images have no viewer yet.
- Every create, save, rename, and delete is written to disk and appears in Activity.

### Notes

- The left side lists notes, newest first. Use **Search notes** to filter by title or text.
- Click **New note** to create one. Edit the title and body. Changes save automatically about a second after you stop typing; the state label shows Saving, Saved, or Not saved. `Ctrl+S` / `Cmd+S` saves at once.
- Click **Delete note** (trash icon) to remove a note. Confirm in the dialog.
- Notes survive restarts and page reloads. Recent notes appear in Workspace → Recent.
- The note editor is plain text.

### Settings

Settings has four tabs. Every change saves to `preferences.json` right away.

- **Appearance:** choose wallpaper (Aurora, Midnight, Nebula, Graphite, Ember, Glacier) and accent colour (Sky, Violet, Mint, Rose, Amber, Orchid). The preview updates at once. Turn **Desktop animations** off to stop window transitions and Riff's bob/blink, and to reduce glow effects.
- **Riff:** turn Riff on or off, drag the X and Y sliders to fine-tune position, or click **Reset to bottom right**. The switches use the saved position immediately.
- **Taskbar:** eight apps can be pinned: Browser, Files, Notes, Calculator, System Monitor, Focus, Terminal, and Settings. Use the arrows to reorder pinned apps and the switch to pin or unpin each one. Unpinned running apps still show in the open-window area of the taskbar.
- **System:** eight live facts about this computer (Thread OS version, operating system, architecture, hostname, processor, memory, kernel, desktop session uptime) plus the real storage paths. Buttons open Files and System Monitor.

### Calculator

- Click the keys or type when the Calculator window is active. Digits, `+`, `-`, `*` or `x`, `/`, `%`, `.`, `Enter` or `=`, `Backspace`, and `Esc` all work.
- `AC` or `Esc` clears everything. `±` changes the sign. `%` divides the current number by 100.
- Dividing by zero shows **Error** and "Cannot divide by zero". Press any digit, `AC`, or `Esc` to recover.
- The display groups thousands and shows a short history line above the current value.

### Terminal

Thread Shell is a safe command line that works on your real, sandboxed files in `~/ThreadOS`. It does not run host OS commands.

- Type `help` and press Enter to list every command.
- File commands: `pwd`, `ls [path]`, `cd [path]`, `cat <file>`, `mkdir <name>`, `touch <name>`, `write <file> <text>`, `rm <path>` (asks first). Paths are locked inside the Files folder.
- Workspace commands: `notes`, `note <title>`, `projects`, `search <words>`.
- Utilities: `calc <expression>` (same safe parser as the launcher), `open <app>`, `theme <wallpaper> [accent]`, `neofetch`, `uptime`, `whoami`, `date`, `echo`, `history`, `about`, `clear`, `exit`.
- **Tab** completes command names and file names. **↑ / ↓** walk command history. **Ctrl+L** clears the screen.
- Every create, save, and delete is written to disk and appears in Workspace → Activity.

### Focus

A pomodoro timer that keeps a real log of finished blocks.

- Pick a block: **15, 25, 45, or 60 minutes**. Optionally type what you are working on.
- Click **Start focus** (or press **Space** while the window is active) to run. The ring fills as time passes and the window title shows the countdown.
- **Pause** and **Resume** keep your place; **Reset** returns to the full block.
- When a block finishes, a gentle chime plays, a toast confirms it, and the session is saved automatically.
- **Today** and **All time** show session counts and minutes; **Recent sessions** lists your finished blocks. The trash button clears the history after a confirmation.
- The timer keeps running if you close and reopen the Focus window during the same desktop session.

### System Monitor

- CPU, memory, and uptime cards update every two seconds with real data from the service.
- The CPU graph keeps the last 48 samples. Each new sample shifts the line along and draws a thin glowing stroke.
- Per-core bars show each logical CPU. Facts below list processor, operating system, architecture, hostname, network, kernel, Thread OS version, and today's date.
- If the service stops, the rest of the desktop warns with a toast and the monitor stops updating.

## Live information and the clock

- The taskbar clock uses your computer's local time (24-hour format) and shows the short date. The Workspace shows the time, long date, and a greeting.
- The network pill shows **Online** when an interface has an address, a default route exists, and the browser reports online. It shows **Connected** with no default route, **No internet** when the browser is offline, and **Offline** when no interface is up.
- CPU usage comes from real CPU-time differences. RAM usage is real used memory (total minus free) and updates every two seconds. Values can look busy just after launch while the desktop starts.

## Keyboard shortcuts

| Keys | Action |
|:--|:--|
| `Alt+Space` | Open or close the app launcher |
| `Alt+Tab` | Switch to the next open window (restores it if minimized) |
| `Esc` | Close the launcher, Riff's menu, the widgets drawer, or an open dialog |
| `Tab` | Move focus. Every button, field, and window control is reachable. |
| `Enter` / `Space` | Activate a focused button; on Riff, toggle the quick menu |
| `↑` / `↓` / `Home` / `End` | Move through launcher results |
| `Space` | Start or pause the Focus timer while that window is active |
| `Tab` (Terminal) | Complete command and file names |
| `↑` / `↓` (Terminal) | Walk command history |
| `Ctrl+L` (Terminal) | Clear the terminal screen |
| `←` / `→` / `Home` / `End` | Move between Workspace tabs when a tab has focus |
| `Ctrl+S` / `Cmd+S` | Save in Files preview or Notes while that window is active |
| Calculator keys | Digits, operators, `Enter`, `Backspace`, `Esc`, `%`, `.` while Calculator is active |
| Double-click title bar | Maximize or restore a window |

## Saving, closing, and restarting

- Notes, Files, quick note, and Settings save to the local service as you work. Notes and Files send their pending text when the window closes.
- The quick note saves about 0.65 seconds after typing stops, when the field loses focus, and on page close.
- Quitting Electron stops the local service. Starting again reads the same folders.
- **Power menu:** in the Thread OS system session, open the launcher and use the Power button for **Restart** and **Shut down**. You get a confirmation dialog first. The menu is hidden in the desktop app and web preview because those sessions should not reboot your computer.

## If something goes wrong

- **Boot error screen:** if the local service does not answer, the boot screen shows "Thread OS could not start" with the reason and a **Try again** button. Check that the Electron app or `npm start` is still running.
- **App fails to open:** the window shows an error card with a suggestion to close and retry.
- **Files or Notes fail to save:** a toast explains why, and the editor shows **Not saved**. Your text stays in the field so you can copy it or retry.
- **Live system readings stop:** a toast appears if two polls in a row fail.
- **Live image recovery:** press `Ctrl+Alt+F2`, then use `journalctl -u threados-session -b`, `journalctl -t threados -b`, and `cat /var/log/threados-xorg.log`. See [INSTALL.md](../INSTALL.md#5-first-boot).
- **Reset everything:** close Thread OS and delete the data folders listed in [INSTALL.md](../INSTALL.md#data-backup-and-reset).
