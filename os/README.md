# Thread OS live image

Thread OS runs as a **kiosk desktop session on Linux**. The `os/` folder builds a
bootable Debian 12 live image (BIOS + UEFI) that starts Xorg and opens the Thread
OS Electron desktop in full screen. No terminal is needed for normal use.

> **Build status:** the scripts in this folder are complete, but they have **not
> been run in the environment where this project was assembled**: that sandbox
> had no Docker daemon, no root access, and no QEMU. The ISO build and a real VM
> boot are therefore **unverified**. The desktop, server, and Electron session
> themselves were tested on the host (see the root `README.md`).

## What the image contains

- Debian 12 (bookworm) `linux-image-amd64` and `live-boot` with a systemd init.
- Xorg with VESA/FBDEV and common Intel, AMD, and NVIDIA display drivers.
- NetworkManager with wired DHCP and common Wi-Fi firmware.
- Electron 45 with the Thread OS files from this repository (`desktop/`, `server/`,
  `electron/`). Electron runs locally only and talks to the built-in Thread OS
  service on `127.0.0.1`.
- A `threados-session` systemd service that takes over `tty1` and starts Xorg plus
  the Thread OS kiosk window. `getty@tty1` is replaced by this service; `tty2`-`tty6`
  remain available as recovery consoles.
- No disk installer. This is a live image; see **Limitations** below.

## Requirements

For the Docker path (recommended):

- x86_64 Linux, macOS, or Windows host with Docker Desktop / Docker Engine.
- Network access during the build (Debian packages are downloaded).
- Roughly 6 GB of free disk space and at least 4 GB RAM for the build container.
- Node dependencies installed on Linux x86_64 first, because the image embeds the
  Linux Electron binary: run `npm ci` in the repository root. If you use Docker
  from Windows or macOS, mount or copy the Linux `node_modules/electron/dist`
  folder (set `THREADOS_ELECTRON_DIST=/path/to/linux/dist`).

For the native path:

- Debian 12 or Ubuntu 22.04/24.04 x86_64 host with root or `sudo`.
- `npm ci` run on that host.
- Build tools: `sudo apt-get install -y live-build debootstrap wget apt-utils xorriso squashfs-tools mtools dosfstools fdisk cpio file xz-utils bzip2 e2fsprogs util-linux isolinux syslinux-common librsvg2-bin grub-pc-bin grub-efi-amd64-bin grub-efi-amd64-signed shim-signed`.

## Build the ISO

From the repository root:

```bash
npm ci
npm run build:iso
```

`os/build-iso.sh` uses Docker when available. Otherwise it uses `sudo` on a
Debian/Ubuntu host with the tools above installed. The first build downloads
roughly 500 MB of Debian packages and can take 10-30 minutes. The result is:

```text
dist/threados.iso
dist/threados.iso.sha256
```

The build script copies the Electron runtime from `node_modules/electron/dist`.
Use `THREADOS_ELECTRON_DIST=/path/to/dist` to point at a different Linux x64
Electron 45 runtime.

## Run it in QEMU

Install QEMU first (Debian/Ubuntu: `sudo apt-get install -y qemu-system-x86`),
then:

```bash
os/run-qemu.sh
```

The script:

- creates `dist/threados-data.img` (2 GB ext4, label `THREADOS-DATA`) on first run,
- boots `dist/threados.iso` as a CD-ROM with a standard VGA display,
- adds a USB tablet so the mouse works in the VM,
- uses KVM when `/dev/kvm` is usable and falls back to software emulation otherwise.

Useful settings:

```bash
THREADOS_RAM=8192 THREADOS_CPUS=4 os/run-qemu.sh   # more memory and CPUs
THREADOS_PERSIST=0 os/run-qemu.sh                 # do not attach the data disk
THREADOS_DATA_FORCE=1 os/make-data-disk.sh        # recreate the data disk (erases it)
```

Without KVM the VM is slow to start (software emulation), but it still boots.
Keep the QEMU window focused and click inside it to send keyboard and mouse input.

## Persistence

The session script looks for a block device with the label `THREADOS-DATA` and
mounts it at `/var/lib/threados`. When it is present:

| What | Where it is stored |
|:--|:--|
| Preferences, notes, recent items, activity, projects list | `/var/lib/threados/data` |
| Files shown in the Files app | `/var/lib/threados/Files` |
| Electron browser data (cookies, site storage) | `/var/lib/threados/electron` |

