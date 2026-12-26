# Architecture Decision Guard & Rule Governance

## Grounded Rule Contract (`ArchitectureRule`)

Implemented in `src/services/graph/architectureRuleEngine.ts`:
- **ADR-Linked Rules (`buildArchitectureRulesFromDecisions`):** Matches existing `ProjectDecision` records from `ProjectContext` against architectural boundary templates (e.g., views must not call `ext:firebase/firestore` directly, `src/services/` must not import `src/components/views/`, production files must not import `src/__tests__/`). Matched rules inherit `sourceDecisionCode`, `approvedBy` (from stakeholders), `approvedAt`, and `humanApproved: true`.
- **Unlinked Candidate & Custom Rules:** Rules without an explicit backing decision default to `status: 'proposed'` and `humanApproved: false`. Unapproved rules only raise `potential_violation` findings and never trigger `BLOCKED` merge verdicts until a developer explicitly clicks **Approve Rule**.
- **Isolated Demo Rules:** Optional illustrative demo fixtures (`buildDemoArchitectureRuleFixtures`) carry `isDemo: true`, prefix `[DEMO FIXTURE]`, and remain disabled by default unless toggled on in UI review.

## Base-vs-Proposed Graph Comparison

When a `baseGraph` snapshot exists (for example captured before re-indexing against workspace edits, or supplied programmatically in diff tests):
- Newly added violating edges are labelled `newly_introduced`.
- Violating edges already present in `baseGraph` are labelled `existing_violation`.
- Violating edges present in `baseGraph` and removed in `proposedGraph` are surfaced as `cleared` / `removed_violation`.
- When `baseGraph` is unavailable, findings transparently state that the baseline comparison could not isolate newly introduced vs pre-existing edges.
