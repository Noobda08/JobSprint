# JobSprint

[Project walkthrough and portfolio overview](docs/portfolio-overview.md)

**A structured job-search workspace that treats finding a job as a process to manage and improve, rather than a collection of disconnected applications.**

## The problem

Job seekers often juggle multiple résumé versions, job descriptions, application forms and follow-ups across different platforms, with little visibility into what is working.

JobSprint explores a more structured approach: combine a guided search plan, application tracking and résumé-to-role analysis in one workspace.

## Product scope

- Guided job-search planning and progress tracking.
- Résumé onboarding, parsing and job-description comparison.
- A CRM-style application workspace for opportunities and their status.
- Experimental Gmail integration, disabled in the proposed portfolio profile pending security review.
- An experimental institution-facing placement and administration module, separate from the B2C deployment profile.

## Technical overview

| Layer | Implementation |
| --- | --- |
| Frontend | HTML, CSS and JavaScript |
| Backend | Node.js serverless API handlers |
| Data | Supabase / PostgreSQL |
| Integrations | Gmail OAuth and Razorpay |
| Deployment | Vercel, with environment-specific feature flags |

The project explores product design, workflow automation, integrations, data modelling and the trade-offs involved in deploying a small SaaS product.

## Project status

Retired independent product prototype. The hosted service is paused; this repository is retained as a record of the product and its implementation. Live availability, usage and customer outcomes are not claimed. Provider-connected regression testing is required before any future deployment.

See [deployment configuration](DEPLOYMENT.md) for environment setup. Do not commit credentials, tokens or real applicant data.

## Developer reference

## Feature-flag profiles

Shared flags (frontend convention via `window.JobSprintFeatureFlags`, backend via `process.env`):

- `ENABLE_B2C_CORE`
- `ENABLE_B2C_GMAIL`
- `ENABLE_B2B_INSTITUTES`
- `ENABLE_B2B_ADMIN`

### Expected values by environment

| Environment | ENABLE_B2C_CORE | ENABLE_B2C_GMAIL | ENABLE_B2B_INSTITUTES | ENABLE_B2B_ADMIN |
| --- | --- | --- | --- | --- |
| Production (B2C-only) | `true` | `false` | `false` | `false` |
| Preview / Staging (B2C-only default) | `true` | `false` | `false` | `false` |
| B2B testing environment | `true` | `false` | `true` | `true` |


## Vercel Hobby serverless-function limit

To stay within the Hobby plan limit (12 functions), B2B API handlers are intentionally excluded from `/api` in this repository snapshot and stored under `b2b-disabled-api/`.

- Active deployed functions are the B2C handlers under `/api` (11 total).
- B2B endpoints under `/api/admin/*` and `/api/institutes/*` are intentionally unavailable in this deployment profile and should return `404`.

## Smoke checklist (B2C-only profile)

1. Sign in from `/signup` (Google + payment flow if enabled).
2. Complete `/onboarding` and confirm profile save succeeds.
3. Continue to `/workspace` and confirm apps load + save works.
4. Verify B2B institutes path returns `404`:
   - `GET /api/institutes/me`
   - `POST /api/institutes/login`
   - `GET /api/institutes/placement-data`
5. Verify B2B admin path returns `404`:
   - `POST /api/admin/login`

## Development approach

An independent product experiment by Shantanu Srivastava, developed with AI-assisted tools. The portfolio focuses on problem framing, product and workflow decisions, integration scoping and iteration. It does not imply that every line was written manually.

## Reproduction and demonstration

See [local setup and demonstration boundaries](docs/local-setup.md). Installation and end-to-end journeys have not been re-tested in the current review. Use synthetic candidate information in an isolated environment, with test payment credentials and a dedicated test mailbox if integrations are enabled.

## Licence

No project software licence has been selected. Dependencies retain their own licences; public source availability does not establish a licence grant for this project.
