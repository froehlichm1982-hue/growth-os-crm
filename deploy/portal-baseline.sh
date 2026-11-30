#!/usr/bin/env bash
# Read-only. Proves the customer portal answers the same before and after the cutover (CUTOVER-PLAN.md, A2).
#   ./portal-baseline.sh record  <file> <host> [<host>...]    before the Caddy change
#   ./portal-baseline.sh compare <file> <host> [<host>...]    after it
# Per host: HTTP status, redirect target, certificate fingerprint and end date (these must be identical = FAIL if not),
# and a hash of the first response body (a difference only WARNs: a login page may carry a nonce).
# It only sends GET requests to the public host names; it changes nothing anywhere.
set -u
mode="${1:-}"; file="${2:-}"; shift 2 2>/dev/null || true
[ -n "$mode" ] && [ -n "$file" ] && [ $# -gt 0 ] || { sed -n 2,8p "$0"; exit 2; }
snap() {
  local h="$1" code redir cert body
  code="$(curl -sS -o /tmp/pb.$$ -m 20 -w '%{http_code}' "https://$h/" 2>/dev/null || true)"; code="${code:-000}"
  redir="$(curl -sS -o /dev/null -m 20 -w '%{redirect_url}' "https://$h/" 2>/dev/null || true)"
  cert="$(echo | openssl s_client -connect "$h:443" -servername "$h" 2>/dev/null | openssl x509 -noout -fingerprint -sha256 -enddate 2>/dev/null | tr '\n' ' ')"
  body="$([ -f /tmp/pb.$$ ] && sha256sum < /tmp/pb.$$ | cut -d' ' -f1)"; rm -f /tmp/pb.$$
  printf '%s|%s|%s|%s|%s\n' "$h" "$code" "$redir" "$cert" "$body"
}
if [ "$mode" = record ]; then
  : > "$file"; bad=0
  for h in "$@"; do l="$(snap "$h")"; echo "$l" >> "$file"; [ "$(echo "$l" | cut -d'|' -f2)" = 000 ] && { echo "FAIL  $h does not answer: baseline is useless"; bad=1; }; done
  echo "recorded $# host(s) in $file"; exit $bad
fi
fails=0
for h in "$@"; do
  old="$(grep "^$h|" "$file" || true)"; new="$(snap "$h")"
  [ "$(echo "$new" | cut -d'|' -f2)" = 000 ] && { echo "FAIL  $h does not answer"; fails=$((fails+1)); continue; }
  [ -n "$old" ] || { echo "FAIL  $h: not in $file"; fails=$((fails+1)); continue; }
  if [ "$(echo "$old" | cut -d'|' -f2-4)" = "$(echo "$new" | cut -d'|' -f2-4)" ]; then
    echo "PASS  $h: status, redirect and certificate identical ($(echo "$new" | cut -d'|' -f2))"
  else echo "FAIL  $h: before: $(echo "$old" | cut -d'|' -f2-3) | after: $(echo "$new" | cut -d'|' -f2-3) (certificate: $([ "$(echo "$old" | cut -d'|' -f4)" = "$(echo "$new" | cut -d'|' -f4)" ] && echo same || echo CHANGED))"; fails=$((fails+1)); fi
  [ "$(echo "$old" | cut -d'|' -f5)" = "$(echo "$new" | cut -d'|' -f5)" ] || echo "WARN  $h: the page body differs from the baseline (check by hand: a nonce is harmless)"
done
echo "portal-baseline: $fails FAIL"; [ "$fails" -eq 0 ]
