// Vercel Serverless Function: POST /api/hr/email/send
// Production-hardened Gmail API relay:
// - Fails closed if HR_EMAIL_API_KEY or Gmail credentials are unset
// - Verifies Authorization: Bearer <HR_EMAIL_API_KEY> using crypto.timingSafeEqual
// - Enforces same-origin (or ALLOWED_APP_ORIGIN) check to mitigate CSRF
// - Requires explicit humanConfirmed (+ rejectionConfirmed for non-shortlisted notices)
// - Auto-refreshes OAuth tokens when GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN exist
// - Caps batch size & message lengths, sanitizes RFC 822 headers, and avoids leaking secrets

import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_RECIPIENTS_PER_BATCH = 20;
const MAX_SUBJECT_CHARS = 240;
const MAX_MESSAGE_BODY_CHARS = 20_000;
const sentIdempotencyKeys = new Set<string>();
let cachedToken: { token: string; expiresAtMs: number } | null = null;

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function cleanEnv(value?: string): string {
  const trimmed = (value || '').trim();
  return trimmed.replace(/^(['"])(.*)\1$/, '$2').trim();
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function verifyBearerKey(authHeader: string | undefined, expected: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = cleanEnv(authHeader.slice('Bearer '.length));
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isOriginAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return true;
  const configuredAllowed = process.env.ALLOWED_APP_ORIGIN?.trim();
  if (configuredAllowed && origin === configuredAllowed) return true;
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
  const host = Array.isArray(rawHost) ? rawHost[0] : String(rawHost || '').split(',')[0].trim();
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
      throw new Error('Request payload exceeds 1 MB limit.');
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

async function refreshTokenIfConfigured(): Promise<{ token?: string; error?: string }> {
  const clientId = cleanEnv(process.env.GMAIL_CLIENT_ID);
  const clientSecret = cleanEnv(process.env.GMAIL_CLIENT_SECRET);
  const refreshToken = cleanEnv(process.env.GMAIL_REFRESH_TOKEN);
  if (!clientId || !clientSecret || !refreshToken) return {};

  if (cachedToken && cachedToken.expiresAtMs > Date.now() + 60_000) {
    return { token: cachedToken.token };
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
  if (!resp.ok) {
    const errJson = (await resp.json().catch(() => ({}))) as { error?: string; error_description?: string };
    return {
      error: `Gmail OAuth refresh failed (${errJson.error || resp.status}): ${errJson.error_description || 'Re-authorize GMAIL_REFRESH_TOKEN'}.`,
    };
  }
  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return { error: 'Google OAuth returned no access_token.' };
  cachedToken = {
    token: json.access_token,
    expiresAtMs: Date.now() + Math.max(300, Number(json.expires_in || 3600)) * 1000,
  };
  return { token: json.access_token };
}

async function sendMessage(options: {
  senderAddress?: string;
  toEmail: string;
  subject: string;
  body: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(sanitizeHeader(options.subject), 'utf8').toString('base64')}?=`;
  const headers = [
    ...(options.senderAddress ? [`From: ${sanitizeHeader(options.senderAddress)}`] : []),
    `To: ${sanitizeHeader(options.toEmail)}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
  ];
  const raw = Buffer.from(`${headers.join('\r\n')}\r\n\r\n${options.body}`, 'utf8').toString('base64url');

  const attempt = async (token: string) =>
    fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });

  const refreshResult = await refreshTokenIfConfigured();
  let token = refreshResult.token || cleanEnv(process.env.GMAIL_OAUTH_ACCESS_TOKEN);
  if (!token) {
    return {
      ok: false,
      error: refreshResult.error || 'Gmail OAuth credentials are not configured.',
    };
  }

  let resp = await attempt(token);
  if (resp.status === 401) {
    cachedToken = null;
    const retryRefresh = await refreshTokenIfConfigured();
    if (retryRefresh.token) {
      resp = await attempt(retryRefresh.token);
    }
  }

  if (!resp.ok) {
    return {
      ok: false,
      error:
        resp.status === 401
          ? 'Gmail API HTTP 401: Token expired or revoked.'
          : resp.status === 403
          ? 'Gmail API HTTP 403: Check Gmail API enablement, gmail.send scope, and Test users.'
          : `Gmail API HTTP ${resp.status}: ${resp.statusText || 'Request failed'}`,
    };
  }
  const data = (await resp.json()) as { id?: string };
  return { ok: true, messageId: data.id || `gmail-${crypto.randomUUID()}` };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!isOriginAllowed(req)) {
    sendJson(res, 403, { error: 'Cross-origin request blocked.' });
    return;
  }

  const adminKey = cleanEnv(process.env.HR_EMAIL_API_KEY);
  if (!adminKey) {
    sendJson(res, 503, {
      sent: [],
      failed: [],
      skippedDuplicates: 0,
      error:
        'Production safeguard: HR_EMAIL_API_KEY is not configured. Refusing unauthenticated email sends.',
    });
    return;
  }
  if (!req.headers.authorization || !req.headers.authorization.startsWith('Bearer ')) {
    sendJson(res, 401, {
      error:
        'Missing Server HR Email API Key: enter the exact HR_EMAIL_API_KEY password you saved in Vercel into the "Server HR Email API Key" box above.',
    });
    return;
  }
  if (!verifyBearerKey(req.headers.authorization, adminKey)) {
    sendJson(res, 401, {
      error:
        'Invalid Server HR Email API Key: the key entered in the box does not match the HR_EMAIL_API_KEY saved in Vercel Environment Variables (check spelling or re-save HR_EMAIL_API_KEY in Vercel + Redeploy).',
    });
    return;
  }

  try {
    const payload = await readJsonBody(req);
    if (payload.humanConfirmed !== true) {
      sendJson(res, 400, { error: 'Explicit human confirmation is required.' });
      return;
    }
    if (payload.isRejection === true && payload.rejectionConfirmed !== true) {
      sendJson(res, 400, {
        error: 'Non-shortlisted / rejection emails require explicit HR approval confirmation.',
      });
      return;
    }
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    if (messages.length === 0 || messages.length > MAX_RECIPIENTS_PER_BATCH) {
      sendJson(res, 400, {
        error: `Provide between 1 and ${MAX_RECIPIENTS_PER_BATCH} recipient messages per batch.`,
      });
      return;
    }

    const sender = cleanEnv(process.env.GMAIL_SENDER_ADDRESS) || undefined;
    const sent: Array<{ idempotencyKey: string; toEmail: string; providerMessageId: string }> = [];
    const failed: Array<{ toEmail: string; error: string }> = [];
    let skippedDuplicates = 0;

    for (const rawMsg of messages) {
      const m = rawMsg as Record<string, unknown>;
      const toEmail = typeof m.toEmail === 'string' ? m.toEmail.trim() : '';
      const subject = typeof m.subject === 'string' ? m.subject.trim() : '';
      const body = typeof m.body === 'string' ? m.body : '';
      const idempotencyKey =
        typeof m.idempotencyKey === 'string' && m.idempotencyKey.trim()
          ? m.idempotencyKey.trim()
          : `${toEmail}:${subject}`;

      if (
        !EMAIL_PATTERN.test(toEmail) ||
        !subject ||
        subject.length > MAX_SUBJECT_CHARS ||
        !body.trim() ||
        body.length > MAX_MESSAGE_BODY_CHARS
      ) {
        failed.push({ toEmail: toEmail || '(empty)', error: 'Invalid email, subject, or body length.' });
        continue;
      }
      if (sentIdempotencyKeys.has(idempotencyKey)) {
        skippedDuplicates += 1;
        continue;
      }

      const result = await sendMessage({ senderAddress: sender, toEmail, subject, body });
      if (result.ok && result.messageId) {
        sentIdempotencyKeys.add(idempotencyKey);
        sent.push({ idempotencyKey, toEmail, providerMessageId: result.messageId });
      } else {
        failed.push({ toEmail, error: result.error || 'Unknown Gmail API error.' });
      }
    }

    sendJson(res, failed.length > 0 && sent.length === 0 ? 502 : 200, {
      sent,
      failed,
      skippedDuplicates,
    });
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Invalid email send request.',
    });
  }
}
