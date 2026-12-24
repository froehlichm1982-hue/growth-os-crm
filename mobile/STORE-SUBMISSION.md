
# Store submission handoff (Simten)

ScalePoint CRM native wrapper. Do not submit until the checklist below is green.

- App name: ScalePoint CRM
- Bundle / application ID: `com.scalepointventures.crm`
- Default language: English, with German listing copy
- Target countries: AT, DE, FI, SE, CH, NL
- Category: Business
- Price: Free (B2B companion; no in-app purchase)

## 1. Accounts and secrets

Create these GitHub Actions secrets. None of them belong in git.

Android signed release:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Google Play Internal Track upload (keyless GitHub OIDC, no JSON key):

- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_PLAY_SERVICE_ACCOUNT`

iOS signed release + TestFlight:

- `APPLE_CERT_P12_BASE64`
- `APPLE_CERT_P12_PASSWORD`
- `APPLE_PROVISIONING_PROFILE_BASE64`
- `APPLE_TEAM_ID`
- `ASC_KEY_ID`
- `ASC_ISSUER_ID`
- `ASC_PRIVATE_KEY`

## 2. Review demo account

Provide an isolated review workspace that is **not** a customer tenant.

- Host example: `https://review.crm.scalepoint-ventures.com`
- Login: email + password (SSO is off)
- Preload a few companies, people, and one pipeline
- Do **not** attach a live Stripe customer
- Put the credentials only in App Store Connect / Play Console review notes, never in this repo

Review note (paste):

> ScalePoint CRM is a B2B companion for existing company workspaces. Sign in with the demo email and password. Plan changes are managed by the company administrator on the web; the iOS/Android apps do not offer checkout.

## 3. Device QA

Run on at least one recent iPhone and one recent Android phone.

- [ ] Cold start shows navy splash, then the live CRM sign-in
- [ ] Email + password login on `crm.scalepoint-ventures.com` redirects to the workspace host **inside the app**
- [ ] Session survives background / resume
- [ ] Airplane mode shows the native offline shell and reconnect works
- [ ] Android hardware back navigates WebView history, then backgrounds the app
- [ ] External links (privacy, docs, arbitrary https) open in the system browser
- [ ] Share sheet works from the offline shell
- [ ] Plan / billing screens hide checkout and show “Managed by company administrator on the web”
- [ ] Safe areas: no controls under the notch or home indicator
- [ ] `spvcrm://` opens the app
- [ ] Email + password login still completes inside the WebView
- [ ] Google / Apple SSO, when enabled, opens the system browser and returns through `/mobile/auth-return` or `spvcrm://auth-return`
- [ ] No crash on rotate, low-memory resume, or failed workspace TLS

## 4. TestFlight

1. Confirm Apple secrets are present and the iOS workflow produced a signed IPA.
2. Wait for App Store Connect processing.
3. Add internal testers (ScalePoint + Simten).
4. Complete export compliance: HTTPS only, exempt encryption.
5. Fill privacy nutrition labels from `store-metadata/en/privacy-notes.md`.
6. Attach screenshots for 6.7" and 6.5".
7. Submit to TestFlight internal, then external if needed, then App Review.

## 5. Play Console Internal Track

1. Confirm the Android workflow produced `app-release.aab` (or upload a locally signed AAB).
2. Create the app with package `com.scalepointventures.crm`.
3. Complete Data safety from the privacy notes.
4. On `main`, CI uploads the signed AAB to Internal testing as a `draft` release by default. Promote the draft in Play Console after the first listing is ready, or re-run `workflow_dispatch` with `play_release_status=completed`.
5. Add testers, then promote only after device QA.

## 6. Legal URLs (must be public)

Publish these on a crawlable host before review. Until `/privacy` and friends exist on the CRM domain, use the live Growth OS legal pages and state that clearly in review notes.

- Privacy: https://scalepoint-ventures.com/growthos/legal/privacy
- Terms: https://scalepoint-ventures.com/growthos/legal/terms
- Support: https://scalepoint-ventures.com/growthos/crm/faq
- Impressum: https://scalepoint-ventures.com/de/impressum
- Account deletion: required by Apple 5.1.1(v) because the web product allows self-signup. Publish `/account-deletion` (or equivalent) that explains how to delete the account. Interim contact: privacy@scalepoint-ventures.com

## 7. Guideline reminders

- 4.2 Minimum functionality: native splash, offline shell, share, haptics, network banner, back-button handling
- 3.1.3(a)/(b): no in-app purchase; reader / enterprise companion
- 5.1.1(v): account deletion path for self-signup products
- Do not mention Twenty in store copy
