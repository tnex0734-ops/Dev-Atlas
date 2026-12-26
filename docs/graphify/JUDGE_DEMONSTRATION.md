# Judge Demonstration Script — Graphify & Change Impact Intelligence

## Scenario: Modifying Core Context (`src/context/ProjectContext.tsx`)

1. **Launch DevAtlas with Local Bridge:**
   ```powershell
   npm run dev -- --port 5173
   ```
   Open `http://localhost:5173`, select the **Developer** role lens at the top, and click **Graphify & Impact** on Developer Home (or **Codebase Knowledge Graph** in the sidebar).

2. **Verify Real Repository Telemetry (`Graphify Explorer`):**
   - Point out the top toolbar displaying the live Git repository (`tnex0734-ops/Dev-Atlas`), branch (`feature/graphify-change-impact`), commit SHA (`c61e997`), `VERIFIED REPO AST` badge, and working-tree freshness indicator.
   - Click `ProjectContext.tsx` in **Repository Explorer** (`Context & State` module) -> **Focused Graph Canvas** centers on `ProjectContext.tsx` with incoming dependants on the left and outgoing dependencies on the right. Toggle **Graph / Table** to show the accessible alternative.

3. **Walk Through the 6-Section Node Intelligence Inspector:**
   - **Overview:** File path, line range, module layer, indexed commit.
   - **Previous Changes (Git History):** Real `git log` entry (`aa283ce` by `tnex0734-ops`) plus uncommitted working-tree status and line-range commits.
   - **How Functionality Works:** Verified AST facts separated cleanly from inferred observations and unknown gaps.
   - **Architecture Used & Dependants:** Shows real importers, boundaries, and connected DevAtlas project entities.
   - **Copy Complete Developer Handoff:** Click **Copy node summary** or **Copy complete handoff** -> opens real Markdown preview, or send into **Ask DevAtlas**.

4. **Demonstrate Change Impact Studio & Real Vitest Execution:**
   - Click **Analyse change impact** inside the Node Inspector (or switch to **Change Impact Studio**).
   - Compare changing `src/context/ProjectContext.tsx` vs inspecting **Working Tree Diff vs HEAD**:
     - Shows exact blast radius (`direct` & `transitive` dependants, entry points like `App.tsx`, shortest causal path chains).
     - Shows connected DevAtlas bugs, tasks, security findings, and ADRs with evidence paths (never fabricated similarity guesses).
     - Shows **Architecture Decision Guard** + human approval workflow (**Approve Rule**).
     - Shows deterministic **Merge Readiness Verdict** (`REVIEW REQUIRED` before tests run) and mandatory **Full-Suite Fallback** warning if stale/unmapped.
     - Tick the approval checkbox under **Command & Scope Preview**, click **Run Affected Tests** (or **Run Full Suite**), and show real `vitest run --maxWorkers=2` exit code, duration, passed count, commit SHA, and captured stdout log.
   - Click **Record Impact Summary to Memory** to persist the verified assessment into DevAtlas Project Memory.
