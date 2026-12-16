#!/bin/sh
# Copies what CadencR installs (tab.json, icon.svg, dist/) into <dir>/<tab id> and prints that
# folder. CadencR requires a tab's folder to be named after its id, which the repository's own
# folder is not. Run `npm run build` first.
set -eu

out="${1:?usage: scripts/stage.sh <dir>}"
if [ ! -f dist/index.html ]; then
  echo "dist/index.html is missing: run npm run build first" >&2
  exit 1
fi

id="$(node -p "require('./tab.json').id")"
stage="$out/$id"
rm -rf "$stage"
mkdir -p "$stage"
cp tab.json icon.svg "$stage/"
cp -R dist "$stage/dist"
echo "$stage"
