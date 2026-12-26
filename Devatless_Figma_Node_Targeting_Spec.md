# Figma deep-link targeting and production-side preview — implementation amendment

## Non-negotiable behaviour
When a designer pastes a Figma URL that contains a `node-id`, Devatless MUST open that exact page/frame/node in the left pane automatically. Showing the file at its default canvas or merely storing the node ID is not sufficient.

Figma's official Embed API documents `node-id` as an embed URL query parameter. Example:

`https://embed.figma.com/design/{fileKey}/{fileName}?embed-host=devatless&node-id=5-3`

Preserve the URL's hyphen-separated node ID form for the embed URL (for example `5-3`). The Figma REST API may use the corresponding colon form (for example `5:3`) in API requests. Do not interchange the two formats without an explicit conversion function and tests.

## URL parser requirements
Accept valid Figma design, file, prototype and board URLs where supported. Extract:
- file type (`design`, `file`, `proto`, `board` where applicable)
- file key
- optional file name/slug
- `node-id` query value
- optional version/token parameters only when documented and safe to retain

Use the browser URL parser; do not parse with brittle substring splitting. Allowlist Figma hostnames (`figma.com`, `www.figma.com`, `embed.figma.com`) and reject lookalike domains, javascript URLs, data URLs and arbitrary iframe hosts.

When a `node-id` is present:
1. Validate its syntax.
2. Store it as the selected node for the review session.
3. Build the official Embed 2.0 URL with `embed-host=devatless` and `node-id=<hyphen-separated-id>`.
4. Load the iframe directly on that selected node.
5. Display the selected node ID and frame/file title in the review header when metadata is available.
6. On a pasted replacement link, immediately update the selected node and reload the correct embed.

When `node-id` is absent:
- Do not silently select an arbitrary frame.
- If the authorised Figma API can list the file's page/frame nodes, show a searchable page/frame selector and require a selection.
- If API access is unavailable, show a clear prompt asking the user to copy a Figma link while the desired frame is selected.

## Figma embed and API
- Prefer the official `https://embed.figma.com/{type}/{fileKey}/{fileName}` pattern and required `embed-host` parameter.
- Add `node-id` when supplied. Keep the Figma URL's node-ID spelling for the embed.
- The official Figma file-nodes endpoint can retrieve requested nodes when authorised. Use a server-side adapter with the minimum required OAuth scopes.
- Private files require the user to have Figma access and the correct OAuth/sharing permissions. Do not proxy around or bypass access controls.
- Handle `403`, `404`, expired auth, unsupported file types, unavailable embed, and cross-origin restrictions with explicit states and actionable guidance.
- Never show a blank iframe as if it loaded successfully. Include retry, open-in-Figma, and authorised image-import fallback.
- Only post a comment to Figma when the user explicitly asks and the app has the required `file_comments:write` permission. Otherwise label it as a Devatless-only comment.

## Right pane: intentionally different production implementation
The right pane is NOT a duplicate of the left Figma frame and must NOT simply mirror/crop/reuse the Figma screenshot.

It must show a separate Devatless production-preview component that:
- Represents the same product area, workflow and key content intent as the selected Figma frame.
- Uses Devatless's actual application design tokens and reusable UI components.
- Has a plausible production information hierarchy and responsive behaviour.
- Is intentionally different in layout/detail from the Figma frame, so the reviewer can see realistic implementation differences.
- Includes a few prepared, believable discrepancies for the demo (for example: missing helper text, wrong spacing, action alignment, different empty-state handling, or an outdated label).
- Is interactive where practical, not a static screenshot.
- Is clearly labelled `DEMO PRODUCTION PREVIEW` until a real route/build is connected. Never call it live production.

Implement a `ProductionPreviewRegistry` mapping supported Figma file/node IDs or review fixture IDs to preview routes/components. For the seeded hackathon demo, include at least one complete mapping (for example `candidate-workspace` or a design frame supplied by the team) and 2–3 deterministic discrepancies. Do not attempt to infer an exact matching route from an arbitrary Figma node. If no mapping exists, let the reviewer select a production route or show `No linked implementation yet` with a safe fallback.

## Synchronisation and annotations
- Both panes use the same viewport preset (desktop/tablet/mobile) and show their source/version labels.
- Pins use normalized 0–1 coordinates relative to the pane's content bounds; persist frame/node ID, viewport, author, time, text, severity and status.
- A pin on the Figma pane must not be drawn at the same raw pixel coordinate after a different crop/scale; convert through normalized coordinates.
- Add comments, Approve, Request changes and history. Request changes requires a reason.
- Approval records Figma file key, selected node ID, Figma version if available, production route/build or demo fixture ID, reviewer and timestamp.

## Figma acceptance tests
1. Paste a known Figma design URL containing `?node-id=5-3`; assert the embed URL contains `node-id=5-3` and the iframe is targeted at that node.
2. Paste a URL with additional query parameters; assert the node ID is preserved while unsafe/unneeded parameters are dropped.
3. Paste a URL without `node-id`; assert a frame selector or explicit selection prompt appears.
4. Paste a non-Figma/lookalike URL; assert it is rejected.
5. Paste a private/unavailable file; assert a useful access state, not a blank success state.
6. Change the pasted link from frame A to frame B; assert the left pane switches to B.
7. Assert the right pane is a distinct production preview component, not the Figma iframe or an identical image.
8. Assert the right pane displays `DEMO PRODUCTION PREVIEW` until a real build is connected.
9. Assert comments/pins retain their positions after viewport changes.
10. Assert Approve/Request changes persist and produce an audit event.

## Required references
- Figma Embed a file: https://developers.figma.com/docs/embeds/embed-figma-file/
- Figma Embed resources / node IDs: https://developers.figma.com/docs/embeds/resources/
- Figma REST API file endpoints: https://developers.figma.com/docs/rest-api/file-endpoints/
- Figma REST API scopes: https://developers.figma.com/docs/rest-api/scopes/
