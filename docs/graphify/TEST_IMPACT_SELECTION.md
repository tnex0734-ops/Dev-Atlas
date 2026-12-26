# Test Impact Selection & Allowlisted Vitest Execution

## Selection Strategy (`selectImpactedTests`)

1. Collect all seed nodes plus every reachable production node identified by reverse-dependency BFS (`traverseReverseDependencyImpact`).
2. Locate every `test` node (`src/__tests__/*`) connected via `tests`, `imports`, or `references` edges to those production nodes, plus any test file directly modified in the changeset.
3. Deduplicate `testFilePath` entries while retaining `selectionReason`, `relatedProductionLabel`, and exact edge `evidence`.

## Mandatory Full-Suite Fallback Safety Conditions

`fullSuiteFallbackRequired` is forced `true` whenever **any** of these hold:
- `graph.metadata.isStale` or `providerStatus.isStale` is true (stale index relative to HEAD or dirty working tree).
- `providerStatus.truthStatus` is `'demo'` or `'unavailable'`.
- Any non-documentation changed file (`unmappedFiles`) cannot be resolved in the graph.
- Any file has status `'deleted'` or `'renamed'` that cannot resolve reliably in the graph.
- Root config or security rules changed (`index.html`, `package.json`, `vite.config.ts`, `tsconfig*.json`, `firestore.rules`, `storage.rules`).
- Zero mapped test suites exist despite source code changes.

## Allowlisted Execution Controls (`server/graphifyDevRoutes.ts`)

1. Client UI displays the exact previewed command (`vitest run --maxWorkers=2 ...`) and disables **Run Affected Tests** / **Run Full Suite** until the explicit human confirmation checkbox is checked (`approved: true`).
2. Server route `/api/graphify/run-tests` enforces `approved === true` (`403` otherwise), validates every path against `^src\/__tests__\/[A-Za-z0-9_.\-/]+\.(test|spec)\.(ts|tsx|js|jsx)$` (no `..`), verifies existence inside `rootDir`, and spawns `process.execPath` running `node_modules/vitest/vitest.mjs` with `shell: false`.
3. Enforces `180s` execution timeout, `32KB` bounded stdout/stderr capture, active process cancellation (`/api/graphify/cancel-tests`), and binds `VerificationExecutionRun` records directly to the repository `commitSha`.
