#!/usr/bin/env bash
# Helper for the real billing test runs (docs/growth-os/BILLING-TEST-RUN.md, cases in TEST-CASES-billing.md).
# For OS Lead, on the server, against the TEST-mode growth-os-billing service. It never prints the module secret and
# never touches the payment provider directly. Calls that change state at the service are marked (writes).
#
#   export BILLING=https://billing.scalepoint-ventures.com   CRM=https://go.crm.scalepoint-ventures.com   # live host (option C)
#   export SECRET_FILE=/path/to/crm-module-secret            # the 600 file with the CRM module secret
#   export RESULTS=./billing-test-results.tsv                # where `record` appends (default shown)
#
#   ./billing-test-run.sh t1                         T1  service health, livemode must be false
#   ./billing-test-run.sh t9                         T9  the CRM webhook refuses unsigned, stale and wrongly signed pushes (401 each)
#   ./billing-test-run.sh ent <workspace-id>         T2/T3/T24/...  signed GET /v1/entitlements, compact (read only)
#   ./billing-test-run.sh t7 '<portal url>'          T7  recompute the signature of the "Manage billing" link and check its parts
#   ./billing-test-run.sh t21 <workspace-id> [<account-id>]  T21 POST /v1/accounts twice: any 2xx (the service answers 201 every time),
#                                                    the same account_id both times, = <account-id> (from the CRM DB) if given (writes, idempotent)
#   ./billing-test-run.sh tick                       POST /internal/tick {"product":"crm"} after advancing a test clock (writes; test mode only)
#   ./billing-test-run.sh record <ID> PASS|FAIL|SKIP "note"     append one result (ID such as T10, T22b, M1, P1)
#   ./billing-test-run.sh summary                    results so far and which cases have none yet
set -u
BILLING="${BILLING:-https://billing.scalepoint-ventures.com}"; BILLING="${BILLING%/}"
CRM="${CRM:-https://go.crm.scalepoint-ventures.com}"; CRM="${CRM%/}"
RESULTS="${RESULTS:-./billing-test-results.tsv}"
ALL_IDS="T1 T2 T3 T4 T5 T5b T6 T7 T8 T9 T10 T11 T12 T13 T14 T15 T16 T17 T18 T19 T20 T21 T22 T22b T22c T23 T24 T25 T26 T27 T28 T29 M1 M2 M3 M4 M5 P1 P2 P3 P4 A1"

need_secret() {
  [ -n "${SECRET_FILE:-}" ] && [ -s "$SECRET_FILE" ] || { echo "set SECRET_FILE to the CRM module secret file (non-empty)"; exit 2; }
  [ "$(stat -c '%a' "$SECRET_FILE")" = "600" ] || echo "WARN  $SECRET_FILE is not mode 600"
}
# signature header for a body: t=<unix>,v1=<hex HMAC_SHA256(secret, "<t>.<body>")>; the secret is read from the file, never printed
# usage: sig <body> [<unix-time>] [<secret-file>]
sig() {
  python3 - "$1" "${2:-}" "${3:-$SECRET_FILE}" <<'PY'
import hmac, hashlib, sys, time
body, t, f = sys.argv[1], sys.argv[2] or str(int(time.time())), sys.argv[3]
secret = open(f, 'rb').read().strip()
print(f"t={t},v1=" + hmac.new(secret, f"{t}.{body}".encode(), hashlib.sha256).hexdigest())
PY
}
code() { curl -sS -o /dev/null -m 20 -w '%{http_code}' "$@" 2>/dev/null || echo 000; }
chk() { if [ "$2" = "$3" ]; then printf 'PASS  %s (%s)\n' "$1" "$2"; else printf 'FAIL  %s: expected %s, got %s\n' "$1" "$3" "$2"; bad=$((bad+1)); fi; }
bad=0
cmd="${1:-}"; shift 2>/dev/null || true

