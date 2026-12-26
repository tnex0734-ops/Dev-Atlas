---
name: graphify-knowledge-engine
description: Use when researching, installing, adapting, querying, or displaying Graphify codebase knowledge graphs in Devatless, including provenance, dependencies, and change impact.
---

# Graphify Knowledge Engine Skill

## Mission
Integrate Graphify as an evidence-bearing code-knowledge engine behind a Devatless-owned adapter. Do not make the app depend directly on Graphify-specific UI or output formats.

## Verify upstream first
- Read https://github.com/Graphify-Labs/graphify and the current docs.
- Verify current version, licence notices, install procedure, Antigravity integration behavior, supported languages/inputs, output schema, dependencies, privacy behavior, query logging, and generated files.
- The upstream README currently documents `graphify antigravity install`; verify the command for this environment before running it.
- Inspect installer changes before accepting.
- The Antigravity skill install is for the coding agent; it does not by itself create a runtime graph inside the shipped Devatless product.

## Safe defaults
- Start with code-only local extraction.
- Exclude secrets, env files, dependencies, build output, caches, generated code, binaries, and user-private documents.
- Do not send code or project documents to hosted Graphify or an external model without explicit approval.
- Verify query log locations and disable/redirect if required by privacy policy.
- Pin/record the tool version and installation method.

## Adapter architecture
- Create a typed graph adapter/service.
- Convert upstream nodes/edges to Devatless graph entities in one place.
- Preserve stable IDs, project ID, source path, symbol, line ranges, revision, extraction time, edge type, extraction state, and confidence only where supported.
- Distinguish extracted, inferred, and user-confirmed relationships.
- Do not connect graph nodes to meetings, decisions, tasks, or incidents without source identifiers or human confirmation.
- Handle stale/partial graph state and extraction errors.

## High-value query functions
- Explain symbol/module.
- Find callers/importers/dependants.
- Find tests for a component.
- Show bounded impact of a change.
- Trace a relationship path.
- Link code to a decision/document only when verified.

## UI requirements
- Search and filter.
- Clustered/bounded graph view.
- Selected node detail with source provenance.
- Impact/path result list.
- Accessible non-graph list/tree/table view.
- Clear stale, unavailable, inferred, and no-evidence states.

## Do not
- Assume graph output schema without inspecting real output.
- Query entire large graphs for every interaction.
- show inferred links as facts.
- expose source excerpts to unauthorised users.
- commit generated graph caches or sensitive graph data by default.
