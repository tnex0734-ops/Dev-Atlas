// Vercel Serverless Function: /api/docs/google/[action]
// Bridges status, disconnect, metadata, read, update-docs, and update-docx routes on Vercel
// using shared server/googleDocsDevRoutes logic while enforcing same-origin checks & size caps.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleGoogleDocsDevRoute } from '../../../server/googleDocsDevRoutes';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function isOriginAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return true;
  const configuredAllowed = process.env.ALLOWED_APP_ORIGIN?.trim();
  if (configuredAllowed && origin === configuredAllowed) return true;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!host || typeof host !== 'string') return false;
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
  const normalizedUrl = rawPath.startsWith('/api/docs/google/')
    ? rawPath
    : `/api/docs/google/${String(actionParam || '').replace(/^\/+/, '')}`;

  const handled = await handleGoogleDocsDevRoute(req, res, normalizedUrl, {
    rootDir: process.cwd(),
    readEnv: (key) => process.env[key]?.trim() || undefined,
    readJsonBody,
    sendJson,
  });

  if (!handled) {
    sendJson(res, 404, { error: 'Unknown Google Docs API route.' });
  }
}
