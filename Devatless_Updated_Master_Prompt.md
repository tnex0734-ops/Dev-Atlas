# MASTER PROMPT — DEVATLESS ROLE NAVIGATION, MEETING INTELLIGENCE & NEEDS-ACTION DASHBOARDS

You are acting as a principal product designer, staff frontend engineer, accessibility specialist and full-stack product engineer working inside the **existing Devatless / DevAtlas repository**.

Your task is to implement the improvements specified below in the current application. This is a targeted product refinement, not a greenfield rebuild.

## NON-NEGOTIABLE PRODUCT INTENT

D​​evatless is an AI-powered project memory and knowledge workspace. It preserves project context and makes it usable across Product, Design, Engineering, QA/Security, Operations and Memory work.

The hackathon demo must retain the existing breadth of the product. Do not delete the current application, the `All` experience, its dashboards, or the existing routed views just to make the visible navigation shorter.

The objective is to make the product easier to understand and demonstrate by:

1. Keeping the **top role selector** as the fast way to switch perspectives.
2. Making the **side navigation role-specific** so each specialist sees only the tabs relevant to that role.
3. Keeping the **All** perspective as the comprehensive showcase mode with the existing All/Overview home intact.
4. Providing one polished **Meeting Intelligence** experience, containing role-relevant, clearly labelled demo meetings and transcripts.
5. Replacing the generic “What needs action” / “Needs attention” card on six home/dashboard surfaces with a strong, high-contrast, role-specific action card and its own bespoke vector asset.
6. Establishing clear hierarchy, contrast, card composition and interaction quality without erasing the existing brand or useful UI.

## SOURCE OF TRUTH — REPOSITORY CONTEXT

The supplied repository reference describes:

- React 18.3.1, TypeScript 5.7.3, Vite 6.1, Tailwind CSS 3.4, Firebase 12.19, Lucide React and Vitest.
- `src/App.tsx` mounts the application shell and views.
- `src/components/layout/Header.tsx` owns the top bar, workspace switcher, role selector and command palette entry point.
- `src/components/layout/Sidebar.tsx` derives navigation for the active `RoleType`.
- `src/context/ProjectContext.tsx` owns project, active role and section switching.
- `src/context/AuthContext.tsx` owns Firebase authentication and project membership role.
- `src/types/index.ts` defines `RoleType`, `NavSection` and domain records.
- `src/data/roleAIConfigs.ts` contains the seven role personas.
- `src/data/initialSeedData.ts` contains linked sample project data.
- `src/data/meetingIntelligenceDemoData.ts` contains typed illustrative Meeting Intelligence records: `DEMO_MEETING_PROJECTS`, `MEETING_SPEAKERS`, `DEMO_MEETINGS`.
- `src/components/views/MeetingsView.tsx` is the meetings tracker.
- `src/components/views/ConnectorsView.tsx` currently hosts the primary Meeting Intelligence experience and its connectors panel.
- `src/components/views/MeetingIntelligenceDetail.tsx` contains the speaker timeline, decision links and meeting outcomes.
- `src/services/connectorService.ts` handles connector state and transcript parsing.
- `src/services/groundedMemoryEngine.ts` answers from project records and links to meeting, decision, task, bug, PRD and memory sources.
- Existing role codes are `all`, `pm`, `designer`, `dev`, `qa`, `ops`, `memory`.
- Existing 34 `NavSection` routes and all current views must be preserved.
- Existing palette: page `#FAF7F2`, cards `#FFFFFF`, borders `#EBE5DC` / `#EBEBEB`, primary accent `#FF6039`, hover `#E54D26`, dark text/surface `#161616`, muted text `#52525B` / `#71717A`.
- Existing typography in the supplied context is Space Grotesk + Space Mono; do not replace globally unless the repository has since been intentionally updated. If fonts changed, inspect current tokens and preserve the actual approved font system.
- Existing tests cover meeting intelligence and navigation link resolution. Do not delete or weaken tests.

