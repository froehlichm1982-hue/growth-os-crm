
# ScalePoint CRM mobile wrapper

Decoupled Capacitor 7 iOS and Android shell for the live ScalePoint CRM web app.

This folder has its own `package.json` and `capacitor.config.ts`. It does not participate in the CRM web/server build, Docker images, Compose files, or Caddy config.

| Item | Value |
|---|---|
| App name | ScalePoint CRM |
| Home-screen launcher label | SPV CRM |
| Bundle ID / Application ID | `com.scalepointventures.crm` |
| Custom URL scheme | `spvcrm://` |
| Live start URL | `https://crm.scalepoint-ventures.com` |
| Workspace hosts | `https://<workspace>.crm.scalepoint-ventures.com` |
| Client portal hosts | `https://portal.scalepoint-ventures.com`, `https://<tenant>.portal.scalepoint-ventures.com` |
| E-signature host | `https://sign.scalepoint-ventures.com` |
| iOS deployment target | `15.0` |
| App version | `1.5.0` |
| Brand | Navy `#111E32`, teal `#469189` |
| Adaptive launcher icon | Background `#0A1628`, teal accent `#14B8A6` |

## Architecture

The native apps load the live CRM in the Capacitor WebView (`server.url`). Workspace login redirects from `crm.scalepoint-ventures.com` to `<workspace>.crm.scalepoint-ventures.com` stay inside the WebView because both hosts are listed in `server.allowNavigation`. Client portal hosts (`portal.scalepoint-ventures.com`, `*.portal.scalepoint-ventures.com`) and the e-signature host (`sign.scalepoint-ventures.com`) also stay inside the WebView.

Any other host opens in the system browser through `@capacitor/browser`.

The local `www/` shell is the offline / error fallback (`server.errorPath`). Android `onReceivedError` and iOS `didFailProvisionalNavigation` load `index.html?offline=1` for main-frame network failures so a reload while offline shows the branded ScalePoint CRM screen instead of the raw WebView error page. The shell has safe-area insets, a 44 px **Retry / Erneut versuchen** button, share, haptics, and legal links. That is the Guideline 4.2 surface when the network or remote host is unavailable. An injected overlay also covers in-session drops (`navigator.onLine`, the `offline` event, and `@capacitor/network`).

Email + password sign-in stays inside the WebView. Native Google SSO opens the live CRM start URL `https://app.crm.scalepoint-ventures.com/auth/google` in `@capacitor/browser` (Safari View Controller / Chrome Custom Tabs), preserving query parameters from the CRM button or intercept. If the intercepted URL already starts with `https://app.crm.scalepoint-ventures.com/auth/google`, `https://crm.scalepoint-ventures.com/auth/google`, or `https://accounts.google.com/`, that exact URL is opened. The live callback returns through `https://<workspace>.crm.scalepoint-ventures.com/verify?loginToken=…`. When the app receives that App Link, Universal Link, or an `spvcrm://` URL carrying the CRM verify target, it closes the system browser and navigates the WebView to the verified URL. The native wrapper intercepts `/auth/google` navigations and `accounts.google.com` redirects in both injected JavaScript and the Android/iOS WebView delegates, so the system browser flow still launches when a button tap would otherwise be dropped. Session tokens are never stored in `localStorage` or `@capacitor/preferences`.

Override the start URL for staging:

```bash
export GROWTH_OS_CRM_URL=https://crm.scalepoint-ventures.com
```

## Setup

```bash
cd mobile
npm install
npm run build
npx cap add android   # first clone only, if android/ is missing
npx cap add ios       # first clone only, if ios/ is missing
npx cap sync
npm run apply-native
```

`npm run cap:android` and `npm run cap:ios` run build + sync + native patches.

## iOS WKWebView cross-subdomain cookies and session notes

ScalePoint CRM is multi-workspace. Sign-in starts on `crm.scalepoint-ventures.com` and then redirects to `<workspace>.crm.scalepoint-ventures.com`.

What the wrapper does:

- Keeps both the apex host and `*.crm.scalepoint-ventures.com` inside the same WKWebView / Android WebView.
- Appends `GrowthOSCRMNative/1.0` to the user agent so native mode can be detected.
- Injects `www/js/mobile-sso.js` and `www/js/native-bridge.js` after each navigation so purchase CTAs stay hidden, external links leave the WebView, and native Google / Apple sign-in uses the system browser.

What to verify on a device after the first TestFlight / internal build:

