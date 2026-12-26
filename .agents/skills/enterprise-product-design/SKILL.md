---
name: enterprise-product-design
description: Use when redesigning Devatless visual hierarchy, typography, role dashboards, navigation, information density, graph views, meeting interfaces, incident workflows, or responsive interaction patterns.
---

# Enterprise Product Design Skill

## Design goal
Make Devatless feel like a confident, distinctive engineering workspace. Prioritise clarity, hierarchy, contrast, scanability, and useful interaction over decorative polish.

## Process
1. Audit current visual language, brand/logo, tokens, typography, icon library, existing components, and key screenshots.
2. Identify the highest-frequency workflows and the strongest existing UI components worth preserving.
3. Define page hierarchy before styling: title/purpose, primary action, key state, core content, secondary details.
4. Use Monda for primary UI and Monaspace Argon for code/technical metadata, with tested fallbacks.
5. Build/refine design tokens for typography, spacing, surfaces, borders, focus, selected, warning, success, and error states.
6. Reuse components and tokens. Avoid page-by-page arbitrary CSS.
7. Make dense information easy to scan using alignment, tables, timelines, labels, and progressive disclosure.
8. Use responsive layouts; do not just shrink desktop layouts.
9. Validate actual contrast, focus, keyboard access, and reduced-motion behavior.
10. Inspect screenshots and repair real visual problems before calling a screen complete.

## Specific product surfaces
- Role dashboard: show only the most actionable items first; keep current role's key overview and retain All.
- Knowledge Graph: readable cluster layout, search, filter, selected-node detail, path/evidence list, and table/tree alternative.
- Meeting Intelligence: clear transcript/speaker timeline and separate decisions from actions.
- Incident Intelligence: severity, timeline, evidence, current status, verified vs suspected cause, and next action.
- Contextual Ask: visible context, source chips, cited output, and concise actions.

## Anti-patterns to reject
- Generic AI gradients/glows.
- Metric-card walls.
- Badges on every item.
- Multiple nested cards for simple content.
- Decorative icons with no meaning.
- Weak low-contrast grey text.
- Excessive empty space or hero areas that push useful content below the fold.
- Over-animated loading states.
- Competitor cloning.

## Acceptance
A screen is not finished until its hierarchy is immediately understandable, primary action is obvious, data density is controlled, empty/error/loading states exist, and it has been reviewed at the target breakpoints.
