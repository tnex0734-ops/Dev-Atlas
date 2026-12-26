import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ProjectProvider } from '../context/ProjectContext';
import { AIProvider } from '../context/AIContext';
import { KnowledgeGraphView } from '../components/views/KnowledgeGraphView';
import {
  artifactGraphProvider,
  demoGraphProvider,
  localGraphProvider,
  mcpGraphProvider,
} from '../services/graph/graphProvider';
import { CodeGraph } from '../types/graphTypes';

function buildMockLocalGraph(): CodeGraph {
  return {
    projectId: 'ws-devatlas',
    metadata: {
      schemaVersion: 1,
      sourceEngine: 'devatlas-local-ast',
      engineVersion: 'typescript-5.9.3',
      extractionMode: 'code-only-local',
      builtAtCommit: 'deadbee12345',
      indexedAt: '2026-12-26T12:00:00.000Z',
      excludedPatterns: ['.env*'],
      queryLogDisabled: true,
      isStale: false,
      warnings: [],
    },
    nodes: [
      {
        id: 'file:src/context/ProjectContext.tsx',
        projectId: 'ws-devatlas',
        type: 'file',
        label: 'ProjectContext.tsx',
        sourcePath: 'src/context/ProjectContext.tsx',
        lineStart: 1,
        lineEnd: 2084,
        community: 2,
        communityName: 'Context & State',
        extractionState: 'extracted',
        sourceRevision: 'deadbee12345',
        indexedAt: '2026-12-26T12:00:00.000Z',
      },
      {
        id: 'file:src/components/views/MeetingsView.tsx',
        projectId: 'ws-devatlas',
        type: 'file',
        label: 'MeetingsView.tsx',
        sourcePath: 'src/components/views/MeetingsView.tsx',
        lineStart: 1,
        lineEnd: 400,
        community: 4,
        communityName: 'Workspace Views',
        extractionState: 'extracted',
        sourceRevision: 'deadbee12345',
        indexedAt: '2026-12-26T12:00:00.000Z',
      },
      {
        id: 'file:src/__tests__/meetingsView.test.tsx',
        projectId: 'ws-devatlas',
        type: 'test',
        label: 'meetingsView.test.tsx',
        sourcePath: 'src/__tests__/meetingsView.test.tsx',
        lineStart: 1,
        lineEnd: 90,
        community: 8,
        communityName: 'Automated Tests',
        extractionState: 'extracted',
        sourceRevision: 'deadbee12345',
        indexedAt: '2026-12-26T12:00:00.000Z',
      },
    ],
    edges: [
      {
        id: 'e-view-ctx',
        projectId: 'ws-devatlas',
        sourceNodeId: 'file:src/components/views/MeetingsView.tsx',
        targetNodeId: 'file:src/context/ProjectContext.tsx',
        type: 'imports',
        extractionState: 'extracted',
        evidence: 'src/components/views/MeetingsView.tsx:4 imports src/context/ProjectContext.tsx',
      },
      {
        id: 'e-test-view',
        projectId: 'ws-devatlas',
        sourceNodeId: 'file:src/__tests__/meetingsView.test.tsx',
        targetNodeId: 'file:src/components/views/MeetingsView.tsx',
        type: 'tests',
        extractionState: 'extracted',
        evidence: 'src/__tests__/meetingsView.test.tsx tests MeetingsView.tsx',
      },
    ],
  };
}