1. **Login token hand-off.** The CRM issues a short-lived login token on the sign-in host, then redirects to the workspace host, which exchanges the token and stores the session on that workspace origin. If `allowNavigation` is wrong, iOS opens Safari and the workspace never receives the token.
2. **Origin isolation.** `localStorage`, IndexedDB, and host-only cookies on `crm.scalepoint-ventures.com` are **not** visible on `acme.crm.scalepoint-ventures.com`. That is normal browser origin policy. The login-token redirect is the supported hand-off; do not expect a shared `localStorage` session across subdomains.
3. **Cookie Domain.** If the CRM sets a cookie, it must use `Domain=.crm.scalepoint-ventures.com` (or be re-established on the workspace host). Host-only cookies stay on the host that set them. `Secure` and `SameSite=Lax` (or `None` for cross-site POSTs) are required on HTTPS.
4. **WKWebView is not Safari.** Cookies and website data live in the app container. Signing in inside the app does not sign the user into Safari, and the reverse is also true. ITP still applies inside WKWebView.
5. **Third-party cookies.** Stripe, Clarity, and other third-party frames do not share the first-party CRM cookie jar. Native mode hides Stripe checkout anyway (see below).
6. **App-bound domains.** `limitsNavigationsToAppBoundDomains` stays `false`. Turning it on without a complete `WKAppBoundDomains` list that includes every workspace host will break login redirects.
7. **Workspace wildcard TLS.** Each `<workspace>.crm.scalepoint-ventures.com` host must present a valid certificate. A TLS error on the workspace host looks like a failed login.

If a tester reports "login succeeds, then the workspace is signed out", capture the redirect URL and confirm it stayed in-app and that the workspace host loaded.

## Native mode billing (Apple 3.1.3(a)/(b))

The injected bridge detects `Capacitor.isNativePlatform()` (and the native user-agent suffix) and:

- hides Stripe checkout, billing portal, upgrade, and other external purchase controls
- shows **Managed by company administrator on the web** on plan / billing screens

Stripe checkout, billing portal, and other external purchase links stay hidden in the native apps (Apple 3.1.1). Team / B2B plans stay on the web and show a non-clickable **Managed on web by company admin** note.

When `REVENUECAT_ANDROID_KEY` / `REVENUECAT_IOS_KEY` are configured, the Profile Account panel shows a Solo Plan card with monthly / yearly purchase and **Restore Purchases / Käufe wiederherstellen**. Each price appears once, on the matching purchase button, as `14,99 €/Monat` · `149,99 €/Jahr` or `€14.99/month` · `€149.99/year`, and switches to the live RevenueCat package price when Offering `default` returns one. Solo vs Team uses `SPV_ACCOUNT_TIER`, workspace member count, or billing plan state, and defaults to Solo. An active entitlement `solo` shows **Solo aktiv / Solo active**. Purchases use Offering `default` packages `$rc_monthly` / `$rc_annual`, with a SKU fallback. Android Solo SKUs stay `spv_crm_solo_monthly` / `spv_crm_solo_yearly`; iOS keeps `com.scalepointventures.crm.solo.monthly` / `.yearly`. Until those public API keys exist, the helper is a safe no-op and the Solo card stays hidden. CI injects the public SDK keys from GitHub secrets at Capacitor sync / `apply-native` time; they are never committed.

`@revenuecat/purchases-capacitor@11.3.3` is installed because that 11.x line is the Capacitor 7 compatible SDK (`@capacitor/core >=7`).

## Native workspace chrome

When a signed-in workspace is open in the native app, the wrapper shows a full-width bottom bar for Deals, Contacts / Kontakte, Tasks / Aufgaben, and Profile / Profil. The floating web pill is hidden, and the page gets bottom padding so the last row stays tappable. After login on a workspace host, a narrow mobile viewport dismisses the desktop sidebar and opens Deals so content is visible immediately. Sidebar dismissal leaves the native bottom tab bar, Account / Konto panel, and login mini-footer visible. The Profile tab injects an Account / Konto panel with a language picker, Sign out / Abmelden, and legal links. Sign out awaits a native cookie and website-data wipe on Android and iOS, clears the saved workspace preference, auth storage, and session cookies, then returns to `https://crm.scalepoint-ventures.com`. A persisted logged-out flag prevents the wrapper from restoring the previous workspace subdomain after logout.

