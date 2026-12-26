import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { handleGoogleDocsDevRoute } from './googleDocsDevRoutes';
import { handleGraphifyDevRoute } from './graphifyDevRoutes';
import { handleMarketAndRepoDevRoute } from './marketLiveFetcher';

interface CheckDefinition {
  id: string;
  label: string;
  description: string;
  commandLabel: string;
  args: (rootDir: string) => string[];
  kind: 'vitest' | 'tsc' | 'vite-build';
}

const CHECK_ALLOWLIST: Record<string, CheckDefinition> = {
  typecheck: {
    id: 'typecheck',
    label: 'TypeScript Typecheck',
    description: 'Checks all TypeScript files with strict compiler rules (no emit).',
    commandLabel: 'tsc --noEmit',
    kind: 'tsc',
    args: (root) => [path.join(root, 'node_modules/typescript/bin/tsc'), '--noEmit'],
  },
  'hr-tests': {
    id: 'hr-tests',
    label: 'HR Security & Fairness Suite',
    description: 'Tests CSV validation, prompt-injection defence, vault rules, and email safeguards.',
    commandLabel: 'vitest run hrSecurityAndFairness + hrWorkflowAndIsolation',
    kind: 'vitest',
    args: (root) => [
      path.join(root, 'node_modules/vitest/vitest.mjs'),
      'run',
      'src/__tests__/hrSecurityAndFairness.test.ts',
      'src/__tests__/hrWorkflowAndIsolation.test.tsx',
    ],
  },
  'design-tests': {
    id: 'design-tests',
    label: 'Design Review & Figma Suite',
    description: 'Tests Embed 2.0 URL allowlisting, Spotify Mix preview, pins, and audit history.',
    commandLabel: 'vitest run designReviewStudio',
    kind: 'vitest',
    args: (root) => [
      path.join(root, 'node_modules/vitest/vitest.mjs'),
      'run',
      'src/__tests__/designReviewStudio.test.tsx',
    ],
  },
  'unit-tests': {
    id: 'unit-tests',
    label: 'Full Vitest Test Suite',
    description: 'Runs every test file across the entire repository.',
    commandLabel: 'vitest run',
    kind: 'vitest',
    args: (root) => [path.join(root, 'node_modules/vitest/vitest.mjs'), 'run'],
  },
  build: {
    id: 'build',
    label: 'Production Vite Build',
    description: 'Compiles the production bundle via Vite to verify deployability.',
    commandLabel: 'vite build',
    kind: 'vite-build',
    args: (root) => [path.join(root, 'node_modules/vite/bin/vite.js'), 'build'],
  },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_RECIPIENTS_PER_BATCH = 20;
const MAX_SUBJECT_CHARS = 240;
const MAX_MESSAGE_BODY_CHARS = 20_000;
const MAX_OUTPUT_CHARS = 24_000;
const CHECK_TIMEOUT_MS = 120_000;
const sentIdempotencyKeys = new Set<string>();
let cachedRefreshedToken: { token: string; expiresAtMs: number } | null = null;

function isLoopbackHostname(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return LOOPBACK_HOSTS.has(clean) || LOOPBACK_HOSTS.has(`[${clean}]`);
}

function isAllowedLocalRequest(req: IncomingMessage): { ok: boolean; reason?: string } {
  const remote = req.socket?.remoteAddress || '';
  const isRemoteLoopback =
    !remote ||
    remote === '127.0.0.1' ||
    remote === '::1' ||
    remote === '::ffff:127.0.0.1';
  if (!isRemoteLoopback) {
    return { ok: false, reason: 'Local API routes accept loopback connections only.' };
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    try {
      const parsed = new URL(origin);
      if (!isLoopbackHostname(parsed.hostname)) {
        return { ok: false, reason: 'Blocked cross-origin request to local dev API.' };
      }
    } catch {
      return { ok: false, reason: 'Blocked malformed Origin header.' };
    }
  }

  const host = req.headers.host;
  if (typeof host === 'string' && host.trim()) {
    const hostname = host.startsWith('[')
      ? host.slice(0, host.indexOf(']') + 1)
      : host.split(':')[0];
    if (!isLoopbackHostname(hostname)) {
      return { ok: false, reason: 'Blocked non-loopback Host header.' };
    }
  }

  return { ok: true };
}

function readServerEnvVar(rootDir: string, key: string): string | undefined {
  if (process.env[key]?.trim()) {
    return process.env[key]?.trim();
  }
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(rootDir, filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = line.slice(0, eqIdx).trim();
        if (k !== key) continue;
        const val = line.slice(eqIdx + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
        if (val) return val;
      }
    } catch {
      // Ignore unreadable env file cleanly
    }
  }
  return undefined;
}

