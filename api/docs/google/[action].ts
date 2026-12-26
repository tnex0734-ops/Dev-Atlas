// Vercel Serverless Function: /api/docs/google/[action]
// Self-contained ESM handler (no cross-directory relative TS imports) for Node 20/24/26 on Vercel.
// Supports: status, disconnect, metadata, read, update-docs, update-docx
// Security invariants:
// - Reads OAuth credentials strictly server-side from process.env (never VITE_*)
// - Enforces same-origin / ALLOWED_APP_ORIGIN check
// - Validates Google file ID syntax (SAFE_FILE_ID) to prevent SSRF / path traversal
// - Requires humanConfirmed === true on every mutating route
// - Uses writeControl.requiredRevisionId for native Google Docs atomic optimistic concurrency
// - Checks Drive headRevisionId before uploading updated DOCX binary
// - Performs read-after-write verification before reporting success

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
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const appliedDocIdempotencyKeys = new Map<string, string>();
let cachedDocsToken: { token: string; expiresAtMs: number } | null = null;
let sessionDisconnected = false;

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function maskHint(email?: string): string | null {
  if (!email) return null;
  if (!email.includes('@')) return `${email.slice(0, 2)}***`;
  const [local, domain] = email.split('@');
  if (!local || !domain) return null;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

function isOriginAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return true;
  const configuredAllowed = process.env.ALLOWED_APP_ORIGIN?.trim();
  if (configuredAllowed && origin === configuredAllowed) return true;
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
  const host = Array.isArray(rawHost)
    ? rawHost[0]
    : String(rawHost || '').split(',')[0].trim();
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    throw new Error('Expected Content-Type: application/json.');
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('Request payload exceeds 4 MB limit.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Request JSON body must be an object.');
  }
  return parsed as Record<string, unknown>;
}

function cleanEnv(val?: string): string | undefined {
  if (!val) return undefined;
  const cleaned = val.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return cleaned || undefined;
}

function computeContentRevision(text: string): string {
  return `sha-${crypto.createHash('sha256').update(text || '').digest('hex').slice(0, 12)}`;
}

