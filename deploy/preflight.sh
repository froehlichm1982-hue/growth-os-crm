#!/usr/bin/env bash
# Pre-flight for the Growth OS CRM production stack. Read-only: changes nothing.
#   ./preflight.sh                 normal run: SEND_EMAILS may be "true" (mail is live since the GO) only when the SMTP
#                                  config is complete; unset/false = no mail
#   ./preflight.sh --go            at GO: SEND_EMAILS must be "true" (with complete SMTP config) and everything else must still hold
#   CRM_ENV=... CRM_SECRETS_ENV=... ./preflight.sh      (defaults: ./crm.env ./crm.secrets.env)
# Exit code 0 = all checks passed, 1 = at least one FAIL.
set -u
cd "$(dirname "$0")" || exit 1
GO=0; [ "${1:-}" = "--go" ] && GO=1
ENV_FILE="${CRM_ENV:-./crm.env}"; SECRETS_FILE="${CRM_SECRETS_ENV:-./crm.secrets.env}"
fails=0
ok()   { printf 'PASS  %s\n' "$1"; }
fail() { printf 'FAIL  %s\n' "$1"; fails=$((fails+1)); }
warn() { printf 'WARN  %s\n' "$1"; }
# value of KEY in an env file (last assignment wins, quotes stripped); never prints secrets
val() { [ -f "$2" ] && grep -E "^$1=" "$2" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"; }
mode() { stat -c '%a' "$1" 2>/dev/null; }

[ -f "$ENV_FILE" ] && ok "settings file $ENV_FILE exists" || { fail "settings file $ENV_FILE missing (copy env.production.example)"; echo "preflight: $fails FAIL"; exit 1; }

# privacy and phone-home
[ "$(val TELEMETRY_ENABLED "$ENV_FILE")" = "false" ] && ok "TELEMETRY_ENABLED=false" || fail "TELEMETRY_ENABLED must be exactly false (is '$(val TELEMETRY_ENABLED "$ENV_FILE")')"
[ "$(val MARKETPLACE_CATALOG_SYNC_CRON_ENABLED "$ENV_FILE")" = "false" ] && ok "MARKETPLACE_CATALOG_SYNC_CRON_ENABLED=false" || fail "MARKETPLACE_CATALOG_SYNC_CRON_ENABLED must be exactly false (no npm registry calls; is '$(val MARKETPLACE_CATALOG_SYNC_CRON_ENABLED "$ENV_FILE")')"
[ "$(val ANALYTICS_ENABLED "$ENV_FILE")" = "false" ] && ok "ANALYTICS_ENABLED=false" || fail "ANALYTICS_ENABLED must be false"
for k in SENTRY_DSN SENTRY_FRONT_DSN CLICKHOUSE_URL OPENAI_API_KEY ANTHROPIC_API_KEY GOOGLE_API_KEY XAI_API_KEY GROQ_API_KEY MISTRAL_API_KEY AI_PROVIDERS ENTERPRISE_KEY ENTERPRISE_VALIDITY_TOKEN RESEND_API_KEY; do
  if [ -n "$(val "$k" "$ENV_FILE")$(val "$k" "$SECRETS_FILE")" ]; then fail "$k must be unset (Sentry, analytics, AI and enterprise stay off)"; fi
done
[ "$(val ALLOW_REQUESTS_TO_TWENTY_ICONS "$ENV_FILE")" != "true" ] && ok "no third-party icon lookups" || fail "ALLOW_REQUESTS_TO_TWENTY_ICONS must not be true"

# mail gate. Mail is live (Markus' GO, Resend SMTP): SEND_EMAILS=true is accepted when the SMTP config is complete.
# Presence checks only: values are never printed (the password lives in crm.secrets.env).
SEND="$(val SEND_EMAILS "$ENV_FILE")"
smtp_missing=""
[ "$(val EMAIL_DRIVER "$ENV_FILE")" = "smtp" ] || smtp_missing="$smtp_missing EMAIL_DRIVER=smtp"
for k in EMAIL_SMTP_HOST EMAIL_SMTP_PORT EMAIL_SMTP_USER EMAIL_FROM_ADDRESS; do
  [ -n "$(val "$k" "$ENV_FILE")" ] || smtp_missing="$smtp_missing $k"
done
[ -n "$(val EMAIL_SMTP_PASSWORD "$SECRETS_FILE")$(val EMAIL_SMTP_PASSWORD "$ENV_FILE")" ] || smtp_missing="$smtp_missing EMAIL_SMTP_PASSWORD(crm.secrets.env)"
if [ "$SEND" = "true" ]; then
  [ -z "$smtp_missing" ] && ok "SEND_EMAILS=true with complete SMTP config (driver, host, port, user, password, sender set)" \
    || fail "SEND_EMAILS=true but the SMTP config is incomplete; missing:$smtp_missing"
elif [ "$GO" = 1 ]; then
  fail "--go needs SEND_EMAILS=true"
elif [ -z "$SEND" ] || [ "$SEND" = "false" ]; then
  ok "SEND_EMAILS is not true (no mail is sent)"
  [ -z "$smtp_missing" ] || warn "SMTP config incomplete (missing:$smtp_missing); fine only while SEND_EMAILS stays false"
else
  fail "SEND_EMAILS is '$SEND' (must be true, false or unset)"
fi
[ "$(val EMAIL_DRIVER "$ENV_FILE")" = "smtp" ] && ok "EMAIL_DRIVER=smtp" || fail "EMAIL_DRIVER must be smtp"
[ "$(val EMAIL_SMTP_HOST "$ENV_FILE")" = "smtp.resend.com" ] && ok "SMTP host is Resend" || warn "EMAIL_SMTP_HOST is '$(val EMAIL_SMTP_HOST "$ENV_FILE")' (expected smtp.resend.com)"
[ "$(val IS_EMAIL_VERIFICATION_REQUIRED "$ENV_FILE")" = "true" ] && ok "email verification required" || fail "IS_EMAIL_VERIFICATION_REQUIRED must be true"
[ "$(val EMAIL_VERIFICATION_TOKEN_EXPIRES_IN "$ENV_FILE")" = "30m" ] && ok "verification link lives 30m" || fail "EMAIL_VERIFICATION_TOKEN_EXPIRES_IN must be 30m"

# domains
[ "$(val IS_MULTIWORKSPACE_ENABLED "$ENV_FILE")" = "true" ] && ok "IS_MULTIWORKSPACE_ENABLED=true" || fail "IS_MULTIWORKSPACE_ENABLED must be true"
# host of the SaaS. LIVE since 7 Dec 2026: option C, go.crm. Later option A2 (CUTOVER-PLAN.md): the bare crm. host. app.crm. is the OLD stack's login host
# (its DEFAULT_SUBDOMAIN=app): never use it.
case "$(val SERVER_URL "$ENV_FILE")" in
  https://app.crm.scalepoint-ventures.com) fail "SERVER_URL app.crm. is the old stack's login host; use https://go.crm.scalepoint-ventures.com (live, option C) or https://crm.scalepoint-ventures.com (later option A2)" ;;
  https://crm.scalepoint-ventures.com) ok "SERVER_URL crm. (option A2: only after Markus' separate decision; live is go.crm.)" ;;
  https://go.crm.scalepoint-ventures.com) ok "SERVER_URL go.crm. (live, option C)" ;;
  *) fail "SERVER_URL must be https://go.crm.scalepoint-ventures.com (live, option C) or https://crm.scalepoint-ventures.com (later option A2)" ;;
