---
name: incident-intelligence
description: Use when consolidating Devatless QA, security, bug, runtime, deployment, log, root-cause, remediation, retest, or prevention workflows.
---

# Incident Intelligence Skill

## Mission
Connect failures and operational knowledge in one incident-centric workflow while preserving existing QA/security records and specialised routes.

## Incident lifecycle
Signal → Evidence → Triage → Investigation → Root Cause → Remediation → Verification → Prevention → Memory.

## Required incident data
- Source, timestamp, affected module/service/environment.
- Category and severity where known.
- Logs, traces, tests, deployments, commits, security findings, and source links.
- Event timeline.
- AI-suggested cause clearly labelled as a hypothesis.
- Human-verified root cause separately recorded.
- Remediation owner/status and evidence.
- Retest/verification evidence.
- Preventive action such as tests, alert, guardrail, runbook, or documentation.
- Similar incident links only when evidence supports similarity.

## Consolidation approach
- One Engineering Intelligence / Incidents experience.
- QA, Security, Runtime, Deployment, and Integration categories/filters.
- Preserve specialist pages as subviews, route aliases, or All Capabilities entries.
- Connect findings to project tasks and memory using stable record links.

## Safety
- Do not fabricate root causes, impact, severity, MTTR, recurrence predictions, or resolution.
- Keep raw logs and source evidence separate from AI summaries.
- Avoid retaining sensitive logs beyond existing policy.
- Never perform production remediation automatically without explicit human approval.
- Require verification before marking a fix complete.
