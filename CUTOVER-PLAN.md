# CUTOVER-PLAN: how the new Growth OS CRM replaces the old CRM UI on the server, with the customer portal untouched

Revised 30 Nov 2026 (Europe/Berlin) after Markus' decision and OS Lead's read-only server facts. **Document only.** Nothing here was run, nothing was changed on any server. I have no server access: every command is for OS Lead, every "current" fact is as reported, marked **(verify)** where OS Lead must look first.

## LIVE STATE (7 Dec 2026, 20:14–20:45 Asia/Saigon = 14:14–14:45 Europe/Berlin): option C is live

Markus gave the GO; OS Lead switched to **option C** (section 6), not A2. As reported by OS Lead (I have no server access):
- `crm.env`: `SERVER_URL` and `FRONTEND_URL` = `https://go.crm.scalepoint-ventures.com`. The new stack runs `growth-os-crm:rc1-3e249f7` on `127.0.0.1:3110`.
- Caddy: its own site file `/etc/caddy/sites/growth-os-crm.caddy` for `go.crm.scalepoint-ventures.com, *.go.crm.scalepoint-ventures.com` → `127.0.0.1:3110`. The old `crm.`/`*.crm.` blocks and both portal blocks are unchanged (14 of 14 hosts checked).
- TLS ask: the existing ask on `127.0.0.1:5555` got one new rule, only for the `go.crm.` suffix. **`deploy/tls-ask-union.py` is deliberately NOT running under C** (it would have refused the old `*.crm.` certificates); it stays an **A2-only** tool (appendix A).
- DNS: A/AAAA for `go.crm` and `*.go.crm` are set (Hetzner zone 1287953; zone backups in OS Lead's cutover folder).
- Billing: `MODULE_CRM_WEBHOOK_URL` and `MODULE_CRM_WELCOME_URL` point to `go.crm.`.
- The old stack under `/opt/spv-crm` (portal) was not touched. Rollback: `ROLLBACK-goc-20261207.txt` in OS Lead's cutover folder (Caddy revert, `deploy.sh --rollback`, billing `.env` backup, optional DNS removal).
- T1–T29 ran against the TEST-mode billing service on `go.crm.` (results kept by OS Lead); the fixes from that run are in rc2.

**A2 (`crm.` + `*.crm.`) is postponed** and is a separate decision (Markus). Everything below that describes A2 is kept as the documented later option; all repo defaults (env example, `smoke.sh`, `billing-test-run.sh`, return-URL fallback, brand URL) now point to `go.crm.`.

## 0. Decision and recommendation (30 Nov; superseded by the live state above)

**Markus (30 Nov):** the old CRM may be overwritten (nobody uses its UI). **Only the customer portal must keep working and stay untouched.**

**RECOMMENDED: A2, "new CRM takes `crm.` + `*.crm.`, old stack keeps running headless for the portal".**

1. Caddy sends `crm.scalepoint-ventures.com` and `*.crm.scalepoint-ventures.com` to the new stack on `127.0.0.1:3110`. The old UI hosts (`crm.`, `app.crm.`, `spv.crm.`, `spv-qa.crm.`, `oldorff.crm.`) are retired from Caddy. The two portal Caddy blocks stay **byte-identical**.
2. **The old stack is not stopped, changed or restarted.** No compose edit. Its server, worker and db keep running; the portal keeps `TWENTY_URL=http://server:3000` on `twenty_default`. The old server stays reachable on `127.0.0.1:3000` internally.
3. The global Caddy `ask` points at the **union ask** (appendix A, `deploy/tls-ask-union.py`, `127.0.0.1:3120`): the exact portal hosts go to the old ask, everything else to the new `GET /internal/tls-ask`, which approves a certificate only for the apex and for a **workspace that exists**. The union ask is **required**: OS Lead confirmed (30 Nov) that a portal block uses `tls { on_demand }`.
4. Rollback is a Caddy revert (seconds), which restores the old UI hosts.

**Fallback: C** (new CRM on `go.crm.` + `*.go.crm.`, section 6), if the portal check in section 3 finds that the portal depends on the `crm.` host. **Dropped: B** (migrating old workspaces; no longer needed, the old data stays where it is). **Superseded: the old option A** (pin the old hosts, SaaS takes the wildcard): it assumed the old UI hosts must keep working. Under the new decision they are retired instead, which is simpler (section 7).

Note: "nobody uses the old UI" is Markus' statement, not something I could check. A2 stays reversible (Caddy revert) for exactly that reason.

## 1. Facts

| Fact | Source |
|---|---|
| Old stack: `/opt/spv-crm`, compose project `twenty`, network `twenty_default`, containers include `twenty-db-1`, a server on `127.0.0.1:3000`, a worker | OS Lead |
| Old stack settings: `SERVER_URL=https://crm.scalepoint-ventures.com`, `IS_MULTIWORKSPACE_ENABLED=true`, `DEFAULT_SUBDOMAIN=app`, OAuth variables commented out | OS Lead |
| Old workspaces: `spv`, `spv-qa`, `portal`, `oldorff`; the portal reads **oldorff** (MD Abroad, CompassPoint Assist) | OS Lead |
| Portal: container `twenty-portal-1` on `127.0.0.1:3100`; **in the same compose project**, `depends_on` db + server; `TWENTY_URL=http://server:3000` with the API key "Growth OS Portal" of workspace oldorff; own login; no `crm.` host in its config; `PORTAL_IMAGE` in `/opt/spv-crm/.env`; `PORTAL_MAIL_FROM=crm@…` | OS Lead |
| Databases: the CRM DB `default` and the portal DB `portal` live in the **same Postgres container** `twenty-db-1`. Redis and volumes are not shared | OS Lead |
| Portal Caddy: its own blocks for `portal.` and `oldorff.portal.` (exact FQDNs: **verify**) | OS Lead |
| **Stopping `/opt/spv-crm` or running `docker compose down` there takes the portal fully down.** Stopping anything in that stack needs Markus' explicit GO | OS Lead |
| Other users of `crm.`: billing env `MODULE_CRM_WEBHOOK_URL`, `MODULE_CRM_WELCOME_URL`, `MODULE_CRM_RETURN_HOSTS`, `catalog.py:61` (`crm./welcome`); `growth-os-connect` `emails/gos/src/modules.mjs:7`; `ops/healthcheck.py` (`spv.crm`/`oldorff.crm` `healthz` + 5 containers); backup scripts against `twenty-db-1`; site and mail templates (`/settings/billing`, `/verify-email`, `/reset-password`, `/welcome`, `/magic`, logos). No n8n, no Twenty webhooks | OS Lead |
| Server size: CX23 with 1.24 GB free. The image is built off the server and loaded (about 1.2 GB disk); the running stack needs 4 to 6 GB RAM (CX33 = 8 GB RAM, not disk); disk free 11 GB on 7 Dec | sizing doc |
| New stack (this release): compose project `growth-os-crm`, network `growth-os-crm_net`, volumes `crm-db` `crm-redis` `crm-local-data` (project-prefixed), own `db`/`redis` containers, loopback port **3110**, no `container_name`, no external network | `deploy/` |

## 2. What A2 changes and what it does not

| | Before | After A2 |
|---|---|---|
| `crm.`, `*.crm.` (Caddy) | old server `127.0.0.1:3000` | **new stack `127.0.0.1:3110`** |
| `app.crm.`, `spv.crm.`, `spv-qa.crm.`, `oldorff.crm.` | old UI (via `*.crm.`, maybe explicit blocks) | **retired**: they fall into `*.crm.` and reach the new stack, which answers "workspace not found" (no new certificate is issued for them, section 4) |
| Portal blocks (`portal.`, `oldorff.portal.`) | to `127.0.0.1:3100` | **identical, byte for byte** |
| Old server, worker, db, portal containers, compose project `twenty`, `/opt/spv-crm` | running | **running, untouched** (not even restarted) |
| Global `on_demand_tls { ask … }` | existing endpoint (`127.0.0.1:5555/check`) | **the union ask** `http://127.0.0.1:3120/ask` (appendix A; it calls the new `http://127.0.0.1:3110/internal/tls-ask` for everything except the exact portal hosts) |
| Billing service | `MODULE_CRM_*` point at `crm.` | already the right host; they start to work (pushes reach the new stack) |

The portal never talks to `crm.`: it reaches the old server through the compose network. That is why retiring the public old UI hosts does not touch it. **Two things could still tie the portal to the public `crm.` host and are the first checks (section 3):** file/image URLs that the old server builds from its `SERVER_URL`, and the on-demand certificates of the portal hosts.

## 3. Pre-cutover checklist (OS Lead, all read only unless stated; nothing starts before the CX33 resize)

1. **CX33 resize done**, `free -m` shows at least 6 GB available **with the old stack and the portal running**. **The image is built elsewhere and loaded** (`gunzip -c <file>.tar.gz | docker load`, then `deploy.sh --apply --image <tag>`; see DEPLOY-READINESS.md "Image"), so there is no build on that host: an out-of-memory kill during the build must not hit the portal. Never run `docker system prune` / `docker image prune` on that host while the portal runs.
2. **Caddy facts:** `caddy adapt --config /etc/caddy/Caddyfile --pretty > /root/cutover/caddy-before.json` and the exact FQDNs and `tls` lines of the two portal blocks:
   - Is `on_demand` set in any portal block? (see section 4, decision rule)
   - Is a portal host matched by the `*.crm.` block (i.e. is it a one-label host under `crm.`)? If a portal host were served by the wildcard block, A2 would send it to the new stack: it must be an explicit block (the plan assumes it is).
3. **Does the portal use the public `crm.` host?** `docker inspect twenty-portal-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | sed 's/=.*/=<set>/'` (names only) and, **in the portal's own config and code**, `grep -rn "crm.scalepoint" <portal source or image config>`. Then, in the portal UI as a test user: open a company/person of **oldorff** that has an **avatar, logo, attachment or file** and make sure it displays. If the old server builds those URLs from `SERVER_URL=https://crm.scalepoint-ventures.com` and the portal hands them to the browser, they will point at the new stack after the cutover. If anything like that shows up: **stop, use fallback C** (the old stack must not be changed to fix it).
4. **Baseline of the portal** (section 3a below) and a short manual script: log in to the portal, open the oldorff data (MD Abroad, CompassPoint Assist), note a few record counts.
5. **Backups:** `cp -a /etc/caddy/Caddyfile /root/cutover/Caddyfile.before`; Caddy storage (`/var/lib/caddy`) as tar; `/opt/spv-crm/.env` and compose files copied (read, not edited); `pg_dumpall` of `twenty-db-1` (read only: both `default` and `portal`); the existing backup scripts keep running unchanged.
6. **New stack up internally on `127.0.0.1:3110`**, no public route yet: `deploy/preflight.sh` (0 FAIL, including the new checks that it cannot clash with the old stack), `./deploy.sh --apply`, then locally: `curl -s 127.0.0.1:3110/healthz`, `curl -s -o /dev/null -w '%{http_code}\n' '127.0.0.1:3110/internal/tls-ask?domain=crm.scalepoint-ventures.com'` (200), `…domain=spv.crm.scalepoint-ventures.com` (404), `…domain=nothing.crm.scalepoint-ventures.com` (404). `docker ps` shows the old stack's containers with unchanged uptime.
7. **Prepared, not applied:** the Caddyfile edit (section 5) validated with `caddy validate`; the healthcheck change (section 4); the backup addition for the new DB; the billing env values (section 4).
8. **Markus' explicit GO** for the Caddy switch. (A2 stops nothing; the GO is for the customer-facing change of `crm.`. Stopping anything in `/opt/spv-crm` is **not** part of A2 and would need its own GO.)

### 3a. Portal baseline (before and after)

```bash
cd /opt/growth-os-crm/deploy      # script from this release; read-only, GET requests only
./portal-baseline.sh record  /root/cutover/portal-baseline.txt <portal-host> <oldorff-portal-host>
# after the Caddy reload:
./portal-baseline.sh compare /root/cutover/portal-baseline.txt <portal-host> <oldorff-portal-host>
```

It stores status, redirect, **certificate fingerprint and end date** and a body hash per host. Status, redirect or certificate different = FAIL (stop and revert). A body-hash difference alone is a WARN (a login page may carry a nonce).

## 4. A2 details

### TLS: the ask endpoint and on-demand certificates

Facts about Caddy that decide this:
- `ask` is consulted only when Caddy is about to obtain a **new** on-demand certificate for a name. Certificates already in Caddy's storage are served without asking.
- Hosts in an **explicit site block without `on_demand`** get managed certificates (obtained at load and renewed in the background) and never use `ask`.
- There is one global `ask`.

What that means here:
- **New `crm.` hosts:** the new `tls-ask` approves the apex and `<workspace>.crm.` only for a workspace that exists in the **new** database. A scanner asking for `anything.crm.` gets no certificate (today's behaviour hands them one). Verified in code and live on the local build; OS Lead verifies on the server (section 8).
- **Retired old UI hosts** (`app.`, `spv.`, `spv-qa.`, `oldorff.` under `crm.`): they do not need a certificate any more. Existing certificates in storage may still be served until they expire; a visit lands on the new stack's "workspace not found". New certificates for them are refused (no such workspace in the new DB), which is intended.
- **Portal hosts: OS Lead confirmed (30 Nov) that the portal block uses `tls { on_demand }`, so the union ask below applies. OS Lead re-checks the exact FQDNs before GO; the cases are kept for the record.**
  - **No `on_demand` (an ordinary named block):** the portal certificates are managed by Caddy and do not depend on `ask` at all. Changing the global `ask` is harmless for them. Confirm the certificate end dates before and after (the baseline does).
  - **With `on_demand`:** their certificates (new issue, and a renewal if Caddy re-asks) now go through the new `ask`, which would refuse them (not workspaces). **Then do not repoint `ask` plainly: use the union ask (appendix A)**, which asks the existing endpoint first and the new one second, so the portal hosts keep their current approval. The portal blocks themselves are still not edited.
  - **If the portal hosts are a wildcard pattern** (for example `*.portal.`) with `on_demand`: same rule, union ask, and the existing ask endpoint must keep running (it does: the old server keeps running).
- The union ask is a small new moving part and is **required here** (the portal block uses `on_demand`). Only if the re-check finds no `on_demand` in any portal block, `ask` may point straight at `http://127.0.0.1:3110/internal/tls-ask`. It must be running (and tested, appendix A) **before** the Caddy reload; port 3120 must be free (OS Lead confirms).

### Reserved subdomains

`GROWTH_OS_RESERVED_SUBDOMAINS=app,go,in,old,legacy,oldorff,portal,spv,spv-qa` is the default in `deploy/env.production.example` and `deploy/preflight.sh` **fails** if `app`, `spv`, `spv-qa`, `oldorff` or `portal` is missing. Nothing routes to those names any more, but no customer may take them (they would otherwise appear to belong to the old data, and `portal` could clash with the portal's naming). `app`, `www`, `api`, `admin`, `mail` are also in Twenty's built-in list; `go` keeps the fallback host free; `in` is the inbound-mail host of the BCC inbox.

### Old stack: headless, unchanged

- No compose edit, no restart, no image change. `docker ps` before and after: same containers, same uptime.
- `PORTAL_MAIL_FROM=crm@…` is the portal's own sender setting; it is independent of the CRM host. (The new CRM sends from `noreply@`; the Resend domain is shared, no conflict.)
- The old server's own `SERVER_URL` still says `https://crm.scalepoint-ventures.com`; that only matters for URLs it generates (section 3, check 3).
- The old cron jobs, worker and db keep running as today. Port 3000 stays the old server's; the new stack must never bind 3000 (preflight fails if `CRM_HTTP_PORT` is 3000 or 3100).

### Never clash with the old stack (checked by `deploy/preflight.sh`)

| | Old stack | New stack |
|---|---|---|
| compose project | `twenty` | `growth-os-crm` (preflight fails otherwise, also if `COMPOSE_PROJECT_NAME` is set to something else) |
| loopback port | 3000 (server), 3100 (portal) | **3110** |
| network | `twenty_default` | `growth-os-crm_net` (no external network, no `network_mode`) |
| volumes | the old project's | `growth-os-crm_crm-db`, `_crm-redis`, `_crm-local-data` |
| database container | `twenty-db-1` | `growth-os-crm-db-1` (own Postgres 16, DB `crm`) |
| containers | `twenty-*` | `growth-os-crm-*` (no `container_name`) |
| directory | `/opt/spv-crm` | `/opt/growth-os-crm` (no reference to the old directory) |

### Backups

- Old backups (scripts against `twenty-db-1`): **unchanged**, keep running; they still cover `default` and `portal`.
- New DB: `deploy/backup.sh` (pg_dump of `growth-os-crm-db-1`, 14-day rotation, cron line inside) added by OS Lead as an **additional** cron entry; do not edit the old scripts. Take one manual dump right after the GO.

### Healthcheck (`ops/healthcheck.py`, OS Lead's file, not in this repo)

- Remove the retired UI checks `spv.crm` and `oldorff.crm` `/healthz` (they now reach the new stack and would test the wrong thing, or fail on "workspace not found").
- Replace by the internal old-stack check: `http://127.0.0.1:3000/healthz` (the portal depends on it), plus the portal's own check (its `127.0.0.1:3100` and the two portal hosts).
- Keep the 5-container check for the old stack; add the new stack: `http://127.0.0.1:3110/healthz`, `https://crm.scalepoint-ventures.com/healthz`, and the four `growth-os-crm-*` containers (server, worker, db, redis).

### Integrations and links

| Where | What | A2 |
|---|---|---|
| growth-os-billing env | `MODULE_CRM_WEBHOOK_URL=https://crm.scalepoint-ventures.com/webhooks/growth-os-billing`, `MODULE_CRM_WELCOME_URL=https://crm.scalepoint-ventures.com/welcome` | the values already in `.env.example`; **verify** they are set that way on the server; pushes sent before the cutover hit the old server (no such route) and were retried/dead, so after the cutover **replay or re-save** anything the service needs delivered |
| growth-os-billing `MODULE_CRM_RETURN_HOSTS` | `crm.scalepoint-ventures.com` | no change (the service also accepts anything under `scalepoint-ventures.com`) |
| growth-os-billing `app/catalog.py:61` | `https://crm.scalepoint-ventures.com/welcome` | already matches |
| growth-os-connect `emails/gos/src/modules.mjs:7` | the CRM host in its mail modules | `crm.` stays correct; **verify** it only builds links to paths that exist (below) |
| Site and mails | `/settings/billing`, `/verify-email`, `/reset-password/<token>`, `/welcome`, logos `/images/growth-os/logo-light.png` etc., email header images | **exist in the new app** (checked: `AppPath` has `/verify-email`, `/reset-password/:token`, `/welcome`, `/settings/*`; the logos and `email-header-crm-*@2x.png` are in the front's `images/growth-os/`); `deploy/smoke.sh` now curls them |
| `/magic` | appears only in the design-system mail mock (`design-system/email/modules/crm/magic.*`), no route in the app, no live mail uses it | nothing to do; if a real magic-link mail is ever added it needs its own route |
| `/verify`, `/reset` | design mocks too; the real paths are `/verify` (login token) and `/reset-password/:token` | nothing to do |

## 5. Caddy: exact change (A2)

```diff
 {
 	on_demand_tls {
-		ask <EXISTING-ASK-URL>
+		ask http://127.0.0.1:3120/ask      # the union ask (appendix A). Plain http://127.0.0.1:3110/internal/tls-ask only if no portal block uses on_demand
 	}
 }

-# any explicit blocks for spv.crm. / spv-qa.crm. / oldorff.crm. / app.crm. : REMOVE them (the retired hosts then fall into the wildcard below)
 crm.scalepoint-ventures.com, *.crm.scalepoint-ventures.com {
 	tls {
 		on_demand
 	}
+	encode zstd gzip
+	@internal path /internal/*
+	respond @internal 404
-	reverse_proxy 127.0.0.1:3000
+	reverse_proxy 127.0.0.1:3110
 }

 # portal blocks (portal. and oldorff.portal.): NOT TOUCHED, byte-identical
```

Order of work: edit, `caddy validate --config /etc/caddy/Caddyfile`, then **prove the portal blocks are unchanged**: extract both blocks from `Caddyfile.before` and the new file and `diff` them (must print nothing), and `caddy adapt` before/after and compare the portal routes. Then `systemctl reload caddy` (graceful: a failing reload keeps the old configuration running). `@internal` keeps the ask endpoint off the public site; the endpoint also refuses requests that carry `X-Forwarded-*`.

## 6. Option C: new CRM on `go.crm.` + `*.go.crm.` (LIVE since 7 Dec 2026)

Use it if section 3 check 3 shows that the portal needs the public `crm.` host, or if Markus changes his mind about the old UI. Everything in A2 stays, except:
- `SERVER_URL` and `FRONTEND_URL` = `https://go.crm.scalepoint-ventures.com` (preflight accepts it; the return-URL allowlist follows `FRONTEND_URL`, unit-tested). **Never `app.crm.`**: it is the old stack's login host (`DEFAULT_SUBDOMAIN=app`), and preflight fails on it.
- DNS: `go.crm` and `*.go.crm` (the `*.crm` wildcard does not cover `x.go.crm`).
- Caddy: an **additional** block `go.crm.scalepoint-ventures.com, *.go.crm.scalepoint-ventures.com` → `127.0.0.1:3110`, the old `crm.`/`*.crm.` block stays exactly as it is. `*.crm.` matches `go.crm.` (one label), so the explicit block is mandatory; Caddy prefers the exact host over the wildcard, verify with `caddy adapt` and a curl that `go.crm.` and `app.crm.` answer from different stacks. `x.go.crm.` has two labels and is not matched by `*.crm.`.
- `ask`: as done live, one extra rule in the existing ask for the `go.crm.` suffix only (no union ask: it would refuse the old `*.crm.` certificates). The union ask (appendix A) is for A2 only.
- Billing env: `MODULE_CRM_WEBHOOK_URL` and `MODULE_CRM_WELCOME_URL` to `go.crm.`; return hosts need no change; site and mail links to `go.crm.`.
- Rollback: remove the block, reload.

## 7. Why the old option A is superseded and B dropped

- **Old A** (keep the old UI hosts alive by pinning them, the SaaS takes the wildcard) was written when the old UI had to keep working. It needed pinned blocks for `app.`, `spv.`, `oldorff.` etc., a union ask, and carried the risk that the old stack's OAuth callbacks and API on the bare host (confirmed by OS Lead: `SERVER_URL=https://crm.…`, no `AUTH_*CALLBACK`) would reach the new stack. With the UI retired by decision, and OAuth variables commented out, pinning is pointless. What remains of that risk is the portal's file URLs (section 3, check 3).
- **B** (moving the old workspaces into the new stack) is not needed: the old data stays where it is, serving the portal.

## 8. Post-cutover verification (OS Lead, right after the reload; portal first)

1. `./portal-baseline.sh compare …`: **0 FAIL** for both portal hosts (status, redirect, certificate fingerprint and end date identical).
2. Portal login works with a test user; oldorff data loads (MD Abroad, CompassPoint Assist), counts match the note from section 3; an avatar/attachment shows.
3. `docker ps`: old containers present with their **old uptime** (nothing restarted); `curl -s 127.0.0.1:3000/healthz` still 200.
4. New CRM: `curl -sI https://crm.scalepoint-ventures.com/healthz` 200 with a valid certificate; the sign-up page opens; **create a test signup on `crm.`** (the first real workspace on `<slug>.crm.`; it gets its certificate on the first visit).
5. **Unknown host gets no certificate:** `curl -sv https://nothing-$RANDOM.crm.scalepoint-ventures.com/ 2>&1 | grep -i "certificate\|handshake"` fails the TLS handshake (no certificate), and the same for `https://spv.crm.…` if it had no stored certificate. `https://crm.scalepoint-ventures.com/internal/tls-ask?domain=crm.scalepoint-ventures.com` is **not** 200 (404).
6. `./smoke.sh https://crm.scalepoint-ventures.com https://billing.scalepoint-ventures.com <the test workspace slug>`: 0 FAIL (paths, logos, webhook 401, no-cert check).
7. Billing: the service's delivery log shows 200 for a new push to `…/webhooks/growth-os-billing`; trial mail link goes to `crm./welcome` and opens the new login.
8. Healthcheck run with the new URLs: green. Backup: the new DB dump exists.
9. Human test `human-tests/crm.md` (CRM-01 to CRM-72), including CRM-71/72 (old CRM hosts retired, portal unaffected).

**Rollback (any step failing, especially anything in 1 to 3):** `cp /root/cutover/Caddyfile.before /etc/caddy/Caddyfile && caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`. The old UI hosts, the old `ask` and the old routing are back exactly as before; the portal blocks never changed. Then `./deploy.sh --rollback` for the new stack if wanted (stops only project `growth-os-crm`; volumes kept). If real customers have already signed up in the new CRM, a rollback takes their access away until the cutover is repeated: tell them first, or switch to fallback C instead of reverting.

## 9. Risks to the portal (honest list)

| Risk | Likelihood | Mitigation |
|---|---|---|
| Portal hosts use `on_demand` and the new `ask` refuses them | **yes** (OS Lead, 30 Nov) | union ask (required); the baseline compares the certificate end dates; certificates do not expire the minute the config changes, so there is time to revert |
| The old server builds file/image URLs from `SERVER_URL=https://crm.…` and the portal passes them to the browser | unknown | section 3 check 3 with a real record that has an avatar/attachment; fallback C if yes (the old stack must not be changed) |
| Out-of-memory or disk pressure on the CX23/CX33 during the image build or the new Postgres, killing portal containers | real on the CX23, small on a resized CX33 | wait for the CX33; build off-peak; memory limits; watch `free -m`; no prune |
| A bad Caddy edit | low | `caddy validate`, graceful reload (keeps the old config on failure), byte-compare of the portal blocks, baseline, one-command rollback |
| Someone runs `docker compose down` in `/opt/spv-crm` "to clean up the old CRM" | a human risk | nothing in this plan does it; stopping it takes the portal down and needs Markus' GO; the new stack's scripts only ever use `-p growth-os-crm` |
| Compose project/port/network clash | removed by design | `preflight.sh` checks name, port, network, no implicit `.env` |
| The old UI was used after all | Markus says no | Caddy revert restores it; certificates for the old hosts stay in storage |

## Appendix A: union ask (A2 only; NOT used under the live option C)

One global `ask` URL. Confirmed by OS Lead (30 Nov): the portal block uses `tls { on_demand }` and the existing ask (Caddy-internal `127.0.0.1:5555/check`) is a permissive regex that approves any one-label `*.crm.` host. So this stdlib service asks the existing endpoint **only for the exact portal host names**, and the new stack for everything else (no scanner certificates for random `*.crm.` names).

The service is the file **`deploy/tls-ask-union.py`** (Python 3 standard library only, loopback only, port 3120; settings by environment: `PORTAL_HOSTS`, `OLD_ASK_URL`, `NEW_ASK_URL`, `UNION_PORT`). Logic: an empty domain is refused (403); a domain that is exactly in `PORTAL_HOSTS` is answered by the old ask; every other domain by the new ask; a failing or unreachable ask means 403.

```bash
# on the server, e.g. as a systemd unit (OS Lead writes the unit; the line below is only the command):
PORTAL_HOSTS=<exact portal FQDNs from the Caddyfile, comma separated> \
OLD_ASK_URL=<the CURRENT global ask URL, verify> \
  python3 /opt/growth-os-crm/repo/deploy/tls-ask-union.py        # listens on 127.0.0.1:3120
```


Before GO, OS Lead confirms the exact portal FQDNs in the Caddyfile and sets `PORTAL_HOSTS` to that list. Test: portal host (200), `crm.` (200), an existing workspace (200), `nothing-1.crm.` (403). Run as a systemd unit; if it is down Caddy refuses new certificates (existing ones keep working): monitor it.
