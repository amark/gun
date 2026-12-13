#!/usr/bin/env bash
# Wipe the Gun relay install clean: stop the container (which also
# removes its json-file logs), unmount ./data, and delete the 1 GiB
# data image plus the data directory contents.
#
# Usage (from the directory containing compose.yaml, as root):
#   bash scripts/clean.sh --yes
#
# This DELETES ALL RELAY DATA. That is the point: the relay is a
# throwaway public peer, and a wipe is the recovery when the 1 GiB
# cap fills. It deletes nothing outside ./data and ./data.img in
# the current directory.
# After a wipe, re-run: bash scripts/setup-data.sh
# then: docker compose up -d --build
set -euo pipefail

CONFIRM=0
for arg in "$@"; do
  case "$arg" in
    --yes|-y) CONFIRM=1 ;;
    *) echo "clean.sh: unknown argument: $arg (use --yes)" >&2; exit 2 ;;
  esac
done

[ "$(id -u)" -eq 0 ] || { echo "clean.sh: error: run as root (or sudo)." >&2; exit 1; }
[ -f compose.yaml ] || { echo "clean.sh: error: run from the directory containing compose.yaml." >&2; exit 1; }

if [ "$CONFIRM" -ne 1 ]; then
  if [ -t 0 ]; then
    printf "This deletes ALL gun relay data in %s (./data, ./data.img) and stops the container. Continue? [y/N] " "$(pwd)"
    read -r answer
    case "$answer" in
      y|Y|yes|YES) ;;
      *) echo "Aborted."; exit 0 ;;
    esac
  else
    echo "clean.sh: refusing without --yes when stdin is not a terminal." >&2
    exit 1
  fi
fi

echo "Stopping the relay (removes the container and its logs)..."
docker compose down --remove-orphans || true

if mountpoint -q ./data 2>/dev/null; then
  echo "Unmounting ./data..."
  umount ./data || { echo "clean.sh: error: could not unmount ./data; is the container still running?" >&2; exit 1; }
fi

echo "Removing ./data.img and ./data contents..."
rm -f ./data.img
rm -rf ./data
mkdir -p ./data

echo "Clean. Free space now:"
df -h .
echo "Next: bash scripts/setup-data.sh && docker compose up -d --build"
