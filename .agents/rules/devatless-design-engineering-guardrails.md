# Design and Engineering Guardrails

## Visual quality
- Design for a professional, distinctive, calm software product — not a generic AI dashboard.
- Establish hierarchy through typography, spacing, alignment, contrast, grouping, and progressive disclosure.
- Avoid decorative gradients, oversized empty hero panels, repeated cards, excessive badges, glowing AI elements, redundant eyebrow labels, fake metrics, and meaningless animations.
- Use color to communicate meaning and state, not as decoration.
- Maintain readable contrast, visible focus states, keyboard access, reduced-motion support, and responsive layouts.
- Respect the user's font direction: Monda for the primary product interface and Monaspace Argon for technical/monospaced information. Verify availability and add robust fallbacks. Do not bundle or redistribute font binaries without checking their licence and the repository's font-loading conventions.
- Do not copy a competitor's UI. Translate useful interaction patterns into the existing product identity.

## Engineering
- Inspect the repository's framework, router, providers, state conventions, data access, design tokens, testing tools, and package scripts before editing.
- Extend existing services and components before adding parallel systems.
- Keep domain logic out of presentation components.
- Use typed models, schema validation at external boundaries, clear error states, and accessible components.
- Avoid large dependency additions when the existing stack can support the feature.
- Do not change authentication, authorization, storage, deployment, or environment configuration without a demonstrated need.
- Do not run destructive commands, reset databases, rewrite migrations, or overwrite user changes.

## Verification
- Capture the baseline test/build state before changes.
- Add or update focused tests for changed behavior.
- Run the repository's actual scripts and report exact command results.
- Check route integrity, role-lens behavior, primary workflows, and representative viewport sizes.
- Report failures honestly; do not delete tests or lower checks to make a build pass.
