#!/usr/bin/env bash
# Boot dist/threados.iso in QEMU with a persistent data disk.
#
# Usage: os/run-qemu.sh [path/to/threados.iso]
# Environment:
#   THREADOS_RAM=4096      guest memory in MB
#   THREADOS_CPUS=2        guest CPU count
#   THREADOS_PERSIST=1     set to 0 to boot without the data disk (nothing is saved)
#   THREADOS_DATA_SIZE=2G  size used when the data disk image is first created
#   QEMU=qemu-system-x86_64
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ISO="${1:-$ROOT/dist/threados.iso}"
QEMU="${QEMU:-qemu-system-x86_64}"
DATA_IMG="$ROOT/dist/threados-data.img"

fail() { printf '[threados] error: %s\n' "$*" >&2; exit 1; }

[ -f "$ISO" ] || fail "ISO not found at $ISO. Build it first with 'npm run build:iso' (or os/build-iso.sh)."
command -v "$QEMU" >/dev/null 2>&1 || fail "QEMU is missing. Install it first (Debian/Ubuntu: sudo apt-get install -y qemu-system-x86)."
[ -r /dev/kvm ] && [ -w /dev/kvm ] || printf '[threados] /dev/kvm is not usable here; QEMU will use slower software emulation (TCG).\n'

if [ -r /dev/kvm ] && [ -w /dev/kvm ]; then
  ACCEL=(-enable-kvm)
else
  ACCEL=(-accel tcg,thread=multi)
fi

DATA_ARGS=()
if [ "${THREADOS_PERSIST:-1}" = "1" ]; then
  if [ ! -f "$DATA_IMG" ]; then
    bash "$ROOT/os/make-data-disk.sh" "$DATA_IMG" "${THREADOS_DATA_SIZE:-2G}"
  fi
  DATA_ARGS=(-drive "file=$DATA_IMG,if=virtio,format=raw,cache=writeback")
else
  printf '[threados] THREADOS_PERSIST=0: no data disk. Files, notes, and settings will be lost when the VM stops.\n'
fi

printf '[threados] Starting QEMU. Close the window or use the Thread OS power menu to stop the VM.\n'
exec "$QEMU" \
  "${ACCEL[@]}" \
  -m "${THREADOS_RAM:-4096}" \
  -smp "${THREADOS_CPUS:-2}" \
  -name "Thread OS" \
  -vga std \
  -usb -device usb-tablet \
  -nic user,model=e1000 \
  -boot d \
  -cdrom "$ISO" \
  "${DATA_ARGS[@]}"
