#!/usr/bin/env bash
# Build dist/threados.iso: a Debian 12 live image that boots straight into the
# Thread OS desktop session.
#
# Preferred path: Docker (works from any Linux, macOS, or Windows host with Docker).
# Fallback path: Debian/Ubuntu host with root or sudo and the build tools installed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="${THREADOS_DIST:-$ROOT/dist}"
ELECTRON_DIST="${THREADOS_ELECTRON_DIST:-$ROOT/node_modules/electron/dist}"

log() { printf '[threados] %s\n' "$*"; }
fail() { printf '[threados] error: %s\n' "$*" >&2; exit 1; }

mkdir -p "$DIST"

if [ ! -x "$ELECTRON_DIST/electron" ]; then
  fail "Electron runtime not found at $ELECTRON_DIST/electron. Run 'npm ci' on Linux x86_64 first (or run this build with Docker, which uses the Linux runtime mounted from this folder)."
fi
if [ "$(od -An -tx1 -N4 "$ELECTRON_DIST/electron" | tr -d ' \n')" != "7f454c46" ]; then
  fail "$ELECTRON_DIST/electron is not a Linux executable. Run 'npm ci' on Linux x86_64, or use a Docker build, which mounts the Linux runtime."
fi

HOST_TOOLS="live-build debootstrap wget apt-utils xorriso squashfs-tools mtools dosfstools fdisk cpio file xz-utils bzip2 e2fsprogs util-linux isolinux syslinux-common librsvg2-bin grub-pc-bin grub-efi-amd64-bin grub-efi-amd64-signed shim-signed"

if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  log "Docker found. Building the image in a Debian 12 container."
  log "The first run downloads live-build and the Debian base packages, so it can take a while."
  docker build -t threados-iso-builder -f "$ROOT/os/Dockerfile.build" "$ROOT/os"
  docker run --rm --privileged \
    -v "$ROOT:/src:ro" \
    -v "$DIST:/out" \
    -v "$ELECTRON_DIST:/electron-dist:ro" \
    -e THREADOS_SRC=/src \
    -e THREADOS_OUT=/out \
    -e THREADOS_WORK=/out/iso-work \
    -e THREADOS_ELECTRON_DIST=/electron-dist \
    threados-iso-builder
elif [ "$(id -u)" -eq 0 ] || command -v sudo >/dev/null 2>&1; then
  log "Docker is not available. Building on this host with live-build."
  for bin in lb debootstrap xorriso mksquashfs; do
    command -v "$bin" >/dev/null 2>&1 || fail "'$bin' is missing. On Debian/Ubuntu install: sudo apt-get install -y $HOST_TOOLS"
  done
  if [ "$(id -u)" -eq 0 ]; then
    env THREADOS_SRC="$ROOT" THREADOS_OUT="$DIST" THREADOS_WORK="$DIST/iso-work" THREADOS_ELECTRON_DIST="$ELECTRON_DIST" \
      bash "$ROOT/os/build-iso-inner.sh"
  else
    sudo env THREADOS_SRC="$ROOT" THREADOS_OUT="$DIST" THREADOS_WORK="$DIST/iso-work" THREADOS_ELECTRON_DIST="$ELECTRON_DIST" \
      bash "$ROOT/os/build-iso-inner.sh"
  fi
else
  fail "Docker is not available and this user cannot use sudo. Install Docker, or run this script on Debian/Ubuntu after 'sudo apt-get install -y $HOST_TOOLS'."
fi

[ -f "$DIST/threados.iso" ] || fail "The live-build run ended without dist/threados.iso."
log "Done: $DIST/threados.iso"
ls -lh "$DIST/threados.iso" "$DIST/threados.iso.sha256"
log "Start it in QEMU with: os/run-qemu.sh"
