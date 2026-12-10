# Product walkthrough: JobSprint

## Problem and product hypothesis

A job search is a multi-stage process, but its inputs and outcomes are often spread across job boards, documents, email and spreadsheets. JobSprint explores whether a single structured workspace can make that process easier to plan, track and improve.

## Product decisions

| Decision | Rationale |
| --- | --- |
| Time-bounded search sprint | Turn an open-ended search into a manageable plan. |
| Application pipeline | Make status and next steps visible for each opportunity. |
| Résumé onboarding and job-description comparison | Connect candidate context with role-specific application preparation. |
| Gmail integration | Explore reducing the manual work of tracking application-related communication. |
| Separate individual and institution-facing experiences | Allow different workflows without requiring every module to be deployed at once. |

## Implementation walkthrough

1. Start at the landing page and onboarding flow.
2. Capture the candidate profile and résumé.
3. Use the workspace to manage opportunities and application stages.
4. Explore role comparison and progress tracking.
5. Review the institution-facing module separately; it is disabled in the documented B2C production configuration.

## Explore the source

- [Landing page](../public/index.html)
- [Onboarding](../public/onboarding.html)
- [Application workspace](../public/workspace.html)
- [Résumé parser](../api/parse-resume.js)
- [Application API](../api/applications.js)
- [Feature flags and deployment](../DEPLOYMENT.md)

## Engineering trade-offs

The current architecture uses a static web frontend, Node.js serverless handlers and Supabase. The deployment configuration separates the B2C and experimental B2B feature sets to accommodate the hosting environment. Gmail and payment integrations require separately configured credentials.

## Evidence and limits

The repository documents the product implementation and configuration. It does not establish adoption, revenue, hiring outcomes, production reliability or the extent of any individual's manual coding contribution. The configured deployment URL should be verified before sharing as a live demonstration.

No real applicant information should be used in a public demonstration.

## Architecture

```mermaid
flowchart TD
  UI["Candidate web interface"] --> API["Node.js API handlers"]
  API --> DB["Supabase data and storage"]
  API --> MAIL["Gmail OAuth and notifications"]
  API --> PAY["Razorpay payments"]
```

The institution-facing code is a separate experimental module and is excluded from the current B2C API directory.

## Contribution and development approach

Shantanu Srivastava's independent product experiment, developed with AI-assisted tools. The evidence here concerns product framing, workflow design, integration choices and iterative implementation. The repository does not establish exclusive manual coding authorship.

## Current limits and next direction

Clean-environment reproduction, dependency reconciliation, security hardening and a synthetic end-to-end demonstration take priority over additional features. Résumé comparison and readiness outputs should be evaluated against explicit criteria before making claims about accuracy or hiring outcomes.
