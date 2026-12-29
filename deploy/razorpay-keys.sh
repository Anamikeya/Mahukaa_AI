#!/usr/bin/env bash
# Run on the server. Asks for Razorpay TEST keys, checks them, and saves them in live.env.
# Payments stay off until PAYMENT_MODE is changed. Nothing typed here is shown or printed.
set -euo pipefail
env="${1:-$HOME/mahukaa/deploy/live.env}"
[ -f "$env" ] || { echo "Settings file not found: $env"; exit 1; }
ask() { local v; read -rsp "$1: " v; echo >&2; printf %s "$v" | tr -d '[:space:]'; }

echo "Paste each value and press Enter. It stays hidden as you paste."
id=$(ask "1. Key ID (starts with rzp_test_)")
[[ $id =~ ^rzp_test_[A-Za-z0-9]+$ ]] || { echo "That is not a test Key ID. Nothing was saved."; exit 1; }
key=$(ask "2. Key secret")
[[ $key =~ ^[A-Za-z0-9]+$ ]] || { echo "That does not look like a key secret. Nothing was saved."; exit 1; }
hook=$(ask "3. Webhook secret (the one you made up)")
[[ $hook =~ ^[A-Za-z0-9_-]{16,}$ ]] || { echo "Use at least 16 letters and numbers for the webhook secret. Nothing was saved."; exit 1; }

# The keys go to curl on stdin, so they never show in the list of running programs.
code=$(printf 'user = "%s:%s"\n' "$id" "$key" | curl -sS -m 20 -o /dev/null -w '%{http_code}' -K - 'https://api.razorpay.com/v1/payments?count=1') || code=000
[ "$code" = 200 ] || { echo "Razorpay did not accept these keys (answer $code). Nothing was saved."; exit 1; }

umask 077
tmp=$(mktemp "$env.XXXXXX"); trap 'rm -f "$tmp"' EXIT
grep -vE '^RAZORPAY_(KEY_ID|KEY_SECRET|WEBHOOK_SECRET)=' "$env" > "$tmp"
printf '\nRAZORPAY_KEY_ID=%s\nRAZORPAY_KEY_SECRET=%s\nRAZORPAY_WEBHOOK_SECRET=%s\n' "$id" "$key" "$hook" >> "$tmp"
mv "$tmp" "$env"
echo "Saved. Razorpay accepted the keys. Tell Claude: keys saved"
