---
name: devatless-figma-review-studio
description: >-
  Implement Figma-versus-production visual review workflows using official Embed 2.0 node-id
  targeting, distinct production previews, normalized pins, and auditable approvals.
---

# Devatless Figma Review Studio

## Purpose
Build a working Figma-versus-production review experience in the existing Design Validation area.

## Rules
- Use official Figma embed/API/OAuth; do not scrape private Figma pages.
- Keep tokens server-side; request least-privilege scopes.
- Validate Figma `postMessage` origin.
- Handle private/unavailable files with a clear access state.
- Production preview must be real connected route/build or be labelled `DEMO IMPLEMENTATION`.
- Persist normalized pin positions, comments, reviewer decision and Figma/build versions.
- Post comments to Figma only with permission and explicit action; otherwise label them as in-app.
- Reuse existing validation annotations/tasks.
