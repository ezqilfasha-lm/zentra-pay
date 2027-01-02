#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
port="${PGTEST_PORT:-55439}"
db=(-h 127.0.0.1 -p "$port" -U postgres -d postgres)

initdb -D "$work/data" -U postgres -A trust -E UTF8 --no-locale >/dev/null
pg_ctl -D "$work/data" -o "-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories=" -l "$work/log" -w start >/dev/null
trap 'pg_ctl -D "$work/data" -m immediate stop >/dev/null; rm -rf "$work"' EXIT

run() { psql "${db[@]}" -X -q -v ON_ERROR_STOP=1 "$@"; }

run -f "$root/tests/local_supabase_stub.sql"
for file in $(ls "$root"/migrations/*.sql ${EXTRA_MIGRATIONS:-} | awk -F/ '{print $NF "\t" $0}' | sort | cut -f2); do
  sed -E '/^CREATE EXTENSION .*(pg_cron|pg_net)/d' "$file" | PGOPTIONS='-c client_min_messages=warning' run -f - \
    || { echo "Migration failed: $file"; exit 1; }
done

run -f "$root/tests/company_backup.sql"
run -f "$root/tests/payslip_employee_details.sql"
rules="$(psql "${db[@]}" -X -q -f "$root/tests/access_rules.sql" 2>&1 || true)"
echo "$rules"
grep -q 'fail=0 ' <<<"$rules"
