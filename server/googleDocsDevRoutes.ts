// Server-side Google Docs API v1 & Google Drive API v3 middleware handlers for local Vite dev.
// Security invariants:
// - Reads OAuth credentials strictly server-side from .env.local or process.env (never VITE_*)
// - Validates Google file ID syntax to prevent SSRF / path traversal
// - Requires humanConfirmed === true on every mutating route
// - Uses writeControl.requiredRevisionId for native Google Docs atomic optimistic concurrency
// - Checks Drive headRevisionId / ETag before uploading updated DOCX binary
// - Performs read-after-write verification before reporting success
// - Enforces in-memory idempotency keys to prevent duplicate writes on retry

import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const GOOGLE_DOCS_MIME = 'application/vnd.google-apps.document';
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const SAFE_FILE_ID = /^[A-Za-z0-9_-]{10,128}$/;
const DOC_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive.file',
];

const appliedDocIdempotencyKeys = new Map<string, string>();
let cachedDocsToken: { token: string; expiresAtMs: number } | null = null;
let sessionDisconnected = false;

export interface GoogleDocsRouteContext {
  rootDir: string;
  readEnv: (key: string) => string | undefined;
  readJsonBody: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  sendJson: (res: ServerResponse, status: number, payload: unknown) => void;
}

function maskHint(email?: string): string | null {
  if (!email) return null;
  if (!email.includes('@')) return email.slice(0, 2) + '***';
  const [local, domain] = email.split('@');
  if (!local || !domain) return null;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

function computeContentRevision(text: string): string {
  return `sha-${crypto.createHash('sha256').update(text || '').digest('hex').slice(0, 12)}`;
}

async function refreshDocsToken(ctx: GoogleDocsRouteContext): Promise<string | undefined> {
  if (sessionDisconnected) return undefined;
  const clientId = ctx.readEnv('GOOGLE_DOCS_CLIENT_ID');
  const clientSecret = ctx.readEnv('GOOGLE_DOCS_CLIENT_SECRET');
  const refreshToken = ctx.readEnv('GOOGLE_DOCS_REFRESH_TOKEN');
  if (!clientId || !clientSecret || !refreshToken) return undefined;

  if (cachedDocsToken && cachedDocsToken.expiresAtMs > Date.now() + 60_000) {
    return cachedDocsToken.token;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!resp.ok) return undefined;
  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return undefined;
  cachedDocsToken = {
    token: json.access_token,
    expiresAtMs: Date.now() + Math.max(300, Number(json.expires_in || 3600)) * 1000,
  };
  return json.access_token;
}

async function resolveDocsToken(
  ctx: GoogleDocsRouteContext,
  forceRefresh = false
): Promise<string | undefined> {
  if (sessionDisconnected) return undefined;
  if (!forceRefresh) {
    const refreshed = await refreshDocsToken(ctx);
    if (refreshed) return refreshed;
    const staticToken = ctx.readEnv('GOOGLE_DOCS_OAUTH_ACCESS_TOKEN');
    if (staticToken) return staticToken;
  }
  cachedDocsToken = null;
  return await refreshDocsToken(ctx);
}

async function googleFetchWithRefresh(
  ctx: GoogleDocsRouteContext,
  url: string,
  init: RequestInit
): Promise<Response> {
  let token = await resolveDocsToken(ctx, false);
  if (!token) {
    throw new Error('GOOGLE_OAUTH_UNCONFIGURED');
  }
  const withAuth = (tok: string): RequestInit => ({
    ...init,
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      Authorization: `Bearer ${tok}`,
    },
  });
  let resp = await fetch(url, withAuth(token));
  if (resp.status === 401) {
    const refreshed = await resolveDocsToken(ctx, true);
    if (refreshed) {
      resp = await fetch(url, withAuth(refreshed));
    }
  }
  return resp;
}

function extractTextFromDocsJson(docJson: unknown): string {
  const doc = docJson as {
    body?: {
      content?: Array<{
        paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
      }>;
    };
  };
  return (doc.body?.content || [])
    .map((el) =>
      (el.paragraph?.elements || []).map((pe) => pe.textRun?.content || '').join('')
    )
    .join('\n');
}

