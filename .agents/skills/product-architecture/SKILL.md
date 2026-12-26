---
name: product-architecture
description: Use when consolidating Devatless navigation, product capabilities, roles, pages, shared memory, data models, or cross-functional workflows while preserving the existing application.
---

# Product Architecture Skill

## Mission
Turn the existing application into one coherent project memory and knowledge workspace without deleting its full capability set.

## Required workflow
1. Inspect route registry, role IDs, page components, data models, state providers, navigation, permissions, and seed data.
2. Build a route-to-capability inventory before editing.
3. Identify duplicate entry points versus truly distinct workflows. Consolidate navigation; do not assume the underlying pages/data are duplicates.
4. Keep role tabs as lenses inside one project context. Never treat them as workspace switching or permissions.
5. Preserve the existing All page and every route through a direct route, alias, command palette entry, or All Capabilities index.
6. Map each feature to Home, Projects, Memory, Knowledge Graph, Engineering Intelligence, Sources, or All Capabilities.
7. Prefer canonical data records and shared detail components over duplicated feature-specific data.
8. Preserve stable IDs and backward-compatible data access.

## Architecture principles
- One shared project context; role-specific emphasis only.
- One canonical Meeting Intelligence experience.
- One incident lifecycle for QA/security/operations evidence.
- One contextual Ask surface that reuses existing action registries.
- A graph adapter boundary that does not leak Graphify-specific output formats into UI code.
- Source provenance attached to any knowledge relationship.

## Do not
- Rebuild from scratch.
- Delete old pages to make navigation look smaller.
- Create separate workspaces per role.
- Merge records with different semantics merely because their pages look similar.
- Use frontend roles as backend permission checks.
- Invent data or claim a feature is connected when it is not.

## Deliverables
- Route/capability inventory.
- Navigation mapping.
- Shared domain/entity relationship map.
- Compatibility and alias plan.
- Concise implementation report with preserved routes and known limitations.