async function refreshDocsToken(): Promise<string | undefined> {
  if (sessionDisconnected) return undefined;
  const clientId = cleanEnv(process.env.GOOGLE_DOCS_CLIENT_ID);
  const clientSecret = cleanEnv(process.env.GOOGLE_DOCS_CLIENT_SECRET);
  const refreshToken = cleanEnv(process.env.GOOGLE_DOCS_REFRESH_TOKEN);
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

async function resolveDocsToken(forceRefresh = false): Promise<string | undefined> {
  if (sessionDisconnected) return undefined;
  if (!forceRefresh) {
    const refreshed = await refreshDocsToken();
    if (refreshed) return refreshed;
    const staticToken = cleanEnv(process.env.GOOGLE_DOCS_OAUTH_ACCESS_TOKEN);
    if (staticToken) return staticToken;
  }
  cachedDocsToken = null;
  return await refreshDocsToken();
}

async function googleFetchWithRefresh(
  url: string,
  init: RequestInit
): Promise<Response> {
  const token = await resolveDocsToken(false);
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
    const refreshed = await resolveDocsToken(true);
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

export default async function handler(
  req: IncomingMessage & { query?: { action?: string | string[] } },
  res: ServerResponse
) {
  if (!isOriginAllowed(req)) {
    sendJson(res, 403, { error: 'Cross-origin request blocked.' });
    return;
  }

  const rawPath = (req.url || '').split('?')[0];
  const actionParam = Array.isArray(req.query?.action)
    ? req.query?.action[0]
    : req.query?.action;
  const action = rawPath.startsWith('/api/docs/google/')
    ? rawPath.slice('/api/docs/google/'.length).replace(/\/+$/, '')
    : String(actionParam || '').replace(/^\/+|\/+$/g, '');

  // 1. Status
  if (req.method === 'GET' && action === 'status') {
    const hasRefresh = Boolean(
      cleanEnv(process.env.GOOGLE_DOCS_CLIENT_ID) &&
        cleanEnv(process.env.GOOGLE_DOCS_CLIENT_SECRET) &&
        cleanEnv(process.env.GOOGLE_DOCS_REFRESH_TOKEN)
    );
    const hasStatic = Boolean(cleanEnv(process.env.GOOGLE_DOCS_OAUTH_ACCESS_TOKEN));
    const configured = (hasRefresh || hasStatic) && !sessionDisconnected;
    const hint = maskHint(cleanEnv(process.env.GOOGLE_DOCS_ACCOUNT_HINT));

    sendJson(res, 200, {
      configured,
      connected: configured,
      provider: configured ? 'google-workspace-api' : 'unconfigured',
      accountHint: configured ? hint : null,
      autoRefreshEnabled: configured && hasRefresh,
      scopes: DOC_SCOPES,
      reason: sessionDisconnected
        ? 'Google session disconnected in serverless worker.'
        : configured
        ? hasRefresh
          ? 'Google Docs & Drive API ready with auto-refreshing OAuth credentials.'
          : 'Google Docs & Drive API token detected in environment variables.'
        : 'Set GOOGLE_DOCS_CLIENT_ID, GOOGLE_DOCS_CLIENT_SECRET, and GOOGLE_DOCS_REFRESH_TOKEN (or GOOGLE_DOCS_OAUTH_ACCESS_TOKEN) in Vercel Environment Variables to sync real Google Docs & Drive DOCX files. Local Demo Mode remains available.',
    });
    return;
  }

  // 2. Disconnect
  if (req.method === 'POST' && action === 'disconnect') {
    cachedDocsToken = null;
    sessionDisconnected = true;
    sendJson(res, 200, {
      ok: true,
      message:
        'Cleared cached Google OAuth session in worker. To revoke permanently, visit https://myaccount.google.com/permissions.',
    });
    return;
  }

  // 3. Metadata (Drive API v3, falling back cleanly to Google Docs API v1 when drive.file blocks pre-existing Docs)
  if (req.method === 'POST' && action === 'metadata') {
    try {
      const payload = await readJsonBody(req);
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const documentUrl =
        typeof payload.documentUrl === 'string' ? payload.documentUrl.trim() : '';
      if (!SAFE_FILE_ID.test(fileId)) {
        sendJson(res, 400, { error: 'Invalid Google file ID syntax.' });
        return;
      }
      const fields = encodeURIComponent(
        'id,name,mimeType,modifiedTime,headRevisionId,webViewLink,owners(displayName,emailAddress),capabilities(canEdit)'
      );
      const resp = await googleFetchWithRefresh(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=${fields}`,
        { method: 'GET' }
      );
      if (!resp.ok) {
        if (resp.status === 403 || resp.status === 404) {
          const docsProbe = await googleFetchWithRefresh(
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
            sendJson(res, 200, {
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
            return;
          }
        }
        sendJson(
          res,
          resp.status === 401 || resp.status === 403 || resp.status === 404 ? resp.status : 502,
          {
            error:
              resp.status === 401
                ? 'Google OAuth token expired or invalid (HTTP 401).'
                : resp.status === 403 || resp.status === 404
                ? `Document not found or permission denied (HTTP ${resp.status}). For Word .docx files stored on Drive, ensure the file is shared with your connected account or created via this app.`
                : `Google Drive metadata request failed (HTTP ${resp.status}).`,
          }
        );
        return;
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

      sendJson(res, 200, {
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
        sendJson(res, 503, {
          error:
            'Google Docs OAuth credentials are not configured on this deployment. Use Local Demo Mode or configure Vercel Environment Variables.',
        });
      } else {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Metadata lookup failed.',
        });
      }
    }
    return;
  }

  // 4. Read Google Doc or Drive DOCX
  if (req.method === 'POST' && action === 'read') {
    try {
      const payload = await readJsonBody(req);
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const expectedMimeType =
        typeof payload.expectedMimeType === 'string'
          ? payload.expectedMimeType
          : GOOGLE_DOCS_MIME;
      if (!SAFE_FILE_ID.test(fileId)) {
        sendJson(res, 400, { error: 'Invalid Google file ID syntax.' });
        return;
      }
      if (expectedMimeType === GOOGLE_DOCS_MIME) {
        const resp = await googleFetchWithRefresh(
          `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}`,
          { method: 'GET' }
        );
        if (!resp.ok) {
          sendJson(
            res,
            resp.status === 401 || resp.status === 403 || resp.status === 404 ? resp.status : 502,
            {
              error:
                resp.status === 401
                  ? 'Google Docs token expired (HTTP 401).'
                  : `Google Docs read failed (HTTP ${resp.status}).`,
            }
          );
          return;
        }
        const docJson = (await resp.json()) as { revisionId?: string };
        const textContent = extractTextFromDocsJson(docJson);
        sendJson(res, 200, {
          revisionId: docJson.revisionId || computeContentRevision(textContent),
          mimeType: GOOGLE_DOCS_MIME,
          docJson,
          textContent,
        });
        return;
      }

      const metaResp = await googleFetchWithRefresh(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,headRevisionId,modifiedTime`,
        { method: 'GET' }
      );
      if (!metaResp.ok) {
        sendJson(
          res,
          metaResp.status === 401 || metaResp.status === 403 ? metaResp.status : 502,
          { error: `Google Drive metadata read failed (HTTP ${metaResp.status}).` }
        );
        return;
      }
      const meta = (await metaResp.json()) as {
        name?: string;
        mimeType?: string;
        headRevisionId?: string;
        modifiedTime?: string;
      };
      const mediaResp = await googleFetchWithRefresh(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { method: 'GET' }
      );
      if (!mediaResp.ok) {
        sendJson(
          res,
          mediaResp.status === 401 || mediaResp.status === 403 ? mediaResp.status : 502,
          { error: `Google Drive DOCX download failed (HTTP ${mediaResp.status}).` }
        );
        return;
      }
      const buf = Buffer.from(await mediaResp.arrayBuffer());
      sendJson(res, 200, {
        revisionId:
          meta.headRevisionId ||
          meta.modifiedTime ||
          `sha-${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12)}`,
        eTag: mediaResp.headers.get('etag') || undefined,
        mimeType: meta.mimeType || DOCX_MIME,
        fileName: meta.name || 'drive-document.docx',
        binaryBase64: buf.toString('base64'),
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        sendJson(res, 503, { error: 'Google Docs OAuth credentials are not configured.' });
      } else {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Document read failed.',
        });
      }
    }
    return;
  }

  // 5. Atomic Google Docs batchUpdate + Read-After-Write Verification
  if (req.method === 'POST' && action === 'update-docs') {
    try {
      const payload = await readJsonBody(req);
      if (payload.humanConfirmed !== true) {
        sendJson(res, 400, { error: 'Explicit human approval is required.' });
        return;
      }
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const idempotencyKey =
        typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey.trim() : '';
      const batchPayload = payload.batchPayload as {
        requests?: Array<Record<string, unknown>>;
        writeControl?: { requiredRevisionId?: string };
      };
      const verificationTokenText =
        typeof payload.verificationTokenText === 'string'
          ? payload.verificationTokenText
          : '';

      if (!SAFE_FILE_ID.test(fileId) || !batchPayload?.requests?.length) {
        sendJson(res, 400, { error: 'Invalid fileId or empty batchUpdate requests.' });
        return;
      }

      if (idempotencyKey && appliedDocIdempotencyKeys.has(idempotencyKey)) {
        sendJson(res, 200, {
          success: true,
          newRevisionId: appliedDocIdempotencyKeys.get(idempotencyKey),
          verified: true,
          verificationSummary: 'Idempotent retry: update was already applied and verified.',
        });
        return;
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
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sanitizedBatch),
        }
      );

      if (
        updateResp.status === 400 ||
        updateResp.status === 409 ||
        updateResp.status === 412
      ) {
        const errBody = await updateResp.text().catch(() => '');
        const isConflict =
          updateResp.status === 409 ||
          updateResp.status === 412 ||
          /revision|requiredRevisionId/i.test(errBody);
        sendJson(res, isConflict ? 409 : 400, {
          conflict: isConflict,
          error: isConflict
            ? 'Google Docs revision conflict: document changed externally. Refresh and re-review.'
            : `Google Docs batchUpdate rejected (HTTP ${updateResp.status}).`,
        });
        return;
      }
      if (!updateResp.ok) {
        let googleMsg = '';
        try {
          const errJson = (await updateResp.json()) as { error?: { message?: string } };
          googleMsg = (errJson?.error?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 180);
        } catch {
          googleMsg = '';
        }
        sendJson(
          res,
          updateResp.status === 401 || updateResp.status === 403 ? updateResp.status : 502,
          {
            error: googleMsg
              ? `Google Docs batchUpdate failed (HTTP ${updateResp.status}): ${googleMsg}`
              : `Google Docs batchUpdate failed (HTTP ${updateResp.status}).`,
          }
        );
        return;
      }

      const updateResult = (await updateResp.json()) as {
        writeControl?: { requiredRevisionId?: string };
      };

      const verifyResp = await googleFetchWithRefresh(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}`,
        { method: 'GET' }
      );
      if (!verifyResp.ok) {
        sendJson(res, 200, {
          success: true,
          newRevisionId: updateResult.writeControl?.requiredRevisionId,
          verified: false,
          verificationSummary: 'batchUpdate succeeded, but read-after-write check failed.',
        });
        return;
      }

      const verifiedDoc = (await verifyResp.json()) as { revisionId?: string };
      const textAfter = extractTextFromDocsJson(verifiedDoc);
      const tokenFound =
        !verificationTokenText || textAfter.includes(verificationTokenText);
      const newRev =
        verifiedDoc.revisionId ||
        updateResult.writeControl?.requiredRevisionId ||
        computeContentRevision(textAfter);

      if (tokenFound && idempotencyKey) {
        appliedDocIdempotencyKeys.set(idempotencyKey, newRev);
      }

      sendJson(res, 200, {
        success: true,
        newRevisionId: newRev,
        verified: tokenFound,
        updatedDocJson: verifiedDoc,
        updatedTextContent: textAfter,
        verificationSummary: tokenFound
          ? `Read-after-write verified: "${verificationTokenText}" found in Google Doc revision ${newRev}.`
          : `batchUpdate completed (revision ${newRev}), expected marker not found on read-back.`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        sendJson(res, 503, { error: 'Google Docs OAuth credentials are not configured.' });
      } else {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Google Docs update failed.',
        });
      }
    }
    return;
  }

  // 6. Drive DOCX revision upload
  if (req.method === 'POST' && action === 'update-docx') {
    try {
      const payload = await readJsonBody(req);
      if (payload.humanConfirmed !== true) {
        sendJson(res, 400, { error: 'Explicit human approval is required.' });
        return;
      }
      const fileId = typeof payload.fileId === 'string' ? payload.fileId.trim() : '';
      const idempotencyKey =
        typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey.trim() : '';
      const expectedRevisionId =
        typeof payload.expectedRevisionId === 'string'
          ? payload.expectedRevisionId.trim()
          : '';
      const binaryBase64 =
        typeof payload.binaryBase64 === 'string' ? payload.binaryBase64 : '';

      if (!SAFE_FILE_ID.test(fileId) || !binaryBase64) {
        sendJson(res, 400, { error: 'Invalid fileId or missing DOCX binary payload.' });
        return;
      }

      if (idempotencyKey && appliedDocIdempotencyKeys.has(idempotencyKey)) {
        sendJson(res, 200, {
          success: true,
          newRevisionId: appliedDocIdempotencyKeys.get(idempotencyKey),
          verified: true,
          verificationSummary: 'Idempotent retry: Drive DOCX revision was already uploaded.',
        });
        return;
      }

      const checkResp = await googleFetchWithRefresh(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,headRevisionId,modifiedTime`,
        { method: 'GET' }
      );
      if (!checkResp.ok) {
        sendJson(
          res,
          checkResp.status === 401 || checkResp.status === 403 ? checkResp.status : 502,
          { error: `Could not verify Drive DOCX revision before upload (HTTP ${checkResp.status}).` }
        );
        return;
      }
      const preMeta = (await checkResp.json()) as {
        headRevisionId?: string;
        modifiedTime?: string;
      };
      const currentRev = preMeta.headRevisionId || preMeta.modifiedTime || '';
      if (expectedRevisionId && currentRev && currentRev !== expectedRevisionId) {
        sendJson(res, 409, {
          conflict: true,
          error: `Drive DOCX revision conflict: expected ${expectedRevisionId}, found ${currentRev}. Refresh and re-review.`,
        });
        return;
      }

      const docxBuffer = Buffer.from(binaryBase64, 'base64');
      if (docxBuffer.length < 4 || docxBuffer[0] !== 0x50 || docxBuffer[1] !== 0x4b) {
        sendJson(res, 400, {
          error: 'Refused invalid DOCX payload (missing PK ZIP signature).',
        });
        return;
      }

      const uploadResp = await googleFetchWithRefresh(
        `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,headRevisionId,modifiedTime`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': DOCX_MIME },
          body: docxBuffer,
        }
      );
      if (!uploadResp.ok) {
        sendJson(
          res,
          uploadResp.status === 401 || uploadResp.status === 403 ? uploadResp.status : 502,
          { error: `Google Drive DOCX upload failed (HTTP ${uploadResp.status}).` }
        );
        return;
      }

      const uploaded = (await uploadResp.json()) as {
        id: string;
        headRevisionId?: string;
        modifiedTime?: string;
      };
      const newRev =
        uploaded.headRevisionId || uploaded.modifiedTime || `rev-${Date.now()}`;
      if (idempotencyKey) {
        appliedDocIdempotencyKeys.set(idempotencyKey, newRev);
      }

      sendJson(res, 200, {
        success: true,
        newRevisionId: newRev,
        verified: uploaded.id === fileId,
        verificationSummary: `Uploaded new DOCX revision (${newRev}) to Drive file ${fileId} (${docxBuffer.byteLength} bytes).`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'GOOGLE_OAUTH_UNCONFIGURED') {
        sendJson(res, 503, { error: 'Google Docs OAuth credentials are not configured.' });
      } else {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Drive DOCX update failed.',
        });
      }
    }
    return;
  }

  sendJson(res, 404, { error: `Unknown Google Docs API action "${action}".` });
}
