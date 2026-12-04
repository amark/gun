#!/bin/sh
# Run GUN / app & keep it alive where systemd doesn't exist or work (shared hosting, OpenRC, macOS, BSD, Termux, containers).
# `sh lib/tune.sh` tunes OS limits (via examples/tune.sh), then starts the entry unless already running; safe to call every minute.
# `sh lib/tune.sh cron` adds that every minute to your crontab, so it comes back after reboots & crashes.
# `sh lib/tune.sh tune` runs only the OS socket/FD tuning step (delegates to examples/tune.sh, without starting the app or touching cron; lib/service.js calls this daily).
# Termux: `pkg install cronie termux-services`, `sv-enable crond`. Alpine: `rc-update add crond`. macOS: cron works (may ask for disk access).
PATH="$PATH:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
GUN=$(cd "$(dirname "$0")/.." && pwd) || exit 1
me="$GUN/lib/tune.sh"
if [ -n "$BASE" ]; then
	case "$BASE" in /*) [ -d "$BASE" ] || BASE="" ;; *) BASE="" ;; esac
fi
if [ -z "$BASE" ] && [ -n "$NODE_ENTRY" ]; then
	ed=$(dirname "$NODE_ENTRY")
	cand="$ed"
	while [ -n "$cand" ] && [ "$cand" != "/" ]; do
		case "$cand/" in */node_modules/*) break ;; esac
		if [ -f "$cand/package.json" ]; then
			BASE="$cand"
			break
		fi
		cand=$(dirname "$cand")
	done
	case "$ed/" in */node_modules/*) ;; *) [ -z "$BASE" ] && BASE="$ed" ;; esac
fi
if [ -z "$BASE" ]; then
	case "$GUN" in
		*/node_modules/*)
			cand="${GUN%%/node_modules/*}"
			if [ -f "$cand/package.json" ] || [ -f "$cand/index.js" ] || [ -f "$cand/server.js" ]; then
				BASE="$cand"
			fi
			;;
	esac
fi
APP="${BASE:-$GUN}"
cd "$APP" || exit 1

tune(){
	tpid="${TUNE_PID:-$PPID}"
	if [ -n "$tpid" ] && tr '\0' ' ' < "/proc/$tpid/cmdline" 2>/dev/null | grep -qE 'examples/http\.js|node'; then
		sh "$GUN/examples/tune.sh" "$tpid"
	else
		TUNE_PID="" sh "$GUN/examples/tune.sh"
	fi
}
if [ "tune" = "$1" ]; then tune; exit 0; fi

icr(){
	command -v crontab >/dev/null 2>&1 && return 0
	SUDO=""
	[ "$(id -u)" = 0 ] || { command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null && SUDO="sudo"; } || true
	if [ "$(id -u)" = 0 ] || [ -n "$SUDO" ]; then
		if command -v apt-get >/dev/null 2>&1; then $SUDO apt-get update -y >/dev/null 2>&1 || true; $SUDO apt-get install -y cron >/dev/null 2>&1 || true; ($SUDO systemctl start cron || $SUDO service cron start) >/dev/null 2>&1 || true
		elif command -v dnf >/dev/null 2>&1; then $SUDO dnf install -y cronie >/dev/null 2>&1 || true; ($SUDO systemctl enable --now crond || $SUDO service crond start) >/dev/null 2>&1 || true
		elif command -v yum >/dev/null 2>&1; then $SUDO yum install -y cronie >/dev/null 2>&1 || true; ($SUDO systemctl enable --now crond || $SUDO service crond start) >/dev/null 2>&1 || true
		elif command -v zypper >/dev/null 2>&1; then $SUDO zypper -n install cron >/dev/null 2>&1 || true; ($SUDO systemctl enable --now cron || $SUDO service cron start) >/dev/null 2>&1 || true
		elif command -v pacman >/dev/null 2>&1; then $SUDO pacman -S --noconfirm cronie >/dev/null 2>&1 || true; $SUDO systemctl enable --now cronie >/dev/null 2>&1 || true
		elif command -v apk >/dev/null 2>&1; then $SUDO apk add --no-cache busybox-openrc >/dev/null 2>&1 || $SUDO apk add --no-cache dcron >/dev/null 2>&1 || true; (rc-service crond start || crond) >/dev/null 2>&1 || true
		elif command -v pkg >/dev/null 2>&1; then pkg install -y cronie termux-services >/dev/null 2>&1 || true; command -v sv-enable >/dev/null 2>&1 && sv-enable crond >/dev/null 2>&1 || true
		fi
	fi
}

if [ "cron" = "$1" ]; then
	icr
	command -v crontab >/dev/null 2>&1 || { echo "no crontab, install cron first."; exit 1; }
	NODE_BIN=$(command -v node 2>/dev/null || true)
	[ -n "$NODE_BIN" ] || { echo "no node found"; exit 1; }
	case "$me$NODE_BIN$APP$NODE_ENTRY" in *[\'%]*) echo "path can't have ' or %"; exit 1;; esac # cron treats % as a newline.
	nl=$(printf '\n_')
	case "$me$NODE_BIN$APP$NODE_ENTRY" in *["${nl%_}"]*) echo "path can't have newline"; exit 1;; esac
	envp=""
	case "$PORT" in ''|*[!0-9]*) ;; *) envp="PORT=$PORT ";; esac
	appp=""
	[ "$APP" != "$GUN" ] && appp="BASE='$APP' "
	entp=""
	[ -n "$NODE_ENTRY" ] && entp="NODE_ENTRY='$NODE_ENTRY' "
	line="* * * * * ${envp}${appp}${entp}NODE='$NODE_BIN' sh '$me'"
	ka=""; [ "$APP" != "$GUN" ] && ka="BASE='$APP'"
	ke=""; [ -n "$NODE_ENTRY" ] && ke="NODE_ENTRY='$NODE_ENTRY'"
	km=""; ko=""
	if [ "$APP" = "$GUN" ]; then
		if [ -z "$NODE_ENTRY" ] || [ "$NODE_ENTRY" = "$GUN/examples/http.js" ]; then km="$me"; ko="$GUN/examples/tune.sh"; fi
	else
		case "$GUN" in "$APP"/node_modules/*) km="$me"; ko="$GUN/examples/tune.sh";; esac
	fi
	{ { crontab -l 2>/dev/null || true; } | awk -v ka="$ka" -v ke="$ke" -v km="$km" -v ko="$ko" '(!ka || !index($0, ka)) && (!ke || !index($0, ke)) && (!km || !index($0, km)) && (!ko || !index($0, ko))'; echo "$line"; } | crontab - && echo "added: $line"
	exit 0
fi

tune
systemctl is-active --quiet relay 2>/dev/null && exit 0 # systemd already keeps it alive.
if [ -d .relay.lock ]; then
	if [ -n "$(find .relay.lock -prune -mmin +1 2>/dev/null)" ] || { [ -f .relay.lock/pid ] && ! kill -0 "$(cat .relay.lock/pid 2>/dev/null)" 2>/dev/null; }; then
		rm -rf .relay.lock
	fi
fi
mkdir .relay.lock 2>/dev/null || exit 0 # another tune.sh is starting it right now.
trap 'rm -rf .relay.lock' EXIT INT TERM HUP
echo $$ > .relay.lock/pid
pid=$(cat .relay.pid 2>/dev/null)
if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then # alive, but pids get reused after reboot, so check it is us.
	{ tr '\0' ' ' < "/proc/$pid/cmdline" || ps -ww -p "$pid" -o args= || ps -p "$pid" -o args=; } 2>/dev/null | awk -v p="${PORT:-8765}" '/examples\/http\.js|npm|node/{ if(match($0, /examples\/http\.js[[:space:]]+[0-9]+/)){ s=substr($0, RSTART, RLENGTH); sub(/.*[^0-9]/, "", s); if(s != p) next } f=1 } END{exit !f}' && exit 0
fi
if [ -n "$PPID" ]; then
	{ tr '\0' ' ' < "/proc/$PPID/cmdline" || ps -ww -p "$PPID" -o args= || ps -p "$PPID" -o args=; } 2>/dev/null | grep -q 'examples/http.js' && exit 0
fi
ap=""; [ "$APP" != "$GUN" ] && ap="$APP/"
{ ps -ww -eo args 2>/dev/null || ps -eo args 2>/dev/null || ps w 2>/dev/null || ps 2>/dev/null; } | awk -v g="$GUN/examples/http.js" -v a="$ap" -v e="${NODE_ENTRY:-}" -v p="${PORT:-8765}" '(index($0, g) || (e && index($0, e)) || (a && index($0, "node") && index($0, a))) && $0 !~ /awk/{ if(match($0, /examples\/http\.js[[:space:]]+[0-9]+/)){ s=substr($0, RSTART, RLENGTH); sub(/.*[^0-9]/, "", s); if(s != p) next } f=1 } END{exit !f}' && exit 0
# shellcheck disable=SC3045 # ulimit -n works in dash, busybox, bash, zsh.
ulimit -n 1048576 2>/dev/null || ulimit -n 65536 2>/dev/null || ulimit -n 10240 2>/dev/null || ulimit -n "$(ulimit -Hn 2>/dev/null)" 2>/dev/null || true
[ -f .relay.log ] && [ "$(wc -c < .relay.log 2>/dev/null || echo 0)" -gt 5242880 ] && mv -f .relay.log .relay.log.old 2>/dev/null || true
NODE_BIN="${NODE:-$(command -v node 2>/dev/null || true)}"
[ -n "$NODE_BIN" ] || NODE_BIN="node"
case "$NODE_BIN" in
	*/*) NODE_DIR=$(dirname "$NODE_BIN") ;;
	*) NODE_DIR="" ;;
