// Vercel Serverless Function: GET /api/graphify/status
// Reports live bridge availability (false in serverless) plus build-time AST snapshot
// metadata derived from Vercel deployment environment variables.

import type { IncomingMessage, ServerResponse } from 'node:http';

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const owner = (process.env.VERCEL_GIT_REPO_OWNER || '').trim();
  const slug = (process.env.VERCEL_GIT_REPO_SLUG || '').trim();
  const repoName = owner && slug ? `${owner}/${slug}` : 'DevAtlas';
  const branch = (process.env.VERCEL_GIT_COMMIT_REF || 'main').trim();
  const headSha = (process.env.VERCEL_GIT_COMMIT_SHA || 'deployed').trim();
  const shortSha = headSha === 'deployed' ? 'deployed' : headSha.slice(0, 7);

  sendJson(res, 200, {
    bridgeAvailable: false,
    snapshotAvailable: true,
    snapshotUrl: '/codegraph-snapshot.json',
    repoName,
    branch,
    headSha,
    shortSha,
    workingTreeDirty: false,
    tsAstAvailable: false,
    gitAvailable: false,
    graphifyCliAvailable: false,
    graphifyJsonExists: false,
    mcpAvailable: false,
    isStale: false,
    staleReasons: [
      'Deployed build-time AST snapshot active. Run "npm run dev" locally for live Git history, file edits, and Vitest test execution.',
    ],
    cliDetails:
      'Viewing pre-indexed repository TypeScript AST snapshot built for this deployment. Git history and Vitest runs stay local-only.',
    mcpReason: 'Graphify MCP server is only accessible in local workspace environments.',
  });
}
