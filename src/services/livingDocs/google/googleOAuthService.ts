// Google Workspace OAuth readiness client for Living Documentation.
// Never handles client secrets, refresh tokens, or raw access tokens in browser storage or code.

import { GoogleOAuthStatus } from '../../../types/googleLivingDocs';

export const RECOMMENDED_GOOGLE_DOCS_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const googleOAuthService = {
  async getConnectionStatus(): Promise<GoogleOAuthStatus> {
    try {
      const resp = await fetch('/api/docs/google/status');
      const ct = resp.headers?.get?.('content-type') || '';
      if (!resp.ok || !ct.includes('application/json')) {
        return {
          configured: false,
          connected: false,
          provider: 'unconfigured',
          accountHint: null,
          autoRefreshEnabled: false,
          scopes: [...RECOMMENDED_GOOGLE_DOCS_SCOPES],
          reason:
            'Google Docs backend endpoint is unavailable on this host. Start with npm run dev or deploy backend functions. Local Demo Mode remains available.',
        };
      }
      return (await resp.json()) as GoogleOAuthStatus;
    } catch {
      return {
        configured: false,
        connected: false,
        provider: 'unconfigured',
        accountHint: null,
        autoRefreshEnabled: false,
        scopes: [...RECOMMENDED_GOOGLE_DOCS_SCOPES],
        reason:
          'Unable to reach /api/docs/google/status. Use Local Demo Mode until Google OAuth is configured on the server.',
      };
    }
  },

  async disconnect(): Promise<{ ok: boolean; message: string }> {
    try {
      const resp = await fetch('/api/docs/google/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const ct = resp.headers?.get?.('content-type') || '';
      if (!resp.ok || !ct.includes('application/json')) {
        return {
          ok: false,
          message: 'Backend disconnect endpoint unavailable. Remove server env vars or revoke at myaccount.google.com/permissions.',
        };
      }
      const data = (await resp.json()) as { message?: string };
      return {
        ok: true,
        message: data.message || 'Disconnected cached server session. Your Google Drive files were not modified.',
      };
    } catch {
      return {
        ok: false,
        message: 'Network error while disconnecting cached Google session.',
      };
    }
  },
};
