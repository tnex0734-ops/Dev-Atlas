# DevAtlas (`dev-atlas`) — Complete Project Context & Path Reference

> **Purpose:** Single source of truth for repository layout, routes, role lenses, providers, Graphify & Meeting/Incident intelligence pipelines, configuration boundaries, verification commands, and demo entry points.

---

## 1. Repository & Branch Context

- **Product Name:** DevAtlas (`package.json` name: `dev-atlas`, version `2.0.0`)
- **Workspace Root:** `c:\Users\TNEX\OneDrive\Desktop\SNIST`
- **Upstream Git Remote (`origin`):** `https://github.com/tnex0734-ops/Dev-Atlas.git` (`origin/main`)
- **Active Branch:** `feature/devatless-revamp`
- **Related Local Branches:**
  - `main`
  - `feature/meeting-intelligence-thinksprint` (Meeting Intelligence implementation)
  - `feature/devatless-revamp` (Shell consolidation, Knowledge Graph, Engineering Intelligence, UI & typography revamp)

---

## 2. Tech Stack, Build & Commands

| Layer | Technology / Version (`package.json`) | Config / Entry File |
| :--- | :--- | :--- |
| UI Framework | React `^18.3.1`, React DOM `^18.3.1` | `src/main.tsx`, `src/App.tsx` |
| Language | TypeScript `^5.7.3` (`strict: true`, `@/*` -> `src/*`) | `tsconfig.json`, `tsconfig.node.json` |
| Bundler | Vite `^6.1.0` (`@vitejs/plugin-react-swc`) | `vite.config.ts`, `index.html` |
| Styling | Tailwind CSS `^3.4.17`, PostCSS `^8.5.2`, `clsx`, `tailwind-merge` | `tailwind.config.js`, `postcss.config.js`, `src/index.css` |
| Typography | **EB Garamond** (`400` regular display titles/sections) + **Figtree** (`400`–`700` interface/body/nav/labels) + `ui-monospace` (`tabular-nums` for code/IDs) | `index.html`, `src/index.css`, `tailwind.config.js` |
| Icons & Charts | `lucide-react` `^0.475.0`, `recharts` `^3.10.1` | Manual chunks in `vite.config.ts` |
| Backend / Auth / DB | `firebase` `^12.19.0`, Cloud Functions 2nd Gen | `firebase.json`, `functions/src/index.ts`, `src/services/firebase/` |
| Hosting / Rewrites | Vercel SPA (`npm run build` -> `dist`) / Firebase Hosting | `vercel.json`, `firebase.json` |
| Tests | Vitest `^5.0.2`, `@testing-library/react` `^16.3.3`, `jsdom` `^29.1.1` | `vite.config.ts`, `src/__tests__/` |

### Package Scripts (`package.json`)
- `npm run dev` — Start Vite dev server (default port `5173`, e.g. `http://localhost:5173/`)
- `npm run build` — Run TypeScript type check + Vite production bundle (`tsc && vite build` -> `dist/`)
- `npm run preview` — Serve built `dist/` locally
- `npm test` — Run all Vitest tests once (`vitest run`)
- `npm run test:watch` — Interactive Vitest watch mode (`vitest`)
- `npm run emulators` — Start Firebase Emulator Suite (`firebase emulators:start`)

> **Windows PowerShell Note:** On Windows PowerShell 5.1, use `;` with `$LASTEXITCODE` instead of `&&` / `||` when chaining CLI commands.

---

## 3. Environment, Security & Git Exclusions

- **Client Env Template:** `.env.example`
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
  - `VITE_USE_FIREBASE_EMULATORS` (`false` by default; `true` points client at local Firebase emulators on ports Auth `9099`, Functions `5001`, Firestore `8080`, Storage `9199`, Emulator UI `4000`)