esac
if [ -n "$NODE_DIR" ] && [ -x "$NODE_DIR/npm" ]; then
	NPM_BIN="$NODE_DIR/npm"
else
	NPM_BIN=$(command -v npm 2>/dev/null || true)
fi
fit=0
if [ -n "$NPM_BIN" ] && [ -f "$APP/package.json" ]; then
	"$NODE_BIN" -e 'var p=require("path"),pkg=require(process.argv[1]),app=process.argv[2],ent=process.argv[3]||"";var s=pkg&&pkg.scripts&&"string"===typeof pkg.scripts.start?pkg.scripts.start:"";if(!s)process.exit(1);if(!ent||ent===process.argv[4])process.exit(0);var ok=s.indexOf(p.basename(ent))>=0||s.indexOf(p.relative(app,ent))>=0||(pkg.main&&p.resolve(app,pkg.main)===ent)||(ent===p.join(app,"index.js")&&/\bnode\s+\.(?:\s|$)/.test(s));process.exit(ok?0:1)' "$APP/package.json" "$APP" "${NODE_ENTRY:-}" "$GUN/examples/http.js" >/dev/null 2>&1 && fit=1
fi
export BASE="$APP"
[ -n "$NODE_ENTRY" ] && export NODE_ENTRY="$NODE_ENTRY"
if [ "$fit" = 1 ]; then
	PATH="${NODE_DIR:+$NODE_DIR:}$PATH" nohup "$NPM_BIN" start >> .relay.log 2>&1 &
elif [ -n "$NODE_ENTRY" ] && [ -f "$NODE_ENTRY" ]; then
	nohup "$NODE_BIN" "$NODE_ENTRY" >> .relay.log 2>&1 &
elif [ -n "$NPM_BIN" ] && [ -f "$APP/package.json" ] && "$NODE_BIN" -e 'var p=require(process.argv[1]);process.exit(p&&p.scripts&&p.scripts.start?0:1)' "$APP/package.json" >/dev/null 2>&1; then
	PATH="${NODE_DIR:+$NODE_DIR:}$PATH" nohup "$NPM_BIN" start >> .relay.log 2>&1 &
elif [ "$APP" != "$GUN" ] && [ -f "$APP/index.js" ]; then
	nohup "$NODE_BIN" "$APP/index.js" >> .relay.log 2>&1 &
elif [ "$APP" != "$GUN" ] && [ -f "$APP/server.js" ]; then
	nohup "$NODE_BIN" "$APP/server.js" >> .relay.log 2>&1 &
else
	nohup "$NODE_BIN" "$GUN/examples/http.js" >> .relay.log 2>&1 &
fi
echo $! > .relay.pid