esac
# names of the old stack must stay reserved: nothing routes to them after the cutover, but no customer may reuse them
RES=",$(val GROWTH_OS_RESERVED_SUBDOMAINS "$ENV_FILE"),"; missing=""
for n in app spv spv-qa oldorff portal; do case "$RES" in *",$n,"*) ;; *) missing="$missing $n" ;; esac; done
[ -z "$missing" ] && ok "reserved subdomains cover the old stack's names" || fail "GROWTH_OS_RESERVED_SUBDOMAINS is missing:$missing"
[ "$(val FRONTEND_URL "$ENV_FILE")" = "$(val SERVER_URL "$ENV_FILE")" ] && ok "FRONTEND_URL = SERVER_URL" || fail "FRONTEND_URL must equal SERVER_URL"
[ -z "$(val DEFAULT_SUBDOMAIN "$ENV_FILE")" ] && ok "DEFAULT_SUBDOMAIN empty" || fail "DEFAULT_SUBDOMAIN must be empty"
# deploy.sh exports SOURCE_CODE_URL (commit link) when crm.env leaves it empty; that value counts too
SRC_URL="${SOURCE_CODE_URL:-$(val SOURCE_CODE_URL "$ENV_FILE")}"
if [ -n "$SRC_URL" ] && [[ "$SRC_URL" != *"<"* ]]; then
  case "$SRC_URL" in https://*) ok "SOURCE_CODE_URL set ($SRC_URL)" ;; *) fail "SOURCE_CODE_URL must be an https link (got $SRC_URL)" ;; esac
else
  [ "$GO" = 1 ] && fail "SOURCE_CODE_URL must be set at GO (AGPL section 13; deploy.sh sets it from the commit when crm.env leaves it empty)" || warn "SOURCE_CODE_URL not set yet (required at GO; deploy.sh sets it from the commit)"
