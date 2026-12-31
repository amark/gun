#!/bin/sh
# Generic OS socket & file-descriptor tuning for high-concurrency servers (2012+ Linux, macOS, BSD, Alpine, Termux, containers).
# Only raises limits (never lowers); unsupported sysctl keys or read-only / non-root environments skip quietly.
PATH="$PATH:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
[ "$(id -u)" = 0 ] || exit 0

save(){
	if [ -d /etc/sysctl.d ] && [ -w /etc/sysctl.d ]; then
		f="/etc/sysctl.d/99-tune.conf"
	elif [ "$(uname -s 2>/dev/null)" != "Darwin" ] && [ -w /etc/sysctl.conf ]; then
		f="/etc/sysctl.conf"
	else
		return 0
	fi
	tmp="${f}.tmp.$$"
	if [ -f "$f" ]; then
		awk -v k="$1" '{ s=$0; sub(/^[ \t]+/, "", s); if(index(s, k) == 1 && substr(s, length(k)+1) ~ /^[ \t]*=/) next; print }' "$f" > "$tmp" 2>/dev/null || { rm -f "$tmp" 2>/dev/null; return 0; }
	fi
	printf '%s = %s\n' "$1" "$2" >> "$tmp" 2>/dev/null && chmod 644 "$tmp" 2>/dev/null && mv -f "$tmp" "$f" 2>/dev/null || rm -f "$tmp" 2>/dev/null
}

up(){
	cur=$(sysctl -n "$1" 2>/dev/null | awk '{print $NF}')
	[ -n "$cur" ] && [ "$cur" -lt "$2" ] 2>/dev/null && sysctl -w "$1=$2" >/dev/null 2>&1 && save "$1" "$2"
}

up fs.nr_open 1048576 # Linux
up fs.file-max 1048576
up net.core.somaxconn 65535
up net.ipv4.tcp_max_syn_backlog 65535
up net.core.netdev_max_backlog 16384
up kern.maxfiles 1048576 # macOS & BSD
up kern.maxfilesperproc 1048576
up kern.ipc.somaxconn 65535
up kern.somaxconn 65535

# Widen outbound ephemeral ports while leaving <=10240 free for common listening ports.
lo=$(sysctl -n net.ipv4.ip_local_port_range 2>/dev/null | awk '{print $1}')
[ -n "$lo" ] && [ "$lo" -gt 10240 ] 2>/dev/null && sysctl -w net.ipv4.ip_local_port_range="10240 65535" >/dev/null 2>&1 && save net.ipv4.ip_local_port_range "10240 65535"

# Raise hard nofile only (matches systemd/distro defaults) so legacy select()/close-loop apps keep safe soft limits while servers/ulimit/prlimit raise soft on demand.
if [ -d /etc/security/limits.d ] && [ -w /etc/security/limits.d ] && [ ! -f /etc/security/limits.d/99-tune.conf ]; then
	nr=$(sysctl -n fs.nr_open 2>/dev/null)
	if [ -n "$nr" ] && [ "$nr" -ge 65536 ] 2>/dev/null; then
		lim=1048576; [ "$nr" -lt "$lim" ] && lim="$nr"
		printf '* hard nofile %s\nroot hard nofile %s\n' "$lim" "$lim" > /etc/security/limits.d/99-tune.conf 2>/dev/null || true
	fi
fi

tpid="${1:-$TUNE_PID}"
case "$tpid" in ''|*[!0-9]*) tpid="";; esac
if [ -n "$tpid" ] && command -v prlimit >/dev/null 2>&1; then
	nr=$(sysctl -n fs.nr_open 2>/dev/null)
	lim=1048576; [ -n "$nr" ] && [ "$nr" -lt "$lim" ] 2>/dev/null && lim="$nr"
	prlimit --pid="$tpid" --nofile="${lim}:${lim}" >/dev/null 2>&1 || true
fi
exit 0
