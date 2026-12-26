# Code Graph Data Model (`G = (V, E)`)

All graph operations in DevAtlas operate on the strongly typed `CodeGraph` contract defined in `src/types/graphTypes.ts`.

## 1. Vertices (`CodeGraphNode`)

| Field | Meaning |
|---|---|
| `id` | Stable identifier (`file:<relPath>`, `sym:<relPath>#<name>`, `ext:<boundary>`, or `entity:<id>`) |
| `type` | `file`, `function`, `class`, `method`, `module`, `test`, `database`, `api`, `package`, `decision`, `meeting`, `task`, `incident`, `release`, `document` |
| `label` | Human-readable file basename or symbol identifier |
| `sourcePath` | Repository-relative POSIX path (`src/...`, `server/...`) |
| `symbol` | Declared symbol name when `type` is `function` / `class` / `module` |
| `lineStart`, `lineEnd` | 1-indexed source span extracted from TypeScript Compiler AST |
| `community`, `communityName` | Architectural module grouping (`Context & State`, `Workspace Views`, `Domain Services`, `Security Module`, `Graphify Engine`, `Automated Tests`, etc.) |
| `extractionState` | `'extracted'` (AST/CLI verified), `'inferred'`, or `'user-linked'` (explicit DevAtlas project entity link) |
| `sourceRevision` | Git HEAD commit SHA captured when the index ran |

## 2. Directed Edges (`CodeGraphEdge`)

| Field | Meaning |
|---|---|
| `sourceNodeId`, `targetNodeId` | Directed dependency endpoints |
| `type` | Normalized relationship: `imports`, `imports_from`, `calls`, `defines`, `references`, `extends`, `implements`, `uses`, `tests`, `documents`, `decided-in`, `mitigated-by`, `related-to` |
| `evidence` | Exact citation string (e.g., `src/components/views/MeetingsView.tsx:4 imports src/context/ProjectContext.tsx`) |
| `lineStart`, `lineEnd` | Line span where import, JSX tag, or call expression occurred |
| `extractionState` | Extraction certainty tier |

## 3. Graph Metadata & Staleness

`CodeGraphMetadata` records `sourceEngine` (`'graphify'` or `'devatlas-local-ast'`), `engineVersion`, `builtAtCommit`, `indexedAt`, `excludedPatterns`, `isStale`, and `warnings`. On every status poll or graph read in local bridge mode, live `git rev-parse HEAD` and `git status --porcelain` are compared against `builtAtCommit`; mismatches immediately flag `isStale = true`.