fi
# AI is not offered: unset/false = no AI anywhere and AI refused. true = shown on Scale and allowed (Markus' decision only).
case "$(val GROWTH_OS_AI_ENABLED "$ENV_FILE")" in
  ""|false) ok "GROWTH_OS_AI_ENABLED off (AI hidden and refused)" ;;
  true) warn "GROWTH_OS_AI_ENABLED=true: AI is shown on Scale and allowed. Only with Markus' decision" ;;
  *) warn "GROWTH_OS_AI_ENABLED='$(val GROWTH_OS_AI_ENABLED "$ENV_FILE")' is treated as off (only exactly true turns AI on)" ;;
esac
# Nobody becomes server admin (Admin Panel, impersonation) by signing up unless listed here.
[ -z "$(val GROWTH_OS_SERVER_ADMIN_EMAILS "$ENV_FILE")" ] && ok "GROWTH_OS_SERVER_ADMIN_EMAILS empty (no server admin by sign-up)" || warn "GROWTH_OS_SERVER_ADMIN_EMAILS set: a listed email becomes server admin on sign-up while none exists"
[ "$(val AUTH_GOOGLE_ENABLED "$ENV_FILE")" != "true" ] && [ "$(val AUTH_MICROSOFT_ENABLED "$ENV_FILE")" != "true" ] && ok "no OAuth buttons without real client ids" || warn "AUTH_GOOGLE/MICROSOFT enabled: client ids must be real"

# billing
[ -z "$(val GROWTH_OS_BILLING_TEST_CLOCK "$ENV_FILE")" ] || [ "$(val GROWTH_OS_BILLING_TEST_CLOCK "$ENV_FILE")" = "false" ] || warn "GROWTH_OS_BILLING_TEST_CLOCK is set: only for the billing test runs (BILLING-TEST-RUN.md), remove it for real use"
[ "$(val BILLING_PROVIDER "$ENV_FILE")" = "growth-os" ] && ok "BILLING_PROVIDER=growth-os" || fail "BILLING_PROVIDER must be growth-os (anything else runs the mock)"
case "$(val GROWTH_OS_BILLING_URL "$ENV_FILE")" in https://*) ok "billing URL is https" ;; *) fail "GROWTH_OS_BILLING_URL must be an https URL" ;; esac
[ "$(val IS_BILLING_ENABLED "$ENV_FILE")" != "true" ] && ok "upstream billing stays off" || fail "IS_BILLING_ENABLED must not be true"
[ -z "$(val MODULE_CRM_WEBHOOK_SECRET "$ENV_FILE")$(val MODULE_CRM_WEBHOOK_SECRET "$SECRETS_FILE")" ] && ok "module secret is not in an env file" || fail "MODULE_CRM_WEBHOOK_SECRET must not be set: use the 600 file"
HOSTFILE="${MODULE_CRM_WEBHOOK_SECRET_HOST_FILE:-$(val MODULE_CRM_WEBHOOK_SECRET_HOST_FILE "$ENV_FILE")}"
if [ -z "$HOSTFILE" ] || echo "$HOSTFILE" | grep -q '<'; then fail "MODULE_CRM_WEBHOOK_SECRET_HOST_FILE not set"
elif [ ! -f "$HOSTFILE" ]; then fail "module secret file $HOSTFILE does not exist"
else
  [ "$(mode "$HOSTFILE")" = "600" ] && ok "module secret file is mode 600" || fail "module secret file mode is $(mode "$HOSTFILE"), must be 600"
  [ -s "$HOSTFILE" ] && ok "module secret file is not empty" || fail "module secret file is empty"
  [ "$(stat -c '%u' "$HOSTFILE")" = "1000" ] && ok "owner is uid 1000 (container user)" || warn "owner uid is $(stat -c '%u' "$HOSTFILE"); the container user (uid 1000) must be able to read it"
fi

# secrets file
if [ -f "$SECRETS_FILE" ]; then
  [ "$(mode "$SECRETS_FILE")" = "600" ] && ok "$SECRETS_FILE is mode 600" || fail "$SECRETS_FILE mode is $(mode "$SECRETS_FILE"), must be 600"
  for k in APP_SECRET ENCRYPTION_KEY CRM_DB_PASSWORD EMAIL_SMTP_PASSWORD; do [ -n "$(val $k "$SECRETS_FILE")" ] && ok "$k present" || fail "$k missing in $SECRETS_FILE"; done
else fail "$SECRETS_FILE missing (copy secrets.env.example, chmod 600)"; fi

