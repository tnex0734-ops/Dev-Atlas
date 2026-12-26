# Engineering Algorithms Specification

All five algorithms live in `src/services/graph/changeImpactEngine.ts` and `src/services/graph/architectureRuleEngine.ts`. None delegate truth decisions to an LLM.

## Algorithm 1 — Reverse-Dependency Impact Traversal (`traverseReverseDependencyImpact`)

1. Resolve target files, line-hunk ranges, renames (`oldPath`), and explicit `nodeId`s into concrete seed nodes (`resolveTargetSeeds`), while recording unresolved paths in `unmappedFiles`.
2. Build relation-normalized reverse adjacency lists:
   - Edges of type `imports`, `imports_from`, `calls`, `references`, `extends`, `implements`, `uses`, and `tests` mean `sourceNodeId` depends on `targetNodeId`, so changing `target` traverses backward to `source`.
   - Edges of type `defines` (`File -> Symbol`) propagate in both directions so changing a file affects its symbols and changing a symbol reaches its owning file and external callers.
3. Run queue-based Breadth-First Search (BFS) with a `visited` set (`seedIds` pre-seeded) to handle circular imports cleanly, prevent infinite loops, deduplicate nodes, and retain the exact shortest `causeChain` (`ImpactCauseHop[]`) for every affected node across full depth.
4. Classify each impacted node as `direct` (`distance === 1`), `transitive` (`distance >= 2`), `entry-point` (`src/App.tsx`, `src/main.tsx`, `server/localDevApiPlugin.ts`, `src/components/views/*`), or `test`.

## Algorithm 2 — Deterministic Change Risk Classification (`classifyChangeRisk`)

Evaluates explicit factors against `RISK_THRESHOLDS` (no fabricated failure percentages):
- **HIGH**: Confirmed blocking architecture violation, failed latest verification run, `>= 5` direct dependants, `>= 12` total impacted production nodes, or zero mapped tests for a code target.
- **MEDIUM**: `>= 2` medium-severity factors or cross-module spread (`>= 4` impacted production nodes or `>= 2` affected modules), critical layer reach (`Context & State`, `Security Module`, `Domain Services`, `Graphify Engine`, `App Entry & Core`, `Local Dev Bridge`), stale graph, or unmapped source files.
- **LOW**: Few directly affected modules, zero confirmed/potential rule violations, mapped passing verification, and current graph state. Even `LOW` explicitly discloses that static checks cannot prove defect-free runtime behavior.

## Algorithm 3 — Test Impact Selection (`selectImpactedTests`)

Inspects `tests`, `imports`, and `references` edges originating from `node.type === 'test'` toward any seed node or impacted production node. Always triggers `fullSuiteFallbackRequired = true` if the graph is stale, non-live (`demo`/`unavailable`), contains unmapped source files, contains unresolved deletions/renames, touches root configuration/security rules (`index.html`, `package.json`, `vite.config.ts`, `tsconfig*.json`, `firestore.rules`), or yields zero mapped tests for a code target.

## Algorithm 4 — Architecture Guard (`evaluateArchitectureGuard`)

Checks edges in `proposedGraph` against accepted human-approved `ArchitectureRule` definitions derived from `ProjectDecision` records or manual approval. When `baseGraph` is supplied, diffs edge signatures (`sourceNodeId|type|targetNodeId`) to label findings `newly_introduced`, `existing_violation`, or `removed_violation`.

## Algorithm 5 — Grounded Node Intelligence (`buildNodeExplanation`)

Combines AST callers, callees, external boundaries, Git commit/line history, source error-handling checks (`try`/`catch`/`throw`), and mapped tests while separating `verifiedFacts` (with `file:line` citations), `inferredInsights`, and `unknownGaps`.
