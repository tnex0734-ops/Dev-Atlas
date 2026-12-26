# Incident Intelligence — QA, Security, and Operations Together

## Goal

Create one incident-centric workflow that connects QA failures, security findings, runtime errors, deployment regressions, integration failures, logs, fixes, and preventive learning.

## Incident lifecycle

**Signal → Evidence → Triage → Investigation → Root Cause → Remediation → Verification → Prevention → Memory**

## Incident record

- Title and concise description.
- Category: QA, Security, Runtime, Deployment, Integration, Other.
- Source and first-observed/last-observed times where known.
- Affected service, module, endpoint, feature, release, or environment.
- Severity/priority if human-set or source-provided.
- Linked logs, traces, test failures, security findings, deployments, commits, and related incidents.
- Event timeline.
- Suspected cause as an AI hypothesis with evidence and confidence explanation.
- Confirmed root cause only after human verification.
- Remediation steps, owner, and status.
- Retest/verification evidence.
- Preventive actions: regression test, alert, validation, runbook, design/code guardrail, or documentation update.
- Related project-memory entry.

## Required behaviors

- Preserve existing QA and security data models and routes; map them into this experience with filters and aliases.
- Correlate only when IDs, traces, timestamps, source links, or user-confirmed relations support it.
- Keep raw evidence and AI interpretation separate.
- Surface recurring patterns only when supported by previous incidents.
- Show open issues that still lack verification or prevention follow-up.
- Require human review for root-cause confirmation and consequential action.
- Do not automatically change production systems or close findings based only on AI output.

## Actionable analytics

- Repeated incident by component.
- Incidents with no verified cause.
- Fixes without retest evidence.
- Preventive actions overdue.
- Similar failures recurring after a prior fix.

Do not show invented MTTR, failure rates, risk scores, or savings. If the source data cannot calculate a metric accurately, do not display it.
