#!/usr/bin/env bash
# usage: solution/test.sh <path-to-chall>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="$(realpath "$1")"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp "$bin" "$tmp/chall"; chmod +x "$tmp/chall"
cp "$here/../src/flag.txt.example" "$tmp/flag.txt"
cd "$tmp"
for i in 1 2 3; do
  out="$(python3 "$here/solver.py" ./chall)"
  grep -q "RECURSION{" <<<"$out" || { echo "FAIL run $i"; exit 1; }
done
out="$(python3 "$here/solver.py" ./chall --wrong-first)"
grep -q "RECURSION{" <<<"$out" || { echo "FAIL wrong-first"; exit 1; }
echo "ok: solver passes (3 normal + 1 wrong-first)"
