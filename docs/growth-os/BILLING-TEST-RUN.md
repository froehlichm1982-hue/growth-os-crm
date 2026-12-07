# BILLING-TEST-RUN: running T1–T29 against the TEST mode of growth-os-billing

For OS Lead. This is the order and the recording sheet for the cases in `TEST-CASES-billing.md` (the "what to click and what to expect" source;
this file does not repeat every step, it fixes the order, the preconditions, the clock steps and the result log).
**Test mode only.** Stripe test cards, no real money, no real mail addresses of customers. Nothing here calls Stripe from the CRM side.
Items marked **[OS Lead confirms]** are facts about the server or the billing service that nobody on the CRM side has checked.

Helper script (optional): `deploy/billing-test-run.sh` (signed read-only calls, HMAC checks, a result log). It reads the secret from a file and never prints it.
It was dry-run only against the local stub, never against the real service; the real service's answer shape for `ent` and `t21` is therefore unverified: if a command prints raw JSON or a FAIL that looks wrong, read the answer, not the verdict.

## 1. When can this run

The cases need the **public** CRM, because the billing service pushes webhooks to `https://go.crm.scalepoint-ventures.com/webhooks/growth-os-billing` (live host, option C)
and the checkout return URLs land on the workspace host. So: **with the live CRM on `go.crm.` (option C, Caddy switch done) and `deploy/smoke.sh` green** (GO-day checklist),
not before. Before the switch the CRM on 3110 is internal only and the service cannot reach it.
Until then only T1, T9 (via `127.0.0.1:3110`), T16, T17, T18 and T19 can be tried on the server, and they are covered by the local stub run (61/61) and the mock run (47/47).

## 2. Environment

CRM (`/opt/growth-os-crm/crm.env`, never in git; **[OS Lead confirms]** the path on the server):

```
BILLING_PROVIDER=growth-os
GROWTH_OS_BILLING_URL=https://billing.scalepoint-ventures.com
MODULE_CRM_WEBHOOK_SECRET_FILE=/run/secrets/module_crm_webhook_secret   # 600 file, mounted by docker-compose.yml
# optional, test runs only, see §4: GROWTH_OS_BILLING_TEST_CLOCK=true
```

The Stripe keys are **not** in the CRM. The service holds them; for these runs it must hold the **test-mode** keys. The CRM has no Stripe key and no `STRIPE_*` variable.

Service (growth-os-billing), **[OS Lead confirms]** each point on the server:

| Point | How to check | Expect |
|---|---|---|
| Test mode | `curl https://billing.scalepoint-ventures.com/healthz` | `"livemode":false` (T1). If `true`: stop, do not run a single case |
| Webhook registered once | service admin / DB | `https://go.crm.scalepoint-ventures.com/webhooks/growth-os-billing`, all workspaces |
| Return hosts | service config | `go.crm.scalepoint-ventures.com` and `*.go.crm.scalepoint-ventures.com` allowed (the existing `*.crm.` rule covers them) |
| Test clock API (only for the clock cases, §4) | service `.env` | `ALLOW_TEST_CLOCK_API=true`, only while in test mode |
| CRM module secret | service `.env` `MODULE_CRM_WEBHOOK_SECRET` | the same value as in the CRM's secret file |
| Stripe CLI | `stripe --version`, logged in to the TEST account of the service | needed only for `stripe test_helpers test_clocks advance` |

Shell variables on the server (no secret value ever goes on a command line):

```
export BILLING=https://billing.scalepoint-ventures.com
export CRM=https://go.crm.scalepoint-ventures.com     # the default of billing-test-run.sh
export SECRET_FILE=/path/to/crm-module-secret        # the same 600 file
export RESULTS=$HOME/billing-test-results.tsv
cd /opt/growth-os-crm/repo/deploy                     # [OS Lead confirms] where the repo checkout is
```

## 3. Workspaces

| Name | What it is | Used by |
|---|---|---|
| **A** | main test workspace, a new signup with a test email | the whole main flow (§5) |
| **B** | second workspace (other subdomain) | T20 |
| **C** | workspace whose card-free trial lapses | T25, T26 |
| **D** | workspace for the idempotency and owner-change checks | T21, T29 |

