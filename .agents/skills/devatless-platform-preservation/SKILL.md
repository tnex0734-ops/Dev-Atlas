---
name: devatless-platform-preservation
description: >-
  Extend the existing Devatless workspace without breaking routes, roles, shared context,
  repositories, design system tokens, or the All capabilities showcase.
---

# Devatless Platform Preservation

## Purpose
Extend the existing Devatless app without breaking its existing feature set, routes, role model, data or design system.

## Required behaviour
- Inspect current source before editing; repository context may be stale.
- Map routes, contexts, data types, repositories, Firebase rules and tests.
- Create a backup branch; preserve dirty working tree.
- Reuse shared contexts/services/components and keep migrations additive.
- Do not weaken auth, rules or tenant boundaries.
- Maintain existing `All` experience and top role selector.
- Add HR as a separate capability role only after updating every role-dependent type/config/test.
- Keep candidate data out of global search/AI memory.
- Use feature flags and safe fallbacks.
- Run existing tests/build and report exact output.

## Done means
Existing workflows work, permissions are enforced in backend, tests pass and rollback is documented.
