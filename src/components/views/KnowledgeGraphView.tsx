import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, HelpCircle, Route as RouteIcon, XCircle } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAI } from '../../context/AIContext';
import { buildDevAtlasCodeGraph } from '../../data/devatlasCodeGraphSeed';
import {
  attachVerifiedProjectLinks,
  findShortestPath,
  queryGraphNaturalLanguage,
} from '../../services/graph/graphQueryService';
import {
  artifactGraphProvider,
  demoGraphProvider,
  getGraphProvider,
  localGraphProvider,
  tryLoadDeployedSnapshotGraph,
} from '../../services/graph/graphProvider';
import {
  buildArchitectureRulesFromDecisions,
  buildDemoArchitectureRuleFixtures,
  saveArchitectureRules,
} from '../../services/graph/architectureRuleEngine';
import {
  mapChangesToProjectEntities,
  runChangeImpactAnalysis,
} from '../../services/graph/changeImpactEngine';
import {
  ArchitectureRule,
  ChangeTargetSpec,
  CodeGraph,
  CodeGraphNode,
  GraphEdgeType,
  GraphProviderId,
  GraphProviderStatus,
  NodeHistory,
  VerificationExecutionRun,
} from '../../types/graphTypes';
import { NavSection, SprintFeature } from '../../types';
import { GraphTopToolbar } from '../graph/GraphTopToolbar';
import { RepositoryExplorerPanel } from '../graph/RepositoryExplorerPanel';
import { FocusedGraphCanvas } from '../graph/FocusedGraphCanvas';
import { NodeIntelligenceInspector } from '../graph/NodeIntelligenceInspector';
import { ChangeImpactStudioPanel } from '../graph/ChangeImpactStudioPanel';

export interface KnowledgeGraphViewProps {
  initialTab?: 'explorer' | 'impact' | 'history';
  initialProvider?: GraphProviderId;
}

