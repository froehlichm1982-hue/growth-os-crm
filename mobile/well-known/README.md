# Universal Links and Android App Links

These files match the live CRM host and must stay hosted as JSON before store review:

- `https://crm.scalepoint-ventures.com/.well-known/apple-app-site-association`
- `https://crm.scalepoint-ventures.com/.well-known/assetlinks.json`
- the same files on every workspace host `https://<workspace>.crm.scalepoint-ventures.com/.well-known/…`

## apple-app-site-association

1. Apple Team ID is `UQQGV9QGJV`. The App ID is `UQQGV9QGJV.com.scalepointventures.crm`.
2. Serve the file with `Content-Type: application/json`.
3. Do not add a `.json` suffix.
4. Enable the Associated Domains capability for `com.scalepointventures.crm`:
   - `applinks:crm.scalepoint-ventures.com`
   - `applinks:*.crm.scalepoint-ventures.com`
   - `webcredentials:crm.scalepoint-ventures.com`

## assetlinks.json

1. Release keystore SHA-256:
   `22:AE:2E:90:CA:42:D4:D3:66:25:4D:2E:D1:F5:A3:4E:4C:2E:F7:D0:2F:1B:87:1A:13:9D:C1:AB:61:1E:19:FF`
2. Serve as `Content-Type: application/json`.
3. Package name must stay `com.scalepointventures.crm`.

## Custom URL scheme

The apps also register `spvcrm://` for internal hand-off and QA. Native Google SSO returns on:

- Universal Link / App Link: `https://<workspace>.crm.scalepoint-ventures.com/verify?loginToken=…`
- Apex fallback: `https://crm.scalepoint-ventures.com/verify?loginToken=…`
- Custom scheme fallback: `spvcrm://verify?url=https://<workspace>.crm.scalepoint-ventures.com/verify?loginToken=…`

Store listings should still use HTTPS Universal Links / App Links.

Do not deploy these files by changing production Caddy from this repository task. Hand the templates to whoever operates `crm.scalepoint-ventures.com` hosting.
