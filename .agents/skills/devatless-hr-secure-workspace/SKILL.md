---
name: devatless-hr-secure-workspace
description: >-
  Build and isolate the Devatless HR workspace, CSV and Google Forms candidate intake,
  tenant-scoped candidate PII protections, private document checklists, and safe communications.
---

# Devatless HR Secure Workspace

## Purpose
Build a dedicated HR role with CSV/Google Forms import, candidate tracking, secure document vault and approved email communications.

## Rules
- HR data is tenant-isolated and not available to other roles or `All` by default.
- Enforce access in backend and storage rules, not UI alone.
- CSV and Google Forms imports require preview, validation, dedupe and error report.
- Google Forms requires OAuth and Forms API scopes; a URL alone is insufficient.
- Candidate documents are private, scanned, versioned and audited.
- No real candidate files in localStorage/public assets/demo mode.
- Gmail/Graph sends require server-side OAuth, preview, human confirmation and idempotency.
- Demo outbox never sends email.
- Use privacy notice, purpose limitation, retention, correction/deletion and legal review.