If no labeled volume is found, Thread OS still starts, but everything is kept in
RAM and lost at shutdown. The live image logs which case happened; view it with
`journalctl -t threados` from a recovery console.

On real hardware, create an ext4 partition on a second USB drive or internal disk
and label it `THREADOS-DATA`:

```bash
sudo mkfs.ext4 -L THREADOS-DATA /dev/sdX1   # replace sdX1 with the correct partition
```

## Write the ISO to a USB drive

> This erases the whole target device. Check the device name twice.

```bash
lsblk
sudo dd if=dist/threados.iso of=/dev/sdX bs=4M status=progress oflag=sync
```

Boot the target machine from that USB drive. The ISO supports legacy BIOS and
UEFI boot; the UEFI path uses signed shim + GRUB when those packages were
available at build time.

## How the session starts

1. live-boot mounts the squashfs and starts systemd.
2. `multi-user.target` starts `threados-session.service` and stops `getty@tty1`.
3. `/usr/local/bin/threados-session` waits for a `THREADOS-DATA` volume, mounts it
   if found, and starts Xorg on `tty1`.
4. Xorg runs `/usr/local/lib/threados/threados-client`. That starts Electron in
   kiosk mode with `THREADOS_KIOSK=1` and `THREADOS_ALLOW_POWER=1`.
5. The Electron main process starts the Thread OS service on `127.0.0.1` with a
   random port, then opens the desktop. The power menu uses `reboot` and
   `poweroff`; without `THREADOS_ALLOW_POWER=1`, the power buttons stay hidden.

Useful commands on a recovery console (`Ctrl+Alt+F2`):

```bash
journalctl -u threados-session -b       # session and browser console output
journalctl -t threados -b               # data volume mount messages
cat /var/log/threados-xorg.log          # Xorg log
nmcli device status                     # network state
reboot
```

## Limitations and unverified items

- **Not built or booted in the authoring sandbox.** Everything above is a build
  recipe until someone runs it on a Docker host or a Debian/Ubuntu host with root.
  Expect to debug small live-build issues on the first run.
- **No disk installer yet.** Thread OS boots live from the ISO/USB. Installing it
  onto an internal disk, choosing partitions, and setting up a bootloader are not
  implemented. Use the labeled persistence volume for saved data.
- **Single-user kiosk runs as root.** There is no login screen, user accounts,
  lock screen, or disk encryption. Electron runs with `--no-sandbox` because the
  session is root.
- **Software rendering by default.** `THREADOS_DISABLE_GPU=1` and `--disable-gpu`
  keep rendering stable on virtual machines and basic display drivers. Remove both
  in `threados-session` and `threados-client` to try GPU acceleration on hardware.
- **Wi-Fi has no setup screen.** Wired DHCP works through NetworkManager. Wi-Fi
  hardware and firmware are present, but connecting to a network needs `nmcli` from
  a recovery console for now. The NetworkManager applet is not included.
- **No system browser.** The in-app Browser (`<webview>`) loads real websites.
  The "open in system browser" button shows a message because the live image has
  no second browser installed.
- **Clock time zone** is the system default (UTC unless changed from a console
  with `timedatectl set-timezone`). The QEMU script does not pass the host time
  zone into the guest.
- **ISO size** is expected to be between 1 and 2 GB; it was not measured here.
- **UEFI Secure Boot** depends on `shim-signed` and `grub-efi-amd64-signed` being
  available from the Debian archive at build time. If they are missing, live-build
  warns and builds a non-Secure-Boot UEFI image.
- **Browser test accounts and captchas.** Google can redirect automated or
  datacenter IP addresses to a consent or "unusual traffic" page. That is Google's
  behaviour, not a Thread OS error.

## Files in this folder

| File | Purpose |
|:--|:--|
| `build-iso.sh` | Top-level build entry point. Picks Docker or native `sudo`. |
| `build-iso-inner.sh` | Root-side live-build configuration and build. |
| `Dockerfile.build` | Debian 12 container image with live-build and bootloader tools. |
| `package-lists/` | Packages inside the image and bootloader tools for the build. |
| `rootfs/` | Session launcher, Electron launcher, and systemd unit added to the image. |
| `make-data-disk.sh` | Creates the ext4 persistence disk image. |
| `run-qemu.sh` | Starts the ISO in QEMU with the data disk attached. |
| `README.md` | This guide (also copied into the image at `/opt/threados/README.md`). |
