#!/usr/bin/env bash
# Starts a throwaway local Postgres, runs the given command with PG_TEST_URL set, then stops it.
# Usage: scripts/with-test-db.sh npx vitest run tests/rls.test.ts
# If Postgres isn't installed, the tests are skipped (exit 0). See README "Tests".
set -euo pipefail

# The last match wins: Homebrew (which keeps versioned Postgres off PATH), then PATH, then Debian/Ubuntu.
PG_BIN=""
for initdb in /usr/local/opt/postgresql@*/bin/initdb /opt/homebrew/opt/postgresql@*/bin/initdb \
  "$(command -v initdb || true)" /usr/lib/postgresql/*/bin/initdb; do
  if [[ -x "$initdb" ]]; then PG_BIN="$(dirname "$initdb")"; fi
done
if [[ -z "$PG_BIN" ]]; then
  echo "SKIPPED: access-rule (RLS) tests did not run, because Postgres is not installed. See README, \"Tests\"."
  exit 0
fi
PORT="${PG_TEST_PORT:-54329}"
DIR="$(mktemp -d /tmp/ability-pg-XXXX)"

as_pg() {
  if [[ "$(id -u)" == "0" ]]; then chown -R postgres "$DIR"; runuser -u postgres -- "$@"; else "$@"; fi
}

as_pg "$PG_BIN/initdb" -D "$DIR/data" -U postgres --auth=trust >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null
trap 'as_pg "$PG_BIN/pg_ctl" -D "$DIR/data" -m fast stop >/dev/null; rm -rf "$DIR"' EXIT

PG_TEST_URL="postgres://postgres@127.0.0.1:$PORT/postgres" "$@"
