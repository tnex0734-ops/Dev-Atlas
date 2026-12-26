# Devatless — Google Docs & Drive DOCX Living Documentation Setup

This guide explains how to connect **Meeting Intelligence** to real Google Docs (`application/vnd.google-apps.document`) and Microsoft Word `.docx` files stored in Google Drive (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`).

## 1. APIs to Enable in Google Cloud Console
1. **Google Docs API** (`docs.googleapis.com`) — reads document structure (`documents.get`) and applies atomic human-approved updates (`documents.batchUpdate` with `writeControl.requiredRevisionId`).
2. **Google Drive API** (`drive.googleapis.com`) — retrieves metadata/ownership/permissions (`files.get`), downloads `.docx` binaries (`alt=media`), and uploads new revisions of the same file ID (`PATCH /upload/drive/v3/files/{id}?uploadType=media`).

## 2. Least-Privilege OAuth Scopes
- `https://www.googleapis.com/auth/documents` — read/update native Google Docs content.
- `https://www.googleapis.com/auth/drive.file` — access/update Drive files explicitly opened or authorized for the app.

## 3. Environment Variables

### Client Feature Flag (`.env.local` / hosting env — NOT a secret)
```env
VITE_ENABLE_MEETING_DOCUMENT_SYNC=false
```
> Enabling the flag does **not** imply OAuth credentials exist. Devatless always runs a separate backend readiness check (`GET /api/docs/google/status`).

### Server-Only Secrets (`.env.local` for local dev, or `firebase functions:secrets:set` in production)
**NEVER** prefix these with `VITE_` or store them in browser `localStorage` / Firestore public docs:
```env
GOOGLE_DOCS_OAUTH_ACCESS_TOKEN=   # Short-lived ~1h token for quick demos
GOOGLE_DOCS_CLIENT_ID=            # Recommended with SECRET + REFRESH_TOKEN for auto-refresh
GOOGLE_DOCS_CLIENT_SECRET=
GOOGLE_DOCS_REFRESH_TOKEN=
GOOGLE_DOCS_ACCOUNT_HINT=         # Optional masked display hint (e.g. you@gmail.com)
```

## 4. OAuth Redirect URI
Add `https://developers.google.com/oauthplayground` (or your production backend OAuth callback URI) under **Google Auth platform → Clients → Authorized redirect URIs**.

## 5. Local Development Verification
1. Start the dev server: `npm run dev`
2. Open a meeting in **Meetings → Documentation Updates**.
3. Under **Linked Documentation**, paste a real Google Docs or Drive DOCX link and click **Connect Document** (or click **Try Local Demo Mode** with zero credentials).
4. Review before/after diffs, edit or approve individual proposals, check the confirmation box, and click **Approve & Update Document**.
5. Re-open the external document to confirm the verified revision and check **External Document Sync History**.

## 6. Firebase Cloud Functions v2 Deployment (Production)
Functions source exists in `functions/src/index.ts` (`syncGoogleDocumentMetadata`, `applyGoogleDocsUpdate`). Note: `functions/node_modules` is not currently installed locally, and Firebase Storage is not provisioned.
```bash
npm --prefix functions install
firebase functions:secrets:set GOOGLE_DOCS_OAUTH_ACCESS_TOKEN
npm --prefix functions run build
firebase deploy --only functions:syncGoogleDocumentMetadata,functions:applyGoogleDocsUpdate
```

## 7. Security & Conflict Guarantees
- **No unverified URL trust:** File IDs are validated against a strict allowlist (`docs.google.com` / `drive.google.com`) and verified against Drive API metadata and `capabilities.canEdit`.
- **Optimistic concurrency:** Native Google Docs writes pass `writeControl.requiredRevisionId`; Drive DOCX writes verify `headRevisionId` before patching and uploading.
- **Idempotency:** Every sync builds `projectId::meetingId::documentId::rev-<approvalRevision>` to prevent duplicate updates on retry.
- **Read-after-write verification:** Devatless re-reads the remote Google Doc after `batchUpdate` and only marks `verificationStatus: 'verified'` if the update marker is present.
- **Untrusted transcript sanitization:** Strips zero-width/control characters and neutralizes `[SYSTEM OVERRIDE]` / `ignore all previous instructions` directives before proposing edits.
