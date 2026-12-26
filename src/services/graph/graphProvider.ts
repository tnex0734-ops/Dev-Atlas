// Graph Provider Abstraction Layer for DevAtlas Graphify & Change Impact Intelligence.
// Supports four explicit execution modes without coupling UI components to any single backend:
// 1. GraphifyLocalProvider   — Real TypeScript Compiler AST + Git bridge (/api/graphify/*)
// 2. GraphifyMCPProvider     — Optional Graphify MCP server adapter (reports unavailable if stopped)
// 3. GraphArtifactProvider   — Imported graphify-out/graph.json or CI CodeGraph JSON artifacts
// 4. DemoGraphProvider       — Clearly labelled seeded snapshot for offline demonstrations

import { buildDevAtlasCodeGraph } from '../../data/devatlasCodeGraphSeed';
import {
  ChangedFileSpec,
  CodeGraph,
  CodeGraphNode,
  GraphProvider,
  GraphProviderId,
  GraphProviderStatus,
  IndexRepositoryRequest,
  IndexRepositoryResult,
  NodeHistory,
  VerificationExecutionRun,
} from '../../types/graphTypes';
import { adaptGraphifyJson } from './graphifyAdapter';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid JSON response from ${url}`);
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `HTTP ${res.status} from ${url}`;
    throw new Error(msg);
  }
  return data as T;
}

interface RawLocalStatusResponse {
  bridgeAvailable: boolean;
  snapshotAvailable?: boolean;
  snapshotUrl?: string;
  repoName: string;
  branch: string;
  headSha: string;
  shortSha: string;
  workingTreeDirty: boolean;
  lastIndexedAt: string | null;
  indexedAtCommit: string | null;
  isStale: boolean;
  staleReasons: string[];
  graphifyCliAvailable: boolean;
  graphifyJsonExists: boolean;
  cliDetails: string;
  mcpAvailable: boolean;
  mcpReason: string;
  tsVersion?: string;
}

export class GraphifyLocalProvider implements GraphProvider {
  readonly id: GraphProviderId = 'graphify-local';
  readonly displayName = 'Local Workspace AST + Git';

  async getStatus(): Promise<GraphProviderStatus> {
    try {
      const s = await fetchJson<RawLocalStatusResponse>('/api/graphify/status');
      const isLiveBridge = Boolean(s.bridgeAvailable);
      return {
        id: this.id,
        name: this.displayName,
        available: isLiveBridge,
        truthStatus: isLiveBridge ? 'verified' : 'unavailable',
        engineLabel: !isLiveBridge
          ? 'Local Dev Bridge Offline'
          : s.graphifyCliAvailable
            ? 'Graphify CLI + Local TS AST'
            : `TypeScript Compiler AST v${s.tsVersion || '5'}`,
        repoName: s.repoName || 'workspace',
        branch: s.branch || 'unknown',
        commitSha: s.headSha || 'unavailable',
        shortSha: s.shortSha || 'unavailable',
        workingTreeDirty: Boolean(s.workingTreeDirty),
        indexedAt: s.lastIndexedAt || null,
        builtAtCommit: s.indexedAtCommit || null,
        isStale: Boolean(s.isStale),
        staleReasons: Array.isArray(s.staleReasons) ? s.staleReasons : [],
        graphifyCliAvailable: Boolean(s.graphifyCliAvailable),
        mcpAvailable: Boolean(s.mcpAvailable),
        details: s.cliDetails || 'Connected to Vite loopback repository bridge.',
      };
    } catch {
      return {
        id: this.id,
        name: this.displayName,
        available: false,
        truthStatus: 'unavailable',
        engineLabel: 'Local Dev Bridge Offline',
        repoName: 'Unavailable (static preview)',
        branch: 'unavailable',
        commitSha: 'unavailable',
        shortSha: 'unavailable',
        workingTreeDirty: false,
        indexedAt: null,
        builtAtCommit: null,
        isStale: true,
        staleReasons: [
          'Local Vite dev bridge (/api/graphify/*) is not running in this environment.',
        ],
        graphifyCliAvailable: false,
        mcpAvailable: false,
        details:
          'Local AST indexing, Git history, and test execution require running the Vite dev server (npm run dev). You can still import a CI graph.json artifact or inspect the labelled Demo Fixture.',
      };
    }
  }

  async indexRepository(request: IndexRepositoryRequest): Promise<IndexRepositoryResult> {
    const resp = await fetchJson<{
      graph: CodeGraph;
      durationMs: number;
    }>('/api/graphify/index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    const status = await this.getStatus();
    return {
      graph: resp.graph,
      status,
      durationMs: resp.durationMs || 0,
      warnings: resp.graph.metadata.warnings || [],
    };
  }

  async getGraph(projectId: string): Promise<CodeGraph> {
    const resp = await fetchJson<{ graph: CodeGraph }>(
      `/api/graphify/graph?projectId=${encodeURIComponent(projectId)}`
    );
    return resp.graph;
  }

  getNode(graph: CodeGraph, nodeId: string): CodeGraphNode | null {
    return graph.nodes.find((n) => n.id === nodeId) || null;
  }

  async getNodeHistory(node: CodeGraphNode): Promise<NodeHistory> {
    if (!node.sourcePath || node.sourcePath.startsWith('firebase/')) {
      return {
        available: false,
        commits: [],
        symbolCommits: [],
        hasUncommittedChanges: false,
        unavailableReason:
          'External package or unmapped node has no local workspace file history.',
      };
    }
    const qs = new URLSearchParams({
      path: node.sourcePath,
      lineStart: String(node.lineStart || 1),
      lineEnd: String(node.lineEnd || 70),
    });
    return fetchJson<NodeHistory>(`/api/graphify/node-history?${qs.toString()}`);
  }

  async fetchGitDiff(request: {
    mode: 'working-tree' | 'commit' | 'branch-compare';
    ref?: string;
    baseRef?: string;
    headRef?: string;
  }) {
    return fetchJson<{
      mode: string;
      label: string;
      baseRef: string;
      headRef: string;
      commitSha: string;
      files: ChangedFileSpec[];
    }>('/api/graphify/git-diff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
  }

  async executeTests(request: {
    approved: boolean;
    scope: 'affected' | 'full';
    testFiles: string[];
  }): Promise<VerificationExecutionRun> {
    return fetchJson<VerificationExecutionRun>('/api/graphify/run-tests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
  }
}

export class GraphifyMCPProvider implements GraphProvider {
  readonly id: GraphProviderId = 'graphify-mcp';
  readonly displayName = 'Graphify MCP Server';

  async getStatus(): Promise<GraphProviderStatus> {
    try {
      const s = await fetchJson<RawLocalStatusResponse>('/api/graphify/status');
      return {
        id: this.id,
        name: this.displayName,
        available: Boolean(s.mcpAvailable),
        truthStatus: s.mcpAvailable ? 'verified' : 'unavailable',
        engineLabel: 'Graphify MCP (stdio/HTTP)',
        repoName: s.repoName || 'workspace',
        branch: s.branch || 'unknown',
        commitSha: s.headSha || 'unavailable',
        shortSha: s.shortSha || 'unavailable',
        workingTreeDirty: Boolean(s.workingTreeDirty),
        indexedAt: null,
        builtAtCommit: null,
        isStale: !s.mcpAvailable,
        staleReasons: s.mcpAvailable ? [] : [s.mcpReason || 'Graphify MCP is not active.'],
        graphifyCliAvailable: Boolean(s.graphifyCliAvailable),
        mcpAvailable: Boolean(s.mcpAvailable),
        details:
          s.mcpReason ||
          'Graphify MCP server is not running. Install Python graphifyy and run python -m graphify.serve to enable MCP queries.',
      };
    } catch {
      return {
        id: this.id,
        name: this.displayName,
        available: false,
        truthStatus: 'unavailable',
        engineLabel: 'Graphify MCP Unavailable',
        repoName: 'Unavailable',
        branch: 'unavailable',
        commitSha: 'unavailable',
        shortSha: 'unavailable',
        workingTreeDirty: false,
        indexedAt: null,
        builtAtCommit: null,
        isStale: true,
        staleReasons: ['Graphify MCP server endpoint is unreachable.'],
        graphifyCliAvailable: false,
        mcpAvailable: false,
        details: 'Configure and start a local Graphify MCP server before selecting this provider.',
      };
    }
  }

  async indexRepository(): Promise<IndexRepositoryResult> {
    throw new Error(
      'Graphify MCP provider is not running locally. Switch to Local Workspace AST or import a generated graph.json artifact.'
    );
  }

  async getGraph(): Promise<CodeGraph> {
    throw new Error('Graphify MCP server is not connected.');
  }

  getNode(graph: CodeGraph, nodeId: string): CodeGraphNode | null {
    return graph.nodes.find((n) => n.id === nodeId) || null;
  }

  async getNodeHistory(_node?: CodeGraphNode): Promise<NodeHistory> {
    return {
      available: false,
      commits: [],
      symbolCommits: [],
      hasUncommittedChanges: false,
      unavailableReason: 'Graphify MCP server does not expose Git history here.',
    };
  }

  async fetchGitDiff(): Promise<never> {
    throw new Error('Git diff inspection is not exposed via Graphify MCP.');
  }

  async executeTests(): Promise<never> {
    throw new Error('Test execution is not supported through Graphify MCP.');
  }
}

export class GraphArtifactProvider implements GraphProvider {
  readonly id: GraphProviderId = 'graph-artifact';
  readonly displayName = 'Imported Graph Artifact (JSON)';
  private artifactGraph: CodeGraph | null = null;
  private artifactLabel = 'Uploaded graph.json';

  setArtifactFromJson(rawJson: unknown, projectId: string, label = 'Imported graph.json'): CodeGraph {
    // Support either raw Graphify graph.json OR DevAtlas CodeGraph JSON directly
    if (
      rawJson &&
      typeof rawJson === 'object' &&
      'metadata' in rawJson &&
      'nodes' in rawJson &&
      'edges' in rawJson &&
      Array.isArray((rawJson as CodeGraph).nodes) &&
      Array.isArray((rawJson as CodeGraph).edges)
    ) {
      this.artifactGraph = {
        ...(rawJson as CodeGraph),
        projectId,
      };
      this.artifactLabel = label;
      return this.artifactGraph;
    }

    const adapted = adaptGraphifyJson(rawJson, projectId);
    if (!adapted.ok || !adapted.graph) {
      throw new Error(adapted.error || 'Unsupported graph artifact schema.');
    }
    this.artifactGraph = adapted.graph;
    this.artifactLabel = label;
    return this.artifactGraph;
  }

  setArtifactGraph(graph: CodeGraph, label = 'Captured Base Artifact'): void {
    this.artifactGraph = graph;
    this.artifactLabel = label;
  }

  hasArtifact(): boolean {
    return this.artifactGraph !== null;
  }

  async getStatus(): Promise<GraphProviderStatus> {
    return {
      id: this.id,
      name: this.displayName,
      available: this.artifactGraph !== null,
      truthStatus: this.artifactGraph ? 'partial' : 'unavailable',
      engineLabel: this.artifactLabel,
      repoName: 'Static CI / Graphify Export',
      branch: 'snapshot',
      commitSha: this.artifactGraph?.metadata.builtAtCommit || 'unknown',
      shortSha: (this.artifactGraph?.metadata.builtAtCommit || 'snapshot').slice(0, 7),
      workingTreeDirty: false,
      indexedAt: this.artifactGraph?.metadata.indexedAt || null,
      builtAtCommit: this.artifactGraph?.metadata.builtAtCommit || null,
      isStale: Boolean(this.artifactGraph?.metadata.isStale),
      staleReasons: this.artifactGraph
        ? [
            'Static artifact snapshot: live Git commit history and test execution require the Local Workspace AST bridge.',
          ]
        : ['No graph artifact loaded yet.'],
      graphifyCliAvailable: false,
      mcpAvailable: false,
      details: this.artifactGraph
        ? `Loaded ${this.artifactGraph.nodes.length} nodes and ${this.artifactGraph.edges.length} edges from ${this.artifactLabel}.`
        : 'Upload a graphify-out/graph.json or CodeGraph JSON artifact to inspect it.',
    };
  }

  async indexRepository(request: IndexRepositoryRequest): Promise<IndexRepositoryResult> {
    if (!this.artifactGraph) {
      throw new Error('Upload a JSON graph artifact first.');
    }
    return {
      graph: { ...this.artifactGraph, projectId: request.projectId },
      status: await this.getStatus(),
      durationMs: 0,
      warnings: this.artifactGraph.metadata.warnings || [],
    };
  }

  async getGraph(projectId: string): Promise<CodeGraph> {
    if (!this.artifactGraph) {
      throw new Error('No imported graph artifact available.');
    }
    return { ...this.artifactGraph, projectId };
  }

  getNode(graph: CodeGraph, nodeId: string): CodeGraphNode | null {
    return graph.nodes.find((n) => n.id === nodeId) || null;
  }

  async getNodeHistory(_node?: CodeGraphNode): Promise<NodeHistory> {
    return {
      available: false,
      commits: [],
      symbolCommits: [],
      hasUncommittedChanges: false,
      unavailableReason:
        'Git commit history and source snippets are unavailable for static imported JSON artifacts.',
    };
  }

  async fetchGitDiff(): Promise<never> {
    throw new Error('Live Git diff requires Local Workspace AST + Git provider.');
  }

  async executeTests(): Promise<never> {
    throw new Error('Test execution is disabled for static imported artifacts.');
  }
}

export class DemoGraphProvider implements GraphProvider {
  readonly id: GraphProviderId = 'demo-fixture';
  readonly displayName = 'Demo Snapshot Fixture (Non-Live)';

  async getStatus(): Promise<GraphProviderStatus> {
    return {
      id: this.id,
      name: this.displayName,
      available: true,
      truthStatus: 'demo',
      engineLabel: 'Static Demo Fixture (devatlasCodeGraphSeed)',
      repoName: 'DevAtlas Seed Snapshot (DEMO)',
      branch: 'demo-fixture',
      commitSha: 'demo-seed',
      shortSha: 'demo',
      workingTreeDirty: false,
      indexedAt: '2026-04-12T10:00:00.000Z',
      builtAtCommit: 'demo-seed',
      isStale: true,
      staleReasons: [
        'DEMO DATA: Curated static snapshot for UI walkthroughs only. Not live repository intelligence.',
      ],
      graphifyCliAvailable: false,
      mcpAvailable: false,
      details:
        'Use Local Workspace AST + Git for genuine source parsing, real Git history, and executable tests.',
    };
  }

  async indexRepository(request: IndexRepositoryRequest): Promise<IndexRepositoryResult> {
    const graph = buildDevAtlasCodeGraph(request.projectId);
    return {
      graph,
      status: await this.getStatus(),
      durationMs: 0,
      warnings: [
        'DEMO FIXTURE ACTIVE: Showing illustrative seeded graph rather than live workspace files.',
      ],
    };
  }

  async getGraph(projectId: string): Promise<CodeGraph> {
    return buildDevAtlasCodeGraph(projectId);
  }

  getNode(graph: CodeGraph, nodeId: string): CodeGraphNode | null {
    return graph.nodes.find((n) => n.id === nodeId) || null;
  }

  async getNodeHistory(_node?: CodeGraphNode): Promise<NodeHistory> {
    return {
      available: false,
      commits: [],
      symbolCommits: [],
      hasUncommittedChanges: false,
      unavailableReason:
        'No verified Git history is available for Demo Snapshot fixtures. Switch to Local Workspace AST + Git for real Git history.',
    };
  }

  async fetchGitDiff(): Promise<never> {
    throw new Error('Demo Snapshot Fixture does not inspect Git commits or branches.');
  }

  async executeTests(): Promise<never> {
    throw new Error('Demo Snapshot Fixture cannot execute test suites. Connect Local Workspace AST + Git.');
  }
}

export const localGraphProvider = new GraphifyLocalProvider();
export const mcpGraphProvider = new GraphifyMCPProvider();
export const artifactGraphProvider = new GraphArtifactProvider();
export const demoGraphProvider = new DemoGraphProvider();

/**
 * Loads the build-time static TypeScript AST CodeGraph snapshot generated into dist/
 * when running in a deployed static/serverless environment where the local Vite AST
 * bridge is unavailable. Returns null cleanly if no JSON snapshot exists.
 */
export async function tryLoadDeployedSnapshotGraph(
  projectId: string,
  hintStatus?: Partial<GraphProviderStatus>,
  snapshotUrl = '/codegraph-snapshot.json'
): Promise<{ graph: CodeGraph; status: GraphProviderStatus } | null> {
  try {
    const res = await fetch(snapshotUrl, { cache: 'no-cache' });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.includes('json') && !ct.includes('text/plain')) {
      return null;
    }
    const rawJson = (await res.json()) as unknown;
    if (
      !rawJson ||
      typeof rawJson !== 'object' ||
      !('nodes' in rawJson) ||
      !('edges' in rawJson) ||
      !Array.isArray((rawJson as CodeGraph).nodes) ||
      (rawJson as CodeGraph).nodes.length === 0 ||
      !Array.isArray((rawJson as CodeGraph).edges)
    ) {
      return null;
    }

    const loaded = artifactGraphProvider.setArtifactFromJson(
      rawJson,
      projectId,
      'Deployed Build AST Snapshot'
    );
    const commitSha =
      loaded.metadata.builtAtCommit ||
      (hintStatus?.commitSha && hintStatus.commitSha !== 'unavailable'
        ? hintStatus.commitSha
        : 'deployed');
    const shortSha =
      hintStatus?.shortSha && hintStatus.shortSha !== 'unavailable'
        ? hintStatus.shortSha
        : commitSha.slice(0, 7);
    const repoName =
      loaded.metadata.repoName ||
      (hintStatus?.repoName && hintStatus.repoName !== 'Unavailable (static preview)'
        ? hintStatus.repoName
        : 'DevAtlas');
    const branch =
      loaded.metadata.branch ||
      (hintStatus?.branch && hintStatus.branch !== 'unavailable'
        ? hintStatus.branch
        : 'main');

    return {
      graph: loaded,
      status: {
        id: 'graph-artifact',
        name: 'Deployed Build AST Snapshot',
        available: true,
        truthStatus: 'partial',
        engineLabel: `Build-time TypeScript AST (${loaded.nodes.length} nodes · ${loaded.edges.length} links)`,
        repoName,
        branch,
        commitSha,
        shortSha,
        workingTreeDirty: false,
        indexedAt: loaded.metadata.indexedAt || null,
        builtAtCommit: commitSha,
        isStale: false,
        staleReasons: [
          `Showing full repository TypeScript AST snapshot (${loaded.nodes.length} nodes, ${loaded.edges.length} links). Run "npm run dev" locally for live Git history and Vitest runs.`,
        ],
        graphifyCliAvailable: false,
        mcpAvailable: false,
        details: `Static codebase AST snapshot built for commit ${shortSha}. All files, functions, tests, and dependency edges are interactive; Git diffs and test execution stay local-only.`,
      },
    };
  } catch {
    return null;
  }
}

export function getGraphProvider(id: GraphProviderId): GraphProvider {
  if (id === 'graphify-local') return localGraphProvider;
  if (id === 'graphify-mcp') return mcpGraphProvider;
  if (id === 'graph-artifact') return artifactGraphProvider;
  return demoGraphProvider;
}
