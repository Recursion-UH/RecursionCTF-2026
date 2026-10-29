#!/bin/sh
set -eu

if [ -z "${PROOF_SECRET:-}" ]; then
  PROOF_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
  export PROOF_SECRET
fi

if [ -z "${IDENTITY_SECRET:-}" ]; then
  IDENTITY_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
  export IDENTITY_SECRET
fi

if [ "${#PROOF_SECRET}" -lt 32 ] || [ "${#IDENTITY_SECRET}" -lt 32 ]; then
  printf '%s\n' 'PROOF_SECRET and IDENTITY_SECRET must contain at least 32 characters' >&2
  exit 1
fi

exec "$@"
