#!/usr/bin/env bash
# Sends this folder to the server, builds it there and restarts the site: deploy/deploy.sh user@server path/to/key.pem
# The server needs Docker and ~/mahukaa/deploy/live.env (see README).
set -euo pipefail
cd "$(dirname "$0")/.."
host=$1 key=$2
tar czf - --exclude=node_modules --exclude=.git --exclude='.next*' --exclude=storage --exclude='.env' --exclude='.env.local' --exclude='.env.test' --exclude='deploy/*.env' --exclude=.claude --exclude=Hostinger . |
  ssh -i "$key" "$host" 'mkdir -p ~/mahukaa && tar xzf - -C ~/mahukaa'
ssh -i "$key" "$host" 'cd ~/mahukaa && docker compose --env-file deploy/live.env -f deploy/compose.yml build app && docker compose --env-file deploy/live.env -f deploy/compose.yml up -d && docker image prune -f >/dev/null && docker compose --env-file deploy/live.env -f deploy/compose.yml ps'
