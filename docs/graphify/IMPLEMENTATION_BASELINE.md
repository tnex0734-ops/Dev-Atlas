# Devatless / DevAtlas — Graphify & Change Impact Intelligence: Implementation Baseline

**Recorded:** Phase Zero (prior to any source edits)  
**Branch:** `feature/graphify-change-impact` (branched from `c61e997997c1425c1964815fa1134f54c5d35803`, preserving existing working tree)

---

## 1. Existing Architecture & Stack

- **Package identity:** `dev-atlas` `v2.0.0` (`package.json`, UI branding preserves **DevAtlas** / **Devatless** editorial workspace)
- **Frontend framework & tooling:**
  - React `^18.3.1`, React DOM `^18.3.1`, TypeScript `^5.7.3` (installed `5.9.3`), Vite `^6.1.0` (`@vitejs/plugin-react-swc`), Tailwind CSS `^3.4.17`
  - UI & domain libraries: `lucide-react` `^0.475.0`, `recharts` `^3.10.1`, `clsx`, `tailwind-merge`, `jszip`, `docx-preview`, `firebase` `^12.19.0`
- **Entry point & routing:**
  - `index.html` -> `src/main.tsx` -> `src/App.tsx` (lazy-loaded views via `ProjectContext` `activeSection`)
  - Canonical section & role registry in `src/services/routeRegistry.ts` (`ROUTE_REGISTRY` and `ROLE_NAVIGATION_MATRIX`)
  - Top role bar selector (`All`, `Product`, `Design`, `Developer`, `QA / Security`, `Ops`, `Memory`) + `Sidebar.tsx`
- **Design tokens (`src/index.css`):**
  - Display font: `--font-display: "EB Garamond", Georgia, serif` (weight `400` only)
  - UI font: `--font-ui: "Figtree", system-ui, sans-serif` (weights `400`, `500`, `600`, `700`)
  - Brand surface palette: `#FAF7F2` page canvas (`--bg-page`), `#FF6039` primary accent (`--color-primary`), `#E4DDD2` structural borders, `#18181B` primary ink
- **Local dev server bridge (`server/localDevApiPlugin.ts`):**
  - Registered inside `vite.config.ts` (`localDevApiPlugin()`, `apply: 'serve'`)
  - Enforces loopback host & same-origin checks (`403` on non-loopback/cross-origin), 1 MB JSON body parser (`readJsonBody`), JSON helper (`sendJson`)
- **Firebase status:** Client SDK configured in `src/services/firebase/config.ts` (`firebase` `^12.19.0`); Firebase Storage & Cloud Functions are reported unprovisioned/undeployed in the current workspace, so local bridge endpoints and local-first state remain primary without fabricating live cloud writes.

---

## 2. Existing Relevant Features & Graphify State

1. **Graphify Types & Adapter (`src/types/graphTypes.ts`, `src/services/graph/graphifyAdapter.ts`):**
   - Already defines `CodeGraph`, `CodeGraphNode`, `CodeGraphEdge`, `GraphImpactResult`, `GraphPathResult`.
   - `adaptGraphifyJson(rawJson, projectId)` parses `graphify` (`schema_version=1`) JSON exports and enforces strict secret/cache path exclusions (`EXCLUDED_PATH_PATTERNS`: `.env*`, `node_modules/`, `dist/`, `.git/`, `graphify-out/`, `.local`, caches).
2. **Deterministic Graph Query Engine (`src/services/graph/graphQueryService.ts`):**
   - Provides `searchGraphNodes`, `getNodeNeighbors`, `computeBoundedImpact`, `findShortestPath`, `attachVerifiedProjectLinks`, `queryGraphNaturalLanguage`.
   - Uses explicit provenance tags (`extracted` / `inferred` / `user_linked`) and BFS traversal up to hop limits.
3. **Current UI (`src/components/views/KnowledgeGraphView.tsx` & `src/data/devatlasCodeGraphSeed.ts`):**
   - `KnowledgeGraphView.tsx` currently renders an SVG cluster view (capped at ~48 nodes), an accessible table toggle, a Graphify JSON upload button, basic 1-2 hop impact/path sidebars, and an `Ask DevAtlas` launcher.
   - `buildDevAtlasCodeGraph(projectId)` provides a seeded 25-node snapshot (`devatlas-seed`).
   - Route ID `'knowledge-graph'` is active across `all`, `dev`, `ops`, and `memory` role lenses.
4. **Connected Devatless Systems:**
   - `ProjectContext`: Holds workspace, `decisions` (`ADR-001`..`ADR-004`, `DEC-005`, `DEC-006` in `initialSeedData.ts`), `meetings`, `devTasks`, `securityFindings` (`SEC-SIGN-01` with `affectedFile: 'index.html'`), `sprintFeatures` (with `branchName` & `prNumber`), `contextBlocks`, `prds`, `bugs`, `incidents`, `qaTestCases`, `connectors`, and memory events.
   - `AIContext` (`src/context/AIContext.tsx`): Provides `openStudio(role)` and `sendMessage(content)` for contextual handoffs.
   - `githubService.ts`: Handles GitHub repo ingestion & deployed URL analysis (`IngestedProjectAnalysis`).
   - `groundedMemoryEngine.ts`: Deterministic memory search across project artifacts.