case "$cmd" in
  t1)
    out="$(curl -sS -m 20 "$BILLING/healthz" 2>&1)"; echo "$out"
    echo "$out" | grep -q '"ok": *true' && echo "$out" | grep -q '"livemode": *false' && echo "PASS  T1: service healthy, livemode false" || { echo "FAIL  T1: needs ok:true and livemode:false (a live-mode service must NOT be used for test cards)"; exit 1; } ;;
  t9)
    need_secret
    URL="$CRM/webhooks/growth-os-billing"; B='{"id":"evt_t9","type":"entitlement.updated","version":1,"data":{}}'
    chk "T9 no signature header"       "$(code -X POST -H 'content-type: application/json' -d '{}' "$URL")" 401
    chk "T9 signature 400 s old"       "$(code -X POST -H 'content-type: application/json' -H "X-Growth-OS-Signature: $(sig "$B" "$(( $(date +%s) - 400 ))")" -d "$B" "$URL")" 401
    tmp="$(mktemp)"; chmod 600 "$tmp"; printf 'definitely-not-the-secret' > "$tmp"
    chk "T9 signed with a wrong secret" "$(code -X POST -H 'content-type: application/json' -H "X-Growth-OS-Signature: $(sig "$B" "" "$tmp")" -d "$B" "$URL")" 401
    rm -f "$tmp"
    echo "NOTE  T9 last line (a real delivery from the service answers 200) is checked in the service's delivery log, not here."
    [ "$bad" -eq 0 ] ;;
  ent)
    need_secret; W="${1:?workspace id}"
    s="$(sig '')"
    curl -sS -m 20 -H "X-Growth-OS-Signature: $s" "$BILLING/v1/entitlements?product=crm&external_user_id=$W" \
      | python3 -c 'import sys,json
try:
    d=json.load(sys.stdin)
except Exception as e:
    print("not JSON:", e); sys.exit(1)
# the service answers {version, data:{camelCase…}, entitlement:{snake_case…}} (shape taken from the stub; the real service may differ: raw JSON is printed if neither is found)
e=d.get("data") or d.get("entitlement") or {}
if not e: print(json.dumps(d)[:400]); sys.exit(1)
def pick(*n):
    for k in n:
        if k in e: return e[k]
    return None
keys=[("plan","plan"),("status","status"),("interval","interval"),("seats","seats"),("trialEndsAt","trial_ends_at"),("currentPeriodEnd","current_period_end"),("cancelAtPeriodEnd","cancel_at_period_end"),("graceUntil","grace_until"),("readOnly","read_only"),("lookupKey","lookup_key")]
print(" ".join(f"{c}={pick(c,sn)}" for c,sn in keys), "version=%s" % d.get("version"))'
    ;;
  t7)
    U="${1:?portal url}"
    need_secret
    python3 - "$U" "$SECRET_FILE" <<'PY'
import sys, hmac, hashlib, time, urllib.parse
u, f = sys.argv[1], sys.argv[2]
secret = open(f, 'rb').read().strip()
q = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlparse(u).query).items()}
bad = 0
def chk(name, ok, extra=""):
    global bad
    print(("PASS  " if ok else "FAIL  ") + name + (f" ({extra})" if extra else ""))
    bad += (0 if ok else 1)
a, m, exp, sig = q.get("a", ""), q.get("m", ""), q.get("exp", ""), q.get("sig", "")
chk("path is /portal on the billing host", urllib.parse.urlparse(u).path == "/portal")
chk("m=crm", m == "crm", m)
chk("sig is 64 hex", len(sig) == 64 and all(c in "0123456789abcdef" for c in sig.lower()))
try:
    days = (int(exp) - time.time()) / 86400
    chk("exp is about now + 7 days", 6.5 < days < 7.5, f"{days:.2f} days")
except ValueError:
    chk("exp is a number", False, exp)
