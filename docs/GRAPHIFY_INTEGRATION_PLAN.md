# Graphify Integration Plan

## Upstream reference

- Repository: https://github.com/Graphify-Labs/graphify
- Upstream README currently documents `graphify antigravity install` for Google Antigravity.
- Upstream describes local AST-based code extraction, graph queries/paths/explanations, graph export, and an MCP option. Verify the current README and docs before using any command because upstream behavior and supported formats can change.

## Do not confuse two different integrations

1. **Antigravity skill/agent integration:** teaches Antigravity how to build/query the local graph while coding. This is developer tooling.
2. **Devatless runtime integration:** makes the project's code graph available inside the shipped Devatless application to its users.

Installing the first does not automatically implement the second. Devatless needs its own adapter, data flow, access control, and UI.

## Safe adoption sequence

1. Inspect upstream source, licence notices, package/version, dependencies, install script, supported formats, generated output schema, privacy docs, and query logging.
2. Confirm the Antigravity-specific install behavior and required Python/runtime environment.
3. Review installer changes before accepting them.
4. Run code-only extraction locally first, with clear source-root exclusions for secrets, dependencies, build output, generated files, caches, and private files.
5. Do not send source code, private docs, or customer information to a hosted service or model without explicit approval.
6. Inspect the generated graph/report and verify representative nodes/edges against source files.
7. Build a versioned Devatless adapter that maps current Graphify output into a typed internal model.
8. Add a bounded query/impact service and UI.
9. Add tests for mapping, provenance, stale graph handling, missing symbols, and permission boundaries.

## Internal graph contract (suggested)

### Node
- `id`: stable internal ID
- `projectId`
- `type`: repository, package, module, file, class, function, method, API, database entity, test, document, decision, meeting, task, incident, release
- `label`
- `description?`
- `sourcePath?`
- `symbol?`
- `lineStart?`, `lineEnd?`
- `extractionState`: extracted | inferred | user-linked
- `confidence?` (only where the source provides or the system computes a documented confidence)
- `sourceRevision?`
- `indexedAt`

### Edge
- `id`, `projectId`, `sourceNodeId`, `targetNodeId`
- `type`: imports, calls, contains, reads, writes, tests, documents, decided-in, implements, impacts, caused-by, mitigated-by, released-in, related-to
- `extractionState`: extracted | inferred | user-confirmed
- `sourcePath?`, `lineStart?`, `lineEnd?`
- `evidence?`
- `confidence?`

Only create edges that are supported by code extraction, a source record, or an explicit human-confirmed link. Never infer that a meeting caused a code change merely because their timestamps are close.

## Query and UX

Support a small set of high-value questions first:
- What is this module responsible for?
- What imports/calls this symbol?
- What could be affected if I change this file/function?
- Which tests cover this module?
- Which decision or document explains this architecture? (Only when linked by evidence.)

Show a bounded subgraph plus a list/table alternative. Every code-derived result should link to a path/symbol/line location when possible. Clearly label inferred links and stale graph status.

## Privacy note

The Graphify upstream README describes local processing for code extraction and optional processing paths for non-code sources. It also documents local query logs. Verify current details and configure according to the project's privacy requirements. Do not state that all data is local or that there are no logs unless the exact chosen mode and configuration establish that.