export const KnowledgeGraphView: React.FC<KnowledgeGraphViewProps> = ({
  initialTab = 'explorer',
  initialProvider = 'graphify-local',
}) => {
  const {
    activeWorkspace,
    decisions,
    features,
    sprintFeatures,
    prds,
    devTasks,
    bugs,
    incidents,
    securityFindings,
    meetings,
    contextBlocks,
    recordMemoryEvent,
    setActiveSection,
    showToast,
  } = useProject();
  const { openStudio, sendMessage } = useAI();

  const [activeTab, setActiveTab] = useState<'explorer' | 'impact' | 'history'>(initialTab);
  const [selectedProviderId, setSelectedProviderId] = useState<GraphProviderId>(initialProvider);
  const [providerStatus, setProviderStatus] = useState<GraphProviderStatus>(() => ({
    id: 'demo-fixture',
    name: 'Initializing Graph Provider...',
    available: true,
    truthStatus: 'demo',
    engineLabel: 'Checking Local Workspace AST...',
    repoName: activeWorkspace.name,
    branch: 'checking...',
    commitSha: 'checking',
    shortSha: '...',
    workingTreeDirty: false,
    indexedAt: null,
    builtAtCommit: null,
    isStale: true,
    staleReasons: ['Inspecting local workspace AST and Git status...'],
    graphifyCliAvailable: false,
    mcpAvailable: false,
    details: 'Connecting to repository bridge.',
  }));

  const [rawGraph, setRawGraph] = useState<CodeGraph>(() =>
    buildDevAtlasCodeGraph(activeWorkspace.id)
  );
  const [baseSnapshotGraph, setBaseSnapshotGraph] = useState<CodeGraph | null>(null);
  const [isIndexing, setIsIndexing] = useState(false);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeHistory, setNodeHistory] = useState<NodeHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [edgeFilter, setEdgeFilter] = useState<GraphEdgeType | 'all'>('all');
  const [isExplorerCollapsed, setIsExplorerCollapsed] = useState(false);

  // Natural-language grounded query & shortest-path utility (preserved from prior Graphify view)
  const [nlQuery, setNlQuery] = useState('');
  const [nlAnswer, setNlAnswer] = useState<string | null>(null);
  const [pathTargetId, setPathTargetId] = useState<string>('');

  // Architecture Rules state (derived from real ProjectContext decisions + human approval)
  const [includeDemoRules, setIncludeDemoRules] = useState(false);
  const [customApprovedOverrides, setCustomApprovedOverrides] = useState<ArchitectureRule[]>([]);

  const rules = useMemo(() => {
    const base = buildArchitectureRulesFromDecisions(decisions, true);
    const merged = [...base];
    for (const ov of customApprovedOverrides) {
      const idx = merged.findIndex((r) => r.id === ov.id);
      if (idx >= 0) merged[idx] = ov;
      else merged.push(ov);
    }
    if (includeDemoRules) {
      merged.push(...buildDemoArchitectureRuleFixtures());
    }
    return merged;
  }, [decisions, customApprovedOverrides, includeDemoRules]);

  // Change Impact target & verification runs
  const [impactTarget, setImpactTarget] = useState<ChangeTargetSpec>({
    mode: 'node',
    label: 'Selected Repository Target',
    files: [],
  });
  const [isLoadingDiff, setIsLoadingDiff] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [verificationRuns, setVerificationRuns] = useState<VerificationExecutionRun[]>([]);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const testPollCancelledRef = useRef(false);

  // Enrich raw graph with verified project links
  const graph = useMemo(
    () =>
      attachVerifiedProjectLinks(rawGraph, {
        decisions,
        meetings,
        devTasks,
        securityFindings,
        contextBlocks,
      }),
    [rawGraph, decisions, meetings, devTasks, securityFindings, contextBlocks]
  );

  // Ensure a valid default selected node & target exist when graph changes
  useEffect(() => {
    if (!graph.nodes.length) return;
    if (!selectedNodeId || !graph.nodes.some((n) => n.id === selectedNodeId)) {
      const preferred =
        graph.nodes.find((n) => n.sourcePath === 'src/context/ProjectContext.tsx' && n.type === 'file') ||
        graph.nodes.find((n) => n.type === 'file') ||
        graph.nodes[0];
      if (preferred) {
        setSelectedNodeId(preferred.id);
        setImpactTarget({
          mode: 'node',
          label: preferred.sourcePath || preferred.label,
          nodeId: preferred.id,
          files: preferred.sourcePath
            ? [{ path: preferred.sourcePath, status: 'modified' }]
            : [],
        });
      }
    }
  }, [graph.nodes, selectedNodeId]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) || null,
    [graph.nodes, selectedNodeId]
  );

  const loadFromProvider = useCallback(
    async (providerId: GraphProviderId, projectId: string) => {
      const provider = getGraphProvider(providerId);
      const status = await provider.getStatus();

      if (providerId === 'graphify-local' && status.available) {
        try {
          setIsIndexing(true);
          const loadedGraph = await provider.getGraph(projectId);
          const updatedStatus = await provider.getStatus();
          setRawGraph(loadedGraph);
          setProviderStatus(updatedStatus);
          // Fetch any recent server test execution history silently
          try {
            const trRes = await fetch('/api/graphify/test-runs');
            if (trRes.ok) {
              const trJson = (await trRes.json()) as { runs?: VerificationExecutionRun[] };
              if (Array.isArray(trJson.runs) && trJson.runs.length > 0) {
                setVerificationRuns(trJson.runs);
              }
            }
          } catch {
            // Optional endpoint check
          }
          setIsIndexing(false);
          return;
        } catch {
          setIsIndexing(false);
        }
      }

      if (providerId === 'graph-artifact') {
        if (artifactGraphProvider.hasArtifact()) {
          const g = await artifactGraphProvider.getGraph(projectId);
          setRawGraph(g);
          setProviderStatus(await artifactGraphProvider.getStatus());
          return;
        }
        const deployed = await tryLoadDeployedSnapshotGraph(projectId, status);
        if (deployed) {
          setRawGraph(deployed.graph);
          setProviderStatus(deployed.status);
          return;
        }
      }

      if (providerId === 'demo-fixture') {
        const demoG = await demoGraphProvider.getGraph(projectId);
        setRawGraph(demoG);
        setProviderStatus(await demoGraphProvider.getStatus());
        return;
      }

      // On deployed static/serverless hosts where local Vite bridge is off, load the build-time codebase snapshot
      if (providerId === 'graphify-local') {
        const deployed = await tryLoadDeployedSnapshotGraph(projectId, status);
        if (deployed) {
          setRawGraph(deployed.graph);
          setProviderStatus(deployed.status);
          return;
        }
      }

      // Honest fallback when neither local bridge nor deployed snapshot is reachable
      const fallbackDemoStatus = await demoGraphProvider.getStatus();
      if (providerId === 'graphify-local') {
        setProviderStatus({
          ...status,
          staleReasons: [
            'Local Vite dev bridge is unavailable in this environment; displaying labelled Demo Snapshot Fixture instead of live files.',
          ],
        });
        setRawGraph(buildDevAtlasCodeGraph(projectId));
      } else {
        setProviderStatus(status.available ? status : { ...status, ...fallbackDemoStatus, available: status.available, truthStatus: status.truthStatus, details: status.details });
      }
    },
    []
  );

  useEffect(() => {
    void loadFromProvider(selectedProviderId, activeWorkspace.id);
  }, [selectedProviderId, activeWorkspace.id, loadFromProvider]);

  // Fetch Git history + snippet whenever selected node changes on verified local provider
  useEffect(() => {
    let active = true;
    if (!selectedNode) {
      setNodeHistory(null);
      return;
    }
    if (providerStatus.id === 'graph-artifact' || providerStatus.truthStatus === 'partial') {
      void artifactGraphProvider.getNodeHistory(selectedNode).then((hist) => {
        if (active) setNodeHistory(hist);
      });
      return () => {
        active = false;
      };
    }
    const provider = getGraphProvider(selectedProviderId);
    setHistoryLoading(true);
    void provider
      .getNodeHistory(selectedNode)
      .then((hist) => {
        if (active) setNodeHistory(hist);
      })
      .catch(() => {
        if (active) {
          setNodeHistory({
            available: false,
            commits: [],
            symbolCommits: [],
            hasUncommittedChanges: false,
            unavailableReason: 'Git history endpoint unreachable.',
          });
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedNode, selectedProviderId, providerStatus.id, providerStatus.truthStatus]);

  const handleSelectProvider = (id: GraphProviderId) => {
    setSelectedProviderId(id);
  };

  const handleReindex = async () => {
    if (selectedProviderId !== 'graphify-local' && selectedProviderId !== 'demo-fixture') {
      showToast('Switch to Local Workspace AST to re-index repository files.', 'amber');
      return;
    }
    setIsIndexing(true);
    try {
      // Preserve current graph as baseline snapshot for edge-delta comparisons if commits match/differ
      setBaseSnapshotGraph(rawGraph);
      const res = await getGraphProvider(selectedProviderId).indexRepository({
        projectId: activeWorkspace.id,
      });
      setRawGraph(res.graph);
      setProviderStatus(res.status);
      showToast(
        `Indexed ${res.graph.nodes.length} nodes & ${res.graph.edges.length} edges in ${res.durationMs}ms.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Repository index failed.', 'error');
    } finally {
      setIsIndexing(false);
    }
  };

  const handleImportArtifact = (rawText: string, fileName: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const imported = artifactGraphProvider.setArtifactFromJson(
        parsed,
        activeWorkspace.id,
        fileName
      );
      setSelectedProviderId('graph-artifact');
      setRawGraph(imported);
      void artifactGraphProvider.getStatus().then(setProviderStatus);
      showToast(
        `Imported ${fileName}: ${imported.nodes.length} nodes, ${imported.edges.length} edges.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid graph JSON artifact.', 'error');
    }
  };

  const handleAnalyseNodeImpact = (node: CodeGraphNode) => {
    setSelectedNodeId(node.id);
    setImpactTarget({
      mode: 'node',
      label: node.sourcePath ? `${node.label} (${node.sourcePath})` : node.label,
      nodeId: node.id,
      files: node.sourcePath ? [{ path: node.sourcePath, status: 'modified' }] : [],
    });
    setDiffError(null);
    setActiveTab('impact');
  };

  const handleSelectFileTarget = (filePath: string) => {
    const fileNode = graph.nodes.find(
      (n) => (n.type === 'file' || n.type === 'test') && n.sourcePath === filePath
    );
    if (fileNode) setSelectedNodeId(fileNode.id);
    setImpactTarget({
      mode: 'file',
      label: filePath,
      nodeId: fileNode?.id,
      files: [{ path: filePath, status: 'modified' }],
    });
    setDiffError(null);
  };

  const handleLoadWorkingTreeDiff = async () => {
    setIsLoadingDiff(true);
    setDiffError(null);
    try {
      const res = await localGraphProvider.fetchGitDiff({ mode: 'working-tree' });
      setImpactTarget({
        mode: 'working-tree',
        label: res.label,
        files: res.files,
        commitSha: res.commitSha,
        baseRef: res.baseRef,
        headRef: res.headRef,
      });
      if (res.files.length === 0) {
        setDiffError('Working tree has zero modified, added, deleted, or untracked source files vs HEAD.');
      }
    } catch (err) {
      setDiffError(err instanceof Error ? err.message : 'Failed to inspect working tree diff.');
    } finally {
      setIsLoadingDiff(false);
    }
  };

  const handleLoadCommitDiff = async (ref: string) => {
    setIsLoadingDiff(true);
    setDiffError(null);
    try {
      const res = await localGraphProvider.fetchGitDiff({ mode: 'commit', ref });
      setImpactTarget({
        mode: 'commit',
        label: res.label,
        files: res.files,
        commitSha: res.commitSha,
        baseRef: res.baseRef,
        headRef: res.headRef,
      });
    } catch (err) {
      setDiffError(err instanceof Error ? err.message : 'Failed to inspect commit diff.');
    } finally {
      setIsLoadingDiff(false);
    }
  };

  const handleLoadBranchCompare = async (baseRef: string, headRef: string) => {
    setIsLoadingDiff(true);
    setDiffError(null);
    try {
      const res = await localGraphProvider.fetchGitDiff({
        mode: 'branch-compare',
        baseRef,
        headRef,
      });
      setImpactTarget({
        mode: 'branch-compare',
        label: res.label,
        files: res.files,
        commitSha: res.commitSha,
        baseRef: res.baseRef,
        headRef: res.headRef,
      });
    } catch (err) {
      setDiffError(err instanceof Error ? err.message : 'Failed to compare branches.');
    } finally {
      setIsLoadingDiff(false);
    }
  };

  const handleLoadSprintPR = async (pr: SprintFeature) => {
    setIsLoadingDiff(true);
    setDiffError(null);
    try {
      // Check if branch exists locally; otherwise bind deterministically to PR metadata & linked devTasks
      if (providerStatus.available && selectedProviderId === 'graphify-local') {
        try {
          const res = await localGraphProvider.fetchGitDiff({
            mode: 'branch-compare',
            baseRef: 'main',
            headRef: pr.branchName,
          });
          setImpactTarget({
            mode: 'pr',
            label: `PR #${pr.prNumber}: ${pr.title} (${pr.branchName})`,
            files: res.files,
            commitSha: res.commitSha,
            baseRef: 'main',
            headRef: pr.branchName,
            prNumber: pr.prNumber,
          });
          setIsLoadingDiff(false);
          return;
        } catch {
          // Local branch not checked out; match linked task/module files cleanly without faking Git diff
        }
      }

      const candidateFiles = graph.nodes
        .filter((n) => {
          if (n.type !== 'file' || !n.sourcePath) return false;
          const prLower = `${pr.title} ${pr.branchName}`.toLowerCase();
          return (
            (prLower.includes('meeting') && n.sourcePath.toLowerCase().includes('meeting')) ||
            (prLower.includes('auth') && n.sourcePath.toLowerCase().includes('security')) ||
            (prLower.includes('graph') && n.sourcePath.toLowerCase().includes('graph'))
          );
        })
        .slice(0, 4)
        .map((n) => ({ path: n.sourcePath!, status: 'modified' as const }));

      setImpactTarget({
        mode: 'pr',
        label: `PR #${pr.prNumber}: ${pr.title} (${pr.branchName} — branch not checked out locally)`,
        files: candidateFiles,
        headRef: pr.branchName,
        prNumber: pr.prNumber,
      });
      setDiffError(
        `Git branch "${pr.branchName}" is not checked out locally; mapped ${candidateFiles.length} workspace file(s) associated with PR #${pr.prNumber} metadata.`
      );
    } finally {
      setIsLoadingDiff(false);
    }
  };

  // Compute deterministic impact analysis for active target & latest verification run
  const latestRelevantRun = verificationRuns[0] || null;

  const impactResult = useMemo(
    () =>
      runChangeImpactAnalysis({
        graph,
        baseGraph: baseSnapshotGraph,
        target: impactTarget,
        rules,
        providerStatus,
        latestRun: latestRelevantRun,
        decisions,
        features,
        sprintFeatures,
        prds,
        devTasks,
        bugs,
        incidents,
        securityFindings,
        meetings,
        contextBlocks,
      }),
    [
      graph,
      baseSnapshotGraph,
      impactTarget,
      rules,
      providerStatus,
      latestRelevantRun,
      decisions,
      features,
      sprintFeatures,
      prds,
      devTasks,
      bugs,
      incidents,
      securityFindings,
      meetings,
      contextBlocks,
    ]
  );

  // Project entities specifically touching the currently focused node
  const projectEntitiesForSelectedNode = useMemo(() => {
    if (!selectedNode) return [];
    return mapChangesToProjectEntities({
      target: {
        mode: 'node',
        label: selectedNode.label,
        nodeId: selectedNode.id,
        files: selectedNode.sourcePath
          ? [{ path: selectedNode.sourcePath, status: 'modified' }]
          : [],
      },
      seedNodes: [selectedNode],
      affectedNodes: [],
      decisions,
      features,
      sprintFeatures,
      prds,
      devTasks,
      bugs,
      incidents,
      securityFindings,
      meetings,
      contextBlocks,
    });
  }, [
    selectedNode,
    decisions,
    features,
    sprintFeatures,
    prds,
    devTasks,
    bugs,
    incidents,
    securityFindings,
    meetings,
    contextBlocks,
  ]);

  const handleApproveRule = (ruleId: string) => {
    const existing = rules.find((r) => r.id === ruleId);
    if (!existing) return;
    const approved: ArchitectureRule = {
      ...existing,
      status: 'accepted',
      humanApproved: true,
      approvedBy: 'Developer Lead (Manual Review)',
      approvedAt: new Date().toISOString().slice(0, 10),
    };
    const next = [...customApprovedOverrides.filter((r) => r.id !== ruleId), approved];
    setCustomApprovedOverrides(next);
    saveArchitectureRules(next);
    showToast(`Architecture rule approved for enforcement: ${approved.title}`, 'success');
  };

  const handleAddCustomRule = (
    draft: Omit<ArchitectureRule, 'id' | 'status' | 'humanApproved'>
  ) => {
    const created: ArchitectureRule = {
      ...draft,
      id: `custom-rule-${Date.now()}`,
      status: 'proposed',
      humanApproved: false,
    };
    const next = [...customApprovedOverrides, created];
    setCustomApprovedOverrides(next);
    saveArchitectureRules(next);
    showToast('Added candidate rule (Proposed). Click "Approve Rule" to enforce.', 'info');
  };

  const handleRunVerificationTests = async (
    scope: 'affected' | 'full',
    approved: boolean
  ) => {
    if (!approved) return;
    testPollCancelledRef.current = false;
    setIsRunningTests(true);
    try {
      const testFiles =
        scope === 'affected'
          ? impactResult.testPlan.selectedTests.map((t) => t.testFilePath)
          : [];
      const run = await localGraphProvider.executeTests({
        approved: true,
        scope,
        testFiles,
      });
      if (!testPollCancelledRef.current) {
        setVerificationRuns((prev) => [run, ...prev.slice(0, 14)]);
        showToast(
          run.passed
            ? `Tests passed (${run.passedTests} tests in ${(run.durationMs / 1000).toFixed(1)}s)`
            : `Tests failed (exit ${run.exitCode})`,
          run.passed ? 'success' : 'error'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Test execution failed.', 'error');
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleCancelTests = async () => {
    testPollCancelledRef.current = true;
    try {
      await fetch('/api/graphify/cancel-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      setIsRunningTests(false);
      showToast('Cancelled running Vitest verification.', 'info');
    } catch {
      setIsRunningTests(false);
    }
  };

  const handleSaveImpactToMemory = () => {
    recordMemoryEvent({
      eventType: impactResult.mergeReadiness.verdict === 'BLOCKED' ? 'decision' : 'validated',
      state: impactResult.mergeReadiness.verdict === 'BLOCKED' ? 'blocked' : 'validated',
      title: `Impact Assessment: ${impactResult.target.label} (${impactResult.mergeReadiness.verdict})`,
      summary: `${impactResult.mergeReadiness.headline} Direct dependants: ${impactResult.directImpacts.length}, Transitive: ${impactResult.transitiveImpacts.length}, Risk: ${impactResult.riskClassification.level}. Commit: ${impactResult.analyzedAtCommit?.slice(0, 7) || 'unknown'}.`,
      whyChanged: impactResult.mergeReadiness.reasons.join(' | '),
      decision: impactResult.mergeReadiness.verdict,
      evidence: [
        ...impactResult.seedNodes.map((s) => s.sourcePath || s.id).slice(0, 5),
        ...impactResult.testPlan.selectedTests.map((t) => t.testFilePath).slice(0, 5),
      ],
      impactSummary: impactResult.mergeReadiness.reasons.join(' | '),
      author: 'Engineering Lead',
      role: 'dev',
      entityType: 'decision',
      entityId: impactResult.seedNodes[0]?.id || 'knowledge-graph',
      entityLabel: impactResult.target.label,
      source: 'manual',
      rationaleRecorded: true,
    });
    showToast('Recorded Change Impact verdict into Project Memory.', 'success');
  };

  const handleRunNlQuery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlQuery.trim()) return;
    const res = queryGraphNaturalLanguage(graph, nlQuery);
    setNlAnswer(
      `${res.summary} (${res.matchedNodes.length} matches · evidence: ${res.hasSufficientEvidence ? 'sufficient' : 'insufficient'})`
    );
    if (res.matchedNodes[0]) setSelectedNodeId(res.matchedNodes[0].id);
  };

  const shortestPathPreview = useMemo(() => {
    if (!selectedNode || !pathTargetId || selectedNode.id === pathTargetId) return null;
    return findShortestPath(graph, selectedNode.id, pathTargetId);
  }, [graph, selectedNode, pathTargetId]);

  const highlightedImpactIds = useMemo(() => {
    if (activeTab !== 'explorer' && activeTab !== 'impact') return undefined;
    return new Set(impactResult.allAffectedNodes.map((a) => a.node.id));
  }, [activeTab, impactResult.allAffectedNodes]);

  const seedIds = useMemo(
    () => new Set(impactResult.seedNodes.map((s) => s.id)),
    [impactResult.seedNodes]
  );

  return (
    <div className="space-y-4 motion-safe:animate-fade-in">
      <GraphTopToolbar
        status={providerStatus}
        selectedProvider={selectedProviderId}
        onSelectProvider={handleSelectProvider}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        isIndexing={isIndexing}
        onReindex={handleReindex}
        onRefreshStatus={() => void loadFromProvider(selectedProviderId, activeWorkspace.id)}
        onImportArtifactFile={handleImportArtifact}
        excludedPatterns={graph.metadata.excludedPatterns}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* TAB 1: GRAPHIFY EXPLORER */}
      {activeTab === 'explorer' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {!isExplorerCollapsed && (
              <div className="lg:col-span-3">
                <RepositoryExplorerPanel
                  graph={graph}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={(id) => {
                    setSelectedNodeId(id);
                  }}
                  searchQuery={searchQuery}
                  edgeFilter={edgeFilter}
                  onEdgeFilterChange={setEdgeFilter}
                />
              </div>
            )}

            <div className={`${isExplorerCollapsed ? 'lg:col-span-8' : 'lg:col-span-5'} space-y-3`}>
              <FocusedGraphCanvas
                graph={graph}
                selectedNodeId={selectedNodeId}
                onSelectNode={(id) => setSelectedNodeId(id)}
                edgeFilter={edgeFilter}
                searchQuery={searchQuery}
                highlightedImpactIds={highlightedImpactIds}
                seedIds={seedIds}
                isExplorerCollapsed={isExplorerCollapsed}
                onToggleExplorer={() => setIsExplorerCollapsed((v) => !v)}
              />

              {/* Compact Grounded Query & Path Trace Utility */}
              <div className="rounded-xl border border-surface-border bg-white p-3.5 space-y-2.5 text-xs">
                <form onSubmit={handleRunNlQuery} className="flex flex-wrap items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    value={nlQuery}
                    onChange={(e) => setNlQuery(e.target.value)}
                    placeholder="Ask a quick question (e.g. who uses ProjectContext)..."
                    aria-label="Ask a question about the codebase graph"
                    className="flex-1 min-w-[200px] rounded-md border border-surface-border bg-[#FAF7F2] px-2.5 py-1.5 text-xs"
                  />
                  <button type="submit" className="btn-secondary-dark text-xs">
                    Search link
                  </button>
                </form>
                {nlAnswer && (
                  <p className="rounded border border-surface-border bg-[#FAF7F2] px-2.5 py-1.5 text-[11px] text-ink-primary">
                    {nlAnswer}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-2">
                  <RouteIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-ink-secondary">Trace path to:</span>
                  <select
                    value={pathTargetId}
                    onChange={(e) => setPathTargetId(e.target.value)}
                    aria-label="Destination node for path trace"
                    className="flex-1 min-w-[180px] rounded border border-surface-border bg-[#FAF7F2] px-2 py-1 font-mono text-[11px]"
                  >
                    <option value="">Choose target node...</option>
                    {graph.nodes.slice(0, 120).map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label} ({n.sourcePath || n.type})
                      </option>
                    ))}
                  </select>
                </div>
                {shortestPathPreview && (
                  <div className="rounded border border-surface-border bg-[#FAF7F2] p-2 font-mono text-[11px]">
                    {shortestPathPreview.found ? (
                      <div className="space-y-0.5 text-ink-primary">
                        <div>
                          Path found ({shortestPathPreview.steps.length} hops · {shortestPathPreview.weakestState}):
                        </div>
                        {shortestPathPreview.steps.map((s, idx) => (
                          <div key={idx} className="text-ink-secondary">
                            {s.from.label} --[{s.edge.type}]--&gt; {s.to.label}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-ink-muted">No path exists between selected nodes.</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-4">
              <NodeIntelligenceInspector
                graph={graph}
                node={selectedNode}
                history={nodeHistory}
                historyLoading={historyLoading}
                onSelectNode={(id) => setSelectedNodeId(id)}
                onAnalyseImpact={handleAnalyseNodeImpact}
                onAskDevAtlas={(promptText) => {
                  openStudio('dev');
                  void sendMessage(promptText);
                }}
                projectEntitiesForNode={projectEntitiesForSelectedNode}
                activeImpact={impactResult}
                onNavigateToSection={(sec) => setActiveSection(sec as NavSection)}
                onCopySuccess={(label) => showToast(`Copied ${label} to clipboard.`, 'success')}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHANGE IMPACT STUDIO */}
      {activeTab === 'impact' && (
        <ChangeImpactStudioPanel
          graph={graph}
          status={providerStatus}
          selectedNode={selectedNode}
          target={impactTarget}
          impact={impactResult}
          rules={rules}
          sprintFeatures={sprintFeatures}
          latestRun={latestRelevantRun}
          isLoadingDiff={isLoadingDiff}
          isRunningTests={isRunningTests}
          diffError={diffError}
          includeDemoRules={includeDemoRules}
          onToggleDemoRules={setIncludeDemoRules}
          onApproveRule={handleApproveRule}
          onAddCustomRule={handleAddCustomRule}
          onSelectTargetNode={(id) => {
            const n = graph.nodes.find((item) => item.id === id);
            if (n) handleAnalyseNodeImpact(n);
          }}
          onSelectFileTarget={handleSelectFileTarget}
          onLoadWorkingTreeDiff={handleLoadWorkingTreeDiff}
          onLoadCommitDiff={handleLoadCommitDiff}
          onLoadBranchCompare={handleLoadBranchCompare}
          onLoadSprintPR={handleLoadSprintPR}
          onRunVerificationTests={handleRunVerificationTests}
          onCancelTests={handleCancelTests}
          onSaveImpactToMemory={handleSaveImpactToMemory}
          onNavigateToSection={(sec) => setActiveSection(sec as NavSection)}
          onInspectAffectedNode={(id) => {
            setSelectedNodeId(id);
            setActiveTab('explorer');
          }}
        />
      )}

      {/* TAB 3: VERIFICATION & AUDIT LOG */}
      {activeTab === 'history' && (
        <section className="rounded-xl border border-surface-border bg-white p-5 space-y-4">
          <div>
            <h2 className="type-section-title text-ink-primary">
              Verification Runs & Provider Truthfulness Matrix
            </h2>
            <p className="text-xs text-ink-secondary">
              Executed Vitest runs bound to commit SHA alongside honest capability verification across local, MCP, artifact, and demo providers.
            </p>
          </div>

          {verificationRuns.length === 0 ? (
            <div className="rounded-lg border border-dashed border-surface-border bg-[#FAF7F2] p-6 text-center text-xs text-ink-secondary">
              No Vitest verification runs recorded in this session yet. Open <strong>Change Impact Studio</strong>, approve the command scope, and execute tests to capture a verified report.
            </div>
          ) : (
            <div className="space-y-3">
              {verificationRuns.map((run) => (
                <div key={run.runId} className="rounded-lg border border-surface-border bg-[#FAF7F2] p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                      {run.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
                      )}
                      <code>{run.commandLabel}</code>
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      commit {run.commitSha.slice(0, 7)} · {(run.durationMs / 1000).toFixed(1)}s · {run.timestamp.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-ink-secondary">
                    Exit {run.exitCode} · Passed files: {run.passedFiles} · Failed files: {run.failedFiles} · Passed tests: {run.passedTests}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-surface-border pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-primary mb-2">
              Current Environment Capability Status
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-surface-border text-ink-secondary">
                    <th className="py-2 pr-3 font-semibold">Capability</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 font-semibold">Runtime Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border/60">
                  <tr>
                    <td className="py-2 pr-3 font-medium">TypeScript Compiler AST Graph Indexer</td>
                    <td className="py-2 pr-3 font-mono text-emerald-800">{providerStatus.available ? 'Verified' : 'Unavailable'}</td>
                    <td className="py-2 text-ink-secondary">Parses workspace .ts/.tsx files, exports, imports, calls, and test references directly via TypeScript Compiler API.</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium">Git Commit History & Diff Inspection</td>
                    <td className="py-2 pr-3 font-mono text-emerald-800">{providerStatus.available ? 'Verified' : 'Unavailable'}</td>
                    <td className="py-2 text-ink-secondary">Runs read-only git log, git show, git diff, and working-tree checks via argument arrays (shell: false).</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium">Allowlisted Vitest Test Execution</td>
                    <td className="py-2 pr-3 font-mono text-emerald-800">{providerStatus.available ? 'Verified' : 'Unavailable'}</td>
                    <td className="py-2 text-ink-secondary">Requires human approval checkbox and runs validated src/__tests__ files or full suite with cancellation & logs.</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium">Upstream Python Graphify CLI / MCP</td>
                    <td className="py-2 pr-3 font-mono text-amber-800">
                      {providerStatus.graphifyCliAvailable ? 'Verified' : 'Unavailable (Not Installed)'}
                    </td>
                    <td className="py-2 text-ink-secondary">Supports Graphify graph.json import & auto-activates CLI if Python graphifyy package is installed in workspace.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
