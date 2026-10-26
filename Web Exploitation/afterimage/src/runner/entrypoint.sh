#!/bin/sh
set -eu

unset FLAG
JAIL_ROOT=${JAIL_ROOT:-/tmp/afterimage-jail}
FLAG_DIR="$JAIL_ROOT/work/press/vault"

mkdir -p "$JAIL_ROOT"
cp -a /opt/runner/jail-skeleton/. "$JAIL_ROOT/"
mkdir -p "$JAIL_ROOT/work/press" "$JAIL_ROOT/work/jobs"
chmod 0755 "$JAIL_ROOT/work" "$JAIL_ROOT/work/press" "$JAIL_ROOT/work/jobs"

RANDOM_NAMES="$(python -c 'import secrets; print(*sorted(f"maybe_flag_{n:012d}" for n in secrets.SystemRandom().sample(range(10**12), 2)))')"
NEGATIVE_NAME="${RANDOM_NAMES%% *}"
FINAL_NAME="${RANDOM_NAMES#* }"
chmod 0755 "$FLAG_DIR"
mv "$FLAG_DIR/.negative-template" "$FLAG_DIR/$NEGATIVE_NAME"
printf '%s\n' 'RECURSION{st1ll_st4nd1ng_4ft3r_s0_m4ny_tr4d1ng_h4lts}' > "$FLAG_DIR/$FINAL_NAME"
chmod 0444 "$FLAG_DIR/$NEGATIVE_NAME" "$FLAG_DIR/$FINAL_NAME"
chmod 0555 "$FLAG_DIR"

exec "$@"
