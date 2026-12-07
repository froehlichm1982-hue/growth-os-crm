# DEPLOY-READINESS: Growth OS CRM, release candidate 1

One release package. OS Lead executes it; Markus gives the GO. Nothing here has been deployed or sent. Only the branch `release-candidate-1` was pushed to GitHub (`froehlichm1982-hue/growth-os-crm`, no force, with Markus' OK; head `229ff0f24c4` at the time of the last verification run, later local commits are listed in §9); no other branch, no PR.
Prepared 27 Nov 2026, Europe/Berlin. Never touch `/opt/spv-crm`: this package uses its own directory, compose project, network, volumes and port.

## LIVE STATE (7 Dec 2026): option C, `go.crm.scalepoint-ventures.com` + `*.go.crm.`

rc1 (`growth-os-crm:rc1-3e249f7`) is live on `go.crm.` since 7 Dec 2026, 14:18 Europe/Berlin (Caddy reload, as reported by OS Lead): `SERVER_URL`/`FRONTEND_URL` = `https://go.crm.scalepoint-ventures.com`, own Caddy site file `/etc/caddy/sites/growth-os-crm.caddy`, one extra rule in the existing ask (`127.0.0.1:5555`) for the `go.crm.` suffix, DNS `go.crm` + `*.go.crm`, billing webhook/welcome URLs on `go.crm.`. `deploy/tls-ask-union.py` is **A2-only** and not running. A2 (`crm.`) is postponed (separate decision). Details: `CUTOVER-PLAN.md` "LIVE STATE". rc2 (this branch) fixes what the T1–T29 run found and hides AI (`GROWTH_OS_AI_ENABLED=false`).

## 1. What is released

`release-candidate-1` (local branch) = `ds-v2-pr1` (PR #2, head `bd727e77a7d`, which already contains `ds-v2`) + `billing-v1` + the deploy package.

| Branch | Head | Content |
|---|---|---|
| `main` | `9f755443d84` | base |
| `ds-v2` | `0dc72e1720b` | PR #1: 43 commits on main (DS v2, mail base v3, optional 2FA, a11y) |
| `ds-v2-pr1` | `bd727e77a7d` | PR #2: ds-v2 plus 19 commits (DS v2.9 auth/status screens, 30-minute verify link, scoped CSS, 2FA reset runbook). **Nothing in `ds-v2` is missing from it** (the merge `489fce0963a` took ds-v2 in) |
| `billing-v1` | `936eb98a9da` | 16 commits on `ds-v2`: growth-os-billing provider, accounts, checkout (checkout/confirm/noop, 409), signed portal links, trial facts, expired trial, self-healing account creation, telemetry default off. No overlap with PR #2 except the translation files |
| `release-candidate-1` | see §9 | `ds-v2-pr1` + `billing-v1` merged (translation conflicts resolved: PR #2 side taken, then `lingui extract` + `compile` re-run) + `deploy/` + this file |

**Release order:** PR #1 → PR #2 → billing. PR #2 contains PR #1, so merging #2 makes #1 empty; merge #1 first anyway to keep the history readable. The billing change is then one PR from `release-candidate-1`, whose diff against `main` is only billing + hardening + deploy, with the translation conflicts already resolved. If you prefer a single step: merge only the RC as one PR (it carries everything).

## 2. Production environment

Two files in `deploy/` (copy the examples, never commit the filled ones): `crm.env` (settings, no secrets) and `crm.secrets.env` (600). The module secret is a third file. `./preflight.sh` checks all of this.

| Variable | Value / source | Why |
|---|---|---|
| `BILLING_PROVIDER` | `growth-os` | anything else runs the local mock |
| `GROWTH_OS_BILLING_URL` | `https://billing.scalepoint-ventures.com` (must be https) | billing service base URL |
| `MODULE_CRM_WEBHOOK_SECRET_FILE` | `/run/secrets/module_crm_webhook_secret` in the container; on the host a **600 file, owner uid 1000**, handed over by OS Lead (`MODULE_CRM_WEBHOOK_SECRET_HOST_FILE`) | signs API calls, pushes and portal links. Do **not** also set `MODULE_CRM_WEBHOOK_SECRET`. A missing or empty file means no secret: the CRM then rejects pushes (fail closed) |
| `TELEMETRY_ENABLED` | `false` (explicit; the code default is now false too) | the upstream telemetry host is never called |
| `ANALYTICS_ENABLED` | `false` | no tracking |
| `SENTRY_DSN`, `SENTRY_FRONT_DSN`, `SENTRY_ENVIRONMENT`, `CLICKHOUSE_URL` | unset | Sentry and analytics off |
| `EXCEPTION_HANDLER_DRIVER`, `SUPPORT_DRIVER` | `console`, `none` | |
| `GROWTH_OS_AI_ENABLED` | `false` (or unset) | AI is not offered and **not mentioned anywhere**: no AI line on plan cards, plan page, feature lists, the plan catalog or the `growthOsPlan` answer (`features` has no `ai` key, `aiMonthlyCap` 0), no "coming soon"; every AI request is refused on every plan ("This feature is not available.", limit `featureUnavailable`). Only exactly `true` (later, when AI ships, Markus' decision) brings back the Scale line (EN "AI features", DE "KI-Funktionen", already translated) and lets AI through on Scale. Scale itself stays buyable |
| `GROWTH_OS_SERVER_ADMIN_EMAILS` | empty | Nobody becomes server admin by signing up (upstream made the first sign-up of an instance server admin: Admin Panel + impersonation for a customer). A listed email gets it only while no server admin exists. **Check the live DB once** (rc3, see §10) |
| AI keys: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`, `XAI_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `AI_PROVIDERS` | unset | AI off (see `GROWTH_OS_AI_ENABLED`; `GROWTH-OS-BILLING.md`) |
| `ENTERPRISE_KEY`, `ENTERPRISE_VALIDITY_TOKEN` | unset | no upstream licence |
| `ALLOW_REQUESTS_TO_TWENTY_ICONS` | `false` | no third-party logo lookups |
| `AUTH_GOOGLE_ENABLED`, `AUTH_MICROSOFT_ENABLED` | `false` until real OAuth client ids exist | no dead buttons |
| `SEND_EMAILS` | `true` (mail live since Markus' GO, Resend SMTP on port 587) | the mail driver sends nothing unless exactly `true`. `preflight.sh` and `deploy.sh --apply` accept `true` only when the SMTP config is complete (`EMAIL_DRIVER=smtp`, `EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_USER`, `EMAIL_FROM_ADDRESS` in `crm.env`, `EMAIL_SMTP_PASSWORD` in `crm.secrets.env`; presence only, values are never printed) and fail naming the missing keys otherwise. `false`/unset = no mail (incomplete SMTP is then only a warning) |
| `EMAIL_DRIVER` / `EMAIL_SMTP_HOST` / `EMAIL_SMTP_PORT` / `EMAIL_SMTP_USER` | `smtp` / `smtp.resend.com` / `587` (STARTTLS, live) or `465` (implicit TLS) / `resend` | Resend over SMTP: verification and reset mails only (billing mails come from the billing service) |
| `EMAIL_SMTP_PASSWORD` | the Resend key, in `crm.secrets.env` | leave `RESEND_API_KEY` **unset** (it would also switch on the BCC inbox's Resend inbound path) |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO` | `noreply@scalepoint-ventures.com`, `ScalePoint Growth OS CRM`, `support@scalepoint-ventures.com` | |
| `IS_EMAIL_VERIFICATION_REQUIRED` | `true` | |
| `EMAIL_VERIFICATION_TOKEN_EXPIRES_IN` | `30m` | verify link lifetime (reset stays 60 min) |
| `SERVER_URL`, `FRONTEND_URL` | `https://go.crm.scalepoint-ventures.com` (**live, option C**; `https://crm.scalepoint-ventures.com` only if A2 is decided later; **never** `app.crm.` = the old stack's login host) | the CRM builds workspace URLs, mail links, return URLs and the TLS ask from this host |
| `IS_MULTIWORKSPACE_ENABLED` | `true` | one workspace per customer on `<slug>.go.crm.scalepoint-ventures.com` (live) |
| `DEFAULT_SUBDOMAIN` | empty | the bare domain is the entry |
| `IS_WORKSPACE_CREATION_LIMITED_TO_SERVER_ADMINS`, `MAX_WORKSPACES`, `SIGN_IN_PREFILLED`, `IS_BILLING_ENABLED` | `false`, `0`, `false`, `false` | self-service signup, no cap, upstream billing off |
| `SOURCE_CODE_URL` | the exact commit link of the running source, e.g. `https://github.com/froehlichm1982-hue/growth-os-crm/tree/<sha>` (OS Lead's decision) | AGPL-3.0 section 13 source offer; required at GO (`./preflight.sh --go` warns/fails). If it is unset in `crm.env`, `deploy.sh` sets it for the run from the image's `org.opencontainers.image.revision` label, else from the git commit of the checkout, and logs the value (it writes nothing to `crm.env`) |
| `HELP_URL` | `https://scalepoint-ventures.com/growthos/crm/faq` | |
| `APP_SECRET`, `ENCRYPTION_KEY`, `CRM_DB_PASSWORD` | generated (`openssl rand -base64 32`), in `crm.secrets.env` | |
| `GROWTH_OS_RESERVED_SUBDOMAINS` | `app,go,in,old,legacy,oldorff,portal,spv,spv-qa` (preflight fails without `app`, `spv`, `spv-qa`, `oldorff`, `portal`) | the old stack's names stay reserved: nothing routes to them after the cutover, but no customer may take them |
| `CRM_HTTP_PORT` | `3110` | loopback port of the server; the reverse proxy forwards to `127.0.0.1:3110` |

The webhook is registered **once** in the billing service at `https://go.crm.scalepoint-ventures.com/webhooks/growth-os-billing` (live; `MODULE_CRM_WEBHOOK_URL`; also `MODULE_CRM_WELCOME_URL=https://go.crm.scalepoint-ventures.com/welcome`; return hosts need no change, the service accepts anything under `scalepoint-ventures.com`); events are routed by workspace id, never by host.

## 3. The stack (`deploy/`)

| File | Purpose |
|---|---|
| `docker-compose.yml` | project `growth-os-crm`: `server`, `worker`, `db` (postgres 16), `redis` 7; own network `growth-os-crm_net`; volumes `crm-db`, `crm-redis`, `crm-local-data`; only port `127.0.0.1:3110->3000`; image built from `packages/twenty-docker/twenty/Dockerfile` (target `twenty`, server + front); the module secret is a compose file-secret |
| `env.production.example`, `secrets.env.example` | the lists above, names and non-secret values only |
| `preflight.sh` | fails (exit 1) if `TELEMETRY_ENABLED` is not exactly `false`, the module secret file or `crm.secrets.env` is not mode 600 or is empty, `SEND_EMAILS` is `true` with an incomplete SMTP config (or not `true` with `--go`), a Sentry/AI/enterprise/`RESEND_API_KEY` value is set, the provider is not `growth-os`, the billing URL is not https, verification or the 30m link is off, the port is taken, or the stack mentions `/opt/spv-crm` |
| `deploy.sh` | **dry run by default**. `--apply` (pre-flight, build or, with `--image <tag>` / `GROWTH_OS_CRM_SKIP_BUILD=1`, **no build**: it checks that the image is loaded and fails with a clear error otherwise; backup if a DB exists, db/redis, server with migrations and cron registration, worker, health wait), `--go-live` (SEND_EMAILS=true, GO pre-flight, recreate server+worker, smoke), `--rollback` |
| `smoke.sh` | automatic checks: health, front, no upstream branding, unsigned/bad-signature webhook 401, config flags, wildcard TLS, http→https, billing health |
| `tls-ask-union.py`, `test-tls-ask-union.py` | the union ask for Caddy on-demand TLS (port 3120, standard library only) and its local test (`python3 deploy/test-tls-ask-union.py`, 3 cases) |
| `backup.sh` | `pg_dump` with 14-day rotation (cron line inside) |

Needs on the server: Docker with the compose v2 plugin (it is not installed on the box I worked on, so the compose file was only read, not started), a reverse proxy, and **disk, not RAM**: the image is built elsewhere and loaded (section "Image: build off the server, load on the server"), so the server needs about 1.2 GB for the loaded image plus 2 GB margin; the 8 GB figure is the CX33's RAM, not disk.

Reverse proxy: **live is option C** (`go.crm.` + `*.go.crm.`, own Caddy site file, extra `go.crm.` rule in the existing ask, no union ask; see the live state above). The text that follows describes **A2, the documented later option** (`CUTOVER-PLAN.md`): Markus decided the old CRM UI may be overwritten, only the customer portal must stay untouched. Caddy sends `crm.scalepoint-ventures.com` and `*.crm.scalepoint-ventures.com` to `127.0.0.1:3110`; the old UI hosts (`crm.`, `app.crm.`, `spv.crm.`, `spv-qa.crm.`, `oldorff.crm.`) are retired; the two portal Caddy blocks stay byte-identical. **The old stack under `/opt/spv-crm` is not stopped, changed or restarted** (server, worker, db keep running: the portal depends on them, `TWENTY_URL=http://server:3000`; `docker compose down` there takes the portal down). Wildcard TLS is Caddy `on_demand` with the global `ask` pointed at the **union ask** `http://127.0.0.1:3120/ask` (`deploy/tls-ask-union.py`, plan appendix A; required because the portal block uses `on_demand`): the exact portal hosts go to the old ask, everything else to `http://127.0.0.1:3110/internal/tls-ask` (200 only for the host in `FRONTEND_URL` and `<subdomain>.<that host>` of an existing workspace; refuses `X-Forwarded-*`). Block `/internal/*` on the public site. Forward `Host`, `X-Forwarded-*`, websockets on, http→https. Fallback if the portal turns out to depend on the public `crm.` host: option C, `go.crm.` + `*.go.crm.` (plan section 6).

## 4. Tested on the release candidate

- Deploy scripts, hermetic (no network, no docker): `bash deploy/test-preflight-mail.sh` (mail gate: `SEND_EMAILS=true` only with complete SMTP, missing keys named, values never printed, `deploy.sh` gets past the pre-flight with live mail), `bash deploy/test-smoke-args.sh`, `bash deploy/test-source-code-url.sh`, `python3 deploy/test-billing-test-run.py`, `python3 deploy/test-tls-ask-union.py`.

| Check | Result |
|---|---|
| Typecheck server + front (tsgo) | pass |
| `vite build` front, `check-white-label`, `strip-enterprise --check`, `check-permission-hot-path` | pass |
| Server build (nest/swc) | pass |
| Unit tests (growth-os suite, subdomain validation, user-session) | **202/202** in 20 suites (growth-os 147 in 13 files, subdomain validation 42, user-session 13); plus `deploy/test-tls-ask-union.py` 3/3 |
| Stub E2E (billing against the local fake service; 61 steps: signup → account → trial → checkout modes → seats → portal → ordering → dunning without CRM mail → cancel → read-only → reactivation → expired trial → late purchase → no CRM welcome mail → **lost push caught by reconcile (once per 10 min) → workspace rename and verified owner-email change update the billing account**) | **61/61** |
| Mock suite (entitlements, BCC, export; `BILLING_PROVIDER=mock`) | **47/47** |
| Webhook answer codes (unit; see §7a) | 200/503/400/404/401 per case, incl. secret file missing and database down → 503 |
| tls-ask endpoint | unit (4 cases) and live against the local build: apex 200, existing workspace 200, unknown 404, foreign host 404, `X-Forwarded-For` 404 |
| Real billing service (T1-T29 in `TEST-CASES-billing.md`) | **not run** (after the Stripe step) |
| Human test script | `human-tests/crm.md` (CRM-01 to CRM-72), for Markus after GO |

## 5. GO day: order, owners, commands

Before GO nothing sends mail (`SEND_EMAILS=false`), so signup cannot be verified: the checks before GO cover health, auth of the webhook and the link to the billing service; the journey tests start right after the flip.

| # | Step | Who | Command / detail |
|---|---|---|---|
| -1 | **Resources:** the server is a CX23 with 1.24 GB free; the image is **not built on the server** (it is built elsewhere and loaded, see "Image: build off the server"); the running stack needs 4 to 6 GB of RAM (CX33 = 8 GB RAM). Disk is the tight resource (11 GB free on 7 Dec, shared with the portal DB): `preflight.sh` fails below image + 2 GB free and warns below 4 GB after the load. **The release waits for the CX33 resize**; watch `free -m` and `df -h`, never `docker system prune` while the portal runs | OS Lead | `free -m` |
| 0 | **Merge** PR #1, then PR #2, then the billing PR (or the RC as one PR); see §7 | Markus approves, OS Lead merges (nobody has pushed anything yet) | |
| 1 | **Portal checks, read only** (`CUTOVER-PLAN.md` §3): exact portal hosts and whether their Caddy blocks use `on_demand`; whether the portal or the old server's file URLs use the public `crm.` host (open an oldorff record with an avatar/attachment in the portal) | OS Lead | confirms the exact portal FQDNs for the union ask's `PORTAL_HOSTS` (union ask is required: the portal block uses `on_demand`); decides fallback C |
| 2 | **Backups and baselines:** `Caddyfile.before`, Caddy storage, `pg_dumpall` of `twenty-db-1` (read only), `/opt/spv-crm/.env` copy; `./portal-baseline.sh record …` for both portal hosts; a portal login with the oldorff record counts noted | OS Lead | |
| 3 | Resend: domain `scalepoint-ventures.com` **verified** (region eu-west-1; checked read-only on 7 Dec 2026, nothing changed). Still open: the sending API key is created and handed over (not checked) | Markus | key goes to OS Lead over the vault, not chat |
| 4 | Public source repository exists; URL for `SOURCE_CODE_URL` | Markus | AGPL section 13 |
| 5 | Billing service ready: `crm` product with lookup keys `crm_{starter,growth,scale}_{m,y}`, `MODULE_CRM_WEBHOOK_URL=https://go.crm.scalepoint-ventures.com/webhooks/growth-os-billing`, `MODULE_CRM_WELCOME_URL=https://go.crm.scalepoint-ventures.com/welcome` (live: set that way; only A2 later would move them to `crm.`), return hosts need no change, the `trial_started`, payment-failed, reminder, cancellation, invoice and receipt mails on, Stripe step done | OS Lead (Stripe step: Markus) | `curl https://billing.scalepoint-ventures.com/healthz` |
| 6 | Create `/opt/growth-os-crm/` (own directory), clone the release at the RC head, `cd deploy` | OS Lead | not under `/opt/spv-crm` |
| 7 | Secret file: the CRM module secret into `/opt/growth-os-crm/secrets/module_crm_webhook_secret` | OS Lead | `chmod 600`, `chown 1000:1000` |
| 8 | `cp env.production.example crm.env`, `cp secrets.env.example crm.secrets.env` (`chmod 600`), fill in; set `MODULE_CRM_WEBHOOK_SECRET_HOST_FILE` | OS Lead | |
| 9 | `./preflight.sh` | OS Lead | must print `0 FAIL` (includes: project name not `twenty`, port not 3000/3100, own network, old names reserved) |
| 9b | Load the prebuilt image: `scp growth-os-crm-rc1-3e249f7.tar.gz{,.sha256} server:/opt/growth-os-crm/`, `sha256sum -c growth-os-crm-rc1-3e249f7.tar.gz.sha256`, `gunzip -c growth-os-crm-rc1-3e249f7.tar.gz \| docker load` (streamed, no temp tar), `docker image inspect growth-os-crm:rc1-3e249f7 -f '{{.Size}}'`. Afterwards the tar.gz may be removed (**optional; deleting needs Markus' OK**) | OS Lead | image is listed, `preflight.sh` shows the disk lines as PASS |
| 10 | `./deploy.sh --image growth-os-crm:rc1-3e249f7` (dry run), read it, then `./deploy.sh --apply --image growth-os-crm:rc1-3e249f7` (no build on the server). New stack runs internally on `127.0.0.1:3110`, **no public route yet**. Check `docker ps`: the old stack's containers have unchanged uptime | OS Lead | migrations and cron registration happen on first start (no image build) |
| 11 | Local checks: `curl 127.0.0.1:3110/healthz`; `…/internal/tls-ask?domain=go.crm.scalepoint-ventures.com` 200 (live C; `crm.` under A2), `…domain=spv.go.crm.scalepoint-ventures.com` 404 | OS Lead | |
| 12 | Prepare (not applied): the union ask (`deploy/tls-ask-union.py` on `127.0.0.1:3120`, tested: portal host 200, `crm.` 200, existing workspace 200, `nothing-1.crm.` 403; **required**, the portal block uses `on_demand`), Caddyfile edit validated (`caddy validate`), healthcheck URLs, cron entry for `backup.sh` | OS Lead | `CUTOVER-PLAN.md` §4, §5 |
| 13 | **GO for the Caddy switch** | **Markus** | stopping anything in `/opt/spv-crm` is NOT part of this and would need its own GO |
| 14 | Caddy: apply the diff (`ask` to the new endpoint, `crm.`/`*.crm.` to 3110, old UI blocks removed, portal blocks untouched), `caddy validate`, `caddy reload`. **Then at once** `./portal-baseline.sh compare …` (0 FAIL), portal login, oldorff data, `docker ps` uptimes | OS Lead | rollback = restore `Caddyfile.before`, reload |
| 15 | `./smoke.sh "" "" <test-workspace-slug>` after a first test signup (defaults: `SERVER_URL` from `crm.env`, else the live `https://go.crm.scalepoint-ventures.com`; billing from `crm.env`) | OS Lead | must print `0 FAIL` |
| 16 | `./deploy.sh --go-live` (SEND_EMAILS=true, GO pre-flight, recreate, smoke) | OS Lead (after Markus' GO) | the pre-GO env is kept as `crm.env.pre-go.<time>` |
| 17 | Healthcheck switched to the new URLs; `./backup.sh` once, then the cron line (old backup scripts unchanged) | OS Lead | |
| 18 | Journey test `human-tests/crm.md` with the test-clock helper (incl. CRM-71/72: portal unaffected, old hosts retired) | Markus + OS Lead | |

## 6. Rollback

1. Stop the mail first if needed: `cp crm.env.pre-go.<time> crm.env` (it has `SEND_EMAILS=false`), then recreate with `docker compose -p growth-os-crm --env-file crm.env --env-file crm.secrets.env up -d --force-recreate server worker`.
2. `./deploy.sh --rollback` stops `server` and `worker` of this project only. Volumes are kept, nothing is deleted.
3. Caddy: restore the saved `Caddyfile.before`, `caddy validate`, `caddy reload` (`CUTOVER-PLAN.md` §8). That brings the old UI hosts back. The old stack under `/opt/spv-crm` was never touched, so the portal never noticed. If customers have already signed up in the new CRM, a rollback takes their access away: announce it, or use fallback C instead.
4. The billing service keeps its webhook registration; while the CRM is down it cannot deliver pushes (OS Lead: confirm the service retries and replays on recovery). Workspace state in the CRM catches up with the next push per workspace.
5. A bad migration: restore the dump taken by `./deploy.sh --apply` or `./backup.sh`: stop server+worker, `docker compose -p growth-os-crm ... exec -T db pg_restore -U crm -d crm --clean --if-exists < backups/crm-<time>.dump`, start the previous image tag (`GROWTH_OS_CRM_IMAGE=growth-os-crm:<previous>`).

## 7. Pushes and PRs needed (a separate step; only `release-candidate-1` is pushed so far)

Nothing leaves the box without Markus' OK. When he agrees:

1. `git push origin ds-v2` and open/refresh PR #1 (`ds-v2` → `main`). Check which remote is `origin`: this clone only has `upstream` (twenty).
2. `git push origin ds-v2-pr1` (PR #2, head `bd727e77a7d`).
3. `git push origin billing-v1 release-candidate-1`, then a draft PR `release-candidate-1` → `main` with the note in `/workspace/push-handoff/PR-rc1-billing-note.md`.
4. Offline alternatives in `/workspace/push-handoff/`: `gos-crm-rc1.bundle` (increment: `billing-v1` and `release-candidate-1` on top of `ds-v2-pr1`, needs that history already present) and `gos-crm-rc1-full.bundle` (everything above `main`). On the server: `git clone gos-crm-rc1-full.bundle crm && cd crm && git checkout release-candidate-1`.

## 7a. Webhook answer codes (the billing outbox: 9 attempts, 30 s to 24 h, then dead; 400/404 are dead at once)

| Code | When |
|---|---|
| 200 | applied, duplicate, stale, or an event type this module does not use (`ignored`) |
| **503** + `Retry-After` | anything transient: secret file not readable yet (CRM not ready), database down or query failing, workspace/account not stored yet |
| 401 | bad, missing or expired signature (retried by the service; recovers by itself after a secret rotation) |
| 400 | not JSON or permanently invalid payload (dead at once) |
| 404 | the workspace id is valid but the workspace does not exist (dead at once) |

Behaviour changes against the first version: a missing or unreadable secret file now answers 503 (was 401), a storage error answers 503 (was a generic 500), an unused event type is acknowledged with 200. Confirmed by OS Lead (30 Nov): the service re-signs every retry with a fresh `t=`, so 401 for a bad signature stays (retried; 400 would be dead at once and lose pushes on a clock or secret mix-up). 503 for a missing secret file is accepted.

Reconcile and contact sync (built): the plan page re-reads `GET /v1/entitlements` when the stored state is older than 10 minutes (at most once per workspace per 10 minutes); an owner email or name or workspace name change calls `POST /v1/accounts` again (idempotent). Details: `GROWTH-OS-BILLING.md`.

## 8. Journey walk: gaps (code and local stub)

Journey: signup → email verification → workspace → trial → welcome mail (billing) → access → checkout → dunning → read-only → reactivation → cancellation + export.

| Step | Status |
|---|---|
| Verification and reset mails by the CRM via Resend SMTP, behind `SEND_EMAILS` | works; the Resend domain `scalepoint-ventures.com` is verified (eu-west-1, read-only check 7 Dec 2026); a real send with the real key is still untested (only after GO) |
| No CRM welcome / trial / billing mail | confirmed in code (no sender exists, unit test) and on the stub E2E (no such mail reaches the user) |
| Billing account created at workspace creation | automatic; if the service is down at that moment, the account is created when the plan page is next read (new, throttled) |
| Trial, welcome mail | trial from the service's push; `trial_started` is sent by billing at account creation |
| Checkout → plan, dunning, read-only | works on the stub, driven only by pushes (`readOnly`, `graceUntil`) |
| Reactivation from read-only or an expired trial | works on the stub: checkout while read-only, the push lifts read-only |
| Cancellation (2 steps) and CSV export in read-only | works (export covered by the mock suite) |
| Onboarding | no operator action anywhere: no approval step, no manual plan step; sample data is optional |
| Telemetry | **was on by default** (`TELEMETRY_ENABLED = true` calls the upstream host); default changed to false, pre-flight requires an explicit `false` |
| Workspace cleaner (suspended workspaces, with its own mails) | cannot trigger: workspaces only become suspended through the upstream billing webhook, which is off |
| Subdomains / DNS / TLS | return-URL allowlist follows `FRONTEND_URL` (unit-tested for `crm.` and `go.crm.`); only tested on `localhost` (plus the tls-ask endpoint live on the local build): needs Caddy `on_demand` + the new ask per `CUTOVER-PLAN.md` A2, then `smoke.sh` |
| Unused leftovers | the `billing-*.email.tsx` templates in `twenty-emails` are not referenced by the server any more (only by a rendering test); harmless, can be deleted later |

## 9. Heads (fill after the last commit)

RC head: see `git rev-parse release-candidate-1` (on GitHub up to `229ff0f24c4`; the final verification run of 7 Dec 2026 added local commits for AI "coming soon", the union-ask script, deploy/doc consistency fixes and `docs/growth-os/BILLING-TEST-RUN.md`; they are not pushed) · the cloud agent pushed `57f00261c87` (draft PR); everything after it is new local commits (port 3110, webhook answer codes, reconcile, contact sync, tls-ask, reserved subdomains, cutover plan A2 + portal baseline) · billing-v1: `936eb98a9da` · ds-v2-pr1: `bd727e77a7d` · ds-v2: `0dc72e1720b`.

## 10. Still missing

**Needs Markus**
- GO for the Caddy switch (step 13) and for `--go-live` (step 16), and the Stripe step (billing service live mode).
- Resend: the domain is verified (7 Dec 2026); create the sending API key and hand it to OS Lead over the vault.
- DNS for the live option C (`go.crm`, `*.go.crm`) is set. A2 would need no new DNS (`crm` and `*.crm` already point at the server).
- Confirmation of the decision on `CUTOVER-PLAN.md` (A2: the old UI hosts are retired, the portal stays untouched).
- The public source repository URL (`SOURCE_CODE_URL`, AGPL).
- OK to push (§7), to merge PR #1, #2 and the billing PR, and to run the human test.

**Needs OS Lead**
- **rc3: server-admin check on the live DB (read-only first).** Upstream Twenty made the first user who signed up on an instance a server admin (`canImpersonate`, `canAccessFullAdminPanel`); rc1/rc2 had that too, so the first customer on `go.crm.` may have the Admin Panel. Check: `SELECT email, "canImpersonate", "canAccessFullAdminPanel" FROM core."user" WHERE "canImpersonate" OR "canAccessFullAdminPanel";`. If a customer is listed (and Markus agrees): `UPDATE core."user" SET "canImpersonate" = false, "canAccessFullAdminPanel" = false WHERE email = '<customer email>';`. rc3 never grants it on sign-up again (`GROWTH_OS_SERVER_ADMIN_EMAILS`, default empty).
- The CX33 resize (the release waits for it), docker compose v2, `/opt/growth-os-crm/`, the portal checks and baselines, the Caddy change (and the union ask, which is required: the portal block uses `on_demand`), the healthcheck URLs and the extra backup cron entry per `CUTOVER-PLAN.md`; port 3110 is free.
- The module secret as a 600 file (owner uid 1000), `crm.secrets.env`.
- Billing service: webhook registered once, return hosts, lookup keys, mail templates (`trial_started`, payment failed, reminders, cancellation, invoice, receipt), retry/replay of undelivered pushes, test-clock helper for `human-tests/crm.md`.
- Real runs of `TEST-CASES-billing.md` T1-T29 against the real test-mode service.
- Backup cron and monitoring/alerting (health, disk, mail bounces).

**Needs me (Grok Bot), once the above is decided**
- Run the compose stack once on a machine with docker compose (the box here has none).
- Delete the unused `billing-*` mail templates if wanted.

## Image: build off the server, load on the server

The server has little free disk (7.0 GB on 6 Dec, 11 GB on 7 Dec, shared with the live portal DB), so the production image is built on another machine and handed over as a file.

- Build (clean `git archive` of the commit, same `packages/twenty-docker/twenty/Dockerfile`, `--target twenty`, `--build-arg APP_VERSION=2.40.2`, linux/amd64 = the Hetzner x86 server): `growth-os-crm:rc1-3e249f7`, image id `sha256:add3b2e3ea9b...`. Built from a clean checkout, so no `.env`, no host `node_modules`, no host-built front end; the front end is built inside the Dockerfile. No secrets in layers or env (checked: image env is only PATH, NODE_*, YARN_VERSION, APP_VERSION).
- Checked on the image: `enterprise-strip --check` OK on the source, no `@license Enterprise` marker left in the server/shared dist, `check-white-label` OK against the front end taken out of the image.
- **Two real defects found by the smoke test and fixed in the repo** (both would have crashed the first start on the server): `stripe` was only a devDependency of twenty-server, so the production install left it out and the server died with `Cannot find module 'stripe'`; and the compose default `APP_VERSION=rc1` is not a valid version (`APP_VERSION must be a valid semantic version`), it is now `2.40.2` (override with `GROWTH_OS_CRM_VERSION`, must stay valid semver).
- Smoke test (local, throwaway Postgres 16 + Redis 7 on a private network, `SEND_EMAILS=false`, `EMAIL_DRIVER=logger`, `BILLING_PROVIDER=mock`): migrations ran, cron registration ok, `/healthz` ok after about 90 s, front end loads (`Growth OS CRM`), `/client-config` reports appVersion 2.40.2, the worker starts and processes jobs. Not tested: `BILLING_PROVIDER=growth-os` against the real billing service, real mail, multi-workspace hosts (needs DNS/TLS). Note: the worker's marketplace catalog cron (`MarketplaceCatalogSync`) fetches the package index from the npm registry (outbound); it is not telemetry, but if the server should have no outbound calls it has to be blocked or disabled.
- Sizes: file `growth-os-crm-rc1-3e249f7.tar.gz` = 254,451,089 bytes (243 MiB); `docker save` tar = 1,266,799,104 bytes (1.18 GiB); image as stored by docker (`docker image inspect .Size`) = 1,171,220,157 bytes (1.09 GiB, 1.17 GB). sha256 in the `.sha256` file next to it.
- **Disk need on the server:** the load needs about the image size, **1.2 GB**, when streamed: `gunzip -c growth-os-crm-rc1-3e249f7.tar.gz | docker load`. Counting the 0.25 GB file copy: about 1.4 GB at peak (1.5 GB when `redis:7` has to be pulled as well). Without streaming (`gunzip` to a tar, then `docker load -i`) add 1.3 GB (peak about 2.7 GB). `preflight.sh` requires image + 2 GB free (about 3.2 GB) before the load and warns if less than 4 GB would remain afterwards; with 11 GB free the result after the load is about 9.5 GB.
- Steps: see GO-DAY-CHECKLIST.md section 5 (scp, `sha256sum -c`, streamed load, `deploy.sh --apply --image growth-os-crm:rc1-3e249f7`). Removing the tar.gz afterwards is optional and is a delete of a file OS Lead created, so it needs Markus' OK.

## Outbound calls
`MARKETPLACE_CATALOG_SYNC_CRON_ENABLED=false` is required (preflight fails otherwise): the upstream worker cron `MarketplaceCatalogSync` would call the public npm registry hourly. It is an env flag read when crons are registered (`cron-register-all`), so no image rebuild is needed. Set it before the first `deploy.sh --apply`; if the stack was already started with it on, set it to false and re-run the cron registration (or restart the worker) so the job is not scheduled. `TELEMETRY_ENABLED=false` stays required too.
