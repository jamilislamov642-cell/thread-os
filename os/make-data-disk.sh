#!/usr/bin/env bash
# Create a small ext4 disk image with the label THREADOS-DATA.
# The live session mounts this disk automatically and keeps files, notes,
# preferences, and browser data on it between restarts.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMG="${1:-$ROOT/dist/threados-data.img}"
SIZE="${2:-2G}"

fail() { printf '[threados] error: %s\n' "$*" >&2; exit 1; }

command -v mkfs.ext4 >/dev/null 2>&1 || fail "mkfs.ext4 is missing. Install e2fsprogs (sudo apt-get install -y e2fsprogs)."
command -v truncate >/dev/null 2>&1 || fail "truncate is missing. Install coreutils."

mkdir -p "$(dirname "$IMG")"
if [ -e "$IMG" ] && [ "${THREADOS_DATA_FORCE:-0}" != "1" ]; then
  fail "$IMG already exists. Delete it first, or run with THREADOS_DATA_FORCE=1 to replace it (this erases its contents)."
fi
rm -f "$IMG"
truncate -s "$SIZE" "$IMG"
mkfs.ext4 -q -F -L THREADOS-DATA "$IMG"
printf '[threados] Created %s (%s, ext4, label THREADOS-DATA)\n' "$IMG" "$SIZE"
