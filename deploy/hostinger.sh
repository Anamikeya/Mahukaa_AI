#!/usr/bin/env bash
# Makes the package for Hostinger web app hosting: deploy/hostinger.sh https://try.mahukaa.com out.zip
# Hostinger's Linux is too old for the Next.js builder, so the site is built here in Docker and Hostinger only installs and starts it.
# In Hostinger: Next.js, Node 24, build command "npm run build", output ".next". Settings go in its Environment variables page.
set -euo pipefail
cd "$(dirname "$0")/.."
site=$1 out=$(realpath -m "$2") img=mahukaa-hostinger work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
export MSYS_NO_PATHCONV=1
docker build -q --build-arg SITE_URL="$site" --build-arg STANDALONE=1 -t $img .
{ git ls-files; git ls-files -o --exclude-standard; } | grep -vE '^(ads/|deploy/|tests/|Dockerfile|\.dockerignore|\.env|\.claude|next\.config\.ts)' | sort -u | while IFS= read -r f; do if [ -e "$f" ]; then printf '%s\n' "$f"; fi; done | tar cf - -T - | tar xf - -C "$work"
# One file, because the build contains links that a zip would lose.
docker run --rm $img sh -c 'tar czf - --exclude=.next/cache --exclude=.next/trace --exclude=.next/standalone/node_modules .next public/widget.js' > "$work/prebuilt.tgz"
docker run --rm $img sh -c 'cd .next/standalone && find node_modules -type f' > "$work/prebuilt.list"
cp deploy/unpack.mjs "$work/"
docker run --rm $img node -e '
const fs=require("fs"),p=JSON.parse(fs.readFileSync("package.json"));
p.scripts.build="node scripts/vision.mjs && node unpack.mjs"; process.stdout.write(JSON.stringify(p,null,2))' > "$work/package.json"
sed -e '/^import type/d' -e 's/: NextConfig//' next.config.ts > "$work/next.config.js"
rm -f "$out"; docker run --rm -i -v "$(cygpath -w "$work" 2>/dev/null || echo "$work"):/w:ro" python:3-alpine sh -c 'cd /w && python -c "
import zipfile,os,sys
z=zipfile.ZipFile(\"/tmp/o.zip\",\"w\",zipfile.ZIP_DEFLATED)
for d,_,fs in os.walk(\".\"):
    for f in fs: z.write(os.path.join(d,f))
z.close()" && cat /tmp/o.zip' > "$out"
ls -la "$out"
