#!/usr/bin/env bash
# Validates migrations + schema behaviour against a throwaway Postgres.
# Usage: DATABASE_URL=postgres://user:pass@localhost:5432/postgres scripts/test-sql.sh
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$DIR/supabase/tests/00_supabase_stubs.sql"
for f in "$DIR"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$f")"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f"
done
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$DIR/supabase/tests/10_schema_test.sql"
