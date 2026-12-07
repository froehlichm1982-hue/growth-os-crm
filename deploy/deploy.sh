#!/usr/bin/env bash
# Growth OS CRM deploy. DRY RUN BY DEFAULT: prints what it would do and changes nothing.
#   ./deploy.sh                 dry run (also runs the pre-flight)
#   ./deploy.sh --apply         build, back up, start the stack (SEND_EMAILS as in crm.env: true is accepted
#                               once the SMTP config is complete, see preflight.sh)
#   ./deploy.sh --apply --image growth-os-crm:rc1-3e249f7
#                               NO BUILD: use an image that was built elsewhere and loaded with docker load
#                               (same as GROWTH_OS_CRM_SKIP_BUILD=1 [GROWTH_OS_CRM_IMAGE=<tag>]); fails if the image is not local
#   ./deploy.sh --go-live [--image <tag>]   flip SEND_EMAILS=true in crm.env and recreate server+worker (Markus' GO)
#   ./deploy.sh --rollback      stop this stack (the old stack is never touched); see DEPLOY-READINESS.md
# SOURCE_CODE_URL (AGPL): if it is unset in the environment and in crm.env, every run sets it to
#   https://github.com/froehlichm1982-hue/growth-os-crm/tree/<sha> (image revision label, else this checkout's commit)
#   and logs the value; override the repository with SOURCE_REPO_URL. Nothing is written to crm.env.
# Only this compose project (growth-os-crm) is ever touched. Nothing under /opt/spv-crm.
set -euo pipefail
cd "$(dirname "$0")"
MODE=dry; IMAGE_ARG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --apply) MODE=apply ;; --go-live) MODE=golive ;; --rollback) MODE=rollback ;;
    --image) [ -n "${2:-}" ] || { echo "--image needs a tag, e.g. --image growth-os-crm:rc1-3e249f7"; exit 2; }; IMAGE_ARG="$2"; shift ;;
    --image=*) IMAGE_ARG="${1#--image=}" ;;
    *) echo "unknown option $1"; exit 2 ;;
  esac; shift
done
ENV_FILE="${CRM_ENV:-./crm.env}"; SECRETS_FILE="${CRM_SECRETS_ENV:-./crm.secrets.env}"
# no-build mode: --image <tag> or GROWTH_OS_CRM_SKIP_BUILD=1 (tag from GROWTH_OS_CRM_IMAGE, default growth-os-crm:rc1)
SKIP_BUILD=0
if [ -n "$IMAGE_ARG" ]; then export GROWTH_OS_CRM_IMAGE="$IMAGE_ARG"; SKIP_BUILD=1; fi
[ "${GROWTH_OS_CRM_SKIP_BUILD:-0}" = "1" ] && SKIP_BUILD=1
ENV_IMAGE="$(grep -E '^GROWTH_OS_CRM_IMAGE=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- || true)"   # compose reads the same key from crm.env
IMAGE_TAG="${GROWTH_OS_CRM_IMAGE:-${ENV_IMAGE:-growth-os-crm:rc1}}"
DC="docker compose -p growth-os-crm --env-file $ENV_FILE --env-file $SECRETS_FILE -f docker-compose.yml"
run() { if [ "$MODE" = dry ]; then echo "DRY-RUN  $*"; else echo "+ $*"; "$@"; fi; }
STAMP="$(date +%Y%m%d-%H%M%S)"
# AGPL section 13 source link: only when SOURCE_CODE_URL is unset (environment and crm.env); see source-code-url.sh
# shellcheck source=deploy/source-code-url.sh
. ./source-code-url.sh
[ "$MODE" = rollback ] || resolve_source_code_url "$ENV_FILE" "$IMAGE_TAG" ..