want = hmac.new(secret, f"portal.crm.{a}.{exp}".encode(), hashlib.sha256).hexdigest()
chk("signature matches HMAC_SHA256(secret, 'portal.crm.<a>.<exp>')", hmac.compare_digest(want, sig.lower()))
chk("the secret itself is not in the URL", secret.decode(errors="ignore") not in u)
print("NOTE  by hand: change one hex char of sig -> 400 page; exp in the past with its valid sig -> 410 page.")
sys.exit(1 if bad else 0)
PY
    ;;
  t21)
    need_secret; W="${1:?workspace id}"; WANT="${2:-}"
    B="{\"product\":\"crm\",\"external_user_id\":\"$W\",\"trial\":true}"
    # Contract (growth-os-billing docs/API.md, main.py create_account): 201 for a new AND an existing account.
    # Success is any 2xx; idempotency is judged by the account_id and trial_ends_at, never by 200 vs 201.
    post21() {
      local tmp st; tmp="$(mktemp)"
      st="$(curl -sS -m 30 -o "$tmp" -w '%{http_code}' -X POST -H 'content-type: application/json' -H "X-Growth-OS-Signature: $(sig "$B")" -d "$B" "$BILLING/v1/accounts" 2>/dev/null || echo 000)"
      printf '%s %s\n' "$st" "$(python3 -c 'import sys,json
try: d=json.load(open(sys.argv[1])); print(d.get("account_id"), d.get("organisation_id"), (d.get("entitlement") or {}).get("trial_ends_at"))
except Exception: print("? ? ?")' "$tmp")"; rm -f "$tmp"
    }
    read -r st1 acc1 org1 te1 <<< "$(post21)"; read -r st2 acc2 org2 te2 <<< "$(post21)"
    echo "call 1: status=$st1 account_id=$acc1 organisation_id=$org1 trial_ends_at=$te1"
    echo "call 2: status=$st2 account_id=$acc2 organisation_id=$org2 trial_ends_at=$te2"
    is2xx() { case "$1" in 2[0-9][0-9]) return 0 ;; *) return 1 ;; esac; }
    t21_ok=1
    is2xx "$st1" && is2xx "$st2" && echo "PASS  T21 both calls answer 2xx ($st1, $st2)" || { echo "FAIL  T21 expected 2xx, got $st1 / $st2"; t21_ok=0; }
    [ "$acc1" != "?" ] && [ "$acc1" != "None" ] && [ "$acc1" = "$acc2" ] && echo "PASS  T21 same account_id on the repeat ($acc1)" || { echo "FAIL  T21 account_id differs or missing ($acc1 / $acc2)"; t21_ok=0; }
    [ "$te1" = "$te2" ] && echo "PASS  T21 trial_ends_at unchanged ($te1): no second trial" || { echo "FAIL  T21 trial_ends_at changed ($te1 -> $te2)"; t21_ok=0; }
    if [ -n "$WANT" ]; then
      [ "$acc1" = "$WANT" ] && echo "PASS  T21 account_id = the CRM's stored id" || { echo "FAIL  T21 account_id $acc1 != CRM's $WANT"; t21_ok=0; }
    else
      echo "compare account_id with: select \"accountId\" from core.\"growthOsBillingAccount\" where \"workspaceId\"='$W'  (or pass it as 2nd argument)"
    fi
    [ "$t21_ok" = 1 ] ;;
  tick)
    need_secret; B='{"product":"crm"}'
    tmp="$(mktemp)"; st="$(curl -sS -m 60 -o "$tmp" -w '%{http_code}' -X POST -H 'content-type: application/json' -H "X-Growth-OS-Signature: $(sig "$B")" -d "$B" "$BILLING/internal/tick" 2>/dev/null || echo 000)"
    echo "status=$st body=$(head -c 300 "$tmp")"; rm -f "$tmp"
    [ "$st" = 200 ] || { echo "FAIL  tick: 404 means the helper is off (service must be in test mode with ALLOW_TEST_CLOCK_API=true)"; exit 1; } ;;
  record)
    id="${1:?case id}"; res="${2:?PASS|FAIL|SKIP}"; note="${3:-}"
    case " $ALL_IDS " in *" $id "*) ;; *) echo "unknown case id $id (known: $ALL_IDS)"; exit 2 ;; esac
    case "$res" in PASS|FAIL|SKIP) ;; *) echo "result must be PASS, FAIL or SKIP"; exit 2 ;; esac
    [ -f "$RESULTS" ] || printf 'time (Europe/Berlin)\tcase\tresult\tnote\n' > "$RESULTS"
    printf '%s\t%s\t%s\t%s\n' "$(TZ=Europe/Berlin date '+%Y-%m-%d %H:%M')" "$id" "$res" "$(printf '%s' "$note" | tr '\t\n' '  ')" >> "$RESULTS"
    echo "recorded $id $res in $RESULTS" ;;
  summary)
    [ -f "$RESULTS" ] || { echo "no results yet ($RESULTS)"; exit 0; }
    for id in $ALL_IDS; do
      last="$(awk -F'\t' -v i="$id" '$2==i{r=$3} END{print r}' "$RESULTS")"; printf '%-5s %s\n' "$id" "${last:-(no result)}"
    done
    echo "PASS $(awk -F'\t' 'NR>1{l[$2]=$3} END{n=0;for(k in l)if(l[k]=="PASS")n++;print n}' "$RESULTS") · FAIL $(awk -F'\t' 'NR>1{l[$2]=$3} END{n=0;for(k in l)if(l[k]=="FAIL")n++;print n}' "$RESULTS") · SKIP $(awk -F'\t' 'NR>1{l[$2]=$3} END{n=0;for(k in l)if(l[k]=="SKIP")n++;print n}' "$RESULTS") of $(echo "$ALL_IDS" | wc -w) cases" ;;
  *) sed -n 2,20p "$0"; exit 2 ;;
esac
