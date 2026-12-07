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

## 3. No service clock in pushes (recommendation)

* The CRM push payload has no "now" or clock field, and `createdAt` is wall-clock time, so Stripe test clocks do not reach the CRM.
* The CRM now follows the service's state (see T26): a trialing push with `graceUntil`/`readOnly` counts as expired, and a confirmation after the trial end counts as running. Wall-clock time is only the fallback.
* **Recommendation:** add the subscription's clock time (for example `clockNow`, the test clock's `frozen_time` in test mode) to each push. The CRM can then use it directly.

## 4. `POST /v1/accounts` always answers 201 (no change needed)

* `create_account` answers 201 for both new and existing accounts. The CRM accepts any 2xx, and T21 now judges by `account_id`/`trial_ends_at`.