The repository may have evolved since this reference was written. **Inspect the current code before editing and reconcile every path, type, route and component against the actual checkout.** Never assume a file still matches the description above.

## REQUIRED UPSTREAM SKILLS — USE THEM, DO NOT JUST NAME THEM

Before implementation, check whether these skills already exist in the workspace. If absent, install the exact relevant upstream skills and read their `SKILL.md` and any references they require. Do not blindly duplicate, overwrite or install unreviewed packages.

### 1. GRAVITAS — engineering reliability

Repository: https://github.com/udaysharmadev/Gravitas

For Antigravity core skill, the upstream command currently documented is:

```bash
npx skills add udaysharmadev/Gravitas --skill gravitas --agent antigravity --yes
python3 .agents/skills/gravitas/scripts/doctor.py
```

Use its principles: inspect before edits, define task scope and acceptance criteria, keep writes in scope, validate after the final edit, do not repeat an unchanged failed approach, and report only evidence actually observed. The core skill is guidance; do not claim native hook enforcement unless the native Antigravity plugin has separately been installed and validated.

### 2. STAGESHOW (the referenced “State Show” skill)

Repository: https://github.com/benjitaylor/skills

Use the `stageshow` skill to produce crafted product UI scenes, small visual story elements or cursor-led demo visuals if useful for the action cards. It is for authored product illustrations/demo scenes; it does **not** automate real application controls. Inspect its `SKILL.md`, examples and licensing notes before copying any code.

Likely install command; check the current CLI help if flags have changed:

```bash
npx skills add benjitaylor/skills --skill stageshow --agent antigravity --yes
```

### 3. HALLMARK — anti-AI-slop design

Repository: https://github.com/Nutlope/hallmark

The user explicitly requests Hallmark for this existing UI. Use its **audit** and carefully scoped **redesign** workflow. Preserve the product’s existing information architecture, brand identity, routes and data wiring unless this prompt explicitly changes them. Do not use Hallmark as permission for a destructive whole-app rebuild. Read `skills/hallmark/SKILL.md` and the specific references it points to. Where its install command or harness support differs, inspect the repository and use its documented install/manual path.

### 4. IBELICK UI SKILLS

Repository: https://github.com/ibelick/skills (UI Skills collection)

Install/use the smallest relevant set, not every available skill:
- `create-design-md` — document the existing design system and rules.
- `improve-ui` — audit actual existing surfaces and prioritize verified issues.
- `baseline-ui` — correct hierarchy, spacing, typography and layout.
- `fixing-accessibility` — contrast, keyboard, focus, labels and semantics.
- `fixing-motion-performance` — keep transitions responsive and reduced-motion friendly.
- `ui-skills-root` — consult when deciding if another UI skill is needed.

Upstream collection installation is documented as:

```bash
npx skills add ibelick/skills
```

If selecting individual skills is supported by the installed Skills CLI, select only the list above. Verify actual files exist in `.agents/skills/` and read their instructions. Also consult https://www.ui-skills.com/playbook where useful.

**Skill discipline:** Use the guidance as a quality bar; do not copy generic templates blindly. If a skill's instructions conflict with preservation, data integrity, accessibility or this prompt’s explicit scope, preserve the existing working product and explain the conflict.

## PASS 0 — RECONNAISSANCE & SAFETY

1. Inspect `git status`, active branch, recent commits and existing diffs. Do not discard, reset or overwrite user changes.
2. Create a feature branch or a safe backup commit if appropriate. Never run destructive Git commands without explicit approval.
3. Read `package.json`, README, `src/types/index.ts`, `Header.tsx`, `Sidebar.tsx`, `ProjectContext.tsx`, `AuthContext.tsx`, role config, current navigation definitions, all six dashboard/home components, meetings views, demo data, services, repositories, rules and tests.
4. Trace the top role selector to the active role state and trace the sidebar to the route/section state.
5. Identify the six existing “What needs action” card instances (or their current equivalent) on Product Home, Design, Developer, QA, Operations and Memory dashboards. Record their owning component paths.
6. Inspect existing Meeting Intelligence and its tests. Understand the current transcript model and existing demo records; extend them rather than replacing working logic.
7. Generate a current design-system inventory (`DESIGN.md`) with colors, typography, spacing, radii, borders, shadows, focus, motion and component patterns.
8. Install/verify the requested upstream skills above. Report any install or compatibility issue honestly; continue with the applicable guidance if an upstream install cannot be completed.
9. Write a concise implementation task contract with exact allowed file areas and acceptance criteria before edits.

