# Change Impact Studio & Merge Readiness Workflow

## Supported Change Targets

Users can initiate Change Impact analysis from six inputs inside **Change Impact Studio** (`src/components/graph/ChangeImpactStudioPanel.tsx`):

1. **Selected Node** — Triggered directly via **"Analyse change impact"** inside Node Intelligence Inspector.
2. **Repository File Picker** — Any file or test file indexed in the active `CodeGraph`.
3. **Working Tree Diff (`HEAD`)** — Queries `git diff --name-status -M HEAD`, `git diff --numstat -M HEAD`, `git diff -U0`, and `git status --porcelain` via `/api/graphify/git-diff` to map modified, added, deleted, renamed, and untracked files plus changed line ranges.
4. **Git Commit (`HEAD` or SHA)** — Queries `git show --name-status -M` and per-file hunk line ranges via validated Git refs (`SAFE_GIT_REF_REGEX`).
5. **Branch Comparison (`base...head`)** — Compares `baseRef...headRef` via `git diff`.
6. **Sprint Feature / PR Selector** — Links tracked `ProjectContext.sprintFeatures` (`branchName`, `prNumber`) to local branch diffs when checked out locally, or explicitly discloses branch absence and maps matching project metadata transparently.

## Deterministic Merge Readiness Order (`evaluateMergeReadiness`)

1. **BLOCKED**: Confirmed blocking `ArchitectureRule` violation OR failed test run (`exitCode !== 0`).
2. **REVIEW REQUIRED**: `demo` or `unavailable` provider mode, stale graph, unmapped source files, missing test execution, passing run from an older commit SHA, or full-suite fallback required when only an affected subset ran.
3. **CONDITIONAL PASS**: Passing run matching current commit, but scoped to affected tests only, loaded from static JSON artifact (`partial`), or advisory unapproved rules flagged.
4. **ENGINEERING CHECKS PASSED**: Current verified AST graph, zero confirmed blocking violations, and passing full verification run on current HEAD. Always sets `repositoryMergeMetadataChecked: false` and documents that remote GitHub branch protection / PR approvals were not queried.
