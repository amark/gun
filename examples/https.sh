#!/bin/sh
# TLS cert entry point, run by lib/service.js (first issue via cert(), daily via renew()).
# `sh examples/https.sh node` = only the nave Node upgrade (examples/install.sh calls this).
# Node's bundled OpenSSL must be >= 3.5 for X25519MLKEM768 (examples/http.js). System openssl does not change that.
set -e

HOME="${HOME:-$PWD}"
HTTPS_CERT="${HTTPS_CERT:-$HOME/.pki/cert.pem}"
# Only touch Node/OpenSSL when this relay already has a cert, a domain was passed to issue one, or install.sh asked (`https.sh node`, only when node is missing).
if [ "${1:-}" != node ] && [ ! -f "$HTTPS_CERT" ] && [ -z "$DOMAIN" ]; then
	exit 0
fi

if ! command -v openssl >/dev/null 2>&1 || { ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1 && ! command -v git >/dev/null 2>&1; }; then
	SUDO=""
	[ "$(id -u)" = 0 ] || { command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null && SUDO="sudo"; } || true
	if [ "$(id -u)" = 0 ] || [ -n "$SUDO" ]; then
		if command -v apt-get >/dev/null 2>&1; then $SUDO apt-get update -y >/dev/null 2>&1 || true; $SUDO apt-get install -y openssl ca-certificates curl >/dev/null 2>&1 || true
		elif command -v dnf >/dev/null 2>&1; then $SUDO dnf install -y openssl ca-certificates curl >/dev/null 2>&1 || true
		elif command -v yum >/dev/null 2>&1; then $SUDO yum install -y openssl ca-certificates curl >/dev/null 2>&1 || true
		elif command -v apk >/dev/null 2>&1; then $SUDO apk add --no-cache openssl ca-certificates curl >/dev/null 2>&1 || true
		elif command -v zypper >/dev/null 2>&1; then $SUDO zypper -n install openssl ca-certificates curl >/dev/null 2>&1 || true
		elif command -v pacman >/dev/null 2>&1; then $SUDO pacman -S --noconfirm openssl ca-certificates curl >/dev/null 2>&1 || true
		elif command -v pkg >/dev/null 2>&1; then pkg install -y openssl ca-certificates curl >/dev/null 2>&1 || true
		fi
	fi
	command -v openssl >/dev/null 2>&1 || { echo "missing openssl (needed for TLS cert generation)" >&2; }
fi