Do not stop after writing an audit. After reconnaissance, proceed with the implementation described below.

## PASS 1 — ROLE-AWARE TOP/SIDE NAVIGATION

### Preserve the top navbar

- Keep all existing top role tabs visible and easy to select in demo mode: `All`, `Product`, `Designer`, `Developer`, `QA`, `Operations`, `Memory` (preserve the actual current labels if they differ slightly).
- Do not replace the role selector with a workspace switcher or require users/judges to change workspaces to see different roles.
- Keep the existing All/Overview dashboard intact. Do not turn the All home page into a blank index or remove its current useful sections.

### Role-specific sidebar

Build or refine a single typed role-to-navigation configuration using the actual route constants and role types. Avoid scattering role conditions throughout individual pages.

Use this role mapping as the baseline, then reconcile against the repository’s current role definitions and route names:

**ALL — full hackathon showcase perspective**
- Keep the existing All/Overview landing page and its current executive overview functionality.
- Provide a clear “All Capabilities” / full feature directory so judges can open all existing routed views from this mode.
- Keep every existing route discoverable here; no feature is deleted merely because it is hidden from specialist perspectives.

**PRODUCT (`pm`)**
- Overview / Product Home.
- Product Health (only if product-facing health metrics already exist and are useful).
- Roadmap.
- Features.
- Requirements & PRDs.
- Customer Feedback.
- User Issues / Problem Clusters.
- Feature Requests.
- Insights.
- Decisions.
- Meeting Intelligence (show product, customer-feedback and planning meetings by default).
- Project Memory (only the product-relevant events and records).

**DESIGN (`designer`)**
- Design Home / role overview.
- Research Sessions.
- Findings / Usability Issues.
- User Patterns / Personas.
- Validation Studio.
- Design Library / Tokens.
- Figma Specs.
- Design Reviews.
- Meeting Intelligence (design reviews, user-research and handoff meetings by default).

**DEVELOPER (`dev`)**
- Developer Home / role overview.
- Dev Tasks.
- Dev Features / Branches / PR progress.
- Builds & Sandbox.
- Codebase Knowledge Graph (integrate the Graphify direction only after inspecting compatibility; do not block the nav work if Graphify is a separate follow-up).
- Meeting Intelligence (architecture, engineering and technical handoff meetings by default).
- Context Blocks / Architecture Context.
- Decisions / ADRs.
- Project Memory (engineering-related history).
- Contextual Ask Devatless; move the everyday prompt actions into the existing AI drawer/contextual assistant. Preserve advanced Prompt Generator/Local Sandbox behind an advanced tools entry in All Capabilities; do not delete its working evaluation/report functions.

**QA & SECURITY (`qa`)**
- QA Home.
- QA Test Cases / Test Status.
- Bug Tracker.
- Security Command Center.
- Release Readiness.
- Incident Intelligence (QA/security-relevant incidents and remediation follow-ups).
- Meeting Intelligence (test reviews, security reviews and release-readiness meetings by default).
- Relevant Project Memory.

**OPERATIONS (`ops`)**
- Operations Home.
- Product/System Health.
- Releases & Deployments.
- Incident Intelligence / Incidents.
- Maintenance / Runbooks.
- Meeting Intelligence (incident reviews, operational handovers and postmortems by default).
- Relevant Project Memory.

**MEMORY (`memory`)**
- Memory Home.
- Project Memory Ledger.
- Decisions / ADR history.
- Context Blocks.
- Second Brain / Notes.
- File Vault.
- Meeting Intelligence (meetings with decisions, rationale and durable knowledge by default).

