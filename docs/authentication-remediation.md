# Authentication remediation proposal

This draft requires isolated regression checks and remains unmerged.

- Profile reads and writes require a Google ID token verified by Google's Node library, or an existing opaque application session.
- Google subject and email are derived from the verified identity; conflicting client identity fields are rejected.
- Application and Gmail user resolution no longer accepts a Google subject as authentication or interpolates it into a PostgREST OR filter.
- Application updates are scoped to the authenticated owner. Creation uses insert so a duplicate ID cannot overwrite another owner's row.
- Resume-upload identity is derived from authentication, rather than multipart fields.
- Browser signup and onboarding attach authentication headers, while preserving multipart Content-Type handling.
- Gmail is disabled by default on the proposed server and browser profile until OAuth state, nonce replay protection, push verification and credential-storage risks are resolved.

Remaining release blockers: exposed historical values and previously issued long-lived bearer sessions; tokens in URLs/local storage; incomplete payment-to-order/user binding and plan-price parity; public resume bucket policy; upload size limits; manifest/lockfile reconciliation; advisory-driven dependency updates; and real browser signup/onboarding tests against disposable identity and storage services. No live value has been rotated and no production configuration has changed.

The Google verifier follows https://developers.google.com/identity/gsi/web/guides/verify-google-id-token. No claim of full production authentication assurance is made.
