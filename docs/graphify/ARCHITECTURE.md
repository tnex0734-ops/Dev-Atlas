# Graphify & Change Impact Intelligence — Architecture

## 1. System Overview

DevAtlas integrates Graphify & Change Impact Intelligence directly inside the existing Developer workspace (`activeSection = 'knowledge-graph'`) without introducing a parallel shell, router, or AI provider.

```
[ Browser React Workspace ]
  KnowledgeGraphView (Explorer | Impact Studio | Verification Log)
    ├── ProjectContext (decisions, tasks, features, bugs, incidents, security, meetings, memoryEvents)
    ├── AIContext (openStudio, sendMessage handoffs)
    ├── changeImpactEngine.ts (Algorithms 1-5 + Merge Readiness)
    ├── architectureRuleEngine.ts (ADR rule extraction + Base/Proposed Guard)
    └── graphProvider.ts (GraphProvider abstraction)
          ├── GraphifyLocalProvider ──HTTP/Loopback──> [ Vite Dev Bridge (/api/graphify/*) ]
          │                                                ├── server/repoAstIndexer.ts (TypeScript Compiler AST + Git)
          │                                                └── server/graphifyDevRoutes.ts (git log/diff + allowlisted Vitest)
          ├── GraphifyMCPProvider   (Inspects MCP status; fails closed if local server stopped)
          ├── GraphArtifactProvider (Loads schema_version=1 Graphify JSON or CI CodeGraph JSON)
          └── DemoGraphProvider     (Explicitly labelled non-live snapshot from devatlasCodeGraphSeed.ts)
```

## 2. Key Design Decisions

1. **Provider Decoupling (`GraphProvider` interface in `src/types/graphTypes.ts`):** UI components depend strictly on typed `CodeGraph`, `NodeHistory`, `NodeExplanation`, `ChangeImpactAnalysisResult`, and `VerificationExecutionRun` contracts rather than raw CLI output or hardcoded fixtures.
2. **Real Workspace AST Indexing (`server/repoAstIndexer.ts`):** Because upstream Python `graphifyy` is optional and may not be installed on every developer machine, the local Vite bridge runs a genuine TypeScript Compiler (`ts.createSourceFile`) AST parser across `src/`, `server/`, `functions/src/`, `index.html`, and `vite.config.ts`. It extracts file nodes, test files, exported functions/classes/components with 1-indexed line spans, `imports`, `defines`, `calls`, `tests`, `uses`, `references`, and curated external SDK boundaries (`ext:firebase/firestore`, `ext:firebase/auth`, etc.).
3. **Preserved Backward Compatibility:** Existing `adaptGraphifyJson` (`src/services/graph/graphifyAdapter.ts`) and `graphQueryService.ts` (`searchGraphNodes`, `getNodeNeighbors`, `computeBoundedImpact`, `findShortestPath`, `attachVerifiedProjectLinks`, `queryGraphNaturalLanguage`) remain intact and tested.
4. **Integrated Developer Workflow:** Selecting any node enables 1-click inspection in **Node Intelligence Inspector** (6 sections), 1-click **"Analyse change impact"**, and **"Prepare implementation handoff in Ask DevAtlas"** without duplicating Prompt Studio.
