#!/usr/bin/env bash
# Runs as root inside the build container, or through sudo on a Debian/Ubuntu host.
# It assembles a live-build workspace, adds the Thread OS files, and runs lb build.
set -euo pipefail

ROOT="${THREADOS_SRC:-/src}"
OUT="${THREADOS_OUT:-/out}"
WORK="${THREADOS_WORK:-$OUT/iso-work}"
ELECTRON_DIST="${THREADOS_ELECTRON_DIST:-$ROOT/node_modules/electron/dist}"
OS_DIR="$ROOT/os"

log() { printf '[threados-build] %s\n' "$*"; }
fail() { printf '[threados-build] error: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "The inner build must run as root (it uses chroot and mounts for live-build)."
[ -x "$ELECTRON_DIST/electron" ] || fail "Electron runtime missing at $ELECTRON_DIST/electron"
for bin in lb debootstrap xorriso mksquashfs; do
  command -v "$bin" >/dev/null 2>&1 || fail "Missing build tool: $bin"
done

mkdir -p "$OUT"
# The work folder is always recreated so a failed run cannot leave stale chroot state.
case "$WORK" in
  "$OUT"/*|/tmp/*|/var/tmp/*) rm -rf "$WORK" ;;
  *) fail "THREADOS_WORK must be inside $OUT or /tmp (refusing to remove $WORK)" ;;
esac
mkdir -p "$WORK"
cd "$WORK"

log "Configuring live-build (Debian bookworm, amd64, BIOS + UEFI, live-boot, systemd)"
lb config noauto \
  --mode debian \
  --distribution bookworm \
  --architecture amd64 \
  --binary-images iso-hybrid \
  --bootloaders "syslinux,grub-efi" \
  --debian-installer none \
  --initsystem systemd \
  --initramfs live-boot \
  --linux-flavours amd64 \
  --linux-packages linux-image \
  --archive-areas "main contrib non-free-firmware" \
  --bootappend-live "boot=live components quiet loglevel=3 console=tty0" \
  --memtest none \
  --checksums sha256 \
  --compression xz \
  --apt-recommends true \
  --iso-application "Thread OS" \
  --iso-publisher "Thread OS" \
  --iso-volume "THREADOS" \
  --image-name threados

log "Adding package lists"
mkdir -p config/package-lists
cp "$OS_DIR/package-lists/threados.list.chroot" config/package-lists/threados.list.chroot
cp "$OS_DIR/package-lists/threados-build.list.binary" config/package-lists/threados-build.list.binary

log "Adding session files and the Thread OS app"
INCLUDES="config/includes.chroot"
mkdir -p "$INCLUDES/opt/threados" "$INCLUDES/opt/threados/electron-dist"
mkdir -p "$INCLUDES/usr/local/bin" "$INCLUDES/usr/local/lib/threados"
mkdir -p "$INCLUDES/etc/systemd/system/multi-user.target.wants"

cp -a "$OS_DIR/rootfs/." "$INCLUDES/"
chmod 755 "$INCLUDES/usr/local/bin/threados-session" "$INCLUDES/usr/local/lib/threados/threados-client"
chmod 644 "$INCLUDES/etc/systemd/system/threados-session.service"
ln -sf /etc/systemd/system/threados-session.service \
  "$INCLUDES/etc/systemd/system/multi-user.target.wants/threados-session.service"

cp -a "$ROOT/package.json" "$ROOT/desktop" "$ROOT/server" "$ROOT/electron" "$INCLUDES/opt/threados/"
# Remove editor leftovers that are not needed at runtime.
find "$INCLUDES/opt/threados/desktop" -name '*.map' -delete 2>/dev/null || true

# The Electron runtime is copied from this repository's node_modules. It is
# self-contained: electron/, resources/, locales/, and the electron binary.
cp -a "$ELECTRON_DIST/." "$INCLUDES/opt/threados/electron-dist/"
chmod 755 "$INCLUDES/opt/threados/electron-dist/electron"
# Only keep the English locale pack; it is the fallback used by Chromium/Electron.
find "$INCLUDES/opt/threados/electron-dist/locales" -type f ! -name 'en-US.pak' -delete 2>/dev/null || true
# chrome-sandbox is not used because the live session starts Electron with --no-sandbox as root.
rm -f "$INCLUDES/opt/threados/electron-dist/chrome-sandbox" 2>/dev/null || true

# A README inside the image, so the live system explains itself.
cp "$OS_DIR/README.md" "$INCLUDES/opt/threados/README.md"

# Record what went into this image.
{
  echo "Thread OS live image"
  echo "Built: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  ELECTRON_VERSION="$(sed -n 's/.*"electron": *"[~^]*\([^"]*\)".*/\1/p' "$ROOT/package.json" | head -1)"
  echo "Electron: ${ELECTRON_VERSION:-see package.json}"
  echo "Base: Debian 12 (bookworm) live-build"
} > "$INCLUDES/opt/threados/BUILD-INFO.txt"

log "Running live-build. The first run downloads Debian packages and can take 10-30 minutes."
lb build

ISO="$(find "$WORK" -maxdepth 1 -type f -name '*.hybrid.iso' -print -quit)"
[ -n "$ISO" ] || ISO="$(find "$WORK" -maxdepth 1 -type f -name '*.iso' -print -quit)"
[ -n "$ISO" ] || fail "live-build finished but no ISO file was found in $WORK"

cp -f "$ISO" "$OUT/threados.iso"
( cd "$OUT" && sha256sum threados.iso > threados.iso.sha256 )
log "Wrote $OUT/threados.iso"
ls -lh "$OUT/threados.iso"
