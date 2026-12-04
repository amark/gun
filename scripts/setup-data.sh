#!/usr/bin/env bash
# Create and mount the fixed 1 GiB ext4 image used as Gun's data dir.
#
# Usage (from the directory containing compose.yaml, as root):
#   bash scripts/setup-data.sh
#
# What it does, idempotently:
#   1. Checks there is enough free disk (needs ~1.5 GiB free:
#      1 GiB for the image plus headroom).
#   2. Creates ./data.img (1 GiB) and formats it ext4, if it
#      does not already exist. An existing image is never
#      reformatted.
#   3. Mounts ./data.img on ./data (loop mount). Refuses if
#      ./data already contains files and is not mounted, so an
#      old uncapped data directory is never silently hidden
#      under the mount; run scripts/clean.sh first in that case.
#   4. Adds an /etc/fstab entry so the mount survives reboots.
#
# The 1 GiB size is fixed. To change it, wipe with
# scripts/clean.sh first (data loss), edit DATA_SIZE_MB below,
# and re-run this script.
set -euo pipefail

DATA_SIZE_MB="${GUN_DATA_SIZE_MB:-1024}"
IMG="./data.img"
MNT="./data"

die() { echo "setup-data.sh: error: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run as root (the VPS user is root, or use sudo)."
[ -f compose.yaml ] || die "run from the directory containing compose.yaml."
command -v fallocate >/dev/null 2>&1 || die "fallocate not found."
command -v mkfs.ext4 >/dev/null 2>&1 || die "mkfs.ext4 not found (e2fsprogs)."
command -v mount >/dev/null 2>&1 || die "mount not found."
command -v mountpoint >/dev/null 2>&1 || die "mountpoint not found."

# 1. Free-space check: need the image plus headroom.
FREE_KB="$(df -k --output=avail . | tail -1 | tr -d ' ')"
NEED_KB=$(( (DATA_SIZE_MB + 512) * 1024 ))
[ "$FREE_KB" -ge "$NEED_KB" ] || die "need at least $(( (DATA_SIZE_MB + 512) / 1024 )) GiB free in $(pwd), only $(( FREE_KB / 1024 )) MiB free. Free space or pick a smaller GUN_DATA_SIZE_MB before the image exists."
echo "Free space: $(( FREE_KB / 1024 )) MiB; creating a ${DATA_SIZE_MB} MiB data image."

mkdir -p "$MNT"

# 2. Create the image if it does not exist yet.
if [ ! -f "$IMG" ]; then
  echo "Creating $IMG (${DATA_SIZE_MB} MiB)..."
  if ! fallocate -l "${DATA_SIZE_MB}M" "$IMG" 2>/dev/null; then
    echo "fallocate failed, falling back to dd (slower)..."
    dd if=/dev/zero of="$IMG" bs=1M count="$DATA_SIZE_MB" status=progress
  fi
  mkfs.ext4 -F -L gun-data "$IMG" >/dev/null
  echo "Formatted $IMG as ext4."
else
  TYPE="$(blkid -o value -s TYPE "$IMG" 2>/dev/null || true)"
  [ "$TYPE" = "ext4" ] || die "$IMG exists but is not ext4 (type: '${TYPE:-unknown}'). Remove it by hand if you really mean to start over, then re-run."
  echo "$IMG already exists (ext4), keeping it."
fi

# 3. Mount it, unless it is already mounted.
if mountpoint -q "$MNT"; then
  echo "$MNT is already mounted."
else
  if [ -n "$(ls -A "$MNT" 2>/dev/null)" ]; then
    die "$MNT is not empty and is not mounted; mounting would hide the old files. Run 'bash scripts/clean.sh --yes' first (wipes relay data), or move the old files aside."
  fi
  mount -o loop "$(pwd)/$IMG" "$(pwd)/$MNT"
  echo "Mounted $IMG on $MNT."
fi

# 4. Persist across reboots via /etc/fstab (idempotent).
ABS_IMG="$(pwd)/$IMG"
ABS_MNT="$(pwd)/$MNT"
FSTAB_LINE="$ABS_IMG $ABS_MNT ext4 loop,defaults 0 0"
if grep -Fq "$ABS_IMG" /etc/fstab 2>/dev/null; then
  echo "fstab entry already present."
else
  echo "$FSTAB_LINE" >> /etc/fstab
  echo "Added fstab entry for reboot persistence."
fi

echo "---"
df -h "$MNT"
mount | grep -F "$ABS_MNT" || true
echo "Done. Verify with: bash scripts/check-cap.sh"
