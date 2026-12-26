// Vercel Serverless Function: POST /api/dev/checks/run

import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 501;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      error:
        'Live Vitest, tsc, and vite build checks execute inside the local dev environment ("npm run dev"), not on deployed Vercel serverless functions.',
    })
  );
}
