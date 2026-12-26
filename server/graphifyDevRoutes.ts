// Server-side Dev Bridge for Graphify Explorer, Real Git History/Diff & Allowlisted Test Execution.
// Security invariants:
// - Never exposes secret/.env files or runs shell=true on user input.
// - Strictly validates Git refs (SAFE_GIT_REF_REGEX) and workspace-relative paths.
// - Requires explicit human confirmation (approved: true) before running Vitest suites.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import ts from 'typescript';
import { adaptGraphifyJson } from '../src/services/graph/graphifyAdapter';
import type { CodeGraph } from '../src/types/graphTypes';
import {
  execGit,
  indexRepositoryWithTypeScript,
  inspectRepoGitStatus,
  isExcludedRelativePath,
  resolveSafeRepoPath,
  SAFE_GIT_REF_REGEX,
  type RepoIndexResult,
} from './repoAstIndexer';

export interface GraphifyDevRouteContext {
  rootDir: string;
  readJsonBody: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  sendJson: (res: ServerResponse, status: number, payload: unknown) => void;
}

export interface RecordedTestRun {
  runId: string;
  scope: 'affected' | 'full';
  commandLabel: string;
  testFiles: string[];
  commitSha: string;
  passed: boolean;
  cancelled: boolean;
  exitCode: number;
  durationMs: number;
  timestamp: string;
  passedFiles: number;
  failedFiles: number;
  passedTests: number;
  failedTests: number;
  failedTestDetails: string[];
  output: string;
}

const VALID_TEST_FILE_REGEX =
  /^src\/__tests__\/[A-Za-z0-9_.\-/]+\.(test|spec)\.(ts|tsx|js|jsx)$/;
const MAX_TEST_OUTPUT_CHARS = 32_000;
const TEST_TIMEOUT_MS = 180_000;

let cachedIndex: RepoIndexResult | null = null;
const testRunHistory: RecordedTestRun[] = [];
const activeTestProcesses = new Map<string, ChildProcess>();

async function checkGraphifyCliAvailable(rootDir: string): Promise<{
  cliAvailable: boolean;
  graphJsonExists: boolean;
  details: string;
}> {
  const graphJsonPath = path.join(rootDir, 'graphify-out', 'graph.json');
  const graphJsonExists = fs.existsSync(graphJsonPath);
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);

  try {
    const { stdout } = await execFileAsync('python', ['-m', 'graphify', '--help'], {
      cwd: rootDir,
      timeout: 3000,
      windowsHide: true,
    });
    return {
      cliAvailable: true,
      graphJsonExists,
      details: stdout.trim().slice(0, 200) || 'python -m graphify available',
    };
  } catch {
    return {
      cliAvailable: false,
      graphJsonExists,
      details:
        'Python package "graphify" / "graphifyy" is not installed in this environment; using live TypeScript Compiler AST indexer (local-ts-ast) for verified repository indexing.',
    };
  }
}

function parseHunkLineRanges(diffText: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  for (const line of diffText.split(/\r?\n/)) {
    const m = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (!m) continue;
    const start = Number(m[1]);
    const count = m[2] !== undefined ? Number(m[2]) : 1;
    ranges.push({
      start,
      end: Math.max(start, start + Math.max(0, count - 1)),
    });
  }
  return ranges;
}

function mapGitStatusLetter(
  letter: string
): 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' {
  const upper = letter.trim().charAt(0).toUpperCase();
  if (upper === 'A') return 'added';
  if (upper === 'D') return 'deleted';
  if (upper === 'R') return 'renamed';
  if (upper === '?') return 'untracked';
  return 'modified';
}

function parseNumStatMap(numStatOut: string): Map<string, { additions: number; deletions: number }> {
  const map = new Map<string, { additions: number; deletions: number }>();
  for (const line of numStatOut.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const additions = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
    const deletions = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    const filePath = (parts[parts.length - 1] || '').replace(/^"|"$/g, '');
    if (filePath) {
      map.set(filePath.split(path.sep).join('/'), { additions, deletions });
    }
  }
  return map;
}