The login screen keeps a compact native footer pinned to the bottom of the viewport: Privacy · Terms · Support, or Datenschutz · AGB · Support. A 44×44 px `🌐` control at the top-right switches DE/EN through the same `@capacitor/preferences` locale store as the Profile tab, writes CRM locale keys plus `document.documentElement.lang`, and localizes the visible login heading, Google / Email buttons, and mini-footer. On a signed-in workspace host, the same globe also posts `updateWorkspaceMemberSettings` with `de-DE` or `en`, writes `localStorage.locale`, and reloads so the CRM UI follows the member locale. The chosen locale stays in place across route changes. Those legal links stay visible; only the older web login chrome is hidden. Login inputs, buttons, chips, and Deal / People action controls use 44×44 px touch targets. On viewports `<= 640px`, Deals, Contacts, and Tasks inspect the live Twenty `div.table-row` / board DOM and render tappable mobile cards with title, subtitle, amount, and stage pill, plus bottom padding above `#spv-native-bottom-nav`. Search / Suche opens a native-feeling top search bar (`input[type=search]`, `>= 44 px`) that filters those cards live, with a secondary control for full CRM search. Tapping a Deal stage chip opens a bottom-sheet stage picker with `>= 44 px` rows. Contact / Deal detail screens keep Call / Email / Note quick actions when those fields exist. Untitled tasks use **Untitled task** / **Unbenannte Aufgabe**.

`@capacitor/preferences` stores the last workspace subdomain and the chosen locale. The stored locale is the single source of truth for the app chrome and the native bottom-nav labels. Session tokens are still never written to Preferences. Android hardware back closes an open sheet or modal before leaving the current screen.

The splash screen hides as soon as the WebView reaches `DOMContentLoaded`, with a short safety timeout, instead of waiting on the previous 1.2s launch delay.

## Push notifications

`@capacitor/push-notifications` is installed and configured. APNs / FCM keys are **not** in this repository. Add them later:

- iOS: upload an APNs key in the Apple Developer portal and enable Push Notifications on the App ID.
- Android: place `google-services.json` locally (gitignored) after creating a Firebase project.

Do not request notification permission on first launch.

## In-app review

`@capacitor-community/in-app-review` can show the native store review sheet after a positive milestone: the first completed deal or the first signed document. The CRM (or a test harness) triggers that through `window.SPVNative.onPositiveMilestone("deal-completed")`, `window.SPVNative.onPositiveMilestone("document-signed")`, or a `spv:positive-milestone` event. A lightweight observer also recognizes a deal moved to Won / Customer or a signed document after a user gesture.

The prompt never runs on launch, never runs after an error, and never asks a pre-question or offers an incentive. A local 90-day throttle allows at most one request. On web, or when the plugin is missing, the helper is a no-op.

## Store compliance checklist

Public URLs required before submission:

| Purpose | Required path (placeholder until published on the CRM host) | Current live URL |
|---|---|---|
| Privacy | `/privacy` | https://scalepoint-ventures.com/growthos/legal/privacy |
| Terms | `/terms` | https://scalepoint-ventures.com/growthos/legal/terms |
| Support | `/support` | https://scalepoint-ventures.com/growthos/crm/faq |
| Impressum | `/impressum` | https://scalepoint-ventures.com/de/impressum |
| Account deletion (Apple 5.1.1(v)) | `/account-deletion` | https://crm.scalepoint-ventures.com/account-deletion |

Also required:

- [ ] Demo review account that is isolated from customer workspaces
- [ ] Privacy nutrition labels / Play Data safety form
- [ ] Universal Links + App Links files hosted as JSON (see `well-known/`)
- [ ] Screenshots listed in `store-metadata/`
- [ ] No external checkout links; Solo IAP only when RevenueCat keys are configured; Team plans stay on the web
- [ ] Sign in with Apple is enabled by default for v1.5.2 (`SIWA_ENABLED = true` in `www/js/mobile-sso.js`, native iOS `ASAuthorizationController`, Android App Links `/auth/apple/redirect`). Requires Apple Services ID `com.scalepointventures.crm.siwa` and server endpoints `/auth/apple`, `/auth/apple/redirect`, `/auth/apple/mobile` on `app.crm.scalepoint-ventures.com` before store submission.

## CI

- `.github/workflows/mobile-android.yml` — debug APK always; release build with R8 minify; signed AAB when Android secrets exist. CI builds against Android SDK 36 (`minSdk` 24), sets `versionName` `1.5.0`, and sets a monotonic `versionCode` from `github.run_number`. The R8 `mapping.txt` is uploaded as a build artifact when present. On `push` to `main` or `workflow_dispatch`, a signed AAB is uploaded to the Google Play Internal Track with keyless GitHub OIDC when `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_PLAY_SERVICE_ACCOUNT` are set, and `mapping.txt` is attached to that Play edit when the file exists. The default Play release status is `draft`; `workflow_dispatch` can set `play_release_status` to `completed`.
- `.github/workflows/mobile-ios.yml` — unsigned/simulator-style project build always; signed IPA when Apple secrets exist; TestFlight upload only on `push` to `main` or `workflow_dispatch`. The job uses `macos-26-intel` so the build can start while GitHub's arm64 macOS pool is failing to assign runners.

See `STORE-SUBMISSION.md` for the Simten QA and submission checklist.
