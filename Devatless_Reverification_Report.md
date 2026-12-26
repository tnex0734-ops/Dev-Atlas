# Re-verification report — Devatless Expansion Kit v2

## Decision
**GO for Antigravity implementation in a feature branch, with explicit integration gates. NOT a promise that every live connector will work without credentials or a real Figma link.** The earlier kit was directionally sound but not sufficiently explicit on exact Figma node targeting, and its initial PM demo data used placeholder `example.invalid` URLs. This v2 addresses both.

## 1. Figma: required exact-screen behaviour
Figma's official Embed 2.0 documentation explicitly supports a `node-id` query parameter on the embed URL. A selected frame link such as `?node-id=5-3` must result in an embed URL containing `&node-id=5-3`. The app must not just parse/store the ID; it must pass it to the iframe and reload on link changes.

Official references:
- Embed a Figma file: https://developers.figma.com/docs/embeds/embed-figma-file/
- Embed resources / node IDs: https://developers.figma.com/docs/embeds/resources/
- REST API file endpoints: https://developers.figma.com/docs/rest-api/file-endpoints/
- REST API scopes: https://developers.figma.com/docs/rest-api/scopes/

A real private Figma link only works if the current user has access and the configured OAuth/sharing permissions allow it. The team must supply a real Figma URL to test its exact file/node and sharing state. Without it, Antigravity can implement URL parsing and a generic public/demo test, but cannot verify the user's specific file.

## 2. Right-side production preview
The right side must be a separate Devatless component/route, not the Figma iframe, not a reused Figma screenshot, and not a pixel-for-pixel copy. It should implement the same workflow intent and content category while deliberately showing a plausible current implementation with a few deterministic, explainable discrepancies. Until wired to a real route/build, it must be labelled `DEMO PRODUCTION PREVIEW`.

## 3. PM demo readiness
The original eight-row CSV is too small for a strong clustering walkthrough, and the original competitor fixture used `.invalid` links. V2 replaces these with:
- 18 synthetic feedback examples across navigation, upload, meeting follow-up, documentation discovery, integration status and onboarding.
- Four competitor update examples grounded in official Linear and Notion public release pages, captured as fixtures (not live app fetches).
- A dedicated three-minute PM runbook.
- Mandatory source and mode labels so demo fixtures cannot be presented as live sync.

Verified official public-source examples:
- Linear Changelog: https://linear.app/changelog (includes Signals Preview, 17 Dec 2026; Linear Documents, 3 Dec 2026).
- Linear Documents detail: https://linear.app/changelog/2026-12-03-linear-documents
- Notion releases: https://www.notion.com/releases (includes Custom Blocks beta, 16 Dec 2026; Notion Notetaker, 1 Dec 2026).

## 4. What can work without external credentials
- Synthetic PM feedback CSV import, preview, deduplication, clustering, correction, and promotion into existing product records.
- Source-backed competitor fixture timeline, evidence/interpretation separation and PM insight creation.
- Figma URL parser, `node-id` embed URL creation and public-file iframe display if the file is shared for viewing.
- Separate demo production preview with route mapping, discrepancies, comments, pins and review decision history.

## 5. What requires setup
- Private Figma file display: user-level Figma access/sharing or correctly configured OAuth scopes. No app can bypass Figma access rules.
- Live Figma metadata/comments/images: server-side OAuth/token storage and appropriate REST API scopes.
- Live review ingestion: official app-store/API permissions or permitted source connector configuration.
- Scheduled competitor monitoring: deployed backend scheduler/queue, provider/source policy and rate-limit handling. The hackathon fixture must not be mislabeled as live fetch.

## 6. Required tests before accepting implementation
- Figma URL with `node-id=5-3` becomes embed URL containing exactly `node-id=5-3`.
- Link change to a second node switches the iframe.
- Missing node ID leads to explicit frame selection, never a random frame.
- Private Figma file produces a useful access-required state.
- Right preview is a distinct component and visibly labelled demo.
- PM import preview shows 18 synthetic rows and real calculated dedupe/cluster counts.
- Competitor fixture links open official release pages; app labels events as source-backed fixtures, not live sync.
- Confirmed source facts and AI interpretations appear in separate UI elements.
- All existing role routes, validation studio and product records remain intact.
- Existing tests, new tests, TypeScript and production build pass.

## Final recommendation
Proceed with v2 in a new feature branch and staging/demo environment. Before declaring the Figma integration verified, paste the actual Figma URL that will be used in the hackathon and test its selected `node-id` plus file permissions. Do not deploy the entire expansion to production just because the local demo works; complete auth, data rules, provider configuration, security review and rollback checks first.
