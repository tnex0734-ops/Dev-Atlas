---
name: document-versioning
description: Implement local-first document storage, revision history, optimistic concurrency and optional cloud storage adapters.
---

# Document Versioning and Storage

## Required demo mode

Use IndexedDB for actual DOCX Blobs and revision metadata. Do not use localStorage for document bytes. Save an immutable new revision, keep the previous revision recoverable, compute SHA-256, and only move the current-revision pointer after validation.

## Cloud adapters

The existing repo context reports Firebase Storage is not provisioned. Do not depend on it or show a cloud-synced status.

A Microsoft Graph adapter is optional and may be implemented only with delegated OAuth and required scopes. Capture drive/item identifiers and eTag; use If-Match semantics for updates. A 412 conflict must stop the write and require reloading/reviewing the source document.

## Truthful UI

Show `Local demo document — stored in this browser` for IndexedDB. Show a connected cloud provider label only after a real adapter has confirmed the write. A downloaded copy is not the same as overwriting the user's original disk file.
