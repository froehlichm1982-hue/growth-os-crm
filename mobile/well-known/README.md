
# Universal Links and Android App Links

These templates must be hosted on the live CRM hosts before store review:

- `https://go.crm.scalepoint-ventures.com/.well-known/apple-app-site-association`
- `https://go.crm.scalepoint-ventures.com/.well-known/assetlinks.json`
- the same files on every workspace host `https://<workspace>.go.crm.scalepoint-ventures.com/.well-known/…`

Today those URLs return the CRM HTML shell (`content-type: text/html`). Apple and Google will ignore Universal Links / App Links until the files below are served as JSON with no redirect.

## apple-app-site-association

1. Replace `TEAMID` with the Apple Developer Team ID.
2. Serve the file with `Content-Type: application/json` (or `application/pkcs7-mime` is not required for modern iOS).
3. Do not add a `.json` suffix.
4. Enable the Associated Domains capability for `com.scalepointventures.crm`:
   - `applinks:go.crm.scalepoint-ventures.com`
   - `applinks:*.go.crm.scalepoint-ventures.com`

## assetlinks.json

1. In Play Console, copy the **App signing key certificate** SHA-256 fingerprint.
2. Also add the upload-key SHA-256 if you sideload signed builds.
3. Serve as `Content-Type: application/json`.
4. Package name must stay `com.scalepointventures.crm`.

## Custom URL scheme

The apps also register `spvcrm://` for internal hand-off and QA. Store listings should still use HTTPS Universal Links / App Links.

Do not deploy these files by changing production Caddy from this repository task. Hand the templates to whoever operates `go.crm.` hosting.