- **Server-Side Secrets (Cloud Functions Only — Never in Client Env):**
  - Configured via `firebase functions:secrets:set <KEY>`: `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `GITHUB_TOKEN`
- **Security Rules:** `firestore.rules`, `firestore.indexes.json`, `storage.rules`
- **Git Exclusions (`.gitignore`):**
  - `node_modules`, `dist`, `dist-test`, `dist-ssr`, `*.local`
  - `.env`, `.env.local`, `.env.*.local`
  - `graphify-out/`, `.graphify*`, `graphify_cache/`, `.venv/`, `venv/`

---

## 4. Application Shell, Providers & Role Lens Architecture

### Provider Hierarchy & Shell (`src/App.tsx`)
1. `ProjectProvider` (`src/context/ProjectContext.tsx`) — Workspace selection, active `NavSection` & `RoleType`, URL sync (`?role=...&section=...`), seeded/Firestore state, `updateMeeting`, toast notifications, and `localStorage` fallback.
2. `AuthProvider` (`src/context/AuthContext.tsx` via `AuthBridge`) — Firebase Auth state + project membership role verification.
3. `AIProvider` (`src/context/AIContext.tsx`) — Contextual `Ask DevAtlas` drawer state, chat history, provider config (`OpenRouter`, `OpenAI`, `Groq`), and workspace grounding.
4. **Global Chrome & Drawers:**
   - `Header` (`src/components/layout/Header.tsx`) — Workspace switcher, **7 top role lens tabs** (`All`, `Product`, `Designer`, `Developer`, `QA`, `Operations`, `Memory`), search/palette trigger, auth/controls, and **Ask DevAtlas** button.
   - `Sidebar` (`src/components/layout/Sidebar.tsx`) — 7 primary navigation destinations + active lens indicator + legacy breadcrumb fallback.
   - `CommandPalette` (`src/components/common/CommandPalette.tsx`) — `Cmd/Ctrl+K` quick launcher indexing all `ROUTE_REGISTRY` routes, memory records, role lenses, and workspaces.
   - `AIStudioDrawer` (`src/components/ai/AIStudioDrawer.tsx`) & `AIFloatingButton` (`src/components/ai/AIFloatingButton.tsx`) — Context-scoped AI assistant + Prompt Compiler shortcut.
   - `MemoryDrawer` (`src/components/memory/MemoryDrawer.tsx`) — Persistent project rationale drawer.

### Role Lens & Sidebar Navigation Semantics
- Role tabs (`all` | `pm` | `designer` | `dev` | `qa` | `ops` | `memory`) act as **perspective lenses inside ONE project workspace** — switching roles never changes `activeWorkspace`.
- Left sidebar routes are derived from `ROLE_NAVIGATION_MATRIX` in `src/services/routeRegistry.ts`. `All` exposes `All Capabilities` and all 40 routes; specialist roles show only role-relevant tabs.
- When switching roles, the active section stays open if present in the new role's allowlist (`isSectionAllowedForRole`), otherwise navigates to that role's default landing route (`overview`). Direct navigation outside the allowlist redirects with `"This section is not in the current role view"`.
- On **Home** (`overview`): `all` renders the full existing `OverviewView` showcase intact; specialist roles render `RoleHomeView` (`src/components/views/RoleHomeView.tsx`) featuring a role-specific `NeedsAttentionCard` and bespoke SVG illustration (`public/action-cards/*.svg`, `ActionCardVisual.tsx`).
- On **Memory / Meetings**: Role tabs default-filter `MeetingsView` (`MeetingListPanel.tsx`) to role-relevant meetings and update the highlight banner without duplicating meeting records.
- In authenticated mode (`AuthContext.tsx`), backend `projectRole` controls authorized lenses (`allowedRoleLenses`); demo profiles expose all 7 lenses freely.

---

## 5. Complete Route Map (`src/services/routeRegistry.ts` — 40 Routes)

### 7 Primary Sidebar Destinations
| Route ID (`NavSection`) | Label | Primary Component | Purpose |
| :--- | :--- | :--- | :--- |
| `overview` | Home | `OverviewView` (`all`) / `RoleHomeView` (other lenses) | Workspace showcase or role-specific actionable signals |
| `projects` | Projects | `ProjectsHubView` | Unified PRDs, Validation Studio, Kanban tasks, signals, roadmap, health |
| `memory` | Memory | `MemoryHubView` | Shared Meeting Intelligence, Memory Timeline, ADRs, Second Brain, Context Blocks |
| `knowledge-graph` | Knowledge Graph | `KnowledgeGraphView` | Graphify AST code graph, node provenance, impact paths, accessible table |
| `engineering-intel` | Engineering Intelligence | `EngineeringIntelligenceView` | Unified QA, Security, Bugs & Incidents lifecycle (hypothesis vs verified RCA) |
| `sources` | Sources | `SourcesView` | Connectors, transcript ingestion, File Vault, honest integration readiness |
| `all-capabilities` | All Capabilities | `AllCapabilitiesView` | Searchable directory of all 40 primary and preserved legacy routes |

### 33 Preserved Legacy & Specialized Routes (`src/App.tsx` + `routeRegistry.ts`)
- **Projects / Product / Design / Eng Consolidated (`consolidatedInto: 'projects'`):**
  - `product-health` -> `src/components/views/ProductHealthView.tsx`
  - `roadmap` -> `src/components/views/RoadmapView.tsx`
  - `features` -> `src/components/views/FeaturesView.tsx`
  - `requirements` -> `src/components/views/RequirementsView.tsx`
  - `feedback` -> `src/components/views/FeedbackHubView.tsx`
  - `user-issues` -> `src/components/views/UserIssuesView.tsx`
  - `feature-requests` -> `src/components/views/FeatureRequestsView.tsx`
  - `insights` -> `src/components/views/InsightsView.tsx`
  - `research` -> `src/components/views/ResearchSessionsView.tsx`
  - `findings` -> `src/components/views/ResearchView.tsx`
  - `user-patterns` -> `src/components/views/UserPatternsView.tsx`
  - `validation` -> `src/components/views/ValidationStudioView.tsx`
  - `designs` -> `src/components/views/DesignLibraryView.tsx`
  - `figma` -> `src/components/views/FigmaSpecsView.tsx`
  - `reviews` -> `src/components/views/DesignReviewsView.tsx`
  - `tasks` -> `src/components/views/DevTasksView.tsx`
  - `dev-features` -> `src/components/views/DevFeaturesView.tsx`
  - `builds` -> `src/components/views/BuildsSandboxView.tsx`
- **Memory & Decisions Consolidated (`consolidatedInto: 'memory'`):**
  - `meetings` -> `src/components/views/MeetingsView.tsx`
  - `project-memory` -> `src/components/views/ProjectMemoryView.tsx`
  - `decisions` -> `src/components/views/DecisionsLogView.tsx`
  - `notes` -> `src/components/views/SecondBrainView.tsx`
  - `context` -> `src/components/views/ContextBlocksView.tsx`
- **QA, Security & Operations Consolidated (`consolidatedInto: 'engineering-intel'`):**
  - `security` -> `src/components/views/SecurityCommandCenterView.tsx`
  - `qa-status` -> `src/components/views/QAStatusView.tsx`
  - `bugs` -> `src/components/views/BugTrackerView.tsx`
  - `release-readiness` -> `src/components/views/ReleaseReadinessView.tsx`
  - `releases` -> `src/components/views/ReleasesView.tsx`
  - `incidents` -> `src/components/views/IncidentsView.tsx`
  - `maintenance` -> `src/components/views/MaintenanceView.tsx`
- **Sources Consolidated (`consolidatedInto: 'sources'`):**
  - `connectors` -> `src/components/views/ConnectorsView.tsx`
  - `files` -> `src/components/views/FileVaultView.tsx`
- **AI / Context Tools (`group: 'All Capabilities'`):**
  - `prompts` -> `src/components/views/PromptGeneratorView.tsx` (also surfaced via `AIStudioDrawer`)

---

## 6. Key Subsystems & File Paths

### A. Meeting Intelligence (`src/components/views/MeetingsView.tsx`)
- **UI Components (`src/components/meetings/`):**
  - `MeetingListPanel.tsx` — Search, filters (date, participant, type, processing status), `DEMO DATA` badge
  - `CreateMeetingModal.tsx` — Manual entry, transcript paste, `.txt/.md/.vtt/.srt/.json` upload, honest integration readiness notice
  - `MeetingDetailView.tsx` — Tabs: `overview`, `transcript`, `speakers`, `decisions`, `actions`, `report` + inline human editing
  - `TranscriptTab.tsx` — Speaker-wise segments, search, timestamp jump & highlight
  - `SpeakersTab.tsx` — Speaker-by-speaker contributions grounded in segments
  - `DecisionsTab.tsx` — Confirmed decisions vs. suggestions/proposals vs. unresolved matters
  - `ActionItemsTab.tsx` — Assigned vs. suggested vs. unassigned actions (no invented owners/deadlines)
  - `MeetingReportTab.tsx` — Full 10-section report with copy & export
  - `meetingUiHelpers.ts` — Formatting, clipboard helpers, status variants
- **Services & Seed:**
  - `src/services/meetingIntelligenceService.ts` — 11-stage deterministic + optional LLM pipeline (`analyzeMeetingTranscript`, `analyzeMeetingWithAI`, `recomputeReportFromEditedMeeting`)
  - `src/services/meetingExportService.ts` — Section & Markdown/printable report formatting
  - `src/data/demoMeetingData.ts` — Synthetic `MTG-DEMO-01` (*Onboarding Flow Simplification & Responsive Validation*, 4 roles: Sarah/PM, Rahul/Eng Lead, Ananya/UX, Kiran/QA)
  - `src/data/meetingIntelligenceDemoData.ts` — Six role-focused `DEMO DATA` meetings (`DEMO-MTG-PM-001`, `DEMO-MTG-DES-001`, `DEMO-MTG-DEV-001`, `DEMO-MTG-QA-001`, `DEMO-MTG-OPS-001`, `DEMO-MTG-MEM-001`), `DEMO_MEETING_PROJECTS`, and `MEETING_SPEAKERS` adapted from `data/meeting_demo_transcripts.json`
  - `src/services/repositories/meetingRepository.ts` — Firestore persistence + local fallback

### A2. Role Needs Attention Cards (`src/components/views/RoleHomeView.tsx`)
- `src/services/actionCenterService.ts` — Pure, non-fabricating `buildRoleNeedsAttentionData()` pulling real prioritized records per role (`pm`, `designer`, `dev`, `qa`, `ops`, `memory`)
- `src/components/action-cards/NeedsAttentionCard.tsx` — Shared card UI with title, explanation, primary CTA, up-to-3 items, loading/error/empty states
- `src/components/action-cards/ActionCardVisual.tsx` + `public/action-cards/*.svg` — 6 bespoke vector SVG illustrations matching `#FAF7F2` / `#161616` / `#FF6039` tokens (`product-feedback-flow.svg`, `design-validation-pins.svg`, `developer-dependency-map.svg`, `qa-test-matrix.svg`, `operations-incident-timeline.svg`, `memory-provenance-lineage.svg`)

### B. Knowledge Graph & Graphify Integration (`src/components/views/KnowledgeGraphView.tsx`)
- **Upstream Inspected:** `https://github.com/Graphify-Labs/graphify` (`v8`), `graphifyy==0.9.133`, `Apache-2.0`, `schema_version: 1`, `GRAPHIFY_BACKEND=none` (`--code-only`), `GRAPHIFY_QUERY_LOG_DISABLE=1`.
- **Contracts & Services:**
  - `src/types/graphTypes.ts` — `CodeGraph`, `CodeGraphNode`, `CodeGraphEdge`, `CodeGraphMetadata`, `GraphExtractionState` (`extracted` | `inferred` | `user-linked`), bounded impact & path types
  - `src/services/graph/graphifyAdapter.ts` — `adaptGraphifyJson()` validating `schema_version=1`, stripping `.env*`, `node_modules/`, `dist/`, `build/`, `.git/`, `graphify-out/`, `.venv/` paths, parsing `L<start>-L<end>` provenance, separating `EXTRACTED` vs `INFERRED` edges
  - `src/services/graph/graphQueryService.ts` — `searchGraphNodes`, `getNodeNeighbors`, `computeBoundedImpact`, `findShortestPath`, `queryGraphNaturalLanguage`, `attachVerifiedProjectLinks`
  - `src/data/devatlasCodeGraphSeed.ts` — `buildDevAtlasCodeGraph()` (25 verified `src/` AST nodes across 6 subsystem clusters; upload any local `graphify-out/graph.json` in UI to explore full graph)
- **Out-of-Repo Scratch Tooling (Not Committed):**
  - Scratch Python venv (`graphifyy==0.9.133`): `C:\Users\TNEX\.gemini\antigravity\brain\07d23fbf-c0d9-415e-8442-254fdc12f845\scratch\graphify_venv`
  - Full `src/` extraction output (753 nodes, 2,345 links, 40 communities): `C:\Users\TNEX\.gemini\antigravity\brain\07d23fbf-c0d9-415e-8442-254fdc12f845\scratch\graphify_sample\full_src_graph.json`
  - Local ignored caches inside repo: `graphify-out/` and `src/graphify-out/` (gitignored via `graphify-out/`)

### C. Incident / Engineering Intelligence (`src/components/views/EngineeringIntelligenceView.tsx`)
- `src/types/incidentTypes.ts` — `IncidentRecord`, `IncidentCategory` (`QA` | `Security` | `Runtime` | `Deployment` | `Integration` | `Other`), `IncidentLifecycleStage`, `IncidentPreventiveAction`, `IncidentTimelineEntry`
- `src/services/incidentIntelligenceService.ts` — `buildUnifiedIncidents()` & `computeActionableIncidentStats()` combining QA tests (`QA-TC-001`..`004`), Security findings (`SEC-SIGN-01`), Bug items (`BUG-SIGN-01`), and Runtime incidents with separate AI hypotheses vs. human-confirmed root causes, retesting, and preventive guardrails.

### D. AI, Memory & Security Modules
- **AI & Grounding:** `src/services/aiService.ts`, `src/services/groundedMemoryEngine.ts`, `src/services/contextRetriever.ts`, `src/services/linkResolver.ts`, `src/data/roleAIConfigs.ts`, `src/types/aiTypes.ts`, `src/components/ai/*`
- **Security Gate:** `src/security/types.ts`, `src/security/services/securityGate.ts`, `src/security/services/securityMetrics.ts`, `src/security/services/securityService.ts`, `src/security/adapters/*` (`DemoSecurityAdapter.ts`, `SecurityScannerAdapter.ts`, `StrixSecurityAdapter.ts`, `VulnClawSecurityAdapter.ts`)
- **Connectors & GitHub:** `src/services/connectorService.ts`, `src/services/githubService.ts`
- **Firebase & Repositories:** `src/services/firebase/` (`auth.ts`, `config.ts`, `functionsClient.ts`, `storage.ts`), `src/services/repositories/` (`aiRepository.ts`, `decisionRepository.ts`, `domainRepositories.ts`, `fileRepository.ts`, `meetingRepository.ts`, `memoryRepository.ts`, `projectRepository.ts`, `taskRepository.ts`)

---

## 7. Complete Directory Tree (Tracked & Workspace Source Paths)

- **Root:** `.env.example`, `.firebaserc`, `.gitignore`, `DESIGN.md`, `context.md`, `firebase.json`, `firestore.indexes.json`, `firestore.rules`, `index.html`, `LICENSE`, `package.json`, `package-lock.json`, `postcss.config.js`, `README.md`, `skills-lock.json`, `storage.rules`, `tailwind.config.js`, `tsconfig.json`, `tsconfig.node.json`, `vercel.json`, `vite.config.ts`
- **Agent Rules & Skills (`.agents/`):**
  - `.agents/SKILLS_INDEX.md`
  - `.agents/rules/devatless-design-engineering-guardrails.md`
  - `.agents/rules/devatless-product-guardrails.md`
  - `.agents/skills/` (`baseline-ui`, `create-design-md`, `enterprise-product-design`, `fixing-accessibility`, `fixing-motion-performance`, `graphify-knowledge-engine`, `gravitas`, `hallmark`, `improve-ui`, `incident-intelligence`, `interaction-accessibility-qa`, `meeting-intelligence`, `product-architecture`, `react-frontend-engineering`, `stageshow`, `ui-skills-root`)
- **Documentation (`docs/`):**
  - Architecture & Firebase: `docs/deployment.md`, `docs/firebase-architecture.md`, `docs/firestore-schema.md`, `docs/security.md`, `docs/testing.md`
  - Revamp & Feature Specs: `docs/PRODUCT_DIRECTION.md`, `docs/INFORMATION_ARCHITECTURE.md`, `docs/FEATURE_CONSOLIDATION_MAP.md`, `docs/DESIGN_DIRECTION.md`, `docs/MEETING_INTELLIGENCE_SPEC.md`, `docs/GRAPHIFY_INTEGRATION_PLAN.md`, `docs/INCIDENT_INTELLIGENCE_SPEC.md`, `docs/DEMO_AND_ACCEPTANCE_CHECKLIST.md`, `docs/RESEARCH_AND_REFERENCE_LINKS.md`
- **Cloud Functions (`functions/`):** `functions/package.json`, `functions/package-lock.json`, `functions/tsconfig.json`, `functions/src/index.ts`, `functions/lib/index.js`
- **Assets & Scripts:** `public/*.webp|png`, `src/assets/*.webp|png`, `scripts/optimize_assets.py`, `scripts/seedFirestore.ts`
- **Tests (`src/__tests__/`):**
  - `src/__tests__/connectorService.test.ts`
  - `src/__tests__/consolidationAndIntelligence.test.ts`
  - `src/__tests__/groundedMemoryEngine.test.ts`
  - `src/__tests__/linkResolver.test.ts`
  - `src/__tests__/meetingIntelligence.test.ts`
  - `src/__tests__/meetingsView.test.tsx`
  - `src/__tests__/repositories.test.ts`
  - `src/__tests__/roleActionCardsAndMeetings.test.tsx`
  - `src/__tests__/shellAndRoles.test.tsx`

---

## 8. Verified Test, Build & Runtime Status

- **Vitest (`npm test`):** 9 test files passed, 59 tests passed (0 failed, 0 skipped). Firestore emulator/cloud listener logs `PERMISSION_DENIED` in offline `jsdom` cleanly while falling back to seeded/local state.
- **Type Check & Production Build (`npm run build`):** `tsc` passes with 0 errors; `vite build` bundles 2,311 modules into `dist/`.
- **Known Environment Notes:**
  - Live Chrome DevTools automated control requires enabling remote debugging (`chrome://inspect/#remote-debugging` generating `C:\Users\TNEX\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). Without it, preview/dev URLs (such as `http://localhost:5173/`) should be opened manually in a browser.
  - Meet/Zoom/Teams OAuth and live audio/video transcription are not configured; browser-local transcript paste/upload works end-to-end.

---

## 9. Quick Hackathon Demo Reference

1. **Home (`?role=all&section=overview`)** -> Shows full existing `OverviewView` (`Project Progress & Delivery`).
2. **Developer -> Knowledge Graph (`?role=dev&section=knowledge-graph`)** -> Inspect `ctx-project` / `svc-meeting-intel`, run 2-hop impact traversal (`comp-meeting-detail`), shortest path (`mod-app` -> `svc-ai`), or switch to **QA** top role tab without resetting route/workspace (`Signals Lab Core Platform`).
3. **Memory -> Meeting Intelligence (`?role=pm&section=memory`)** -> Open `MTG-DEMO-01`, inspect speaker transcripts (`10:02` Sarah -> `10:04` Rahul -> `10:06` Ananya -> `10:09` Kiran), confirmed vs proposed decisions, unresolved Enterprise Security SSO blocker, action items, and 10-section export.
4. **Engineering Intelligence (`?role=qa&section=engineering-intel`)** -> Inspect `SEC-SIGN-01`, `BUG-SIGN-01`, `QA-TC-001`..`004` (hypothesis vs human-verified root cause, retest, prevention).
5. **Sources & All Capabilities (`sources`, `all-capabilities`)** -> Honest capability inventory and full 40-route searchable directory.
