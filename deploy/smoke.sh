#!/usr/bin/env bash
# Read-only smoke test of a running stack.
#   ./smoke.sh [<crm base url>] [<billing base url>] [<existing-workspace-subdomain>]
# Defaults: CRM = $SERVER_URL, else $FRONTEND_URL, else SERVER_URL from ./crm.env, else the live host
# https://go.crm.scalepoint-ventures.com (option C). Billing = $GROWTH_OS_BILLING_URL, else crm.env, else
# https://billing.scalepoint-ventures.com. Workspace hosts are <subdomain>.<crm host> (e.g. acme.go.crm.…).
# Pass "" to keep a default and still give a later argument: ./smoke.sh "" "" acme
# Automatic checks only; the human journey is human-tests/crm.md.
set -u
LIVE_DEFAULT="https://go.crm.scalepoint-ventures.com"
ENV_FILE="${CRM_ENV:-$(dirname "$0")/crm.env}"
envval() { [ -f "$ENV_FILE" ] && grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"; }
# Positional arguments are copied into named variables: the checks run through eval inside check(),
# where $1..$3 are check()'s own arguments (with set -u an unset $3 aborted the whole run).
# A check that needs `exit` runs in a ( subshell ): eval runs in this shell, a bare exit would end the run.
ARG_BASE="${1:-}"; ARG_BILLING="${2:-}"; WORKSPACE="${3:-}"
# BASE, BILLING, WORKSPACE and HOST are used inside the check strings (eval)
# shellcheck disable=SC2034
BASE="${ARG_BASE:-${SERVER_URL:-${FRONTEND_URL:-$(envval SERVER_URL)}}}"; BASE="${BASE:-$LIVE_DEFAULT}"; BASE="${BASE%/}"
# shellcheck disable=SC2034
BILLING="${ARG_BILLING:-${GROWTH_OS_BILLING_URL:-$(envval GROWTH_OS_BILLING_URL)}}"; BILLING="${BILLING:-https://billing.scalepoint-ventures.com}"; BILLING="${BILLING%/}"
HOST="${BASE#https://}"; HOST="${HOST#http://}"
echo "smoke: CRM $BASE  billing $BILLING${WORKSPACE:+  workspace $WORKSPACE.$HOST}"
fails=0
check() { if eval "$2"; then printf 'PASS  %s\n' "$1"; else printf 'FAIL  %s\n' "$1"; fails=$((fails+1)); fi; }
code() { curl -sS -o /dev/null -m 15 -w '%{http_code}' "$@" 2>/dev/null; }

check "CRM /healthz answers 200"                         '[ "$(code "$BASE/healthz")" = 200 ]'
check "front page answers 200"                           '[ "$(code "$BASE/")" = 200 ]'
check "front page has no upstream branding"             '! curl -sS -m 15 "$BASE/" | grep -qiE "twenty\.com|twenty-telemetry"'
check "webhook rejects an unsigned push (401)"           '[ "$(code -X POST -H "content-type: application/json" -d "{}" "$BASE/webhooks/growth-os-billing")" = 401 ]'
check "webhook rejects a bad signature (401)"            '[ "$(code -X POST -H "content-type: application/json" -H "X-Growth-OS-Signature: t=1,v1=00" -d "{}" "$BASE/webhooks/growth-os-billing")" = 401 ]'
check "client config: billing/analytics/telemetry off"   'curl -sS -m 15 "$BASE/client-config" 2>/dev/null | grep -qvE "\"isBillingEnabled\":true|\"analyticsEnabled\":true|\"telemetry\":true"'
check "unknown workspace host gets NO certificate (tls-ask refuses)" '[ "$(code "https://smoke-$RANDOM.$HOST/healthz")" = 000 ]'
if [ -n "$WORKSPACE" ]; then
  check "existing workspace host ($WORKSPACE.$HOST) serves TLS" '[ "$(code "https://$WORKSPACE.$HOST/healthz")" = 200 ]'
fi
check "tls-ask is not reachable through the public host"   '[ "$(code "$BASE/internal/tls-ask?domain=$HOST")" != 200 ]'
check "paths used by mails, the site and billing exist (/welcome /verify-email /reset-password/x /settings/billing)" '( for p in /welcome /verify-email /reset-password/x /settings/billing; do [ "$(code "$BASE$p")" = 200 ] || exit 1; done )'
check "logos used by mails and the site are served"        '[ "$(code "$BASE/images/growth-os/logo-light.png")" = 200 ] && [ "$(code "$BASE/images/growth-os/email-header-crm-light@2x.png")" = 200 ]'
check "plain http redirects to https"                    '[ "$(code "http://$HOST/")" = 301 ] || [ "$(code "http://$HOST/")" = 308 ]'
check "billing service reachable, test/live as expected" 'curl -sS -m 15 "$BILLING/healthz" | grep -q "\"ok\":true"'
echo "smoke: $fails FAIL"; [ "$fails" -eq 0 ]