### Navigation behavior requirements

Implement a reliable interaction contract:

1. Selecting a top role updates `activeRole` once in the central state; the sidebar derives its contents from that value.
2. Selecting a sidebar item updates the active section and selected nav indicator.
3. If the current section is available under the newly selected role, keep the route. If not, navigate to that role’s configured default landing route.
4. On direct route/deep-link navigation, verify the route is included in the selected role’s allowlist. If not, send the user to that role’s default page and show a concise “This section is not in the current role view” notice where appropriate.
5. The `All` perspective is the only demo lens that exposes the All Capabilities directory and all current routes.
6. `Meeting Intelligence` is available to every role, but its default list/filter is role-relevant. Users should not see unrelated meeting content as the default view.
7. Keep route IDs, selected entity context, browser back/forward behavior and Command Palette navigation synchronized.
8. When role changes, close stale context menus/drawers only if they would display content from a now-unavailable section; do not clear project state or unsaved form data without warning.
9. Persist the active role and sidebar collapse/expanded state only if this matches existing app conventions; avoid conflicting localStorage keys.
10. On narrow screens, retain a usable role selector and drawer navigation; no horizontal overflow.

### Security distinction

The role selector is a **presentation lens** in the hackathon demo. In authenticated mode, it must not let a user impersonate another project role or bypass backend authorization. Derive available roles from the authenticated user’s project membership/permissions. Demo profiles may expose all demo lenses. Keep Firebase `isProjectMember` / `isRole` and repository-side checks intact. Frontend hiding is not security.

### Keep the old UI intact

- Do not delete any of the 34 existing route components.
- Do not drop current role dashboards; refine them in place.
- Do not remove the All page.
- Do not break linkResolver aliases, MemoryDrawer, CommandPalette or cross-entity links.
- Hide specialist-irrelevant items from their role’s sidebar, but keep them discoverable from All Capabilities.
- Add compatibility redirects/aliases rather than abruptly breaking old route references.

## PASS 2 — ONE MEETING INTELLIGENCE EXPERIENCE WITH DEMO TRANSCRIPTS

### One coherent meeting experience

The repository currently has `MeetingsView.tsx` and a Meeting Intelligence experience housed in `ConnectorsView.tsx` / `MeetingIntelligenceDetail.tsx`. Consolidate the user-facing workflow into one canonical Meeting Intelligence experience without losing the useful functionality of either screen.

Preferred behavior:
- `meetings` is the primary role-aware Meeting Intelligence route.
- The meeting list, transcript, speaker contributions, decisions, outcomes and action items are together in the meeting experience.
- Connector management remains available through a clear “Sources & Integrations” action or area. It must not be duplicated as a second meeting page.
- Keep `connectors` route compatible and preserve the Connectors/Plugins modal and existing state; route old links to the appropriate canonical area or show the integrations view.
- Reuse the existing `MeetingIntelligenceDetail` and current data model if viable; do not throw away tested behavior.

### Demo dataset and transcripts

Use `data/meeting_demo_transcripts.json` from this pack as the seed/reference content. Adapt it to the project’s actual TypeScript models and existing `DEMO_MEETING_PROJECTS`, `MEETING_SPEAKERS`, and `DEMO_MEETINGS` conventions in `src/data/meetingIntelligenceDemoData.ts`.

Provide six fictional but realistic role-relevant meetings:
1. Product — customer feedback and prioritization review.
2. Design — usability/design validation review.
3. Developer — architecture and technical handoff sync.
4. QA/Security — test/release readiness review.
5. Operations — incident postmortem and prevention review.
6. Memory — project knowledge/handover and decision-history review.