5. **Local Python / CLI Tooling Check (Verified Prior to Edits):**
   - `Python 3.13.14` installed; `pip show graphify` and `pip show graphifyy` both return `Package(s) not found`.
   - `graphify-out/cache/ast/...` holds only a single skipped CSS cache file (`{"nodes": [], "edges": [], "skipped": "not a shopify theme"}`); no `graphify-out/graph.json` exists.
   - Available local tools for genuine code intelligence: `typescript` Compiler API `5.9.3`, `git` `2.53.0.windows.3`, `vitest` `5.0.2`, `vite` `6.1.0`, and Node `v22` runtime via Vite dev bridge.

---

## 3. Baseline Test & Production Build Results

Recorded verbatim on untouched codebase prior to Graphify implementation edits:

- **TypeScript check (`npx tsc --noEmit`):** `0` errors.
- **Production build (`npm run build`):** Succeeded (`vite build` transformed `2582` modules in `33.69s`).
- **Vitest suite (`vitest@5.0.2`, run with `--maxWorkers=2` + `repositories.test.ts`):**
  - `18` test files passed (`91 passed | 1 skipped` — the 1 skipped test is the optional credential-gated live Google Docs test `TEST_GOOGLE_DOC_ID`, `0` failed assertions).
  - *Observed environment note:* Running `npx vitest run` with full parallel worker fan-out on this Windows machine can trigger `React.lazy` `1000ms` dynamic-import timeouts due to worker CPU contention; `--maxWorkers=2` executes reliably and deterministically.

---

## 4. Files & Services Likely to Be Affected

- **Server / Dev Bridge:**
  - `server/repoAstIndexer.ts` (new): TypeScript Compiler API AST scanner & Git metadata extractor
  - `server/graphifyDevRoutes.ts` (new): `/api/graphify/*` handlers (`status`, `index`, `graph`, `node-history`, `git-diff`, `source-snippet`, `run-tests`)
  - `server/localDevApiPlugin.ts` (extend): Register `handleGraphifyDevRoute`
- **Shared Domain Types & Services:**
  - `src/types/graphTypes.ts` (extend backward-compatibly with `GraphProvider`, `NodeHistory`, `NodeExplanation`, `ArchitectureRule`, `ChangeImpactAnalysisResult`, `MergeReadinessAssessment`, `TestSelectionPlan`, `VerificationExecutionRun`)
  - `src/services/graph/graphProvider.ts` (new): `GraphifyLocalProvider`, `GraphifyMCPProvider`, `GraphArtifactProvider`, `DemoGraphProvider`
  - `src/services/graph/architectureRuleEngine.ts` (new): ADR-backed rule extraction, human approval state, deterministic dependency rule evaluation, base-vs-proposed violation delta
  - `src/services/graph/changeImpactEngine.ts` (new): Reverse-dependency BFS w/ cycle safety & shortest paths, threshold-based risk classification, test impact selection w/ full-suite fallback, project/feature mapping, deterministic merge readiness assessment, node intelligence & handoffs
- **UI & Context Integration:**
  - `src/components/graph/*` (new modular workspace panels)
  - `src/components/views/KnowledgeGraphView.tsx` (redesign around `Graphify Explorer`, `Change Impact Studio`, `Verification & History`, preserving all existing graph & table affordances)
  - `src/components/views/RoleHomeView.tsx` (optional quick entry into Change Impact Studio inside Developer role home)
- **Tests & Docs:**
  - `src/__tests__/changeImpactAlgorithms.test.ts` (new)
  - `src/__tests__/graphProvidersAndUi.test.tsx` (new)
  - `docs/graphify/*.md` (12 architecture, algorithm, rule, security, setup, limitations, demo & report documents)

---

## 5. Known Baseline Limitations & Integration Risks

1. **Upstream Python `graphify` CLI absent in environment:** Because `graphifyy` is not installed in Python here, the live real-repo graph uses a genuine **TypeScript Compiler AST + Git Indexer** (`local-ts-ast`) through the local dev bridge, while preserving full compatibility with `graphify` (`schema_version=1`) `graph.json` artifacts and optional `graphify` CLI / MCP bridges when installed.
2. **No backend Git/AST in static browser-only preview:** In static production builds (`vite preview`) without the Vite dev bridge, local Git history, working-tree diffs, and Vitest test execution report `Unavailable` honestly rather than fabricating results.
3. **Preservation risk:** Existing `adaptGraphifyJson`, `graphQueryService` exports, `consolidationAndIntelligence.test.ts` assertions, role routes (`ROUTE_REGISTRY`), and `All` capability discovery must remain 100% backward-compatible.
4. **Vitest shell security risk:** Running impact-selected tests from the UI must strictly allowlist configured scripts/test paths (`shell: false`, argument arrays, path traversal rejection, explicit approval) so user/AI inputs can never invoke arbitrary shell commands.

---

## 6. Proposed Integration Points

- Keep `'knowledge-graph'` as the canonical Developer & Engineering route in `routeRegistry.ts` and `App.tsx`, housing **Graphify Explorer**, **Change Impact Studio**, and **Verification & History** together.
- Connect Change Impact target selectors directly to `ProjectContext` `sprintFeatures` (branches/PRs), `devTasks`, `decisions`, `securityFindings`, and real Git refs/diffs from `/api/graphify/git-diff`.
- Connect Node Intelligence and Change Impact handoffs directly into `AIContext.openStudio('dev')` / `sendMessage(...)` without duplicating Prompt Studio.