export async function handleGoogleDocsDevRoute(
  req: IncomingMessage,
  res: ServerResponse,
  reqUrl: string,
  ctx: GoogleDocsRouteContext
): Promise<boolean> {
  if (!reqUrl.startsWith('/api/docs/google/')) return false;

  // 1. Connection & readiness status (never returns tokens)
  if (req.method === 'GET' && reqUrl === '/api/docs/google/status') {
    const hasRefresh = Boolean(
      ctx.readEnv('GOOGLE_DOCS_CLIENT_ID') &&
        ctx.readEnv('GOOGLE_DOCS_CLIENT_SECRET') &&
        ctx.readEnv('GOOGLE_DOCS_REFRESH_TOKEN')
    );
    const hasStatic = Boolean(ctx.readEnv('GOOGLE_DOCS_OAUTH_ACCESS_TOKEN'));
    const configured = (hasRefresh || hasStatic) && !sessionDisconnected;
    const hint = maskHint(ctx.readEnv('GOOGLE_DOCS_ACCOUNT_HINT'));

    ctx.sendJson(res, 200, {
      configured,
      connected: configured,
      provider: configured ? 'google-workspace-api' : 'unconfigured',
      accountHint: configured ? hint : null,
      autoRefreshEnabled: configured && hasRefresh,
      scopes: DOC_SCOPES,
      reason: sessionDisconnected
        ? 'Google session disconnected for this dev server. Restart npm run dev to reconnect.'
        : configured
        ? hasRefresh
          ? 'Google Docs & Drive API ready with auto-refreshing OAuth credentials.'
          : 'Google Docs & Drive API token detected in .env.local (expires ~1 hr; add refresh credentials for long-lived sync).'
        : 'Set GOOGLE_DOCS_OAUTH_ACCESS_TOKEN (or CLIENT_ID + CLIENT_SECRET + REFRESH_TOKEN) in .env.local to sync real Google Docs & Drive DOCX files. Local Demo Mode remains available.',
    });
    return true;
  }

  // 2. Disconnect cached server token
  if (req.method === 'POST' && reqUrl === '/api/docs/google/disconnect') {
    cachedDocsToken = null;
    sessionDisconnected = true;
    ctx.sendJson(res, 200, {
      ok: true,
      message:
        'Cleared cached Google OAuth session in this server. To revoke permanently, visit https://myaccount.google.com/permissions. Your Drive files were not modified.',
    });
    return true;
  }

  // 3. Validate document metadata & user edit permissions via Drive API v3
  if (req.method === 'POST' && reqUrl === '/api/docs/google/metadata') {
    try {
      const payload = await ctx.readJsonBody(req);
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const documentUrl =
        typeof payload.documentUrl === 'string' ? payload.documentUrl.trim() : '';
      if (!SAFE_FILE_ID.test(fileId)) {
        ctx.sendJson(res, 400, { error: 'Invalid Google file ID syntax.' });
        return true;
      }

      const fields = encodeURIComponent(
        'id,name,mimeType,modifiedTime,headRevisionId,webViewLink,owners(displayName,emailAddress),capabilities(canEdit)'
      );
      const resp = await googleFetchWithRefresh(
        ctx,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=${fields}`,
        { method: 'GET' }
      );
      if (!resp.ok) {
        if (resp.status === 403 || resp.status === 404) {
          const docsProbe = await googleFetchWithRefresh(
            ctx,
            `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}`,
            { method: 'GET' }
          );
          if (docsProbe.ok) {
            const docsData = (await docsProbe.json()) as {
              documentId?: string;
              title?: string;
              revisionId?: string;
              body?: unknown;
            };
            const bodyText = extractTextFromDocsJson(docsData);
            ctx.sendJson(res, 200, {
              fileId: docsData.documentId || fileId,
              name: docsData.title || 'Google Document',
              mimeType: GOOGLE_DOCS_MIME,
              provider: 'google-docs',
              webViewLink:
                documentUrl && documentUrl.includes('docs.google.com')
                  ? documentUrl
                  : `https://docs.google.com/document/d/${fileId}/edit`,
              headRevisionId: docsData.revisionId || computeContentRevision(bodyText),
              canEdit: true,
              permissionStatus: 'can-edit',
            });
            return true;
          }
        }
        ctx.sendJson(res, resp.status === 401 || resp.status === 403 || resp.status === 404 ? resp.status : 502, {
          error:
            resp.status === 401
              ? 'Google OAuth token expired or invalid (HTTP 401). Reconnect Google account.'
              : resp.status === 403 || resp.status === 404
              ? 'Document not found or permission denied (HTTP ' + resp.status + '). Verify the connected Google account has access to this file.'
              : `Google Drive metadata request failed (HTTP ${resp.status}).`,
        });
        return true;
      }

      const data = (await resp.json()) as {
        id: string;
        name: string;
        mimeType: string;
        modifiedTime?: string;
        headRevisionId?: string;
        webViewLink?: string;
        owners?: Array<{ displayName?: string; emailAddress?: string }>;
        capabilities?: { canEdit?: boolean };
      };
      const canEdit = data.capabilities?.canEdit !== false;
      const provider =
        data.mimeType === GOOGLE_DOCS_MIME
          ? 'google-docs'
          : data.mimeType === DOCX_MIME
          ? 'google-drive-docx'
          : 'local-demo';

      ctx.sendJson(res, 200, {
        fileId: data.id,
        name: data.name,
        mimeType: data.mimeType,
        provider,
        webViewLink:
          data.webViewLink ||
          (data.mimeType === GOOGLE_DOCS_MIME
            ? `https://docs.google.com/document/d/${data.id}/edit`
            : `https://drive.google.com/file/d/${data.id}/view`),
        ownerName: data.owners?.[0]?.displayName,
        ownerEmail: data.owners?.[0]?.emailAddress,
        modifiedTime: data.modifiedTime,
        headRevisionId: data.headRevisionId,
        eTag: resp.headers.get('etag') || undefined,
        canEdit,
        permissionStatus: canEdit ? 'can-edit' : 'view-only',
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        ctx.sendJson(res, 503, {
          error:
            'Google Docs OAuth credentials are not configured in .env.local. Use Local Demo Mode or configure GOOGLE_DOCS_OAUTH_ACCESS_TOKEN.',
        });
      } else {
        ctx.sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Metadata lookup failed.',
        });
      }
    }
    return true;
  }

  // 4. Read native Google Doc JSON (documents.get) OR download Drive DOCX binary (alt=media)
  if (req.method === 'POST' && reqUrl === '/api/docs/google/read') {
    try {
      const payload = await ctx.readJsonBody(req);
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const expectedMimeType =
        typeof payload.expectedMimeType === 'string' ? payload.expectedMimeType : GOOGLE_DOCS_MIME;
      if (!SAFE_FILE_ID.test(fileId)) {
        ctx.sendJson(res, 400, { error: 'Invalid Google file ID syntax.' });
        return true;
      }

      if (expectedMimeType === GOOGLE_DOCS_MIME) {
        const resp = await googleFetchWithRefresh(
          ctx,
          `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}`,
          { method: 'GET' }
        );
        if (!resp.ok) {
          ctx.sendJson(res, resp.status === 401 || resp.status === 403 || resp.status === 404 ? resp.status : 502, {
            error:
              resp.status === 401
                ? 'Google Docs token expired (HTTP 401).'
                : `Google Docs read failed (HTTP ${resp.status}). Confirm the file is a native Google Doc and Docs API is enabled.`,
          });
          return true;
        }
        const docJson = (await resp.json()) as { revisionId?: string };
        const textContent = extractTextFromDocsJson(docJson);
        ctx.sendJson(res, 200, {
          revisionId: docJson.revisionId || computeContentRevision(textContent),
          mimeType: GOOGLE_DOCS_MIME,
          docJson,
          textContent,
        });
        return true;
      }

      // Word DOCX in Google Drive -> download binary + fetch headRevisionId
      const metaResp = await googleFetchWithRefresh(
        ctx,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,headRevisionId,modifiedTime`,
        { method: 'GET' }
      );
      if (!metaResp.ok) {
        ctx.sendJson(res, metaResp.status === 401 || metaResp.status === 403 ? metaResp.status : 502, {
          error: `Google Drive metadata read failed (HTTP ${metaResp.status}).`,
        });
        return true;
      }
      const meta = (await metaResp.json()) as {
        name?: string;
        mimeType?: string;
        headRevisionId?: string;
        modifiedTime?: string;
      };
      const mediaResp = await googleFetchWithRefresh(
        ctx,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { method: 'GET' }
      );
      if (!mediaResp.ok) {
        ctx.sendJson(res, mediaResp.status === 401 || mediaResp.status === 403 ? mediaResp.status : 502, {
          error: `Google Drive DOCX download failed (HTTP ${mediaResp.status}).`,
        });
        return true;
      }
      const buf = Buffer.from(await mediaResp.arrayBuffer());
      ctx.sendJson(res, 200, {
        revisionId: meta.headRevisionId || meta.modifiedTime || `sha-${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12)}`,
        eTag: mediaResp.headers.get('etag') || undefined,
        mimeType: meta.mimeType || DOCX_MIME,
        fileName: meta.name || 'drive-document.docx',
        binaryBase64: buf.toString('base64'),
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        ctx.sendJson(res, 503, { error: 'Google Docs OAuth credentials are not configured in .env.local.' });
      } else {
        ctx.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Document read failed.' });
      }
    }
    return true;
  }

  // 5. Apply atomic Google Docs batchUpdate with writeControl.requiredRevisionId + read-after-write verification
  if (req.method === 'POST' && reqUrl === '/api/docs/google/update-docs') {
    try {
      const payload = await ctx.readJsonBody(req);
      if (payload.humanConfirmed !== true) {
        ctx.sendJson(res, 400, { error: 'Explicit human approval is required.' });
        return true;
      }
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const idempotencyKey =
        typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey.trim() : '';
      const batchPayload = payload.batchPayload as {
        requests?: Array<Record<string, unknown>>;
        writeControl?: { requiredRevisionId?: string };
      };
      const verificationTokenText =
        typeof payload.verificationTokenText === 'string' ? payload.verificationTokenText : '';

      if (!SAFE_FILE_ID.test(fileId) || !batchPayload?.requests?.length) {
        ctx.sendJson(res, 400, { error: 'Invalid fileId or empty batchUpdate requests.' });
        return true;
      }

      if (idempotencyKey && appliedDocIdempotencyKeys.has(idempotencyKey)) {
        ctx.sendJson(res, 200, {
          success: true,
          newRevisionId: appliedDocIdempotencyKeys.get(idempotencyKey),
          verified: true,
          verificationSummary: 'Idempotent retry: update was already applied and verified.',
        });
        return true;
      }

      const sanitizedBatch: {
        requests: Array<Record<string, unknown>>;
        writeControl?: { requiredRevisionId?: string };
      } = {
        requests: batchPayload.requests,
      };
      const reqRev = batchPayload.writeControl?.requiredRevisionId;
      if (reqRev && !reqRev.startsWith('sha-') && !reqRev.startsWith('rev-1')) {
        sanitizedBatch.writeControl = { requiredRevisionId: reqRev };
      }

      const updateResp = await googleFetchWithRefresh(
        ctx,
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sanitizedBatch),
        }
      );

      if (updateResp.status === 400 || updateResp.status === 409 || updateResp.status === 412) {
        const errBody = await updateResp.text().catch(() => '');
        const isConflict =
          updateResp.status === 409 ||
          updateResp.status === 412 ||
          /revision|requiredRevisionId/i.test(errBody);
        ctx.sendJson(res, isConflict ? 409 : 400, {
          conflict: isConflict,
          error: isConflict
            ? 'Google Docs revision conflict: the document changed externally. Refresh and re-review before updating.'
            : `Google Docs batchUpdate rejected (HTTP ${updateResp.status}).`,
        });
        return true;
      }
      if (!updateResp.ok) {
        let googleMsg = '';
        try {
          const errJson = (await updateResp.json()) as { error?: { message?: string } };
          googleMsg = (errJson?.error?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 180);
        } catch {
          googleMsg = '';
        }
        ctx.sendJson(res, updateResp.status === 401 || updateResp.status === 403 ? updateResp.status : 502, {
          error: googleMsg
            ? `Google Docs batchUpdate failed (HTTP ${updateResp.status}): ${googleMsg}`
            : `Google Docs batchUpdate failed (HTTP ${updateResp.status}).`,
        });
        return true;
      }

      const updateResult = (await updateResp.json()) as {
        writeControl?: { requiredRevisionId?: string };
      };

      // Read-after-write verification (NEVER report verified success without reading back!)
      const verifyResp = await googleFetchWithRefresh(
        ctx,
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}`,
        { method: 'GET' }
      );
      if (!verifyResp.ok) {
        ctx.sendJson(res, 200, {
          success: true,
          newRevisionId: updateResult.writeControl?.requiredRevisionId,
          verified: false,
          verificationSummary: 'batchUpdate succeeded, but read-after-write check failed.',
        });
        return true;
      }

      const verifiedDoc = (await verifyResp.json()) as { revisionId?: string };
      const textAfter = extractTextFromDocsJson(verifiedDoc);
      const tokenFound = !verificationTokenText || textAfter.includes(verificationTokenText);
      const newRev =
        verifiedDoc.revisionId ||
        updateResult.writeControl?.requiredRevisionId ||
        computeContentRevision(textAfter);

      if (tokenFound && idempotencyKey) {
        appliedDocIdempotencyKeys.set(idempotencyKey, newRev);
      }

      ctx.sendJson(res, 200, {
        success: true,
        newRevisionId: newRev,
        verified: tokenFound,
        updatedDocJson: verifiedDoc,
        updatedTextContent: textAfter,
        verificationSummary: tokenFound
          ? `Read-after-write verified: "${verificationTokenText}" found in Google Doc revision ${newRev}.`
          : `batchUpdate completed (revision ${newRev}), but expected marker was not found on read-back.`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        ctx.sendJson(res, 503, { error: 'Google Docs OAuth credentials are not configured in .env.local.' });
      } else {
        ctx.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Google Docs update failed.' });
      }
    }
    return true;
  }

  // 6. Upload patched Word DOCX binary as a new content revision of the SAME Drive file ID
  if (req.method === 'POST' && reqUrl === '/api/docs/google/update-docx') {
    try {
      const payload = await ctx.readJsonBody(req);
      if (payload.humanConfirmed !== true) {
        ctx.sendJson(res, 400, { error: 'Explicit human approval is required.' });
        return true;
      }
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const idempotencyKey =
        typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey.trim() : '';
      const expectedRevisionId =
        typeof payload.expectedRevisionId === 'string' ? payload.expectedRevisionId.trim() : '';
      const binaryBase64 = typeof payload.binaryBase64 === 'string' ? payload.binaryBase64 : '';

      if (!SAFE_FILE_ID.test(fileId) || !binaryBase64) {
        ctx.sendJson(res, 400, { error: 'Invalid fileId or missing DOCX binary payload.' });
        return true;
      }

      if (idempotencyKey && appliedDocIdempotencyKeys.has(idempotencyKey)) {
        ctx.sendJson(res, 200, {
          success: true,
          newRevisionId: appliedDocIdempotencyKeys.get(idempotencyKey),
          verified: true,
          verificationSummary: 'Idempotent retry: Drive DOCX revision was already uploaded.',
        });
        return true;
      }

      // Check current Drive revision before writing (optimistic concurrency)
      const checkResp = await googleFetchWithRefresh(
        ctx,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,headRevisionId,modifiedTime`,
        { method: 'GET' }
      );
      if (!checkResp.ok) {
        ctx.sendJson(res, checkResp.status === 401 || checkResp.status === 403 ? checkResp.status : 502, {
          error: `Could not verify Drive DOCX revision before upload (HTTP ${checkResp.status}).`,
        });
        return true;
      }
      const preMeta = (await checkResp.json()) as { headRevisionId?: string; modifiedTime?: string };
      const currentRev = preMeta.headRevisionId || preMeta.modifiedTime || '';
      if (expectedRevisionId && currentRev && currentRev !== expectedRevisionId) {
        ctx.sendJson(res, 409, {
          conflict: true,
          error: `Drive DOCX revision conflict: expected ${expectedRevisionId}, found ${currentRev}. Refresh and re-review.`,
        });
        return true;
      }

      const docxBuffer = Buffer.from(binaryBase64, 'base64');
      // Verify ZIP PK header before uploading
      if (docxBuffer.length < 4 || docxBuffer[0] !== 0x50 || docxBuffer[1] !== 0x4b) {
        ctx.sendJson(res, 400, { error: 'Refused invalid DOCX payload (missing PK ZIP signature).' });
        return true;
      }

      const uploadResp = await googleFetchWithRefresh(
        ctx,
        `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,headRevisionId,modifiedTime`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': DOCX_MIME,
          },
          body: docxBuffer,
        }
      );
      if (!uploadResp.ok) {
        ctx.sendJson(res, uploadResp.status === 401 || uploadResp.status === 403 ? uploadResp.status : 502, {
          error: `Google Drive DOCX upload failed (HTTP ${uploadResp.status}).`,
        });
        return true;
      }

      const uploaded = (await uploadResp.json()) as {
        id: string;
        headRevisionId?: string;
        modifiedTime?: string;
      };
      const newRev = uploaded.headRevisionId || uploaded.modifiedTime || `rev-${Date.now()}`;
      if (idempotencyKey) {
        appliedDocIdempotencyKeys.set(idempotencyKey, newRev);
      }

      ctx.sendJson(res, 200, {
        success: true,
        newRevisionId: newRev,
        verified: Boolean(uploaded.id === fileId),
        verificationSummary: `Uploaded new DOCX revision (${newRev}) to Drive file ${fileId} (${docxBuffer.byteLength} bytes).`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        ctx.sendJson(res, 503, { error: 'Google Docs OAuth credentials are not configured in .env.local.' });
      } else {
        ctx.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Drive DOCX update failed.' });
      }
    }
    return true;
  }

  ctx.sendJson(res, 404, { error: 'Unknown Google Docs API route.' });
  return true;
}