Each meeting should have:
- A unique demo ID and “Demo data” label.
- A clear title, date, duration and meeting type.
- 3–5 fictional participants with roles.
- A readable transcript with at least 8 timestamped segments (or equivalent enough content for a useful demo).
- Per-segment speaker ID/name, role, timestamp, topic, stance and spoken text.
- At least two topic groups.
- One clearly marked final decision status: `Decided`, `Deferred` or `No Decision`.
- Meeting outcomes: agreed points, concerns, resolved disagreements and unresolved questions.
- Action items, with owners and deadlines only when explicitly included in the sample transcript.
- Source links from each extracted decision/action to exact transcript segment IDs.
- Role tags / audience tags so each specialist role can filter to relevant meetings.

All fictional speakers and organizations must be visibly sample data. Never imply these are real user meetings. Do not use actual teammates’ names unless already present in a user-approved dataset.

### Meeting detail interaction

Create a clear page-level hierarchy:
- Header: title, date, participants, duration, demo/real provenance and processing status.
- Top tabs or anchored sections: Overview, Transcript, Speakers, Decisions, Action Items.
- Overview: concise executive summary, main topics, meeting outcome and open follow-ups.
- Transcript: chronological timeline; speaker labels; topic/stace labels; timestamps; search; click-to-jump from a decision/action to the exact transcript segment.
- Speakers: participant-by-participant contribution summary grounded in that speaker’s transcript entries.
- Decisions: distinguish confirmed decisions from proposals, deferred items and unresolved questions.
- Action items: show task, owner, due date, status and transcript evidence. Unknown owner/deadline must display “Unassigned” / “Not specified”, never fabricated.
- AI summary/Ask action: “Ask Devatless about this meeting” opens existing contextual AI drawer with this meeting preselected as source.

### AI meeting analysis integrity

Use the existing grounded AI/context engine. Do not add a parallel fake AI pipeline. Do not claim that demo content was transcribed live. If a transcript is manually seeded or pasted, label that provenance clearly. When a model is available, store generated analysis as an interpretation with source segment IDs; keep original transcript immutable.

If speaker attribution is missing/uncertain, use `Speaker 1`, `Unknown speaker` or a confidence marker. Do not invent identities. A decision must not be marked `Decided` unless the transcript contains an explicit agreement/decision. Preserve `Deferred` and `No Decision` examples.

## PASS 3 — SIX ROLE-SPECIFIC “NEEDS ATTENTION” CARDS

Locate and update the “What needs action” / “Needs attention” / equivalent card on these six existing role landing/dashboard surfaces:

1. Product Home (`pm`).
2. Design Home (`designer`).
3. Developer Home (`dev`).
4. QA & Security Home (`qa`).
5. Operations Home (`ops`).
6. Memory Home (`memory`).

Do not remove the existing underlying dashboards. Replace only the generic/weak action-card treatment with a reusable card system that accepts role-specific data and visual modules.

### Shared card structure

Every card should communicate, in order:
1. A clear title, such as “Needs attention” or a more role-specific equivalent.
2. One-line explanation of what requires action.
3. One primary action with clear button/link wording.
4. Up to 3 concise, prioritized items, using actual existing records where available.
5. Severity/status and owner/date only if those values exist in project data.
6. A direct route to the relevant record.

No fabricated counts, urgency, due dates, owners, percentages or impact claims. If no item needs action, show a useful empty state and a low-key prompt to review recent changes; do not invent work.

### Six custom visual assets

Use the six SVG assets included under `assets/action-cards/` as starting points. Copy them into the app’s existing public/static asset convention or convert them to typed inline React SVG components. Keep them local, crisp, lightweight and easy to edit. They are visual aids, not decorative wallpaper.

**Product:** feedback-to-decision pipeline. Show incoming feedback signals grouping into a prioritized problem cluster and then a requirement/decision node. The card’s action list should be real feedback awaiting triage, clusters needing review, or PRDs needing a decision.

**Design:** design-validation pins and Figma-vs-live comparison motif. The action list should be unresolved annotations, unreviewed specs, pending design reviews or findings with real status.

**Developer:** code dependency/impact map motif. The action list should be assigned tasks, blocked tasks, unresolved architecture decisions, failing builds or PR/branch work present in current data.

