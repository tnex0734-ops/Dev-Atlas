---
name: living-docx-engine
description: Inspect, preview, patch, validate and version actual DOCX packages for Devatless Living Docs. Use for any existing Word document import or update.
---

# Living DOCX Engine

## Non-negotiable

The deliverable is a modified `.docx` binary, not an HTML/React-only imitation. The in-app preview must be rendered from the resulting DOCX Blob.

## Workflow

1. Inspect the existing DOCX package and current repository capabilities.
2. Validate file type, size, ZIP entries and XML before accepting it.
3. Use `docx-preview` only for read-only preview.
4. Use `JSZip` plus namespace-aware XML DOM operations to patch only the target `word/document.xml` paragraphs for the initial MVP.
5. Prefer bookmarks/content controls; otherwise require a unique heading and exact text hash.
6. Only support narrow operations: append after a heading, replace an anchored paragraph, append a meeting record.
7. Preserve unrelated package entries and document structures.
8. Create XML text nodes rather than concatenating raw XML or rendering untrusted HTML.
9. Reopen the generated ZIP, validate XML and idempotency marker, verify original text, and render the new Blob before committing.
10. Save the new immutable revision; never overwrite the only copy.

## Safety

- Reject ambiguous or missing anchors.
- Reject stale document hashes.
- Prevent duplicate sync using a stable sync ID.
- Do not patch `.docm`, encrypted DOCX, or unsupported binary formats in the MVP.
- Do not create relationships/hyperlinks/images unless every required OOXML relationship and content type is handled and tested.
- Never claim that a read-only preview edited the file.

See `docs/02_DOCX_UPDATE_LIFECYCLE.md` in the implementation kit for detailed rules.
