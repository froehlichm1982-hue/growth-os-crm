
# Privacy notes (EN)

Use these notes for App Store privacy nutrition labels and the Play Data safety form. Confirm against the live policy before submit:

https://scalepoint-ventures.com/growthos/legal/privacy

## Data the wrapper itself handles

The native shell stores only:

- last reconnect timestamp (`@capacitor/preferences`)
- in-app review throttle timestamps and first-milestone flags (`@capacitor/preferences`)
- standard WebView cookies / website data for the CRM origins

The wrapper does not run advertising SDKs and does not request tracking permission.

## Data the CRM WebView processes (same as the web app)

- Account: name, work email, workspace role
- Workspace business records entered by the customer
- Technical logs needed to operate the service

Payment card data is processed by Stripe on the **web**, not in the native apps.

## Linked to the user

Yes, because sign-in is required.

## Used for tracking

No.

## Account deletion

Apple 5.1.1(v): publish a public deletion URL. Interim process: email privacy@scalepoint-ventures.com. Workspace data is deleted or anonymised after account closure as described in the Growth OS privacy policy.

## Contact

- Privacy: privacy@scalepoint-ventures.com
- Support: support@scalepoint-ventures.com
- Controller: ScalePoint Ventures Oy, Almavägen 26, 65610 Mustasaari, Finland
