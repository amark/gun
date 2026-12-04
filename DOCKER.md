# Docker relay, capped at 1 GiB

Run a throwaway public Gun relay peer with Docker, without letting
it fill the host disk.

## Quick start

```sh
bash scripts/setup-data.sh   # creates + mounts the 1 GiB ./data.img, needs root
bash scripts/check-cap.sh    # verify ./data is the 1 GiB mount
docker compose up -d --build
docker compose ps
docker compose logs --tail=50
```

Peer URL (after you proxy it): `https://<your-host>/gun`, e.g.
`Gun('https://example.com/gun')`. Terminate TLS at your reverse
proxy; this container serves plain HTTP on `127.0.0.1:8765` only.

## The 1 GiB cap, and why it is a loop image

Gun has no built-in total storage cap, and a public relay will
store whatever any peer writes to it. Docker cannot cap a
bind-mounted volume either: `storage_opt: size:` only limits the
container's writable layer, not the volume, and a standard local
named volume has no built-in size limit (a `size` driver option
needs host project quotas, which a normal VPS does not have).

So the cap is a fixed 1 GiB ext4 image (`./data.img`), mounted
on `./data` by `scripts/setup-data.sh` and bind-mounted to `/data`
in the container, where Gun's RAD store writes (`radata`, from
the container's working directory `/data`). When it fills, writes
fail with ENOSPC; reads keep working. Recovery is a wipe:

```sh
bash scripts/clean.sh --yes
bash scripts/setup-data.sh
docker compose up -d --build
```

`scripts/setup-data.sh` is idempotent, refuses to hide a
non-empty plain `./data` directory under the mount, and adds an
`/etc/fstab` entry so the mount survives reboots. `scripts/clean.sh`
stops the container (which also deletes its json-file logs),
unmounts `./data`, and deletes `./data.img` and `./data`.

Logs are capped too: `json-file` logging, `max-size: 10m`,
`max-file: 3`.

## What to watch for when the cap fills

- `docker compose logs` shows write errors / ENOSPC, or the
  container restarting.
- `bash scripts/check-cap.sh` / `df -h ./data` shows 100% used.
- The relay keeps serving already-stored data, but new writes
  are rejected. Wipe and recreate it (above); do not just
  enlarge the image in place, and do not delete files inside a
  live RAD store by hand.

## Browser note

A plain browser GET to `/gun` returns 302 to `/#gun` from Gun
itself. That is normal. A Gun client does a websocket upgrade
to `/gun` and gets 101 Switching Protocols. Test the peer with:

```sh
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  http://127.0.0.1:8765/gun
```

Expect `HTTP/1.1 101 Switching Protocols`.

## Deploying with a wrapper directory

This file assumes the checkout is the working directory (build
context `.`). If you deploy with a wrapper directory (e.g.
`/opt/gun` with the checkout in `./source`), change
`build.context` to `./source` and run the scripts from the
wrapper directory, so `./data` / `./data.img` live next to the
wrapper's compose file.