function maskEmailHint(email?: string): string | null {
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return null;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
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

function parseCheckSummary(kind: CheckDefinition['kind'], combined: string, exitCode: number) {
  const clean = combined.replace(/\u001b\[[0-9;]*m/g, '');
  if (kind === 'vitest') {
    const filesMatch = clean.match(/Test Files\s+(\d+)\s+passed\s*\((\d+)\)/i);
    const failedFilesMatch = clean.match(/Test Files\s+(\d+)\s+failed/i);
    const testsMatch = clean.match(/Tests\s+(\d+)\s+passed\s*\((\d+)\)/i);
    const failedTestsMatch = clean.match(/Tests\s+(\d+)\s+failed/i);
    const passedFiles = filesMatch ? Number(filesMatch[1]) : 0;
    const totalFiles = filesMatch ? Number(filesMatch[2]) : 0;
    const failedFiles = failedFilesMatch ? Number(failedFilesMatch[1]) : 0;
    const passedTests = testsMatch ? Number(testsMatch[1]) : 0;
    const totalTests = testsMatch ? Number(testsMatch[2]) : 0;
    const failedTests = failedTestsMatch ? Number(failedTestsMatch[1]) : 0;
    return {
      passedFiles,
      failedFiles,
      totalFiles,
      passedTests,
      failedTests,
      totalTests,
      headline:
        exitCode === 0
          ? `${passedFiles}/${totalFiles || passedFiles} test files • ${passedTests} tests passed`
          : `Tests exited with code ${exitCode} (${failedTests || 'see output'} failed)`,
    };
  }
  if (kind === 'tsc') {
    const errorMatches = clean.match(/error TS\d+:/g) || [];
    return {
      errorCount: errorMatches.length,
      headline:
        exitCode === 0
          ? '0 TypeScript errors'
          : `${errorMatches.length || 'Multiple'} TypeScript error(s) found`,
    };
  }
  const modulesMatch = clean.match(/(\d+)\s+modules transformed/i);
  const builtMatch = clean.match(/built in\s+([^\n]+)/i);
  return {
    modulesTransformed: modulesMatch ? Number(modulesMatch[1]) : undefined,
    headline:
      exitCode === 0
        ? `Build succeeded${modulesMatch ? ` (${modulesMatch[1]} modules)` : ''}${builtMatch ? ` in ${builtMatch[1].trim()}` : ''}`
        : `Build failed (exit code ${exitCode})`,
  };
}

function runAllowlistedCheck(rootDir: string, def: CheckDefinition): Promise<{
  checkId: string;
  label: string;
  commandLabel: string;
  exitCode: number;
  passed: boolean;
  durationMs: number;
  timestamp: string;
  summary: ReturnType<typeof parseCheckSummary>;
  output: string;
}> {
  return new Promise((resolve) => {
    const started = Date.now();
    const args = def.args(rootDir);
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (exitCode: number, note?: string) => {
      if (settled) return;
      settled = true;
      const combined = `${stdout}${stderr ? `\n${stderr}` : ''}${note ? `\n${note}` : ''}`
        .replace(/\u001b\[[0-9;]*m/g, '');
      const trimmed =
        combined.length > MAX_OUTPUT_CHARS
          ? `... [truncated earlier output]\n${combined.slice(-MAX_OUTPUT_CHARS)}`
          : combined;
      resolve({
        checkId: def.id,
        label: def.label,
        commandLabel: def.commandLabel,
        exitCode,
        passed: exitCode === 0,
        durationMs: Date.now() - started,
        timestamp: new Date().toISOString(),
        summary: parseCheckSummary(def.kind, combined, exitCode),
        output: trimmed.trim() || '(no output)',
      });
    };

    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      shell: false,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });

    const timer = setTimeout(() => {
      child.kill();
      finish(124, `Timed out after ${CHECK_TIMEOUT_MS / 1000}s`);
    }, CHECK_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      finish(1, `Failed to spawn runner: ${err.message}`);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      finish(code ?? 1);
    });
  });
}

