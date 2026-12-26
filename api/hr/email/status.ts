// Vercel Serverless Function: GET /api/hr/email/status
// Reports Gmail API configuration readiness WITHOUT exposing secrets or unmasked sender addresses.

import type { IncomingMessage, ServerResponse } from 'node:http';

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function maskEmailHint(email?: string): string | null {
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return null;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

function cleanEnv(value?: string): string {
  const trimmed = (value || '').trim();
  return trimmed.replace(/^(['"])(.*)\1$/, '$2').trim();
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const hasRefreshSet = Boolean(
    cleanEnv(process.env.GMAIL_CLIENT_ID) &&
      cleanEnv(process.env.GMAIL_CLIENT_SECRET) &&
      cleanEnv(process.env.GMAIL_REFRESH_TOKEN)
  );
  const hasStaticToken = Boolean(cleanEnv(process.env.GMAIL_OAUTH_ACCESS_TOKEN));
  const hasAdminKey = Boolean(cleanEnv(process.env.HR_EMAIL_API_KEY));
  const configured = hasAdminKey && (hasRefreshSet || hasStaticToken);

  let reason: string;
  if (!hasRefreshSet && !hasStaticToken) {
    reason =
      'Gmail OAuth environment variables are not configured on this deployment. Use "Open in Gmail" to send directly from your browser.';
  } else if (!hasAdminKey) {
    reason =
      'Production safeguard: set HR_EMAIL_API_KEY in server environment variables before enabling public /api/hr/email/send requests.';
  } else {
    reason = hasRefreshSet
      ? 'Production Gmail API ready with auto-refreshing OAuth credentials (protected by HR_EMAIL_API_KEY).'
      : 'Production Gmail API ready (protected by HR_EMAIL_API_KEY). Add refresh credentials to avoid 1-hour expiry.';
  }

  sendJson(res, 200, {
    configured,
    requiresAuthKey: true,
    provider: configured ? 'gmail-api' : 'unconfigured',
    senderHint: configured ? maskEmailHint(process.env.GMAIL_SENDER_ADDRESS) : null,
    autoRefreshEnabled: configured && hasRefreshSet,
    reason,
  });
}
