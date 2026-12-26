// Vercel Serverless Function: GET /api/graphify/status
// Truthfully reports that local AST parsing, Git history, and Vitest test execution require
// running locally (`npm run dev`), avoiding broken 404 HTML responses in deployed environments.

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

  sendJson(res, 200, {
    bridgeAvailable: false,
    repoName: 'DevAtlas',
    branch: 'deployed',
    headSha: 'unavailable',
    shortSha: 'vercel',
    workingTreeDirty: false,
    tsAstAvailable: false,
    gitAvailable: false,
    graphifyCliAvailable: false,
    graphifyJsonExists: false,
    mcpAvailable: false,
    isStale: true,
    staleReasons: [
      'Deployed static/serverless mode: live TypeScript AST scanning, Git history, and Vitest test runs are available locally via "npm run dev". Use "Import JSON" or "Demo Sample" here.',
    ],
    cliDetails:
      'Running on Vercel deployment: upload a graph.json artifact or switch to Demo Sample to explore the graph interactively.',
    mcpReason: 'Graphify MCP server is only accessible in local workspace environments.',
  });
}
