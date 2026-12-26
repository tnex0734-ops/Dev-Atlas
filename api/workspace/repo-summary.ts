// Vercel Serverless Function: GET /api/workspace/repo-summary
// Self-contained ESM handler returning real commit history & repository metadata
// for tnex0734-ops/Dev-Atlas.

import type { IncomingMessage, ServerResponse } from 'node:http';

function sendJson(res: ServerResponse, status: number, payload: unknown, cacheControl = 'public, s-maxage=900, stale-while-revalidate=1800') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

interface GitHubCommitItem {
  sha: string;
  html_url: string;
  commit?: {
    message?: string;
    author?: { name?: string; date?: string };
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' }, 'no-store');
    return;
  }

  const owner = (process.env.VERCEL_GIT_REPO_OWNER || 'tnex0734-ops').trim();
  const slug = (process.env.VERCEL_GIT_REPO_SLUG || 'Dev-Atlas').trim();
  const branch = (process.env.VERCEL_GIT_COMMIT_REF || 'main').trim();
  const sha = (process.env.VERCEL_GIT_COMMIT_SHA || '').trim();

  const headers: Record<string, string> = {
    'User-Agent': 'DevAtlas-RepoSummary/1.0',
    Accept: 'application/vnd.github+json',
  };
  const token = (process.env.GITHUB_TOKEN || '').trim();
  if (token) headers.Authorization = `Bearer ${token}`;

  let commits: Array<{ sha: string; shortSha: string; date: string; author: string; subject: string; url: string }> = [];
  let source: 'github-live' | 'vercel-env' = 'vercel-env';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://api.github.com/repos/${owner}/${slug}/commits?sha=${encodeURIComponent(branch)}&per_page=10`,
      { headers, signal: controller.signal }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as GitHubCommitItem[];
      source = 'github-live';
      commits = data.map((c) => ({
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        date: (c.commit?.author?.date || '').slice(0, 10),
        author: c.commit?.author?.name || owner,
        subject: (c.commit?.message || '').split('\n')[0],
        url: c.html_url,
      }));
    }
  } catch {
    // Graceful degradation using Vercel git environment metadata
  }

  sendJson(res, 200, {
    repo: `${owner}/${slug}`,
    branch,
    headSha: sha || commits[0]?.sha || 'unknown',
    shortSha: (sha || commits[0]?.sha || 'main').slice(0, 7),
    source,
    capturedAt: new Date().toISOString(),
    commits,
  });
}
