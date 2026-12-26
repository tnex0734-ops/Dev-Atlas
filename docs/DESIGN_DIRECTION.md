# Devatless Visual Direction

## Objective

Move away from a generic AI-dashboard appearance toward a deliberate, highly legible, professional product interface. The UI should feel technically capable, calm, and distinctive while preserving the current brand assets and recognisable All experience.

## Typography

### Monda — primary interface
Use for:
- Main navigation and role tabs.
- Page titles and section headings.
- Body text, forms, labels, and controls.

Test the actual available weights. Keep long-form text comfortable to read; avoid excessively tight line-height or too-small body sizes.

### Monaspace Argon — technical layer
Use for:
- Code snippets and symbols.
- File paths and function names.
- Graph node IDs and technical metadata.
- Timestamps, commit hashes, record identifiers, and structured values.

Use a robust sans-serif/monospace fallback. Load fonts through the repository's established font strategy. Verify the font's current source and licence; do not add font binaries blindly.

## Visual system

1. Start by auditing the existing logo, current palette, spacing, type tokens, icon set, border/radius system, and component library.
2. Keep core brand recognition. Refine colors and contrast rather than introducing a disconnected visual identity.
3. Build explicit type, spacing, surface, border, elevation, and state tokens.
4. Establish contrast between page background, surfaces, text, muted text, borders, selected states, and warnings.
5. Use fewer cards. Group content with spacing, dividers, typography, and alignment.
6. Reserve accent colors for primary actions, active navigation, and meaningful status.
7. Use consistent icon sizing and stroke weight. Icons should clarify actions or object types.
8. Make tables, timelines, transcript segments, graphs, incidents, and code views feel purpose-built.
9. Use progressive disclosure for advanced/rare functionality.
10. Respect focus-visible, keyboard navigation, accessible labels, reduced motion, and responsive constraints.

## Avoid

- Decorative AI gradients and glow effects.
- Repeated cards with identical visual weight.
- Excessive badges and status pills.
- Unexplained charts and fabricated metrics.
- Multiple competing display fonts.
- Grey text that disappears against the surface.
- Overuse of round pills for every control.
- Animations that obscure or delay content.
- Copying Linear/Notion/Stripe/Raycast layouts literally.

## Screen hierarchy template

For most pages:
1. Clear page title and one-sentence purpose (no redundant eyebrow).
2. Primary action, if there is one.
3. Key state or short evidence-backed summary.
4. Main task-oriented content.
5. Supporting evidence and secondary controls.

## Required screenshot review

Review at minimum:
- All overview/page.
- Home for All, Product, Designer, Developer, QA, Operations, and Memory.
- Projects.
- Memory / Meeting Intelligence.
- Knowledge Graph.
- Engineering Intelligence / incident detail.
- Sources.
- Command palette and contextual Ask.

Check 1440px, 1024px, 768px, and a narrow mobile viewport using the repository's actual browser/testing tools. Fix clipping, overflow, weak hierarchy, contrast, inconsistent spacing, and focus errors.