async function refreshAccessTokenIfPossible(rootDir: string): Promise<string | undefined> {
  const clientId = readServerEnvVar(rootDir, 'GMAIL_CLIENT_ID');
  const clientSecret = readServerEnvVar(rootDir, 'GMAIL_CLIENT_SECRET');
  const refreshToken = readServerEnvVar(rootDir, 'GMAIL_REFRESH_TOKEN');
  if (!clientId || !clientSecret || !refreshToken) return undefined;

  if (cachedRefreshedToken && cachedRefreshedToken.expiresAtMs > Date.now() + 60_000) {
    return cachedRefreshedToken.token;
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
  const data = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return undefined;
  cachedRefreshedToken = {
    token: data.access_token,
    expiresAtMs: Date.now() + Math.max(300, Number(data.expires_in || 3600)) * 1000,
  };
  return data.access_token;
}

async function resolveGmailToken(rootDir: string, forceRefresh = false): Promise<string | undefined> {
  if (!forceRefresh) {
    const refreshed = await refreshAccessTokenIfPossible(rootDir);
    if (refreshed) return refreshed;
    const staticToken = readServerEnvVar(rootDir, 'GMAIL_OAUTH_ACCESS_TOKEN');
    if (staticToken) return staticToken;
  }
  cachedRefreshedToken = null;
  return await refreshAccessTokenIfPossible(rootDir);
}

async function sendViaGmailApi(options: {
  rootDir: string;
  senderAddress?: string;
  toEmail: string;
  subject: string;
  body: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const safeTo = sanitizeHeader(options.toEmail);
  const safeSubject = sanitizeHeader(options.subject);
  const encodedSubject = `=?UTF-8?B?${Buffer.from(safeSubject, 'utf8').toString('base64')}?=`;

  const headers = [
    ...(options.senderAddress ? [`From: ${sanitizeHeader(options.senderAddress)}`] : []),
    `To: ${safeTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
  ];
  const rfc822 = `${headers.join('\r\n')}\r\n\r\n${options.body}`;
  const raw = Buffer.from(rfc822, 'utf8').toString('base64url');

  const attemptSend = async (token: string) =>
    fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });

  let token = await resolveGmailToken(options.rootDir, false);
  if (!token) {
    return { ok: false, error: 'Gmail OAuth credentials are not configured on the server.' };
  }

  let resp = await attemptSend(token);
  if (resp.status === 401) {
    const refreshed = await resolveGmailToken(options.rootDir, true);
    if (refreshed) {
      resp = await attemptSend(refreshed);
    }
  }

  if (!resp.ok) {
    return {
      ok: false,
      error:
        resp.status === 401
          ? 'Gmail API HTTP 401: Access token expired or revoked. Generate a fresh token or add GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN.'
          : resp.status === 403
          ? 'Gmail API HTTP 403: Confirm Gmail API is enabled, scope includes gmail.send, and your account is listed in Test users.'
          : `Gmail API HTTP ${resp.status}: ${resp.statusText || 'Request failed'}`,
    };
  }
  const data = (await resp.json()) as { id?: string };
  return { ok: true, messageId: data.id || `gmail-${crypto.randomUUID()}` };
}

export function localDevApiPlugin(): Plugin {
  return {
    name: 'devatlas-local-api',
    enforce: 'pre',
    apply: 'serve',
    configureServer(server) {
      const rootDir = server.config.root || process.cwd();

      const apiMiddleware = async (
        req: IncomingMessage,
        res: ServerResponse,
        next: () => void
      ) => {
        const reqUrl = (req.url || '').split('?')[0];
        if (!reqUrl.startsWith('/api/')) {
          next();
          return;
        }

        // Security: reject cross-origin or non-loopback requests to local dev endpoints
        const guard = isAllowedLocalRequest(req);
        if (!guard.ok) {
          sendJson(res, 403, { error: guard.reason });
          return;
        }

        // 1. Check Gmail server-side OAuth status (never returns secret values)
        if (req.method === 'GET' && reqUrl === '/api/hr/email/status') {
          const staticToken = readServerEnvVar(rootDir, 'GMAIL_OAUTH_ACCESS_TOKEN');
          const hasRefreshSet = Boolean(
            readServerEnvVar(rootDir, 'GMAIL_CLIENT_ID') &&
              readServerEnvVar(rootDir, 'GMAIL_CLIENT_SECRET') &&
              readServerEnvVar(rootDir, 'GMAIL_REFRESH_TOKEN')
          );
          const sender = readServerEnvVar(rootDir, 'GMAIL_SENDER_ADDRESS');

          let configured = Boolean(staticToken || hasRefreshSet);
          let reason = hasRefreshSet
            ? 'Server-side Gmail OAuth refresh credentials detected. Tokens auto-refresh safely.'
            : 'Server-side Gmail OAuth token detected (expires ~1 hr; add refresh credentials for long-lived sending).';

          if (!configured) {
            reason =
              'Server-side GMAIL_OAUTH_ACCESS_TOKEN is not set in .env.local. Use "Open in Gmail" to send directly from your browser, or configure OAuth in .env.local.';
          } else if (!hasRefreshSet && staticToken) {
            try {
              const infoResp = await fetch(
                `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(staticToken)}`,
                { signal: AbortSignal.timeout(2500) }
              );
              if (!infoResp.ok) {
                configured = false;
                reason =
                  'Your GMAIL_OAUTH_ACCESS_TOKEN in .env.local has expired (Google tokens expire after 1 hour). Refresh it in OAuth Playground or add GMAIL_CLIENT_ID + GMAIL_CLIENT_SECRET + GMAIL_REFRESH_TOKEN, or use "Open in Gmail" right away.';
              } else {
                const infoJson = (await infoResp.json()) as { scope?: string };
                if (infoJson.scope && !infoJson.scope.includes('gmail.send')) {
                  configured = false;
                  reason =
                    'GMAIL_OAUTH_ACCESS_TOKEN is missing https://www.googleapis.com/auth/gmail.send scope. Re-authorize with gmail.send or use "Open in Gmail".';
                }
              }
            } catch {
              // Network offline during status check; let send endpoint attempt call or fail clearly
            }
          }

          sendJson(res, 200, {
            configured,
            requiresAuthKey: false,
            provider: configured ? 'gmail-api' : 'unconfigured',
            senderHint: configured ? maskEmailHint(sender) : null,
            autoRefreshEnabled: configured && hasRefreshSet,
            reason,
          });
          return;
        }

        // 2. Real Gmail API server-side sender with human + rejection confirmation & idempotency
        if (req.method === 'POST' && reqUrl === '/api/hr/email/send') {
          try {
            const payload = await readJsonBody(req);
            const humanConfirmed = payload.humanConfirmed === true;
            const rejectionConfirmed = payload.rejectionConfirmed === true;
            const isRejection = payload.isRejection === true;
            const messages = Array.isArray(payload.messages) ? payload.messages : [];

            if (!humanConfirmed) {
              sendJson(res, 400, {
                error: 'Explicit human confirmation is required before sending candidate emails.',
              });
              return;
            }
            if (isRejection && !rejectionConfirmed) {
              sendJson(res, 400, {
                error: 'Non-shortlisted / rejection emails require explicit HR approval confirmation.',
              });
              return;
            }
            if (messages.length === 0) {
              sendJson(res, 400, { error: 'No recipient messages supplied.' });
              return;
            }
            if (messages.length > MAX_RECIPIENTS_PER_BATCH) {
              sendJson(res, 400, {
                error: `Batch exceeds maximum of ${MAX_RECIPIENTS_PER_BATCH} recipients per send.`,
              });
              return;
            }

            const hasCreds = Boolean(
              readServerEnvVar(rootDir, 'GMAIL_OAUTH_ACCESS_TOKEN') ||
                (readServerEnvVar(rootDir, 'GMAIL_CLIENT_ID') &&
                  readServerEnvVar(rootDir, 'GMAIL_CLIENT_SECRET') &&
                  readServerEnvVar(rootDir, 'GMAIL_REFRESH_TOKEN'))
            );
            const sender = readServerEnvVar(rootDir, 'GMAIL_SENDER_ADDRESS');
            if (!hasCreds) {
              sendJson(res, 503, {
                sent: [],
                failed: [],
                skippedDuplicates: 0,
                error:
                  'Server-side GMAIL_OAUTH_ACCESS_TOKEN is not configured in .env.local. Click "Open in Gmail" next to any candidate to send directly from your logged-in Gmail.',
              });
              return;
            }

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

              const result = await sendViaGmailApi({
                rootDir,
                senderAddress: sender,
                toEmail,
                subject,
                body,
              });
              if (result.ok && result.messageId) {
                sentIdempotencyKeys.add(idempotencyKey);
                sent.push({
                  idempotencyKey,
                  toEmail,
                  providerMessageId: result.messageId,
                });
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
          return;
        }

        // 3. List allowlisted test/build/typecheck runners
        if (req.method === 'GET' && reqUrl === '/api/dev/checks/list') {
          sendJson(res, 200, {
            available: true,
            checks: Object.values(CHECK_ALLOWLIST).map(({ id, label, description, commandLabel }) => ({
              id,
              label,
              description,
              commandLabel,
            })),
          });
          return;
        }

        // 4. Execute allowlisted check (strict allowlist; never shell=true)
        if (req.method === 'POST' && reqUrl === '/api/dev/checks/run') {
          try {
            const payload = await readJsonBody(req);
            const checkId = typeof payload.checkId === 'string' ? payload.checkId.trim() : '';
            const def = CHECK_ALLOWLIST[checkId];
            if (!def) {
              sendJson(res, 400, {
                error: `Unknown checkId "${checkId}". Allowed: ${Object.keys(CHECK_ALLOWLIST).join(', ')}`,
              });
              return;
            }
            const report = await runAllowlistedCheck(rootDir, def);
            sendJson(res, 200, report);
          } catch (err) {
            sendJson(res, 500, {
              error: err instanceof Error ? err.message : 'Failed to execute check.',
            });
          }
          return;
        }

        // 5. Google Docs & Drive DOCX Living Documentation endpoints
        const handledDocs = await handleGoogleDocsDevRoute(req, res, reqUrl, {
          rootDir,
          readEnv: (key) => readServerEnvVar(rootDir, key),
          readJsonBody,
          sendJson,
        });
        if (handledDocs) return;

        // 6. Graphify Code Intelligence, Git History/Diff & Impact Test Runner
        const handledGraphify = await handleGraphifyDevRoute(req, res, req.url || reqUrl, {
          rootDir,
          readJsonBody,
          sendJson,
        });
        if (handledGraphify) return;

        // 7. Live PostHog Market Intelligence & Dev-Atlas Repo Summary
        const handledMarket = await handleMarketAndRepoDevRoute(
          req,
          res,
          req.url || reqUrl,
          rootDir,
          sendJson
        );
        if (handledMarket) return;

        sendJson(res, 404, { error: 'Unknown API route.' });
      };

      // Insert at index 0 so /api/* never falls through to Vite's transformMiddleware
      // even when Vercel serverless files exist under api/**/*.ts on disk.
      server.middlewares.stack.unshift({
        route: '',
        handle: apiMiddleware as unknown as (
          req: IncomingMessage,
          res: ServerResponse,
          next: (err?: unknown) => void
        ) => void,
      });
    },
  };
}