function parseVitestSummary(combined: string, exitCode: number) {
  const clean = combined.replace(/\u001b\[[0-9;]*m/g, '');
  const passedFilesMatch = clean.match(/Test Files\s+(?:(\d+)\s+failed\s*\|\s*)?(\d+)\s+passed/i);
  const failedFilesExplicit = clean.match(/Test Files\s+(\d+)\s+failed/i);
  const testsLineMatch = clean.match(/Tests\s+(?:(\d+)\s+failed\s*\|\s*)?(\d+)\s+passed/i);
  const failedTestsExplicit = clean.match(/Tests\s+(\d+)\s+failed/i);

  const failedFiles = failedFilesExplicit ? Number(failedFilesExplicit[1]) : 0;
  const passedFiles = passedFilesMatch ? Number(passedFilesMatch[2]) : exitCode === 0 ? 1 : 0;
  const failedTests = failedTestsExplicit ? Number(failedTestsExplicit[1]) : 0;
  const passedTests = testsLineMatch ? Number(testsLineMatch[2]) : 0;

  const failedTestDetails: string[] = [];
  for (const line of clean.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('FAIL ') || trimmed.startsWith('× ') || trimmed.startsWith('AssertionError:')) {
      failedTestDetails.push(trimmed.slice(0, 220));
      if (failedTestDetails.length >= 25) break;
    }
  }

  return {
    passedFiles,
    failedFiles,
    passedTests,
    failedTests,
    failedTestDetails,
  };
}

function runVitestProcess(
  rootDir: string,
  runId: string,
  scope: 'affected' | 'full',
  testFiles: string[],
  commitSha: string
): Promise<RecordedTestRun> {
  return new Promise((resolve) => {
    const started = Date.now();
    const vitestBin = path.join(rootDir, 'node_modules', 'vitest', 'vitest.mjs');
    const args =
      scope === 'affected' && testFiles.length > 0
        ? [vitestBin, 'run', '--maxWorkers=2', ...testFiles]
        : [vitestBin, 'run', '--maxWorkers=2'];

    const commandLabel =
      scope === 'affected' && testFiles.length > 0
        ? `vitest run --maxWorkers=2 ${testFiles.join(' ')}`
        : 'vitest run --maxWorkers=2';

    let stdout = '';
    let stderr = '';
    let settled = false;
    let cancelled = false;

    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      shell: false,
      windowsHide: true,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });

    activeTestProcesses.set(runId, child);

    const finish = (exitCode: number, note?: string) => {
      if (settled) return;
      settled = true;
      activeTestProcesses.delete(runId);
      const rawCombined = `${stdout}${stderr ? `\n${stderr}` : ''}${note ? `\n${note}` : ''}`;
      const clean = rawCombined.replace(/\u001b\[[0-9;]*m/g, '');
      const trimmedOutput =
        clean.length > MAX_TEST_OUTPUT_CHARS
          ? `... [truncated earlier output]\n${clean.slice(-MAX_TEST_OUTPUT_CHARS)}`
          : clean;

      const parsed = parseVitestSummary(clean, exitCode);
      const record: RecordedTestRun = {
        runId,
        scope,
        commandLabel,
        testFiles: scope === 'affected' ? testFiles : ['ALL (src/__tests__/*)'],
        commitSha,
        passed: exitCode === 0 && !cancelled,
        cancelled,
        exitCode,
        durationMs: Date.now() - started,
        timestamp: new Date().toISOString(),
        ...parsed,
        output: trimmedOutput.trim() || '(no output)',
      };
      testRunHistory.unshift(record);
      if (testRunHistory.length > 15) testRunHistory.pop();
      resolve(record);
    };

    const timer = setTimeout(() => {
      cancelled = true;
      child.kill('SIGTERM');
      finish(124, `Execution timed out after ${TEST_TIMEOUT_MS / 1000}s`);
    }, TEST_TIMEOUT_MS);

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      finish(1, `Failed to start Vitest: ${err.message}`);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (signal === 'SIGTERM' || signal === 'SIGKILL') {
        cancelled = true;
      }
      finish(code ?? 1);
    });
  });
}