**QA & Security:** test matrix with a highlighted failing check and remediation path. The action list should be failing tests, open bugs, validated security findings or release gates based on current data.

**Operations:** incident timeline/service relationship motif. The action list should be open incidents, unverified remediations, releases needing checks or maintenance tasks from existing data.

**Memory:** provenance/decision lineage motif. The action list should be stale context, incomplete decision rationale, unreviewed memory items or missing source links if such states are represented in current data.

### Visual design requirements

- Preserve the product’s approved palette and typography unless the current repository contains a newer intentional design system.
- Improve hierarchy using size, weight, spacing and contrast before adding colour.
- The card must feel like a purposeful work surface, not six copies of a generic metric card.
- One distinctive illustration per role, visually related as a family but different in content and composition.
- Use restrained border, shadow and surface treatments. Avoid nested card-inside-card layouts.
- Use the terracotta accent for one or two important interaction cues, not every element.
- Avoid gradient blobs, glassmorphism, random 3D icons, decorative badges, fake charts and stock images.
- Ensure 4.5:1 contrast for normal text, visible focus, accessible names, sensible reading order and reduced-motion support.
- At 1440px/1024px/768px/mobile, cards must not overflow or collapse into unreadable layouts.
- Use CSS/inline SVG for simple diagrams; do not use raster images for crisp node/line/card motifs.

## PASS 4 — INTEGRATION, QA & VISUAL VERIFICATION

### Tests to add/update

1. Top role selection updates active role and sidebar contents.
2. Switching to a role that can access the current section preserves route.
3. Switching to a role that cannot access the current section navigates to the configured default route.
4. Direct navigation to a hidden section is handled safely.
5. The `All` perspective still exposes all 34 routes and preserves the existing All/Overview dashboard.
6. Each role’s sidebar matches the role matrix.
7. Meeting Intelligence is available across roles but default data filters by role.
8. Each of the six demo meetings displays correct speaker-attributed timestamped transcript entries.
9. Decision/action links navigate to the exact transcript segment.
10. Unknown owner and deadline are not fabricated.
11. Every action card shows only records relevant to its role and opens the matching entity.
12. Empty, loading and error states render correctly.
13. Existing connectors modal, meeting tests, auth and project switching remain functional.
14. Existing 34 routed view modules still compile and remain reachable in All mode.
15. Existing tests still pass.

### Visual verification

- Start the app and inspect all six role home screens.
- Inspect each role sidebar and top-nav selection state.
- Inspect one meeting in each role’s filtered view.
- Inspect the transcript at desktop and mobile widths.
- Check focus/keyboard navigation and `prefers-reduced-motion`.
- Capture screenshots for All, PM, Designer, Developer, QA, Operations, Memory and Meeting Intelligence.
- Use the applicable UI skills and Hallmark audit to correct the actual issues, not just produce a score.

### Commands

Read `package.json` and use the real project scripts. At minimum, where present, run:

```bash
npm run test
npm run build
```

Run additional lint/typecheck commands if defined. Re-run checks after the final edit, not before it. Report exact command output and failures. Never claim a pass you did not observe.

## DELIVERY REPORT

At the end, provide:

1. Changed files grouped by navigation, meetings, action cards, design system and tests.
2. Upstream skills installed and their verified paths; list any unavailable skill honestly.
3. Exact role-to-route matrix implemented.
4. Confirmation that All remains intact and all routes remain discoverable in All mode.
5. Demo meetings/transcript count and their provenance labels.
6. Six action-card assets and their page mappings.
7. Tests, typecheck, build and screenshot/visual review results.
8. Known limitations and anything not implemented.

## FINAL DIRECTIVE

Start with repository reconnaissance and the Gravitas contract. Then implement all passes in this prompt. Keep the existing application recognizable, preserve the All showcase, and make role switching, meeting intelligence and the six action cards genuinely work. Do not return only a plan or mockup. Do not claim completion until fresh verification evidence exists.
