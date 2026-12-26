# Research and Reference Links

These references inform the implementation approach. Re-check current documentation before relying on version-specific behavior.

## Antigravity skills

- [Google Antigravity — Agent Skills](https://antigravity.google/docs/skills/) — skill structure and `.agents/skills/<skill-folder>/SKILL.md` workspace convention.
- [Google Antigravity — Customization Discovery](https://antigravity.google/docs/customization-discovery/) — workspace rules, skills, discovery depth, and configuration paths.
- [Google Codelab — Getting Started with Antigravity Skills](https://codelabs.developers.google.com/getting-started-with-antigravity-skills?hl=en) — distinction between always-on rules and on-demand skills.

## Graphify

- [Graphify Labs — Graphify repository](https://github.com/Graphify-Labs/graphify) — upstream source, installation paths, graph query tools, input support, privacy notes, and current release behavior.
- [Graphify documentation](https://docs.graphify.com/) — verify exact CLI flags, supported inputs, architecture, and export format.

Current upstream README (checked when this kit was prepared) documents a Google Antigravity install command, local code extraction, graph queries such as query/path/explain/affected, and optional MCP setup. Do not assume a local install automatically creates an in-app Devatless graph. Treat the upstream package as a separate dependency that requires a Devatless adapter.

## Typography

- [Monaspace Argon details and licence](https://fontsource.org/fonts/monaspace-argon/about) — Monaspace family characteristics and SIL Open Font License information.
- [Monaspace upstream](https://github.com/githubnext/monaspace) — official font source and release information.
- [Monda on Google Fonts](https://fonts.google.com/specimen/Monda) — primary interface font reference. Verify current weights and loading options.

## Design/product references to study (not copy)

- [Linear](https://linear.app/) — hierarchy, navigation, keyboard-first workflows.
- [Notion](https://www.notion.so/) — connected workspace and contextual information.
- [Raycast](https://www.raycast.com/) — command-driven interaction and compact utility surfaces.
- [Stripe](https://stripe.com/) — editorial typography, contrast, and structured product communication.

These are interaction and quality references only. Devatless must retain a distinct identity and work with its existing data model and product constraints.
