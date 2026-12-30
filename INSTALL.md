# INSTALL.md

There are two ways to install Thread OS today:

1. **Desktop session on Linux** — run the Electron session like a normal desktop app. This works now and was tested.
2. **Bootable live image** — build a Debian live ISO that starts directly into the Thread OS desktop. The build recipe is complete but was not run in the authoring environment; see the status notes in [os/README.md](os/README.md).

A full "install to internal disk" program is **not included yet**. The live image runs from an ISO or USB drive and keeps your data on a labeled partition.

## A. Desktop session on Linux

### Requirements

- Linux x86_64 with X11 or Wayland.
- Node.js 20 or newer, npm, and Git.
- About 1 GB of free disk space for Node modules and the Electron runtime.
- A display of 1024×768 or larger. 1366×768 or more looks best.

### Steps

```bash
git clone <your repository URL> thread-os
cd thread-os
npm ci
npm run electron
```

`npm ci` installs Electron and Playwright and downloads the Electron runtime. If Electron is missing, run `node node_modules/electron/install.js`.

For a plain browser preview instead of Electron:

```bash
npm start
# open http://localhost:3000
```

### Where your data is kept

| Data | Default path | Environment override |
|:--|:--|:--|
| Preferences, quick note, notes, projects list, recent items, activity | `~/.local/share/threados` | `THREADOS_DATA_DIR` |
| Files and folders shown in Files | `~/ThreadOS` | `THREADOS_FILES_DIR` |
| Electron browser cookies and site storage | Electron's user data folder (`~/.config/Thread OS` on Linux) | `THREADOS_USER_DATA_DIR` |

All of these are ordinary folders. Copy them to back up your work. Preferences, notes, files, and projects survive restarts. The app reads them again on every launch.

## B. Bootable live image

### 1. Build the ISO

