#!/usr/bin/env bash
# Proves generate_document_code never hands out the same code twice under concurrency:
# 20 parallel sessions x 25 codes each against one category/purpose/year.
# Usage: supabase/tests/code-concurrency.sh [database-url]   (default: local stack)
set -euo pipefail
DB="${1:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

psql "$DB" -qc "delete from public.sequence_counters where category_code = 'TPL' and purpose_code = 'C3' and doc_year = 1999"

for worker in $(seq 1 20); do
  (for _ in $(seq 1 25); do
    psql "$DB" -qAtc "select code from public.generate_document_code('TPL', 'C3', 1999)"
  done > "$OUT/$worker") &
done
wait

total=$(cat "$OUT"/* | wc -l)
unique=$(cat "$OUT"/* | sort -u | wc -l)
last=$(psql "$DB" -qAtc "select last_value from public.sequence_counters where category_code = 'TPL' and purpose_code = 'C3' and doc_year = 1999")
psql "$DB" -qc "delete from public.sequence_counters where category_code = 'TPL' and purpose_code = 'C3' and doc_year = 1999"

echo "codes issued: $total, unique: $unique, counter: $last"
[ "$total" -eq 500 ] && [ "$unique" -eq 500 ] && [ "$last" -eq 500 ] || { echo "FAIL"; exit 1; }
echo "PASS"