`W` = workspace id (`select id from core.workspace where subdomain='…'`), `ACC` = its account id
(`select "accountId" from core."growthOsBillingAccount" where "workspaceId"='W'`) **[OS Lead confirms]** how you reach the DB on the server.
Create A–D with test emails that you own (mail goes to a real inbox, but only to yours).

## 4. The test-clock helper (which cases need it)

Cases that depend on time (trial end, payment failure on renewal, the 7-day grace, the period end) cannot run in real time.
They need a Stripe **test clock** on the workspace's customer. Mark in the table: **clock**.

Clock cases: **T5b, T10, T11, T12, T15, T20 (the failed payment half), T24c, T25, T26, M1, M2, M4.**

How the clock gets onto an account. The service creates the Stripe customer when the CRM calls `POST /v1/accounts`. A customer can only have a clock when it is created with one. Two ways:

1. **Flag on the CRM (recommended, available in this release):** set `GROWTH_OS_BILLING_TEST_CLOCK=true` in `crm.env` and restart the CRM **before** you sign up workspaces A, C (and B). The CRM then adds `"test_clock": true` to `POST /v1/accounts`. The service honours it only in test mode with `ALLOW_TEST_CLOCK_API=true`. **Unset it (remove the line, restart) before the CRM is used for anything real.** `preflight.sh` warns when it is set. **[OS Lead confirms]** that the service version on the server accepts `test_clock` on `POST /v1/accounts` (it does in the source this was written against; the server's version was not checked).
2. **No flag:** create the account for the workspace directly at the service with `test_clock:true` first (signed `POST /v1/accounts`, body `{"product":"crm","external_user_id":"<W>","trial":true,"test_clock":true}`), then open the workspace in the CRM. The CRM's later call is idempotent (200, same account). This only works if the account does not exist yet.

Advance the time:

```
# 1. find the clock id of the workspace's organisation (service DB, table orgs, column test_clock_id)  [OS Lead confirms the DB access]
# 2. advance it (Stripe TEST account; a clock moves forward only; the max step is two billing intervals)
stripe test_helpers test_clocks advance <clock_id> --frozen-time <unix-time>
#    date -d '+8 days' +%s    gives a unix time 8 days from now; a clock can only be advanced from its own current frozen time, not from today
# 3. tell the service to evaluate now (signed, test mode only)
./billing-test-run.sh tick
# 4. look at the result
./billing-test-run.sh ent <W>
```

With `PUSH_SERVICE_TIME=crm` on the service, pushes carry the clock time (`serviceTime`) and the CRM counts the trial days it shows from it (display only; access follows the service's state). The service pushes only on a state change, so after an advance without one the CRM still shows the old count until the next push (open service fix, see BILLING-SERVICE-FINDINGS.md §3).

Waiting 10–60 s after the advance before the tick helps: Stripe runs the invoices of the new time in the background.
After each step, read the service's delivery log for the push (status, version) and the CRM's plan page (reload).
If `tick` answers 404: the helper is off; the clock cases cannot run, record them as SKIP with the reason.

## 5. Order

One continuous flow on workspace A, then the side cases. Do not reorder the main flow: each step starts from the state the one before left.
"Result" is what has to be true; the full steps and wording are in `TEST-CASES-billing.md`.

### Phase 0, before any workspace

| Step | Do | Result | Clock |
|---|---|---|---|
| T1 | `./billing-test-run.sh t1` | healthy, `livemode:false` | |
| T9 | `./billing-test-run.sh t9` | three 401 (no header, 400 s old, wrong secret) | |
| T19 | secret file cases, see Phase 4 (do now only if you restart the CRM anyway) | | |

### Phase 1, main flow on A

| Step | Do | Result | Clock |
|---|---|---|---|
| T2 | sign up with a new email, create workspace A, then `./billing-test-run.sh ent <W>` | 200, `trialing`, plan growth, ~+14 days, no card; DB row exists | |
| T3 | plan page | "Growth trial · 14 days left", 25 seats, nothing read-only | |
| A1 | plan page and the plan list, English and German, with `GROWTH_OS_AI_ENABLED` unset/false (live) | **no** mention of AI or KI and no "coming soon" / "bald verfügbar" anywhere (plan cards, plan page, feature lists); the `growthOsPlan` answer has no `ai` key in `features` or `catalog`; **no** buy, upgrade or checkout button for AI; Scale itself still has its "Upgrade" (€39) | |
| T24a | service delivery log of the signup | `trialing`, `lookupKey` null, seats null, `trialEndsAt` set | |
| T4 | "Upgrade to Growth" monthly | hosted checkout, log shows `crm_growth_m` | |
| T22a | (same click) billing log | answer `mode=checkout` | |
| T17 | GraphQL `growthOsBillingSessionUrl` with `returnUrl:"https://evil.example"` | service log: `success_url` on the workspace host, `cancel_url` on `crm.`/`*.crm.` only | |
| T5 | pay with `4242 4242 4242 4242` right after signup | push `trialing` with `lookup_key=crm_growth_m` and seats; plan page "billing starts <date>"; delivery `200 applied` | |
| T24b | delivery log of the purchase | `trialing` + `lookupKey`, plan, seats, interval, `trialEndsAt`, `currentPeriodEnd` | |
| T6 | seats = 1, invite one person; then raise seats to 2 in Manage billing | blocked with the Growth seat message; after the update the invite works | |
| T7 | "Manage billing", copy the URL, `./billing-test-run.sh t7 '<url>'` | all PASS; by hand: changed sig 400, past `exp` 410 | |
| T8 | redeliver an older event from the delivery log, then the same event id | `{"result":"stale"}` then `duplicate`; plan unchanged | |
| T22b | pick another plan or seat count | `mode=confirm`, confirm page, then the push updates the plan | |
| T22c | click the plan you already have | `mode=noop`, back on `/settings/billing?checkout=success`, nothing charged | |
| T5b | **clock:** advance A past the trial end, `tick` | push `active`, period end ≈ +1 month, seats unchanged | **clock** |
| T24c | delivery log of that push | `active`, `trialEndsAt` null | **clock** |

### Phase 2, payment trouble and cancel on A (all on the clock)

| Step | Do | Result | Clock |
|---|---|---|---|
| T10 + M1 | put card `4000 0000 0000 0341` in the portal, advance to the renewal, `tick` | "Payment failed · fix by <date>", still writable; banner opens the signed portal link; the **service** mails, the CRM sends nothing | **clock** |
| M2 | advance 3 days, then 6 days | one reminder each from the service; none from the CRM | **clock** |
| T11 | advance 7 days past the failure | push `readOnly:true`; creating a record is refused; lists and CSV export work; nothing deleted | **clock** |
| T12 | fix the card in the portal, invoice pays | push `active`, `readOnly:false`, writes work | **clock** |
| M4 | (the paid invoice above, or the next renewal) | service sends invoice and receipt; the CRM none | **clock** |
| T13 + M3 | "Cancel plan", both steps, confirm on the service page | push `cancelAtPeriodEnd:true`, "Keep my plan" shown; one cancellation mail from the service | |
| T14 | "Keep my plan", confirm | push `cancelAtPeriodEnd:false` | |
| T15 + M4 | cancel again, advance past the period end, `tick`; then 7 more days | push `canceled` (Starter limits, writable), then `readOnly:true` | **clock** |

### Phase 3, other workspaces

| Step | Do | Result | Clock |
|---|---|---|---|
| T20 | B: sign up; pay Growth in A (or B), let a payment fail in the other | both pushes reach the one webhook URL; each shows only on its own workspace | **clock** (failed payment) |
| T21 | D: `./billing-test-run.sh t21 <W> [<accountId from core."growthOsBillingAccount">]` (posts twice); then delete the account row in the CRM DB and click Upgrade | any 2xx (the service answers 201 every time) and the same `account_id` on both calls (and = the CRM's stored id), `trial_ends_at` unchanged; the CRM gets its row back, trial dates as the service has them | |
| T29 | D: change owner email (use the verification link), rename the workspace | service log `POST /v1/accounts` 200, same `account_id`, no second trial, no `trial_started` mail; next billing mail to the new address | |
| T25 | C (fresh signup): buy with ≤ 2 days + 1 h of trial left (advance the clock first) | push `active` at once; no "billing starts" note | **clock** |
| T26 | another card-free signup: advance past trial end, no purchase; then past the grace | `trialing` with past `trialEndsAt` and `graceUntil` → "Trial ended · Starter limits until <date>", writable; after grace `canceled` + `readOnly:true`; checkout from there → `active`, writable | **clock** |
| T23 | needs a **combined plan** (CRM + another product on one subscription). Skip if the service has no second module in test mode | `409 interval_conflict` → message with support address, no redirect | |

### Phase 4, restarts and outages (do last; each one touches the server)

| Step | Do | Result |
|---|---|---|
| T16 | set a wrong secret in the CRM, restart, click Upgrade; fix, restart, click again | "Billing is unavailable right now…"; signup still works; account is created on the next click |
| T19 | unset `MODULE_CRM_WEBHOOK_SECRET`, keep the file, restart (T2/T7/T9 work); point the file at a missing path, restart | missing file: webhook **503** with `Retry-After`; signup still works; file back: the retried push applies within ~30 s; no secret in the log |
| T27 | (a) stop the CRM container, trigger a change; (b) start it | push shows 503/connection error and is retried, not dead; next retry 200. Wrong-secret push: 401, retried; unknown workspace id: 404, dead |
| T28 | make the CRM miss a change (dead delivery), wait 10 min after its last update, open the plan page twice | one `GET /v1/entitlements` in the service log; none on the second open within 10 min |
| T18 | unset `BILLING_PROVIDER`, restart | mock behaviour. **Optional**: covered by the mock run (47/47); skip unless you want to see it on the server. Set `BILLING_PROVIDER=growth-os` again afterwards |

### Phase 5, mails and the portal

| Step | Do | Result |
|---|---|---|
| M5 | read the service's mails | links only to `crm.scalepoint-ventures.com`, the workspace host or the service host; no Stripe URL |
| P1–P4 | `GO-DAY-CHECKLIST.md`, "portal checks" (once, right after the Caddy switch, **not** at the end of this run) | see `TEST-CASES-billing.md` |

If one case fails, record it, note the delivery id and time, and carry on only where the next step does not depend on it (Phase 1 depends on T2, T5 and T5b; Phase 2 on T5b).
A failure in T1, T2, T5, T9, T10, T11 or T12 is a **stop**: tell the CRM side before going on.

## 6. Recording results

One line per case, in a TSV file you keep next to the server notes:

```
./billing-test-run.sh record T2 PASS "trialing, +14d, row present"
./billing-test-run.sh record T26 SKIP "clock helper off (tick 404)"
./billing-test-run.sh record T10 FAIL "no banner; delivery id dlv_123 at 14:05"
./billing-test-run.sh summary
```

Cases: `T1`–`T29` (with `T5b`, `T22b`, `T22c`), `M1`–`M5`, `P1`–`P4`, and `A1` (AI hidden while `GROWTH_OS_AI_ENABLED` is off, new in this release; not in `TEST-CASES-billing.md`).
Times are written in Europe/Berlin. Hand the file back with the delivery ids of every FAIL. Without the script: copy the table headers of §5 into a sheet with the columns
`case | PASS/FAIL/SKIP | time | note | delivery id`.

When all cases are PASS or SKIP-with-reason: remove `GROWTH_OS_BILLING_TEST_CLOCK` from `crm.env` (if it was set), restart the CRM, and tell Markus the result.
Clean up the test workspaces A–D and the Stripe test customers **[OS Lead confirms]** how the service does that; the CRM side deletes a workspace from its admin tools.

## 7. What is not covered here

- Live mode, real cards and real money: never in this run.
- Tax and VAT-ID rules on the hosted checkout beyond "the line and the field appear" (T4): that is the service's.
- Mail layout and wording: the service's. M1–M5 only check who sends and where the links go.
