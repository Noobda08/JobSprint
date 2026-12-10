# Local setup and demonstration boundaries

## Static interface preview

From a trusted local checkout:

```bash
cd public
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/. This serves the interface only. API requests, authentication, payments, résumé parsing and email integration require a separately configured serverless runtime and services.

## Integrated environment

The source targets Vercel's Node.js serverless runtime; there is no npm start or npm test script. Configure an isolated Vercel project and disposable Supabase project before attempting the integrated flow. Follow [deployment flags](../DEPLOYMENT.md).

The dependency manifest and lockfile need reconciliation: the manifest declares bcryptjs and jsonwebtoken, while the reviewed lockfile does not contain them. Do not treat npm ci as a verified reproduction path. Regenerate and review the lockfile in an isolated checkout, then validate on the deployment runtime before proposing an upgrade.

Provide required runtime values through the host's environment settings. Never put signing keys, service-role credentials or OAuth client secrets in source files. Optional B2B and Gmail features need their corresponding environment configuration and dedicated test services.

## Demonstration boundary

Use synthetic candidate profiles and test-only integrations. Do not connect a personal or customer inbox, upload a real résumé, make a real payment, or exercise user-deletion and administration endpoints in a public demonstration.

The configured Vercel URL has deployment-status evidence, but public access and complete user journeys have not been verified in this review. Do not advertise it as a working demonstration until those checks pass.

## Acceptance checks before sharing

- Install from a reconciled manifest and lockfile in a clean environment.
- Run authentication, onboarding and application create/read/update flows with disposable accounts.
- Confirm account isolation and rejection of unverified identities.
- Validate Gmail consent, callback state and webhook verification using a dedicated test mailbox.
- Validate payment identity and order binding using test mode.
- Confirm disabled institution and administrator APIs remain unavailable.
- Capture genuine screenshots with synthetic data after the above checks pass.

This checklist describes pending verification; it is not a record of passed tests.