Follow [BUILD.md](BUILD.md#3-build-the-bootable-live-image) or [os/README.md](os/README.md). In short:

```bash
npm ci
npm run build:iso
```

You need Docker, or a Debian/Ubuntu host with `sudo` and live-build. The output is `dist/threados.iso`.

### 2. Start it in a virtual machine

```bash
# Debian/Ubuntu:
sudo apt-get install -y qemu-system-x86
os/run-qemu.sh
```

`os/run-qemu.sh` creates a 2 GB data disk (`dist/threados-data.img`) on first run and attaches it to the VM. Thread OS finds it by its label, `THREADOS-DATA`, and stores files, notes, preferences, and browser data there.

Tested VM settings: not yet. Planned defaults are 4 GB RAM, 2 CPUs, standard VGA, USB tablet, user-mode networking, and BIOS boot from DVD. The ISO also contains a UEFI boot path. KVM is used when `/dev/kvm` is available; without it QEMU uses slow software emulation, so first boot can take several minutes.

Change the defaults with environment variables:

```bash
THREADOS_RAM=8192 THREADOS_CPUS=4 os/run-qemu.sh
THREADOS_PERSIST=0 os/run-qemu.sh        # boot without saved data
```

### 3. Write the ISO to a USB drive (real hardware)

> **Warning:** this erases the whole target device. Check the device name twice with `lsblk`.

```bash
lsblk
sudo dd if=dist/threados.iso of=/dev/sdX bs=4M status=progress oflag=sync
```

Then boot the target computer from the USB drive in BIOS or UEFI mode. Secure Boot support depends on signed shim/GRUB packages being available when the image was built.

### 4. Persistence on real hardware

The live system looks for a block device labeled `THREADOS-DATA` and mounts it at `/var/lib/threados`. To create one, use a second USB drive or a spare partition:

```bash
lsblk
sudo mkfs.ext4 -L THREADOS-DATA /dev/sdX1   # replace sdX1 with the correct partition
```

All data on that partition is replaced. Use an empty drive or partition.

Without this volume, Thread OS starts normally but keeps everything in RAM, so changes are lost when you shut down.

### 5. First boot

1. The boot menu appears for a few seconds. Choose the default Thread OS entry (or let it time out).
2. Debian live-boot mounts the image and starts systemd.
3. `threados-session.service` takes over `tty1`, mounts the data volume if found, and starts Xorg.
4. Electron opens full screen with the Thread OS boot screen, then the desktop.
5. The taskbar shows the live clock, network state, and CPU sparkline. Wired networks get an address by DHCP.

If the desktop does not appear, switch to a recovery console with `Ctrl+Alt+F2` and check:

```bash
journalctl -u threados-session -b
journalctl -t threados -b
cat /var/log/threados-xorg.log
```

Log in as `root` if asked (the live console has no password by default), then run `reboot` after checking. From a console you can also start the session again with `systemctl restart threados-session`.

## Recommended hardware and VM settings

| Item | Recommendation |
|:--|:--|
| CPU | x86_64, 2 cores or more |
| RAM | 4 GB for the live image; 8 GB is comfortable for the Browser |
| Display | 1024×768 minimum; 1440×900 or 1920×1080 preferred |
| Storage | ISO/USB drive plus at least 2 GB for a `THREADOS-DATA` volume |
| Network | Wired Ethernet or VM user-mode networking; Wi-Fi needs `nmcli` |
| Firmware | BIOS or UEFI. Secure Boot only when signed shim/GRUB were included in the build. |
| Graphics | Standard VGA, virtio, Intel, AMD, or NVIDIA with software rendering. No 3D acceleration is needed. |

## Hardware and feature limits

- **No disk installer.** There is no "Install Thread OS" step, partitioner, or bootloader setup on an internal disk yet.
- **Single-user kiosk as root.** No login screen, user accounts, lock screen, or encryption. Electron uses `--no-sandbox` because the live session runs as root.
- **Software rendering by default.** The live session sets `THREADOS_DISABLE_GPU=1` and starts Electron with `--disable-gpu`. Remove those two lines if you want to try GPU acceleration on real hardware.
- **Wi-Fi has no graphical setup.** NetworkManager and common firmware are installed, but there is no Wi-Fi picker. From a recovery console use `nmcli device wifi list` and `nmcli device wifi connect "<SSID>" password "<password>"`.
- **No system browser.** Websites load in the in-app Browser. The "open in system browser" button shows a message because the live image does not include a second browser.
- **Timezone** is the system default (UTC). Set it from a console with `timedatectl set-timezone <Area/City>`.
- **No audio, Bluetooth, printer, or multi-monitor settings.** The desktop does not use them yet.
- **No updates.** Rebuild and boot a newer image to update.
- **VM boot not verified in this environment.** See [os/README.md](os/README.md).

## Data backup and reset

### Desktop session

Data lives in the three locations listed in section A. To reset Thread OS completely:

1. Close all app windows and quit Electron.
2. Delete `~/.local/share/threados` (preferences, notes, projects list, recent, activity).
3. Delete `~/ThreadOS` (files and project folders) if you want an empty Files area. **This deletes your files.**
4. Delete Electron's user data folder (`~/.config/Thread OS`) to clear browser cookies.
5. Start Thread OS again. It recreates the welcome files and default preferences.

To back up, copy those folders while Thread OS is closed.

### Live image

Everything important is under `/var/lib/threados` on the `THREADOS-DATA` volume when it is attached:

- `data/` — preferences and notes
- `Files/` — files and project folders
- `electron/` — browser data

To reset a QEMU VM, stop it and delete `dist/threados-data.img`. The next `os/run-qemu.sh` makes a fresh one. To erase a hardware data partition, format it again with `mkfs.ext4 -L THREADOS-DATA`.

## Troubleshooting

| Symptom | What to try |
|:--|:--|
| Electron fails to start with a shared-library error | Install the desktop libraries listed in [BUILD.md](BUILD.md#1-development-desktop) and try again. |
| `npm run electron` complains about no display | Run it inside a desktop session, or start Xvfb and set `DISPLAY` as shown in [BUILD.md](BUILD.md#electron-session-test--npm-run-testelectron). |
| Live boot shows a black screen | Use `Ctrl+Alt+F2`, check the three logs listed above. Xorg issues usually appear in `/var/log/threados-xorg.log`. |
| Files, notes, or settings reset after a reboot | Confirm the data volume exists (`blkid -L THREADOS-DATA`) and check `journalctl -t threados -b` for a mount error. |
| The Browser cannot reach a site | Check the network pill in the taskbar. On a VM, make sure networking was not disabled. |
| Google shows a consent or anti-bot page | Google decides this from the IP address and cookies. It is outside Thread OS. |
