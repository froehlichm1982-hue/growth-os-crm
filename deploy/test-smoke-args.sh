#!/usr/bin/env bash
# shellcheck disable=SC2016,SC2034  # checks are eval strings on purpose
# Hermetic test of smoke.sh argument handling and host defaults (no network: curl is a stub).
#   bash deploy/test-smoke-args.sh
set -u
cd "$(dirname "$0")" || exit 1
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin"
cat > "$T/bin/curl" <<'STUB'
#!/usr/bin/env bash
for a in "$@"; do case "$a" in http://*|https://*) echo "$a" >> "$SMOKE_TEST_LOG" ;; esac; done
case " $* " in *" -w "*) printf '%s' "${SMOKE_TEST_CODE:-000}" ;; esac
exit 0
STUB
chmod +x "$T/bin/curl"
pass=0; fail=0
ok() { if eval "$2"; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1"; fail=$((fail+1)); fi; }
run() { : > "$T/log"; env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" SMOKE_TEST_LOG="$T/log" CRM_ENV="$T/none.env" "$@" > "$T/out" 2>&1; echo $? > "$T/rc"; }

run bash ./smoke.sh https://go.crm.scalepoint-ventures.com https://billing.scalepoint-ventures.com acme
ok "3 arguments: no 'unbound variable'"            '! grep -q "unbound variable" "$T/out"'
ok "3 arguments: workspace host check runs"        'grep -q "^https://acme.go.crm.scalepoint-ventures.com/healthz$" "$T/log"'
ok "3 arguments: run reaches the summary line"     'grep -q "^smoke: [0-9]* FAIL$" "$T/out"'
ok "3 arguments: every check reported (13)"        '[ "$(grep -cE "^(PASS|FAIL)  " "$T/out")" = 13 ]'
ok "all endpoints down: non-zero exit"             '[ "$(cat "$T/rc")" != 0 ]'

run bash ./smoke.sh
ok "no arguments: no 'unbound variable'"           '! grep -q "unbound variable" "$T/out"'
ok "no arguments: live default go.crm."            'grep -q "^https://go.crm.scalepoint-ventures.com/healthz$" "$T/log"'
ok "no arguments: 12 checks (no workspace check)"  '[ "$(grep -cE "^(PASS|FAIL)  " "$T/out")" = 12 ]'

run env SERVER_URL=https://crm.scalepoint-ventures.com bash ./smoke.sh "" "" acme
ok "SERVER_URL wins over the default"              'grep -q "^https://acme.crm.scalepoint-ventures.com/healthz$" "$T/log"'

run env FRONTEND_URL=https://go.crm.scalepoint-ventures.com/ bash ./smoke.sh "" "" acme
ok "FRONTEND_URL (trailing /) used when SERVER_URL is unset" 'grep -q "^https://acme.go.crm.scalepoint-ventures.com/healthz$" "$T/log" && grep -q "^https://go.crm.scalepoint-ventures.com/healthz$" "$T/log"'

printf 'SERVER_URL=https://go.crm.scalepoint-ventures.com\nGROWTH_OS_BILLING_URL=https://billing.example.test\n' > "$T/crm.env"
: > "$T/log"; env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" SMOKE_TEST_LOG="$T/log" CRM_ENV="$T/crm.env" bash ./smoke.sh > "$T/out" 2>&1
ok "crm.env SERVER_URL and billing URL are read"   'grep -q "^https://go.crm.scalepoint-ventures.com/healthz$" "$T/log" && grep -q "^https://billing.example.test/healthz$" "$T/log"'

: > "$T/log"; env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" SMOKE_TEST_LOG="$T/log" CRM_ENV="$T/none.env" SMOKE_TEST_CODE=200 bash ./smoke.sh "" "" acme > "$T/out" 2>&1
ok "a passing path loop does not end the run"      'grep -q "^PASS  paths used by mails" "$T/out" && grep -q "^smoke: [0-9]* FAIL$" "$T/out"'

echo "test-smoke-args: $pass PASS, $fail FAIL"; [ "$fail" -eq 0 ]
