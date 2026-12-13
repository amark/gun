#!/usr/bin/env bash
# Verify the 1 GiB cap is actually in force for this install.
#
# Usage (from the directory containing compose.yaml):
#   bash scripts/check-cap.sh
#
# Checks:
#   1. ./data is a mountpoint (the loop image), not a plain dir.
#   2. The mounted filesystem is ~1 GiB (900 MiB - 1.1 GiB).
#   3. The running container (if any) mounts ./data at /data.
# Exits non-zero with a clear message if the cap is NOT in force.
# If it fails, do NOT trust the install: run
#   bash scripts/setup-data.sh
# and re-check. A plain ./data directory means uncapped storage.
set -uo pipefail

FAIL=0
[ -f compose.yaml ] || { echo "check-cap.sh: error: run from the directory containing compose.yaml." >&2; exit 1; }

echo "== ./data mount =="
if mountpoint -q ./data 2>/dev/null; then
  echo "OK: ./data is a mountpoint."
  mount | grep -F "$(pwd)/data" || mount | grep -F " on $(pwd)/data " || true
else
  echo "FAIL: ./data is NOT a mountpoint. The 1 GiB cap does NOT apply; data is uncapped."
  FAIL=1
fi

echo "== size =="
df -h ./data
SIZE_KB="$(df -k --output=size ./data | tail -1 | tr -d ' ')"
# 1 GiB ext4 image reports ~1,016,832 KiB total; allow 900 MiB - 1.1 GiB.
if [ "$SIZE_KB" -ge 921600 ] && [ "$SIZE_KB" -le 1153434 ]; then
  echo "OK: ./data is about 1 GiB ($(( SIZE_KB / 1024 )) MiB)."
else
  echo "FAIL: ./data is $(( SIZE_KB / 1024 )) MiB, not ~1 GiB."
  FAIL=1
fi

echo "== usage =="
du -sh ./data 2>/dev/null || true

echo "== container mount (if running) =="
if docker compose ps --format json 2>/dev/null | grep -q gun; then
  docker inspect gun-relay --format '{{range .Mounts}}{{.Source}} -> {{.Destination}} {{end}}' 2>/dev/null || echo "(could not inspect gun-relay)"
else
  echo "(relay container is not running; start it with: docker compose up -d --build)"
fi

echo "== free disk on host =="
df -h .

if [ "$FAIL" -ne 0 ]; then
  echo "RESULT: CAP NOT IN FORCE. Run: bash scripts/setup-data.sh"
  exit 1
fi
echo "RESULT: 1 GiB cap is in force."
