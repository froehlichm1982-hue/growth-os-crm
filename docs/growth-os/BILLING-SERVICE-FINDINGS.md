# Billing service findings (rc2, 7 Dec 2026)

Read-only review of the billing service source (`/workspace/automation-0712/srv-billing/build-refund/app`, the deployed copy). The service is not ours: nothing there was changed. Each item says what the service team needs to do.

## 1. Duplicate mail key under a webhook race (fix needed in the service)

* `mail.py send()` first checks `mails.dedupe_key` and then inserts it (`dedupe_key UNIQUE`), with no lock and no transaction around both steps.
* `service.py _mail_started` builds the key `start-{sub}-{acc}` and is called from two webhook paths: `checkout.session.completed` and the `customer.subscription.*` transitions in `sync_subscription`. Stripe sends both at almost the same time, and the handlers run in parallel threads (`asyncio.to_thread`).
* Result: both threads pass the check, the second insert raises `IntegrityError`, the event answers 500, and Stripe retries it. The retry then reports "duplicate", so it heals itself but logs a 500 and delays the event.
* The same pattern exists for `trial-{a}-{end}` (`trial_will_end` handler vs. `tick`).
* **Fix:** use `INSERT OR IGNORE` (or catch `IntegrityError`) and return "duplicate" when no row was inserted, so check and insert become one step.

## 2. Entitlement version race (fix needed in the service)

* `refresh()` reads the version, adds 1 and writes it without a lock. Two refreshes at the same time can both produce `evt_gos_{acc}_{v}`, and the outbox `INSERT OR IGNORE` then drops the second body, even if its content is different.
* **Fix:** run `refresh()` inside `db.tx()` (BEGIN IMMEDIATE) or under a per-account lock.
* The CRM side is idempotent anyway: the same event id or an older version never writes (guarded upsert, see `growth-os-entitlement.service.ts`).

## 3. Service clock in pushes (CRM side done in rc5/rc6; service side done 8 Dec, image 2-servicetime)

* The service source (racefix image `growth-os-billing:2`) already has it: with `PUSH_SERVICE_TIME=crm` each CRM push carries a top-level `serviceTime` (ISO 8601 UTC, `2026-12-18T09:00:00Z`): the Stripe test clock's `frozen_time` in test mode on a clocked customer, otherwise the wall clock. Default is off (payload unchanged).
* **CRM (rc5):** reads top-level `serviceTime` (also `service_time` or a copy in `data`). It must be an ISO date-time with a zone and within 3 years of the CRM's clock; anything else is ignored with one warning line (value not logged) and the push still applies. It is stored in `core."growthOsPlanEntitlement"."serviceTime"` (boot-time `ADD COLUMN IF NOT EXISTS`, no migration) and replaced by every applied push (absent = cleared). A reconcile answer (`GET /v1/entitlements`) with `serviceTime` is used the same way.
* **Display only:** the trial days shown (plan page, sidebar trial card, `trialDaysLeft`) and the grace day count in the banner count from the service time, in Europe/Berlin calendar days. A service time within 10 minutes of the arrival of its push is the wall clock (live mode): the CRM then keeps counting on its own clock. Trial expiry, grace, read-only, seats and features never use it, so it can neither extend nor cut paid access (unit test compares all access fields with and without it).
* **Switch:** set `PUSH_SERVICE_TIME=crm` on the service for test-clock runs. In live mode it sends the wall clock, which the CRM treats as real time, so leaving it on in production is harmless; leaving it off is fine as well. The rc4 and older CRMs ignore the field, so the order of the switch and the CRM deploy does not matter.
* **Done in the service (8 Dec, `2-servicetime`): `test_helpers.test_clock.ready` forces a push; the event must be enabled on the TEST webhook endpoint.** Original finding: `refresh()` pushes only when the entitlement hash changes, and the hash does not contain the service time. After a test clock is advanced without a state change (for example from day 0 to day 5 of a trial) no push goes out, so the CRM keeps the old service time and shows the old count until the next state change. Fix: when `push_service_time` is on for the product, add the service time's Europe/Berlin date to the hash (at most one extra push per account and service day), or call `refresh(force=True)` for the clock's accounts on `test_helpers.test_clock.ready` and in `tick`.
* **Done in the service:** `GET /v1/entitlements` carries `serviceTime` top-level. The CRM reads it on reconcile; since rc6 also when the version did not change (display clock refresh only). `POST /v1/accounts` does not carry it (not needed).

## 4. `POST /v1/accounts` always answers 201 (no change needed)

* `create_account` answers 201 for both new and existing accounts. The CRM accepts any 2xx, and T21 now judges by `account_id`/`trial_ends_at`.
