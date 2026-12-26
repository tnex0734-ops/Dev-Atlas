// Local Vite dev server route helper for /api/market/live & /api/workspace/repo-summary
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import marketLiveHandler from '../api/market/live';

const execFileAsync = promisify(execFile);

export async function handleMarketAndRepoDevRoute(
  req: IncomingMessage,
  res: ServerResponse,
  reqUrl: string,
  rootDir: string,
  sendJson: (res: ServerResponse, status: number, payload: unknown) => void
): Promise<boolean> {
  const pathOnly = reqUrl.split('?')[0];

  if (req.method === 'GET' && pathOnly === '/api/market/live') {
    await marketLiveHandler(req, res);
    return true;
  }

  if (req.method === 'GET' && pathOnly === '/api/workspace/repo-summary') {
    try {
      const [branchOut, logOut] = await Promise.all([
        execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: rootDir, timeout: 4000 }),
        execFileAsync(
          'git',
          ['log', '-n', '10', '--pretty=format:%H|%ad|%an|%s', '--date=short'],
          { cwd: rootDir, timeout: 4000 }
        ),
      ]);
      const branch = branchOut.stdout.trim() || 'main';
      const commits = logOut.stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [sha, date, author, ...rest] = line.split('|');
          return {
            sha,
            shortSha: sha.slice(0, 7),
            date,
            author,
            subject: rest.join('|'),
            url: `https://github.com/tnex0734-ops/Dev-Atlas/commit/${sha}`,
          };
        });

      sendJson(res, 200, {
        repo: 'tnex0734-ops/Dev-Atlas',
        branch,
        headSha: commits[0]?.sha || 'unknown',
        shortSha: commits[0]?.shortSha || 'head',
        source: 'local-git',
        capturedAt: new Date().toISOString(),
        commits,
      });
    } catch {
      sendJson(res, 200, {
        repo: 'tnex0734-ops/Dev-Atlas',
        branch: 'main',
        headSha: 'unavailable',
        shortSha: 'main',
        source: 'fallback',
        capturedAt: new Date().toISOString(),
        commits: [],
      });
    }
    return true;
  }

  return false;
}
