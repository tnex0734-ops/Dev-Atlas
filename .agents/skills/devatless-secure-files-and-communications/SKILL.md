---
name: devatless-secure-files-and-communications
description: >-
  Validate, quarantine, and version private candidate vault files and enforce previewed,
  idempotent, human-confirmed candidate email outbox workflows.
---

# Devatless Secure Files & Communications

## Purpose
Protect candidate documents and prevent unintended bulk email.

## Rules
- Validate extension, MIME and magic bytes; size limit; sandbox parser; malware scan/quarantine where available.
- Store outside public web root with private authorization and short-lived signed access.
- Version files and audit view/download/upload/delete.
- No public or predictable candidate file URLs.
- Email preview is per candidate; show recipient count/exclusions.
- Human confirms exact batch. Use idempotency and throttling.
- Rejection sends always require HR confirmation and must not be AI-triggered.
- Demo uses synthetic files and a simulated outbox only.
