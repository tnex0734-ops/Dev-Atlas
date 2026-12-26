import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';
import { indexRepositoryWithTypeScript } from './repoAstIndexer';

const execFileAsync = promisify(execFile);

async function resolveBuildCommitMetadata(rootDir: string): Promise<{
  sha: string;
  branch: string;
  repoName: string;
}> {
  const envSha = (process.env.VERCEL_GIT_COMMIT_SHA || '').trim();
  const envBranch = (process.env.VERCEL_GIT_COMMIT_REF || '').trim();
  const envOwner = (process.env.VERCEL_GIT_REPO_OWNER || '').trim();
  const envSlug = (process.env.VERCEL_GIT_REPO_SLUG || '').trim();
  const envRepo = envOwner && envSlug ? `${envOwner}/${envSlug}` : '';

  let gitSha = envSha;
  let gitBranch = envBranch;
  if (!gitSha) {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], {
        cwd: rootDir,
        timeout: 3000,
        windowsHide: true,
      });
      gitSha = stdout.trim();
    } catch {
      gitSha = 'deployed';
    }
  }
  if (!gitBranch) {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: rootDir,
        timeout: 3000,
        windowsHide: true,
      });
      gitBranch = stdout.trim();
    } catch {
      gitBranch = 'main';
    }
  }

  return {
    sha: gitSha || 'deployed',
    branch: gitBranch || 'main',
    repoName: envRepo || path.basename(rootDir) || 'DevAtlas',
  };
}

/**
 * Generates dist/codegraph-snapshot.json during `vite build` using the TypeScript
 * compiler AST indexer so deployed Vercel previews/production can explore the real
 * codebase knowledge graph without falling back to the 25-node Demo Fixture.
 * Strict secret/config exclusions in repoAstIndexer apply automatically, and
 * output lives solely inside gitignored `dist/`.
 */
export function codegraphBuildSnapshotPlugin(): Plugin {
  let rootDir = process.cwd();

  return {
    name: 'devatlas-codegraph-build-snapshot',
    apply: 'build',
    configResolved(config) {
      rootDir = config.root || process.cwd();
    },
    async generateBundle() {
      const [indexed, commitMeta] = await Promise.all([
        indexRepositoryWithTypeScript(rootDir, 'ws-devatlas'),
        resolveBuildCommitMetadata(rootDir),
      ]);

      const builtAtCommit = commitMeta.sha !== 'deployed' ? commitMeta.sha : indexed.git.headSha;
      const resolvedBranch =
        indexed.git.gitAvailable && indexed.git.branch !== 'unavailable'
          ? indexed.git.branch
          : commitMeta.branch;
      const resolvedRepo =
        indexed.git.gitAvailable && indexed.git.repoName
          ? indexed.git.repoName
          : commitMeta.repoName;

      const payload = {
        ...indexed.graph,
        metadata: {
          ...indexed.graph.metadata,
          extractionMode: 'imported-json' as const,
          builtAtCommit: builtAtCommit || 'deployed',
          repoName: resolvedRepo,
          branch: resolvedBranch,
          isStale: false,
          warnings: [
            `Static build-time AST snapshot of ${indexed.stats.filesScanned} repository files (${indexed.graph.nodes.length} nodes, ${indexed.graph.edges.length} edges). Git diffs and Vitest test execution require running locally.`,
          ],
        },
      };

      this.emitFile({
        type: 'asset',
        fileName: 'codegraph-snapshot.json',
        source: JSON.stringify(payload),
      });
    },
  };
}
