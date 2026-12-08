#!/usr/bin/env bash
# Every deploy script must parse (bash -n) and, when shellcheck is installed, have no
# warnings or errors. rc6: deploy.sh had an unbalanced quote after the health check
# (SEND_EMAILS read-back) that only failed once the script reached that line.
#   bash deploy/test-deploy-syntax.sh
set -u
cd "$(dirname "$0")" || exit 1
pass=0; fail=0
for f in *.sh; do
  if bash -n "$f" 2>/dev/null; then pass=$((pass + 1)); else echo "FAIL bash -n $f"; bash -n "$f"; fail=$((fail + 1)); fi
done
if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck -s bash -S warning ./*.sh; then pass=$((pass + 1)); else echo "FAIL shellcheck -S warning"; fail=$((fail + 1)); fi
else echo "(shellcheck not installed, skipped)"; fi
echo "test-deploy-syntax: $pass PASS, $fail FAIL"
[ "$fail" = 0 ]
