# Devatless Product Guardrails

These rules apply to all work in this repository.

## Product identity
- Preserve the product name and established identity found in the repository. Do not rename, rebrand, or replace the logo unless explicitly asked.
- Position the product as an **AI-powered project memory and knowledge workspace**: it understands the project's information, relationships, decisions, and operational history.
- Build depth in a few connected workflows rather than adding disconnected feature pages.

## Preserve the existing product
- Never rebuild the application from scratch.
- Do not delete existing routes, views, data models, seed data, tests, providers, or working integrations as a shortcut to simplification.
- Preserve the current `All` role and existing `All` page/overview. It must remain available as the full-product showcase and as a way to discover legacy capabilities.
- Before refactoring a page, identify every route, entry point, component, data dependency, and test that uses it.
- Prefer shared wrappers, navigation aliases, tabs, filters, and progressive disclosure over destructive rewrites.
- Any retired/merged route must remain backward-compatible or have an intentional, tested route alias.

## Role lenses are not workspaces
- Keep all existing top role tabs visible in the top navbar at all times: `All`, `Product`, `Designer`, `Developer`, `QA`, `Operations`, and `Memory` (map to the repository's existing IDs and labels).
- Selecting a role changes the information emphasis, dashboard content, contextual shortcuts, and relevance ordering. It must not switch project/workspace, clear state, reset filters, or act as an authorization boundary.
- If the user is inside a detail route when changing roles, preserve that route. Only the contextual lens should change.
- Preserve the All lens as a broad, full-product view.
- Backend authorization and project membership remain the real security boundary.

## IA simplification
- Consolidate primary navigation into a few meaningful destinations.
- Keep a full All Pages / All Capabilities directory and command-palette discovery so the full existing product remains demoable.
- Meeting Intelligence is one shared experience, not a collection of duplicate meeting pages.
- AI prompt tools become contextual Ask Devatless actions; do not remove useful actions, just surface them in the relevant context.
- QA, security findings, failures, and incidents connect through one Incident Intelligence experience, while preserving useful category-specific views and routes.
- Integrations and connected sources appear in one Sources area.
- Analytics should answer a decision or prompt an action. Remove decorative or unsupported metrics, not underlying records.

## Honesty and safety
- Clearly separate verified facts, source-derived facts, AI inference, user-entered information, and demo data.
- Never fabricate owners, deadlines, root causes, incident impact, meeting decisions, metrics, or integration status.
- Surface missing, stale, conflicting, or low-confidence evidence.
- AI recommendations do not authorize production changes, security acceptance, release approval, or destructive operations.
- Keep data access project-scoped and permission-checked server-side.