ossl_lt_35(){
	awk -v v="$1" 'BEGIN { sub(/^[^0-9]*/, "", v); split(v, a, /[^0-9]+/); maj=a[1]+0; min=a[2]+0; exit !(maj<3 || (maj==3 && min<5)) }'
}
HERE=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
node_bin=node
[ -n "${NODE_BIN:-}" ] && [ -x "$NODE_BIN" ] && node_bin="$NODE_BIN"
node_ossl=$("$node_bin" -p process.versions.openssl 2>/dev/null) || node_ossl=
if [ -z "$node_ossl" ] || ossl_lt_35 "$node_ossl"; then
	echo "Upgrading node to OpenSSL 3.5+" >&2
	old_node=
	case "$node_bin" in /*) [ -x "$node_bin" ] && old_node=$node_bin ;; *) old_node=$(command -v "$node_bin" 2>/dev/null) || old_node= ;; esac
	old_ver=
	if [ -n "$old_node" ] && [ -x "$old_node" ]; then
		old_ver=$("$old_node" -v 2>/dev/null) || old_ver=
		mkdir -p "$HOME/.pki"
		cp -p "$old_node" "$HOME/.pki/node.bak" 2>/dev/null && printf '%s\n' "$old_ver" > "$HOME/.pki/node.bak.ver" || old_node=
	fi
	if [ ! -f "$ROOT/nave/nave.sh" ]; then
		git clone https://github.com/isaacs/nave "$ROOT/nave" >/dev/null 2>&1 || true
	fi
	if [ -f "$ROOT/nave/nave.sh" ]; then
		"$ROOT/nave/nave.sh" usemain stable >/dev/null 2>&1 || bash "$ROOT/nave/nave.sh" usemain stable >/dev/null 2>&1 || true
	fi
	node_ossl=$("$node_bin" -p process.versions.openssl 2>/dev/null) || node_ossl=
	smoke=1
	if [ -z "$node_ossl" ] || ossl_lt_35 "$node_ossl"; then
		smoke=
		echo "Could not upgrade, please use official node 22.20+, 24.5+, 25, or 26." >&2
	elif ! (cd "$ROOT" && "$node_bin" -e "require('./gun.js')" >/dev/null 2>&1); then
		smoke=
		echo "warning: GUN broke!" >&2
	fi
	after_ver=$("$node_bin" -v 2>/dev/null) || after_ver=
	if [ -z "$smoke" ] && [ -n "$old_node" ] && [ -f "$HOME/.pki/node.bak" ] && { [ -z "$after_ver" ] || [ "$after_ver" != "$old_ver" ]; }; then
		new_node=
		case "$node_bin" in /*) [ -x "$node_bin" ] && new_node=$node_bin ;; *) new_node=$(command -v "$node_bin" 2>/dev/null) || new_node= ;; esac
		cp -p "$HOME/.pki/node.bak" "$old_node" 2>/dev/null || true
		if [ -n "$new_node" ] && [ "$new_node" != "$old_node" ]; then
			cp -p "$HOME/.pki/node.bak" "$new_node" 2>/dev/null || true
		fi
		got=$("$old_node" -v 2>/dev/null) || got=$("$node_bin" -v 2>/dev/null) || got=
		if [ -n "$old_ver" ] && [ "$got" = "$old_ver" ]; then
			echo "restored node to $old_ver but not npm" >&2
		else
			echo "warning: tried to restore previous node ${old_ver:-backup} to $old_node (now ${got:-unknown}). (npm under the new prefix was not rolled back.)" >&2
		fi
	elif [ -z "$smoke" ]; then
		echo "warning: continuing anyway" >&2
	fi
fi
[ "${1:-}" = node ] && exit 0

ACME_VER="3.1.7"
ACME_SHA256="35bf6b947478666be137f938f77c5089954f120798220e6fff390949c5ea5692"
ACME_URL="https://raw.githubusercontent.com/acmesh-official/acme.sh/${ACME_VER}/acme.sh"

HOME="${HOME:-$PWD}"
PKI_DIR="$HOME/.pki"
HTTPS_CERT="${HTTPS_CERT:-$PKI_DIR/cert.pem}"
HTTPS_KEY="${HTTPS_KEY:-$PKI_DIR/key.pem}"
ACME_HOME="${ACME_HOME:-$PKI_DIR/.acme.sh}"
ACME_SRC="$PKI_DIR/acme.sh"

sha256_of(){
	if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'
	elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print $1}'
	elif command -v openssl >/dev/null 2>&1; then openssl dgst -sha256 "$1" | awk '{print $NF}'
	else echo ""; fi
}

if [ ! -f "$HTTPS_CERT" ] && { [ -z "$DOMAIN" ] || [ -z "$EMAIL" ] || [ -z "$WWW" ]; }; then
	exit 0
fi

umask 077
mkdir -p "$PKI_DIR" "$ACME_SRC" "$(dirname "$HTTPS_CERT")" "$(dirname "$HTTPS_KEY")"
chmod 700 "$PKI_DIR" 2>/dev/null || true

if [ ! -f "$ACME_SRC/acme.sh" ]; then
	if command -v curl >/dev/null 2>&1; then
		curl -fsSL "$ACME_URL" -o "$ACME_SRC/acme.sh.tmp"
	elif command -v wget >/dev/null 2>&1; then
		wget -qO "$ACME_SRC/acme.sh.tmp" "$ACME_URL"
	elif command -v git >/dev/null 2>&1; then
		git clone --depth 1 --branch "$ACME_VER" https://github.com/acmesh-official/acme.sh.git "$ACME_SRC.git" && mv "$ACME_SRC.git/acme.sh" "$ACME_SRC/acme.sh.tmp" && rm -rf "$ACME_SRC.git"
	else
		echo "need curl, wget, or git to fetch acme.sh" >&2
	fi
	mv "$ACME_SRC/acme.sh.tmp" "$ACME_SRC/acme.sh"
fi

got=$(sha256_of "$ACME_SRC/acme.sh")
if [ "$got" != "$ACME_SHA256" ]; then
	echo "acme.sh SHA-256 mismatch: expected $ACME_SHA256 got $got" >&2
	rm -f "$ACME_SRC/acme.sh"
	exit 1
fi

ecc_for(){ # $1 domain: --ecc when acme stored it in <domain>_ecc (all ec-* keys, including existing P-256).
	if [ -d "$ACME_HOME/$1_ecc" ]; then echo --ecc; fi
}

if [ -f "$HTTPS_CERT" ]; then
	sh "$ACME_SRC/acme.sh" --cron --home "$ACME_HOME" || true
	dom="$DOMAIN"
	if [ -z "$dom" ]; then
		for di in "$ACME_HOME"/*_ecc; do
			[ -d "$di" ] || continue
			dom=$(basename "$di"); dom=${dom%_ecc}
			break
		done
	fi
	if [ -z "$dom" ]; then
		for di in "$ACME_HOME"/*.*; do
			[ -d "$di" ] || continue
			base=$(basename "$di")
			case "$base" in *_ecc|ca|deploy|dnsapi|notify) continue ;; esac
			dom=$base
			break
		done
	fi
	src="$ACME_HOME/$dom"
	[ -d "$ACME_HOME/${dom}_ecc" ] && src="$ACME_HOME/${dom}_ecc"
	# only copy when acme's chain differs, so an unchanged cert does not bump mtime & restart the relay daily.
	if [ -n "$dom" ] && [ -f "$src/fullchain.cer" ] && ! cmp -s "$src/fullchain.cer" "$HTTPS_CERT"; then
		sh "$ACME_SRC/acme.sh" --install-cert --home "$ACME_HOME" -d "$dom" $(ecc_for "$dom") --key-file "$HTTPS_KEY" --fullchain-file "$HTTPS_CERT" || true
	fi
else
	case "$DOMAIN" in -*|*[!a-zA-Z0-9.-]*) echo "invalid DOMAIN" >&2; exit 1;; esac
	case "$EMAIL" in -*|*[!a-zA-Z0-9._%@+-]*) echo "invalid EMAIL" >&2; exit 1;; *@*.*) ;; *) echo "invalid EMAIL" >&2; exit 1;; esac
	(cd "$ACME_SRC" && sh ./acme.sh --install --nocron --home "$ACME_HOME" -m "$EMAIL")
	sh "$ACME_SRC/acme.sh" --issue --home "$ACME_HOME" --server letsencrypt -d "$DOMAIN" -w "$WWW" --keylength "${HTTPS_KEYLENGTH:-ec-384}"
	ECC=
	case "${HTTPS_KEYLENGTH:-ec-384}" in ec-*) ECC=--ecc ;; esac
	sh "$ACME_SRC/acme.sh" --install-cert --home "$ACME_HOME" -d "$DOMAIN" --key-file "$HTTPS_KEY" --fullchain-file "$HTTPS_CERT" $ECC
fi
chmod 600 "$HTTPS_KEY" 2>/dev/null || true
chmod 644 "$HTTPS_CERT" 2>/dev/null || true
