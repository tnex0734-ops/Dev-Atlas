# Information Architecture — One Workspace, Role Lenses, Full Capability Access

## Global shell

### Top navbar
Keep the existing visible role tabs:
- All
- Product
- Designer
- Developer
- QA
- Operations
- Memory

Keep project context, global search/command palette, contextual Ask Devatless, notifications/account controls according to the existing application.

**Role semantics:** one-click information lens. Do not create separate workspaces. Role switching never changes the selected project or silently clears route state. On Home, it can choose the corresponding existing overview/dashboard. On a detail page, keep the detail page open and adjust only contextual emphasis.

### Primary sidebar
Recommended primary destinations:
1. Home
2. Projects
3. Memory
4. Knowledge Graph
5. Engineering Intelligence
6. Sources
7. All Capabilities

The exact visual form may use groups or nested items, but should remain compact and obvious.

## Destination content

### Home
- Role-adaptive overview, reusing existing dashboards.
- All lens shows the full overview/showcase.
- Only actionable signals, with evidence and next action.

### Projects
- Project overview and project context.
- Product requirements, research, design handoffs, engineering work, delivery and project-level health.
- Existing specialized pages can appear as tabs/sub-navigation or All Capabilities entries.

### Memory
- Unified memory timeline.
- Meeting Intelligence (single shared destination).
- Decisions and decision history.
- Project documents/context blocks/knowledge records.
- Existing Second Brain and Project Memory functionality consolidated here.

### Knowledge Graph
- Codebase map and architecture graph.
- Search and filters.
- Node detail and source provenance.
- Bounded change-impact traversal.
- Accessible table/tree alternative.

### Engineering Intelligence
- Incident queue and timeline.
- QA failures, security findings, runtime errors, deployment regressions.
- Evidence, root-cause status, remediation, retest, prevention and runbooks.
- Keep type-specific filters and existing route aliases.

### Sources
- Git repositories, external tools, files and ingestion sources.
- Connection state, permissions, sync status, last successful sync and configuration needs.
- Distinguish live, configured, disconnected, demo, and planned states.

### All Capabilities
- Searchable catalog of every existing route/page.
- Group by role/domain/category.
- Keep older specialized screens reachable for judging/demo purposes.
- Drive entries from actual route registry where possible, not a hand-maintained incomplete list.

## Legacy route compatibility

- Do not delete route definitions.
- Consolidated routes can provide tabs/sections over existing components.
- Legacy deep links should render their original view or forward to an equivalent tab with the relevant record context intact.
- Update breadcrumbs and in-app links only after verifying old entry points.
- Test browser back/forward, refresh, and direct URL opening.