case "$MODE" in
  rollback)
    echo "Rollback: stop only the growth-os-crm project; volumes are kept (nothing deleted)."
    run $DC stop server worker
    echo "Then point the reverse proxy / DNS back to the old stack (OS Lead). Data volumes crm-db, crm-local-data stay for the next try."
    exit 0 ;;
  golive)
    ./preflight.sh >/dev/null || { echo "preflight failed before GO; run ./preflight.sh"; exit 1; }
    echo "GO: SEND_EMAILS=true in $ENV_FILE, then recreate server and worker."
    cp "$ENV_FILE" "$ENV_FILE.pre-go.$STAMP"
    sed -i 's/^SEND_EMAILS=.*/SEND_EMAILS=true/' "$ENV_FILE"
    ./preflight.sh --go || { cp "$ENV_FILE.pre-go.$STAMP" "$ENV_FILE"; echo "GO preflight failed, SEND_EMAILS reverted"; exit 1; }
    GO_NB=""  # never build at GO: use the loaded image whenever it exists (and insist on it in no-build mode)
    if docker image inspect "$IMAGE_TAG" >/dev/null 2>&1; then GO_NB="--no-build"
    elif [ "$SKIP_BUILD" = 1 ]; then echo "ERROR: image $IMAGE_TAG not on this host; pass the same --image as for --apply"; exit 1; fi
    run $DC up -d $GO_NB --force-recreate server worker
    ./smoke.sh "$(grep -E '^SERVER_URL=' "$ENV_FILE" | cut -d= -f2-)" "$(grep -E '^GROWTH_OS_BILLING_URL=' "$ENV_FILE" | cut -d= -f2-)" || true
    exit 0 ;;
esac

echo "== 1 pre-flight =="
./preflight.sh
echo "== 2 compose file valid =="
if docker compose version >/dev/null 2>&1; then $DC config -q && echo "compose config OK"; else echo "WARN docker compose plugin not found here; install it on the server (docker compose v2)"; [ "$MODE" = apply ] && exit 1; fi
echo "== 3 image =="
if [ "$SKIP_BUILD" = 1 ]; then
  # compose uses GROWTH_OS_CRM_IMAGE for server and worker; --no-build below keeps compose from building it
  if docker image inspect "$IMAGE_TAG" >/dev/null 2>&1; then echo "no-build mode: using local image $IMAGE_TAG ($(docker image inspect -f '{{.Id}}' "$IMAGE_TAG" | cut -c1-19))"
  elif [ "$MODE" = apply ]; then echo "ERROR: image $IMAGE_TAG is not on this host. Load it first: gunzip -c <image-file>.tar.gz | docker load  (see GO-DAY-CHECKLIST.md)"; exit 1
  else echo "DRY-RUN  WARN image $IMAGE_TAG is not on this host yet; --apply would stop here (docker load it first)"; fi
  UP_BUILD="--no-build"
else
  run $DC build server
  UP_BUILD=""
fi
echo "== 4 backup (only if the database already exists) =="
if [ "$MODE" = apply ] && docker volume inspect growth-os-crm_crm-db >/dev/null 2>&1 && $DC ps -q db 2>/dev/null | grep -q .; then
  mkdir -p backups; $DC exec -T db pg_dump -U crm -d crm -Fc > "backups/crm-$STAMP.dump"; echo "backup backups/crm-$STAMP.dump"
else echo "(no existing database to back up, or dry run)"; fi
echo "== 5 start (db, redis, then server with migrations and cron registration, then worker) =="
run $DC up -d db redis
run $DC up -d $UP_BUILD server
run $DC up -d $UP_BUILD worker
echo "== 6 wait for health =="
if [ "$MODE" = apply ]; then
  for i in $(seq 1 60); do curl -fsS "http://127.0.0.1:${CRM_HTTP_PORT:-3110}/healthz" >/dev/null 2>&1 && { echo "healthy"; break; }; sleep 5; [ "$i" = 60 ] && { echo "NOT healthy: $DC logs --tail 100 server"; exit 1; }; done
else echo "DRY-RUN  wait for http://127.0.0.1:${CRM_HTTP_PORT:-3110}/healthz"; fi
SEND_NOW="$(grep -E '^SEND_EMAILS=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"'"'"'" || true)"
if [ "$MODE" = dry ]; then echo "Dry run finished. Nothing was changed. Use --apply."
elif [ "$SEND_NOW" = true ]; then echo "Stack is up with SEND_EMAILS=true (mail live). Next: ./smoke.sh."
else echo "Stack is up with SEND_EMAILS=${SEND_NOW:-unset} (no mail). Next: reverse proxy + DNS (OS Lead), then ./smoke.sh, then ./deploy.sh --go-live at Markus' GO."; fi
