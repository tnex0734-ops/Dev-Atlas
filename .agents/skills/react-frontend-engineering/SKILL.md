---
name: react-frontend-engineering
description: Use when implementing Devatless UI, shared shell/navigation, role tabs, route preservation, React components, state, adapters, responsive layouts, or tests.
---

# React Frontend Engineering Skill

## First inspect
- package scripts and framework version;
- router and route definitions;
- application providers and state ownership;
- shared shell/header/sidebar and role context;
- component and token conventions;
- data services and API boundaries;
- tests and build pipeline.

## Implementation rules
1. Extend existing patterns; do not introduce a parallel app shell or AI provider.
2. Keep domain logic in services/hooks, not large presentational components.
3. Preserve existing route IDs and deep links. Add aliases for consolidated routes.
4. Use typed props and domain models; validate external data at boundaries.
5. Keep state stable when changing role lenses. Do not remount the whole app or clear the selected project.
6. Avoid role switches that change URL unexpectedly except where the current route is explicitly a role overview.
7. Use reusable components for tabs, menus, timelines, transcript segments, graph detail, incident evidence, and contextual Ask.
8. Keep empty, loading, error, offline, stale, and permission states explicit.
9. Use lazy loading or bounded subgraph rendering for large graph views.
10. Add tests for route behavior, role state, and data mapping.

## Git and dependency safety
- Inspect `git status` first.
- Never discard user changes or use destructive cleanup commands.
- Do not add dependencies until the existing stack is understood.
- Do not alter deployment or environment settings without need and approval.
- Review lockfile changes and generated files.

## Completion report
List key files changed, route compatibility behavior, tests run, build result, and unresolved limitations.
