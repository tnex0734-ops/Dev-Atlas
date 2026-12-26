---
name: devatless-deployment-verification
description: >-
  Verify builds, role capability boundaries, Firestore and Storage rules, feature flags,
  staging checks, and rollback readiness before enabling new Devatless capabilities.
---

# Devatless Deployment Verification

## Purpose
Make new capabilities deployable without destabilizing the existing app.

## Required checks
- Baseline and post-change tests/build.
- Role route/capability tests.
- Firestore/Storage rule tests for cross-tenant and non-HR denial.
- Provider OAuth, CORS, CSRF/state, webhook signature and secret checks.
- File upload and prompt injection test fixtures.
- Email idempotency and demo outbox isolation.
- Feature flags off by default where integrations are not configured.
- Staging smoke test, backup and rollback instructions.
- No production deploy or rules relaxation without approval.