describe('GraphProvider Adapters & Redesigned KnowledgeGraphView UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('GraphProvider adapters report truthful availability and support JSON artifact import', async () => {
    const demoStatus = await demoGraphProvider.getStatus();
    expect(demoStatus.truthStatus).toBe('demo');
    const demoHist = await demoGraphProvider.getNodeHistory({
      id: 'n1',
      projectId: 'ws',
      type: 'file',
      label: 'App.tsx',
      extractionState: 'extracted',
      indexedAt: '2026-01-01',
    });
    expect(demoHist.available).toBe(false);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const offlineLocal = await localGraphProvider.getStatus();
    expect(offlineLocal.available).toBe(false);
    expect(offlineLocal.truthStatus).toBe('unavailable');
    const offlineMcp = await mcpGraphProvider.getStatus();
    expect(offlineMcp.available).toBe(false);

    const mockCodeGraph = buildMockLocalGraph();
    const loaded = artifactGraphProvider.setArtifactFromJson(
      mockCodeGraph,
      'ws-test',
      'ci-artifact.json'
    );
    expect(loaded.nodes.length).toBe(3);
    const artifactStatus = await artifactGraphProvider.getStatus();
    expect(artifactStatus.truthStatus).toBe('partial');
  });

  it('renders Graphify Explorer, Node Intelligence 6 sections, Change Impact Studio, and executes approved Vitest run via dev bridge', async () => {
    const mockGraph = buildMockLocalGraph();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/graphify/status')) {
        return new Response(
          JSON.stringify({
            bridgeAvailable: true,
            repoName: 'tnex0734-ops/Dev-Atlas',
            branch: 'feature/graphify-change-impact',
            headSha: 'deadbee12345',
            shortSha: 'deadbee',
            workingTreeDirty: false,
            lastIndexedAt: '2026-12-26T12:00:00.000Z',
            indexedAtCommit: 'deadbee12345',
            isStale: false,
            staleReasons: [],
            graphifyCliAvailable: false,
            graphifyJsonExists: false,
            cliDetails: 'Local TypeScript Compiler AST v5.9.3 active.',
            mcpAvailable: false,
            mcpReason: 'Not running locally.',
            tsVersion: '5.9.3',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.startsWith('/api/graphify/graph')) {
        return new Response(JSON.stringify({ graph: mockGraph }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/graphify/node-history')) {
        return new Response(
          JSON.stringify({
            available: true,
            filePath: 'src/context/ProjectContext.tsx',
            headSha: 'deadbee12345',
            commits: [
              {
                sha: 'deadbee12345',
                shortSha: 'deadbee',
                author: 'Taushik',
                date: '2026-12-25T14:20:00Z',
                subject: 'Add meeting living-docs synchronization repository support',
              },
            ],
            symbolCommits: [],
            hasUncommittedChanges: false,
            sourceSnippet: '1: export const ProjectProvider = () => {}',
            snippetLineStart: 1,
            snippetLineEnd: 1,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.startsWith('/api/graphify/test-runs')) {
        return new Response(JSON.stringify({ runs: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/graphify/run-tests')) {
        const parsed = JSON.parse(String(init?.body || '{}'));
        expect(parsed.approved).toBe(true);
        return new Response(
          JSON.stringify({
            runId: 'run-live-1',
            scope: parsed.scope,
            commandLabel: 'vitest run --maxWorkers=2 src/__tests__/meetingsView.test.tsx',
            testFiles: parsed.testFiles,
            commitSha: 'deadbee12345',
            passed: true,
            cancelled: false,
            exitCode: 0,
            durationMs: 1250,
            timestamp: '2026-12-26T12:05:00.000Z',
            passedFiles: 1,
            failedFiles: 0,
            passedTests: 4,
            failedTests: 0,
            failedTestDetails: [],
            output: 'Test Files  1 passed (1)\nTests  4 passed (4)',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(
      <ProjectProvider>
        <AIProvider>
          <KnowledgeGraphView />
        </AIProvider>
      </ProjectProvider>
    );

    // Wait for verified AST graph & real Git commit history to load
    await waitFor(
      () => {
        expect(screen.getByText('VERIFIED REPO AST')).toBeInTheDocument();
        expect(screen.getByText(/Add meeting living-docs synchronization/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Verify circle scatter graph & include/exclude checkboxes
    const scatterSvg = screen.getByRole('img', { name: /Scatter dependency graph centered on/i });
    expect(scatterSvg.querySelectorAll('circle').length).toBeGreaterThanOrEqual(3);
    const includeGroup = screen.getByRole('group', { name: /Include in graph checkboxes/i });
    const testsCheckbox = includeGroup.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(testsCheckbox).toBeInTheDocument();

    // Verify Change Impact navigation directly below and test Whole Graph / Full screen toggle
    expect(screen.getByRole('button', { name: /Whole graph/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Direct links/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Expand graph full screen/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Expand graph full screen/i }));
    expect(screen.getByRole('button', { name: /Exit full screen/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Exit full screen/i }));

    // Verify Node Intelligence Inspector sections & copy action
    expect(screen.getByText(/Previous Changes \(Git History\)/i)).toBeInTheDocument();
    expect(screen.getByText(/How This Functionality Works/i)).toBeInTheDocument();
    expect(screen.getByText(/What Depends On This Node\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Copy node summary/i }));
    await waitFor(() => {
      expect(screen.getByText(/Copied Markdown Preview/i)).toBeInTheDocument();
    });

    // Navigate to Change Impact Studio via button in Inspector
    fireEvent.click(screen.getByRole('button', { name: /Analyse change impact/i }));

    await waitFor(() => {
      expect(screen.getByText(/Deterministic Merge Assessment/i)).toBeInTheDocument();
      expect(screen.getByText('REVIEW REQUIRED')).toBeInTheDocument();
      expect(screen.getByText(/Should this change go in\?/i)).toBeInTheDocument();
    });

    // Interactive Go / No-Go sign-off checkbox works
    const prReadyBox = screen.getByRole('checkbox', { name: /Ready to include in PR/i });
    expect(prReadyBox).not.toBeChecked();
    fireEvent.click(prReadyBox);
    expect(prReadyBox).toBeChecked();

    // Verify affected test selection & approval gate before running Vitest
    const runAffectedBtn = screen.getByRole('button', { name: /Run Affected Tests/i });
    expect(runAffectedBtn).toBeDisabled();

    const approveBox = screen.getByRole('checkbox', {
      name: /I approve executing the allowlisted local Vitest suite/i,
    });
    fireEvent.click(approveBox);
    expect(runAffectedBtn).not.toBeDisabled();

    fireEvent.click(runAffectedBtn);
    await waitFor(() => {
      expect(screen.getByText(/Verification Passed/i)).toBeInTheDocument();
      expect(screen.getByText(/1 file\(s\) passed, 0 failed · 4 test\(s\) passed/i)).toBeInTheDocument();
    });
  });

  it('auto-loads deployed /codegraph-snapshot.json cleanly without OFFLINE banner when local Vite bridge is inactive', async () => {
    const deployedGraph = buildMockLocalGraph();
    deployedGraph.metadata.extractionMode = 'imported-json';
    deployedGraph.metadata.builtAtCommit = 'abc1234567';
    deployedGraph.metadata.warnings = [
      'Static build-time AST snapshot active.',
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/graphify/status')) {
        return new Response(
          JSON.stringify({
            bridgeAvailable: false,
            snapshotAvailable: true,
            snapshotUrl: '/codegraph-snapshot.json',
            repoName: 'tnex0734-ops/DevAtlas-Beat',
            branch: 'main',
            headSha: 'abc1234567',
            shortSha: 'abc1234',
            workingTreeDirty: false,
            isStale: false,
            staleReasons: [],
            graphifyCliAvailable: false,
            graphifyJsonExists: false,
            cliDetails: 'Build-time snapshot mode.',
            mcpAvailable: false,
            mcpReason: 'Offline in serverless mode.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.startsWith('/codegraph-snapshot.json')) {
        return new Response(JSON.stringify(deployedGraph), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(
      <ProjectProvider>
        <AIProvider>
          <KnowledgeGraphView />
        </AIProvider>
      </ProjectProvider>
    );

    await waitFor(
      () => {
        expect(screen.getByText('REPO AST SNAPSHOT')).toBeInTheDocument();
        expect(screen.getByText(/Full Codebase Snapshot:/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    expect(screen.queryByText(/OFFLINE \/ UNAVAILABLE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Local Vite dev bridge is unavailable/i)).not.toBeInTheDocument();
  });
});
