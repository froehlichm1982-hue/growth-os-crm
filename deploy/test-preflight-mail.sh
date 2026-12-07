#!/usr/bin/env bash
# shellcheck disable=SC2016  # checks are eval strings on purpose
# Hermetic test of the preflight mail gate (no network, no docker): SEND_EMAILS=true is accepted only with a
# complete SMTP config, values are never printed, deploy.sh --apply is no longer blocked by live mail.
#   bash deploy/test-preflight-mail.sh
set -u
cd "$(dirname "$0")" || exit 1
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
pass=0; fail=0
ok() { if eval "$2"; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1"; fail=$((fail+1)); fi; }
FAKE_PW='re_test_FAKE_SMTP_PASSWORD_0001'
FAKE_USER='resend-test-user-0001'
base() {   # complete, valid settings (fake secrets), then apply "KEY=value" / "-KEY" edits
  cp env.production.example "$T/crm.env"
  sed -i -e "s|^EMAIL_SMTP_USER=.*|EMAIL_SMTP_USER=$FAKE_USER|" -e 's|^EMAIL_SMTP_PORT=.*|EMAIL_SMTP_PORT=587|' "$T/crm.env"
  echo "MODULE_CRM_WEBHOOK_SECRET_HOST_FILE=$T/module.secret" >> "$T/crm.env"
  printf 'x%.0s' $(seq 1 40) > "$T/module.secret"; chmod 600 "$T/module.secret"
  printf 'APP_SECRET=a1\nENCRYPTION_KEY=e1\nCRM_DB_PASSWORD=d1\nEMAIL_SMTP_PASSWORD=%s\n' "$FAKE_PW" > "$T/s.env"; chmod 600 "$T/s.env"
  for e in "$@"; do
    case "$e" in
      -S:*) sed -i "/^${e#-S:}=/d" "$T/s.env" ;;
      -*) sed -i "/^${e#-}=/d" "$T/crm.env" ;;
      *) local key="${e%%=*}"; sed -i "/^$key=/d" "$T/crm.env"; echo "$e" >> "$T/crm.env" ;;
    esac
  done
}
pf() { env -i PATH=/usr/bin:/bin HOME="$T" CRM_ENV="$T/crm.env" CRM_SECRETS_ENV="$T/s.env" SOURCE_CODE_URL=https://github.com/x/y/tree/abc bash ./preflight.sh "$@" > "$T/out" 2>&1; echo $? > "$T/rc"; }
noleak() { ! grep -q -e "$FAKE_PW" -e "$FAKE_USER" "$T/out"; }

base SEND_EMAILS=true; pf
ok "SEND_EMAILS=true + complete SMTP: mail gate PASS"       'grep -q "^PASS  SEND_EMAILS=true with complete SMTP config" "$T/out"'
ok "SEND_EMAILS=true + complete SMTP: preflight exit 0"     '[ "$(cat "$T/rc")" = 0 ]'
ok "SEND_EMAILS=true + complete SMTP: no value printed"     'noleak'
pf --go
ok "--go with complete SMTP: exit 0"                         '[ "$(cat "$T/rc")" = 0 ]'

for k in EMAIL_SMTP_HOST EMAIL_SMTP_PORT EMAIL_SMTP_USER EMAIL_FROM_ADDRESS; do
  base SEND_EMAILS=true "-$k"; pf
  ok "SEND_EMAILS=true without $k: FAIL naming it"          'grep -q "^FAIL  SEND_EMAILS=true but the SMTP config is incomplete; missing:.*'"$k"'" "$T/out" && [ "$(cat "$T/rc")" = 1 ]'
  ok "SEND_EMAILS=true without $k: no value printed"         'noleak'
done
base SEND_EMAILS=true EMAIL_DRIVER=logger; pf
ok "SEND_EMAILS=true with EMAIL_DRIVER=logger: FAIL"         'grep -q "missing:.*EMAIL_DRIVER=smtp" "$T/out" && [ "$(cat "$T/rc")" = 1 ]'
base SEND_EMAILS=true -S:EMAIL_SMTP_PASSWORD; pf
ok "SEND_EMAILS=true without the SMTP password: FAIL"        'grep -q "missing:.*EMAIL_SMTP_PASSWORD" "$T/out" && [ "$(cat "$T/rc")" = 1 ]'
base SEND_EMAILS=true EMAIL_SMTP_HOST=; pf
ok "SEND_EMAILS=true with an empty host value: FAIL"         'grep -q "missing:.*EMAIL_SMTP_HOST" "$T/out"'

base SEND_EMAILS=false; pf
ok "SEND_EMAILS=false: PASS (no mail), exit 0"               'grep -q "^PASS  SEND_EMAILS is not true" "$T/out" && [ "$(cat "$T/rc")" = 0 ]'
pf --go
ok "SEND_EMAILS=false with --go: FAIL"                       'grep -q "^FAIL  --go needs SEND_EMAILS=true" "$T/out"'
base SEND_EMAILS=false -EMAIL_SMTP_USER; pf
ok "SEND_EMAILS=false + incomplete SMTP: WARN only, exit 0"  'grep -q "^WARN  SMTP config incomplete" "$T/out" && [ "$(cat "$T/rc")" = 0 ]'
base SEND_EMAILS=yes; pf
ok "SEND_EMAILS=yes: FAIL (only true/false/unset)"           'grep -q "^FAIL  SEND_EMAILS is .yes." "$T/out"'

# deploy.sh --apply (dry run) runs preflight first: with live mail and complete SMTP it gets past step 1
base SEND_EMAILS=true
mkdir -p "$T/bin"; printf '#!/bin/sh\nexit 1\n' > "$T/bin/docker"; chmod +x "$T/bin/docker"
env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" CRM_ENV="$T/crm.env" CRM_SECRETS_ENV="$T/s.env" SOURCE_CODE_URL=https://github.com/x/y/tree/abc bash ./deploy.sh > "$T/out" 2>&1
ok "deploy.sh dry run with SEND_EMAILS=true: past the pre-flight" 'grep -q "^== 2 compose file valid ==" "$T/out"'
ok "deploy.sh dry run: no value printed"                     'noleak'

echo "test-preflight-mail: $pass PASS, $fail FAIL"
[ "$fail" = 0 ]
