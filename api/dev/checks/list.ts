// Vercel Serverless Function: GET /api/dev/checks/list

import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      available: false,
      checks: [],
      reason: 'Local TypeScript/Vitest check runner is only enabled during local "npm run dev".',
    })
  );
}