# separate stack: loopback port must be free and nothing may point at /opt/spv-crm
PORT="${CRM_HTTP_PORT:-$(val CRM_HTTP_PORT "$ENV_FILE")}"; PORT="${PORT:-3110}"
if command -v ss >/dev/null 2>&1; then
  if ss -ltn "sport = :$PORT" 2>/dev/null | grep -q LISTEN; then
    docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^growth-os-crm-server' && ok "port $PORT is used by this stack" || fail "port $PORT is already in use by something else"
  else ok "port $PORT is free"; fi
fi
# never clash with the old stack (compose project "twenty", port 3000, network twenty_default) or the portal (port 3100)
COMPOSE_BODY="$(grep -v '^[[:space:]]*#' docker-compose.yml)"
echo "$COMPOSE_BODY" | grep -qE '^name: growth-os-crm$' && ok "compose project name is growth-os-crm (not twenty)" || fail "compose project name must be growth-os-crm"
[ -z "${COMPOSE_PROJECT_NAME:-}" ] || [ "$COMPOSE_PROJECT_NAME" = "growth-os-crm" ] && ok "COMPOSE_PROJECT_NAME unset or growth-os-crm" || fail "COMPOSE_PROJECT_NAME is set to $COMPOSE_PROJECT_NAME in this shell"
case "$PORT" in 3000|3100) fail "CRM_HTTP_PORT $PORT is used by the old stack / the portal" ;; *) ok "CRM_HTTP_PORT $PORT is not 3000 (old server) or 3100 (portal)" ;; esac
echo "$COMPOSE_BODY" | grep -qE 'container_name:|external: *true|twenty_default|network_mode' && fail "compose uses container_name / external network / twenty_default / network_mode" || ok "own containers and own network (growth-os-crm_net), nothing external"
[ -e .env ] && fail "deploy/.env exists: compose would read it implicitly; use crm.env and crm.secrets.env only" || ok "no implicit deploy/.env"
cat docker-compose.yml "$ENV_FILE" | grep -v '^[[:space:]]*#' | grep -q "/opt/spv-crm" && fail "the stack must not reference /opt/spv-crm" || ok "no reference to /opt/spv-crm"

# disk: the image is built elsewhere and loaded here (DEPLOY-READINESS.md "Image"). Free space on the docker root must cover the image
# (uncompressed, as stored by docker) + 2 GB; after the load at least 4 GB should remain (warn). Image size: from the loaded image,
# else CRM_IMAGE_BYTES (default: growth-os-crm:rc1-3e249f7 = 1171220157 bytes). Use `gunzip -c file | docker load` (no temp tar).
IMG="${GROWTH_OS_CRM_IMAGE:-$(val GROWTH_OS_CRM_IMAGE "$ENV_FILE")}"; IMG="${IMG:-growth-os-crm:rc1}"
DROOT="$(docker info -f '{{.DockerRootDir}}' 2>/dev/null)"; DROOT="${DROOT:-/var/lib/docker}"; [ -d "$DROOT" ] || DROOT="$(dirname "$DROOT")"
FREE="$(df -B1 --output=avail "$DROOT" 2>/dev/null | tail -1 | tr -d ' ')"
GB=1073741824
if [ -z "$FREE" ]; then warn "could not read free disk space of $DROOT"
else
  if SIZE="$(docker image inspect -f '{{.Size}}' "$IMG" 2>/dev/null)" && [ -n "$SIZE" ]; then
    LOADED=1; AFTER="$FREE"; ok "image $IMG is loaded ($((SIZE/1048576)) MiB)"
  else
    LOADED=0; SIZE="${CRM_IMAGE_BYTES:-1171220157}"; AFTER=$((FREE-SIZE))
    if [ "$FREE" -lt $((SIZE+2*GB)) ]; then fail "disk: $((FREE/1048576)) MiB free on $DROOT, need image ($((SIZE/1048576)) MiB) + 2 GiB before docker load"
    else ok "disk: $((FREE/1048576)) MiB free on $DROOT, enough to load the image ($((SIZE/1048576)) MiB) + 2 GiB"; fi
  fi
  if [ "$LOADED" = 1 ] && [ "$FREE" -lt $((2*GB)) ]; then fail "disk: only $((FREE/1048576)) MiB free on $DROOT with the image loaded (need 2 GiB)"
  elif [ "$AFTER" -lt $((4*GB)) ]; then warn "disk: about $((AFTER/1048576)) MiB will be free on $DROOT after the load (below 4 GiB): watch the portal DB, clean up only with Markus' GO"
  else ok "disk: about $((AFTER/1048576)) MiB free after the image is loaded (4 GiB or more)"; fi
fi

echo "preflight: $fails FAIL"
[ "$fails" -eq 0 ]
