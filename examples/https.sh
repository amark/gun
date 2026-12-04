#!/bin/sh
# get a free TLS cert for $DOMAIN, run by lib/service.js (DOMAIN & EMAIL are validated there, only passed as env).
# renewal: lib/service.js runs `acme.sh --cron` daily & restarts the relay when the cert changes, so no cron/systemd needed.
set -e
[ -n "$DOMAIN" ] && [ -n "$EMAIL" ] && [ -n "$WWW" ] || { echo "missing DOMAIN, EMAIL, or WWW" >&2; exit 1; }
case "$DOMAIN" in -*|*[!a-zA-Z0-9.-]*) echo "invalid DOMAIN" >&2; exit 1;; esac
case "$EMAIL" in -*|*[!a-zA-Z0-9._%@+-]*) echo "invalid EMAIL" >&2; exit 1;; *@*.*) ;; *) echo "invalid EMAIL" >&2; exit 1;; esac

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

(cd "$ACME_SRC" && sh ./acme.sh --install --nocron --home "$ACME_HOME" -m "$EMAIL")
sh "$ACME_SRC/acme.sh" --issue --home "$ACME_HOME" --server letsencrypt -d "$DOMAIN" -w "$WWW"
sh "$ACME_SRC/acme.sh" --install-cert --home "$ACME_HOME" -d "$DOMAIN" --key-file "$HTTPS_KEY" --fullchain-file "$HTTPS_CERT"
chmod 600 "$HTTPS_KEY" 2>/dev/null || true
chmod 644 "$HTTPS_CERT" 2>/dev/null || true
