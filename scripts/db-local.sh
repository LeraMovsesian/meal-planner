#!/usr/bin/env bash
# Starts a local PostgreSQL 16 in ./.pgdata on port 5433 and creates the dev/test DBs. Idempotent.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
# Data dir: PGDATA_DIR override; as root default to a postgres-owned dir outside the project,
# otherwise ./.pgdata
if [ -n "${PGDATA_DIR:-}" ]; then
  PGDATA="$PGDATA_DIR"
elif [ "$(id -u)" = "0" ]; then
  PGDATA="/var/lib/meal-planner-pg"
else
  PGDATA="$ROOT/.pgdata"
fi
PGPORT="${PGPORT:-5433}"
PGUSER_OS="postgres"

# Postgres refuses to run as root: run commands as the postgres user when root.
run() {
  if [ "$(id -u)" = "0" ]; then
    runuser -u "$PGUSER_OS" -- "$@"
  else
    "$@"
  fi
}

if [ "$(id -u)" = "0" ]; then
  id "$PGUSER_OS" >/dev/null 2>&1 || useradd -r "$PGUSER_OS"
  mkdir -p "$PGDATA"
  chown "$PGUSER_OS" "$PGDATA"
fi

if [ ! -f "$PGDATA/PG_VERSION" ]; then
  run "$PGBIN/initdb" -D "$PGDATA" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
fi

if ! run "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  run "$PGBIN/pg_ctl" -D "$PGDATA" -o "-p $PGPORT -k /tmp" -l "$PGDATA/server.log" -w start >/dev/null
fi

for db in meal_planner meal_planner_test; do
  exists=$("$PGBIN/psql" -h localhost -p "$PGPORT" -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$db'")
  if [ "$exists" != "1" ]; then
    "$PGBIN/psql" -h localhost -p "$PGPORT" -U postgres -d postgres -c "CREATE DATABASE $db" >/dev/null
  fi
done

echo "PostgreSQL ready on port $PGPORT (meal_planner, meal_planner_test)"