export async function handleGraphifyDevRoute(
  req: IncomingMessage,
  res: ServerResponse,
  reqUrl: string,
  ctx: GraphifyDevRouteContext
): Promise<boolean> {
  if (!reqUrl.startsWith('/api/graphify/')) {
    return false;
  }

  const parsedUrl = new URL(reqUrl, 'http://127.0.0.1');
  const routePath = parsedUrl.pathname;

  // 1. Provider & Repository Status
  if (req.method === 'GET' && routePath === '/api/graphify/status') {
    const [git, cli] = await Promise.all([
      inspectRepoGitStatus(ctx.rootDir),
      checkGraphifyCliAvailable(ctx.rootDir),
    ]);

    const indexedCommit = cachedIndex?.graph.metadata.builtAtCommit;
    const isStale = Boolean(
      cachedIndex &&
        ((indexedCommit && git.headSha !== 'unavailable' && indexedCommit !== git.headSha) ||
          git.workingTreeDirty)
    );
    const staleReasons: string[] = [];
    if (cachedIndex && indexedCommit && indexedCommit !== git.headSha) {
      staleReasons.push(
        `Index built at ${indexedCommit.slice(0, 7)}, current HEAD is ${git.shortSha}.`
      );
    }
    if (git.workingTreeDirty) {
      staleReasons.push(
        `${git.modifiedTrackedFiles.length} modified & ${git.untrackedFiles.length} untracked file(s) in working tree.`
      );
    }

    ctx.sendJson(res, 200, {
      bridgeAvailable: true,
      repoName: git.repoName,
      branch: git.branch,
      headSha: git.headSha,
      shortSha: git.shortSha,
      headCommittedAt: git.headCommittedAt,
      workingTreeDirty: git.workingTreeDirty,
      modifiedCount: git.modifiedTrackedFiles.length,
      untrackedCount: git.untrackedFiles.length,
      tsAstAvailable: true,
      tsVersion: ts.version,
      gitAvailable: git.gitAvailable,
      graphifyCliAvailable: cli.cliAvailable,
      graphifyJsonExists: cli.graphJsonExists,
      cliDetails: cli.details,
      mcpAvailable: false,
      mcpReason:
        'Graphify MCP server is not running locally; configure Python graphify.serve in workspace MCP settings to enable.',
      hasCachedIndex: Boolean(cachedIndex),
      lastIndexedAt: cachedIndex?.graph.metadata.indexedAt || null,
      indexedAtCommit: indexedCommit || null,
      isStale,
      staleReasons,
      activeEngine: cli.cliAvailable ? 'graphify-cli-ready' : 'devatlas-local-ast',
    });
    return true;
  }

  // 2. Index Repository (TypeScript AST + optional Graphify CLI if installed)
  if (req.method === 'POST' && routePath === '/api/graphify/index') {
    try {
      const body = await ctx.readJsonBody(req);
      const projectId =
        typeof body.projectId === 'string' && body.projectId.trim()
          ? body.projectId.trim()
          : 'ws-devatlas';
      const engine = body.engine === 'graphify-cli' ? 'graphify-cli' : 'local-ts-ast';

      if (engine === 'graphify-cli') {
        const cli = await checkGraphifyCliAvailable(ctx.rootDir);
        const graphJsonPath = path.join(ctx.rootDir, 'graphify-out', 'graph.json');
        if (!cli.cliAvailable && !fs.existsSync(graphJsonPath)) {
          ctx.sendJson(res, 422, {
            error:
              'Graphify Python CLI (graphifyy) is not installed and graphify-out/graph.json does not exist.',
            hint: 'Install Graphify (pip install graphifyy) or use the verified Local TypeScript AST indexer.',
          });
          return true;
        }
        if (fs.existsSync(graphJsonPath)) {
          const parsedRaw = JSON.parse(fs.readFileSync(graphJsonPath, 'utf8'));
          const adapted = adaptGraphifyJson(parsedRaw, projectId);
          if (!adapted.ok || !adapted.graph) {
            ctx.sendJson(res, 422, {
              error: adapted.error || 'Failed to parse graphify-out/graph.json.',
            });
            return true;
          }
          const git = await inspectRepoGitStatus(ctx.rootDir);
          adapted.graph.metadata.builtAtCommit = git.headSha;
          ctx.sendJson(res, 200, {
            graph: adapted.graph,
            git,
            warnings: adapted.graph.metadata.warnings,
            engineUsed: 'graphify-json',
            durationMs: 0,
          });
          return true;
        }
      }

      const result = await indexRepositoryWithTypeScript(ctx.rootDir, projectId);
      cachedIndex = result;
      ctx.sendJson(res, 200, {
        ...result,
        engineUsed: 'devatlas-local-ast',
      });
    } catch (err) {
      ctx.sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Repository indexing failed.',
      });
    }
    return true;
  }

  // 3. Get Current Real Repository Graph (auto-indexes once if needed)
  if (req.method === 'GET' && routePath === '/api/graphify/graph') {
    try {
      const projectId = parsedUrl.searchParams.get('projectId') || 'ws-devatlas';
      if (!cachedIndex || cachedIndex.graph.projectId !== projectId) {
        cachedIndex = await indexRepositoryWithTypeScript(ctx.rootDir, projectId);
      } else {
        // Refresh git staleness metadata without full reparse
        const git = await inspectRepoGitStatus(ctx.rootDir);
        const builtAt = cachedIndex.graph.metadata.builtAtCommit;
        const staleWarnings: string[] = [];
        if (builtAt && git.headSha !== 'unavailable' && builtAt !== git.headSha) {
          staleWarnings.push(
            `Stale graph: indexed at commit ${builtAt.slice(0, 7)}, current HEAD is ${git.shortSha}. Re-index recommended.`
          );
        }
        if (git.workingTreeDirty) {
          staleWarnings.push(
            `${git.modifiedTrackedFiles.length} modified & ${git.untrackedFiles.length} untracked file(s) exist in working tree.`
          );
        }
        const refreshedGraph: CodeGraph = {
          ...cachedIndex.graph,
          metadata: {
            ...cachedIndex.graph.metadata,
            isStale: staleWarnings.length > 0,
            warnings: staleWarnings,
          },
        };
        cachedIndex = { ...cachedIndex, git, graph: refreshedGraph };
      }

      ctx.sendJson(res, 200, {
        ...cachedIndex,
        engineUsed: 'devatlas-local-ast',
      });
    } catch (err) {
      ctx.sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Failed to load repository graph.',
      });
    }
    return true;
  }

  // 4. Real Git History & Source Snippet for a Selected Node
  if (req.method === 'GET' && routePath === '/api/graphify/node-history') {
    const relPath = (parsedUrl.searchParams.get('path') || '').trim();
    const absPath = resolveSafeRepoPath(ctx.rootDir, relPath);
    if (!absPath) {
      ctx.sendJson(res, 400, {
        error: 'Invalid or excluded repository file path.',
      });
      return true;
    }

    const lineStart = Number(parsedUrl.searchParams.get('lineStart') || '1') || 1;
    const lineEnd = Number(parsedUrl.searchParams.get('lineEnd') || '60') || 60;

    const [git, logRes, statusRes, diffRes] = await Promise.all([
      inspectRepoGitStatus(ctx.rootDir),
      execGit(ctx.rootDir, [
        'log',
        '-n',
        '12',
        '--follow',
        '--date=iso-strict',
        '--format=%H|%h|%an|%cI|%s',
        '--',
        relPath,
      ]),
      execGit(ctx.rootDir, ['status', '--porcelain', '--', relPath]),
      execGit(ctx.rootDir, ['diff', '-U3', 'HEAD', '--', relPath]),
    ]);

    const commits = (logRes.ok ? logRes.stdout : '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((row) => {
        const [sha, shortSha, author, date, ...subjectParts] = row.split('|');
        return {
          sha,
          shortSha,
          author,
          date,
          subject: subjectParts.join('|'),
        };
      });

    // Optional symbol line-range git log (-L) when valid range
    let symbolCommits: Array<{ sha: string; summary: string }> = [];
    if (lineStart >= 1 && lineEnd >= lineStart && lineEnd - lineStart <= 400) {
      const symLog = await execGit(
        ctx.rootDir,
        ['log', '-n', '5', '-s', '--format=%h | %an | %cs | %s', '-L', `${lineStart},${lineEnd}:${relPath}`],
        6000
      );
      if (symLog.ok && symLog.stdout.trim()) {
        symbolCommits = symLog.stdout
          .split(/\r?\n/)
          .filter((l) => l.includes(' | '))
          .slice(0, 6)
          .map((l) => {
            const [sha, ...rest] = l.split(' | ');
            return { sha: sha.trim(), summary: rest.join(' | ').trim() };
          });
      }
    }

    let sourceSnippet = '';
    let snippetStart = Math.max(1, lineStart);
    let snippetEnd = snippetStart;
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);
      const clampedStart = Math.max(1, Math.min(lineStart, lines.length));
      const clampedEnd = Math.min(lines.length, Math.max(clampedStart, Math.min(lineEnd, clampedStart + 70)));
      snippetStart = clampedStart;
      snippetEnd = clampedEnd;
      sourceSnippet = lines
        .slice(clampedStart - 1, clampedEnd)
        .map((line, i) => `${clampedStart + i}: ${line}`)
        .join('\n');
    }

    const uncommittedDiff = (diffRes.ok ? diffRes.stdout : '').slice(0, 8000);

    ctx.sendJson(res, 200, {
      available: git.gitAvailable,
      filePath: relPath,
      headSha: git.headSha,
      commits,
      symbolCommits,
      hasUncommittedChanges: Boolean(statusRes.stdout.trim()),
      uncommittedStatus: statusRes.stdout.trim(),
      uncommittedDiff,
      sourceSnippet,
      snippetLineStart: snippetStart,
      snippetLineEnd: snippetEnd,
    });
    return true;
  }

  // 5. Real Git Diff (working tree, commit, or branch comparison)
  if (req.method === 'POST' && routePath === '/api/graphify/git-diff') {
    try {
      const body = await ctx.readJsonBody(req);
      const mode =
        body.mode === 'commit' || body.mode === 'branch-compare' ? body.mode : 'working-tree';
      const git = await inspectRepoGitStatus(ctx.rootDir);

      if (!git.gitAvailable) {
        ctx.sendJson(res, 422, {
          error: 'Git repository metadata is not available in this workspace.',
        });
        return true;
      }

      let nameStatusOut = '';
      let numStatOut = '';
      let diffLabel = '';
      let resolvedBase = 'HEAD';
      let resolvedHead = 'WORKING_TREE';

      if (mode === 'working-tree') {
        const [nsRes, numRes, stRes] = await Promise.all([
          execGit(ctx.rootDir, ['diff', '--name-status', '-M', 'HEAD']),
          execGit(ctx.rootDir, ['diff', '--numstat', '-M', 'HEAD']),
          execGit(ctx.rootDir, ['status', '--porcelain']),
        ]);
        nameStatusOut = nsRes.stdout;
        numStatOut = numRes.stdout;
        diffLabel = `Working tree vs HEAD (${git.shortSha})`;
        const statsMap = parseNumStatMap(numStatOut);

        const changedFiles: Array<{
          path: string;
          oldPath?: string;
          status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';
          additions: number;
          deletions: number;
          changedLineRanges: Array<{ start: number; end: number }>;
        }> = [];
        const seen = new Set<string>();

        for (const row of nameStatusOut.split(/\r?\n/)) {
          if (!row.trim()) continue;
          const cols = row.split('\t');
          const status = mapGitStatusLetter(cols[0]);
          const p = (status === 'renamed' ? cols[2] : cols[1]) || '';
          const oldPath = status === 'renamed' ? cols[1] : undefined;
          const clean = p.split(path.sep).join('/');
          if (!clean || isExcludedRelativePath(clean)) continue;
          seen.add(clean);
          const counts = statsMap.get(clean) || { additions: 0, deletions: 0 };
          let changedLineRanges: Array<{ start: number; end: number }> = [];
          if (status !== 'deleted') {
            const singleDiff = await execGit(ctx.rootDir, ['diff', '-U0', 'HEAD', '--', clean]);
            if (singleDiff.ok) changedLineRanges = parseHunkLineRanges(singleDiff.stdout);
          }
          changedFiles.push({
            path: clean,
            oldPath,
            status,
            additions: counts.additions,
            deletions: counts.deletions,
            changedLineRanges,
          });
        }

        // Also include untracked workspace source files
        for (const row of stRes.stdout.split(/\r?\n/)) {
          if (!row.startsWith('?? ')) continue;
          const clean = row.slice(3).trim().replace(/^"|"$/g, '').split(path.sep).join('/');
          if (!clean || seen.has(clean) || isExcludedRelativePath(clean)) continue;
          seen.add(clean);
          changedFiles.push({
            path: clean,
            status: 'untracked',
            additions: 0,
            deletions: 0,
            changedLineRanges: [],
          });
        }

        ctx.sendJson(res, 200, {
          mode,
          label: diffLabel,
          baseRef: resolvedBase,
          headRef: resolvedHead,
          commitSha: git.headSha,
          files: changedFiles,
        });
        return true;
      }

      if (mode === 'commit') {
        const ref = typeof body.ref === 'string' && body.ref.trim() ? body.ref.trim() : 'HEAD';
        if (!SAFE_GIT_REF_REGEX.test(ref)) {
          ctx.sendJson(res, 400, { error: `Invalid Git ref: "${ref}"` });
          return true;
        }
        const [nsRes, numRes, showMeta] = await Promise.all([
          execGit(ctx.rootDir, ['show', '--name-status', '-M', '--format=', ref]),
          execGit(ctx.rootDir, ['show', '--numstat', '-M', '--format=', ref]),
          execGit(ctx.rootDir, ['show', '-s', '--format=%H|%h|%s', ref]),
        ]);
        if (!nsRes.ok) {
          ctx.sendJson(res, 404, { error: `Commit "${ref}" could not be resolved.` });
          return true;
        }
        const [fullSha, shortSha, subject] = showMeta.stdout.trim().split('|');
        const statsMap = parseNumStatMap(numRes.stdout);
        const changedFiles: Array<{
          path: string;
          oldPath?: string;
          status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';
          additions: number;
          deletions: number;
          changedLineRanges: Array<{ start: number; end: number }>;
        }> = [];
        for (const row of nsRes.stdout.split(/\r?\n/)) {
          if (!row.trim()) continue;
          const cols = row.split('\t');
          const status = mapGitStatusLetter(cols[0]);
          const p = (status === 'renamed' ? cols[2] : cols[1]) || '';
          const oldPath = status === 'renamed' ? cols[1] : undefined;
          const clean = p.split(path.sep).join('/');
          if (!clean || isExcludedRelativePath(clean)) continue;
          const counts = statsMap.get(clean) || { additions: 0, deletions: 0 };
          const singleDiff = await execGit(ctx.rootDir, ['show', '-U0', '--format=', ref, '--', clean]);
          changedFiles.push({
            path: clean,
            oldPath,
            status,
            additions: counts.additions,
            deletions: counts.deletions,
            changedLineRanges: singleDiff.ok ? parseHunkLineRanges(singleDiff.stdout) : [],
          });
        }
        ctx.sendJson(res, 200, {
          mode,
          label: `Commit ${shortSha}: ${subject || ref}`,
          baseRef: `${ref}~1`,
          headRef: fullSha || ref,
          commitSha: fullSha || ref,
          files: changedFiles,
        });
        return true;
      }

      // branch-compare
      const baseRef = typeof body.baseRef === 'string' && body.baseRef.trim() ? body.baseRef.trim() : 'main';
      const headRef = typeof body.headRef === 'string' && body.headRef.trim() ? body.headRef.trim() : 'HEAD';
      if (!SAFE_GIT_REF_REGEX.test(baseRef) || !SAFE_GIT_REF_REGEX.test(headRef)) {
        ctx.sendJson(res, 400, { error: 'Invalid base or head branch ref.' });
        return true;
      }
      const [nsRes, numRes] = await Promise.all([
        execGit(ctx.rootDir, ['diff', '--name-status', '-M', `${baseRef}...${headRef}`]),
        execGit(ctx.rootDir, ['diff', '--numstat', '-M', `${baseRef}...${headRef}`]),
      ]);
      if (!nsRes.ok) {
        ctx.sendJson(res, 422, {
          error: `Unable to compare "${baseRef}" against "${headRef}": ${nsRes.stderr || 'unknown ref'}`,
        });
        return true;
      }
      const statsMap = parseNumStatMap(numRes.stdout);
      const changedFiles: Array<{
        path: string;
        oldPath?: string;
        status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';
        additions: number;
        deletions: number;
        changedLineRanges: Array<{ start: number; end: number }>;
      }> = [];
      for (const row of nsRes.stdout.split(/\r?\n/)) {
        if (!row.trim()) continue;
        const cols = row.split('\t');
        const status = mapGitStatusLetter(cols[0]);
        const p = (status === 'renamed' ? cols[2] : cols[1]) || '';
        const oldPath = status === 'renamed' ? cols[1] : undefined;
        const clean = p.split(path.sep).join('/');
        if (!clean || isExcludedRelativePath(clean)) continue;
        const counts = statsMap.get(clean) || { additions: 0, deletions: 0 };
        changedFiles.push({
          path: clean,
          oldPath,
          status,
          additions: counts.additions,
          deletions: counts.deletions,
          changedLineRanges: [],
        });
      }
      ctx.sendJson(res, 200, {
        mode,
        label: `Branch compare ${baseRef}...${headRef}`,
        baseRef,
        headRef,
        commitSha: git.headSha,
        files: changedFiles,
      });
    } catch (err) {
      ctx.sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Git diff inspection failed.',
      });
    }
    return true;
  }

  // 6. Source Snippet Reader
  if (req.method === 'GET' && routePath === '/api/graphify/source-snippet') {
    const relPath = (parsedUrl.searchParams.get('path') || '').trim();
    const absPath = resolveSafeRepoPath(ctx.rootDir, relPath);
    if (!absPath || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
      ctx.sendJson(res, 404, { error: 'Source file not found or excluded.' });
      return true;
    }
    const start = Math.max(1, Number(parsedUrl.searchParams.get('start') || '1') || 1);
    const end = Math.max(start, Number(parsedUrl.searchParams.get('end') || String(start + 80)) || start + 80);
    const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);
    const clampedEnd = Math.min(lines.length, Math.min(end, start + 120));
    const snippet = lines
      .slice(start - 1, clampedEnd)
      .map((l, idx) => `${start + idx}: ${l}`)
      .join('\n');
    ctx.sendJson(res, 200, {
      filePath: relPath,
      lineStart: start,
      lineEnd: clampedEnd,
      totalLines: lines.length,
      snippet,
    });
    return true;
  }

  // 7. Execute Impact-Selected or Full Vitest Suite (Requires explicit approval; never shell=true)
  if (req.method === 'POST' && routePath === '/api/graphify/run-tests') {
    try {
      const body = await ctx.readJsonBody(req);
      if (body.approved !== true) {
        ctx.sendJson(res, 403, {
          error: 'Explicit human approval (approved: true) is required before executing Vitest suites.',
        });
        return true;
      }

      const scope = body.scope === 'full' ? 'full' : 'affected';
      const rawFiles = Array.isArray(body.testFiles)
        ? body.testFiles.filter((f): f is string => typeof f === 'string')
        : [];
      const validatedFiles: string[] = [];

      for (const f of rawFiles) {
        const clean = f.trim().split(path.sep).join('/');
        if (!VALID_TEST_FILE_REGEX.test(clean) || clean.includes('..')) {
          ctx.sendJson(res, 400, {
            error: `Rejected non-allowlisted test file path: "${f}". Only repository src/__tests__/*.test.* files may be executed.`,
          });
          return true;
        }
        const resolved = resolveSafeRepoPath(ctx.rootDir, clean);
        if (!resolved || !fs.existsSync(resolved)) {
          ctx.sendJson(res, 404, {
            error: `Test file does not exist in workspace: "${clean}"`,
          });
          return true;
        }
        if (!validatedFiles.includes(clean)) {
          validatedFiles.push(clean);
        }
      }

      if (scope === 'affected' && validatedFiles.length === 0) {
        ctx.sendJson(res, 400, {
          error: 'No valid affected test files provided; switch scope to "full" to run full-suite fallback.',
        });
        return true;
      }

      const git = await inspectRepoGitStatus(ctx.rootDir);
      const runId = `run-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const record = await runVitestProcess(
        ctx.rootDir,
        runId,
        scope,
        validatedFiles,
        git.headSha
      );
      ctx.sendJson(res, 200, record);
    } catch (err) {
      ctx.sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Test execution failed.',
      });
    }
    return true;
  }

  // 8. Cancel active test run or read recent test history
  if (req.method === 'POST' && routePath === '/api/graphify/cancel-tests') {
    const body = await ctx.readJsonBody(req).catch((): Record<string, unknown> => ({}));
    const runId = typeof body.runId === 'string' ? body.runId : '';
    if (runId && activeTestProcesses.has(runId)) {
      activeTestProcesses.get(runId)?.kill('SIGTERM');
      ctx.sendJson(res, 200, { cancelled: true, runId });
      return true;
    }
    for (const [id, child] of activeTestProcesses.entries()) {
      child.kill('SIGTERM');
      activeTestProcesses.delete(id);
    }
    ctx.sendJson(res, 200, { cancelled: true });
    return true;
  }

  if (req.method === 'GET' && routePath === '/api/graphify/test-runs') {
    ctx.sendJson(res, 200, { runs: testRunHistory });
    return true;
  }

  ctx.sendJson(res, 404, { error: `Unknown Graphify dev route: ${routePath}` });
  return true;
}
