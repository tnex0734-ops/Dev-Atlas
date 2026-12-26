---
name: interaction-accessibility-qa
description: Use when validating Devatless routes, role lens behavior, keyboard accessibility, responsive layouts, state handling, screenshots, tests, and demo readiness.
---

# Interaction, Accessibility & QA Skill

## Test the real application
Use the repository's own scripts and supported browser tools. Do not claim manual or E2E testing unless it was actually performed.

## Navigation and role checks
- All seven role tabs are visible.
- Switching roles changes the lens without switching project/workspace.
- Detail route and record context remain intact.
- Existing All page remains intact.
- All prior routes remain directly reachable or have a tested alias.
- Command palette and All Capabilities discover every route.
- Browser refresh/back/forward works.

## Feature checks
- Unified Meeting Intelligence works with transcript/source navigation.
- Contextual Ask carries only appropriate page/project/record context.
- Graph nodes show provenance and inferred/extracted states.
- Incident evidence, hypothesis, verified cause, remediation, retest, and prevention are distinct.
- Sources report real status.

## Accessibility and responsiveness
- Keyboard navigation and visible focus.
- Semantic headings and controls.
- Appropriate labels for icon-only buttons.
- Contrast checked for text and status colors.
- Reduced-motion support.
- Layout checked at desktop, tablet, and mobile widths.
- No horizontal overflow, clipped dialogs, or obscured primary actions.

## Engineering checks
- Run tests/type checks/lint/build as defined by package scripts.
- Add regression tests around role/route preservation and consolidation.
- Check empty/loading/error/offline/stale/permission states.
- Review console errors and network failures.
- Review git diff for unrelated changes, generated artifacts, and secrets.

## Final report
List exact commands/results, tested routes/viewports, unresolved issues, and what was not tested.
