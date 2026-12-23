#!/bin/sh
# Verify the built archive in a fresh profile without contacting AdsPower.
set -eu
cd "$(dirname "$0")"
dsh_bin=${DSH_BIN:-$(command -v dsh || printf '%s' '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh')}
if [ ! -x "$dsh_bin" ]; then
  echo 'Set DSH_BIN to the DeepSeek Harness CLI executable.' >&2
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export DSH_HOME="$tmp/home"
unset ADSPOWER_API_KEY
archive=$(npm pack --ignore-scripts --silent --pack-destination "$tmp")
"$dsh_bin" web --dump-config > "$tmp/before"
"$dsh_bin" plugin --profile web add "$tmp/$archive"
"$dsh_bin" web --dump-config > "$tmp/after"
grep -Fq 'id: adspower-local-api' "$tmp/after"
grep -Fq 'name: dsh-plugin-adspower' "$tmp/after"
node --check client.js
node --test plugin.test.js
"$dsh_bin" plugin --profile web remove dsh-plugin-adspower
"$dsh_bin" web --dump-config > "$tmp/removed"
cmp "$tmp/before" "$tmp/removed"
echo 'Verified install, MCP configuration and clean uninstall.'
