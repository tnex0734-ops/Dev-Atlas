import { describe, it, expect } from 'vitest';
import {
  buildNodeExplanation,
  classifyChangeRisk,
  evaluateMergeReadiness,
  formatCompleteDeveloperHandoff,
  resolveTargetSeeds,
  runChangeImpactAnalysis,
  selectImpactedTests,
  traverseReverseDependencyImpact,
} from '../services/graph/changeImpactEngine';
import {
  buildArchitectureRulesFromDecisions,
  evaluateArchitectureGuard,
} from '../services/graph/architectureRuleEngine';
import {
  ArchitectureRule,
  CodeGraph,
  GraphProviderStatus,
  VerificationExecutionRun,
} from '../types/graphTypes';
import { ProjectDecision } from '../types';

function makeSyntheticGraph(opts?: { isStale?: boolean; addUiFirestoreEdge?: boolean }): CodeGraph {
  const isStale = Boolean(opts?.isStale);
  return {
    projectId: 'ws-test',
    metadata: {
      schemaVersion: 1,
      sourceEngine: 'devatlas-local-ast',
      extractionMode: 'code-only-local',
      builtAtCommit: 'abc1234567',
      indexedAt: '2026-12-26T10:00:00.000Z',
      excludedPatterns: ['.env*'],
      queryLogDisabled: true,
      isStale,
      warnings: isStale ? ['Stale graph'] : [],
    },
    nodes: [
      {
        id: 'file:src/context/ProjectContext.tsx',
        projectId: 'ws-test',
        type: 'file',
        label: 'ProjectContext.tsx',
        sourcePath: 'src/context/ProjectContext.tsx',
        community: 2,
        communityName: 'Context & State',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'sym:src/context/ProjectContext.tsx#useProject',
        projectId: 'ws-test',
        type: 'function',
        label: 'useProject',
        symbol: 'useProject',
        sourcePath: 'src/context/ProjectContext.tsx',
        lineStart: 120,
        lineEnd: 145,
        community: 2,
        communityName: 'Context & State',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'file:src/services/graph/cycleA.ts',
        projectId: 'ws-test',
        type: 'file',
        label: 'cycleA.ts',
        sourcePath: 'src/services/graph/cycleA.ts',
        community: 10,
        communityName: 'Graphify Engine',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'file:src/services/graph/cycleB.ts',
        projectId: 'ws-test',
        type: 'file',
        label: 'cycleB.ts',
        sourcePath: 'src/services/graph/cycleB.ts',
        community: 10,
        communityName: 'Graphify Engine',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'file:src/components/views/MeetingsView.tsx',
        projectId: 'ws-test',
        type: 'file',
        label: 'MeetingsView.tsx',
        sourcePath: 'src/components/views/MeetingsView.tsx',
        community: 4,
        communityName: 'Workspace Views',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'file:src/App.tsx',
        projectId: 'ws-test',
        type: 'file',
        label: 'App.tsx',
        sourcePath: 'src/App.tsx',
        community: 1,
        communityName: 'App Entry & Core',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'file:src/__tests__/meetingsView.test.tsx',
        projectId: 'ws-test',
        type: 'test',
        label: 'meetingsView.test.tsx',
        sourcePath: 'src/__tests__/meetingsView.test.tsx',
        community: 8,
        communityName: 'Automated Tests',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'ext:firebase/firestore',
        projectId: 'ws-test',
        type: 'database',
        label: 'Firebase Firestore',
        sourcePath: 'firebase/firestore',
        community: 99,
        communityName: 'External Boundaries',
        extractionState: 'extracted',
        sourceRevision: 'abc1234567',
        indexedAt: '2026-12-26T10:00:00.000Z',
      },
    ],
    edges: [
      {
        id: 'e1',
        projectId: 'ws-test',
        sourceNodeId: 'file:src/context/ProjectContext.tsx',
        targetNodeId: 'sym:src/context/ProjectContext.tsx#useProject',
        type: 'defines',
        extractionState: 'extracted',
      },
      {
        id: 'e2',
        projectId: 'ws-test',
        sourceNodeId: 'file:src/components/views/MeetingsView.tsx',
        targetNodeId: 'sym:src/context/ProjectContext.tsx#useProject',
        type: 'calls',
        extractionState: 'extracted',
      },
      {
        id: 'e3',
        projectId: 'ws-test',
        sourceNodeId: 'file:src/App.tsx',
        targetNodeId: 'file:src/components/views/MeetingsView.tsx',
        type: 'imports',
        extractionState: 'extracted',
      },
      {
        id: 'e4',
        projectId: 'ws-test',
        sourceNodeId: 'file:src/__tests__/meetingsView.test.tsx',
        targetNodeId: 'file:src/components/views/MeetingsView.tsx',
        type: 'tests',
        extractionState: 'extracted',
      },
      // Circular dependency edge pair
      {
        id: 'e5',
        projectId: 'ws-test',
        sourceNodeId: 'file:src/services/graph/cycleA.ts',
        targetNodeId: 'file:src/services/graph/cycleB.ts',
        type: 'imports',
        extractionState: 'extracted',
      },
      {
        id: 'e6',
        projectId: 'ws-test',
        sourceNodeId: 'file:src/services/graph/cycleB.ts',
        targetNodeId: 'file:src/services/graph/cycleA.ts',
        type: 'imports',
        extractionState: 'extracted',
      },
      ...(opts?.addUiFirestoreEdge
        ? [
            {
              id: 'e-bad-firestore',
              projectId: 'ws-test',
              sourceNodeId: 'file:src/components/views/MeetingsView.tsx',
              targetNodeId: 'ext:firebase/firestore',
              type: 'uses' as const,
              extractionState: 'extracted' as const,
              evidence: 'src/components/views/MeetingsView.tsx:4 uses firebase/firestore',
            },
          ]
        : []),
    ],
  };
}

const VERIFIED_STATUS: GraphProviderStatus = {
  id: 'graphify-local',
  name: 'Local Workspace AST + Git',
  available: true,
  truthStatus: 'verified',
  engineLabel: 'TypeScript AST',
  repoName: 'tnex0734-ops/Dev-Atlas',
  branch: 'feature/graphify-change-impact',
  commitSha: 'abc1234567',
  shortSha: 'abc1234',
  workingTreeDirty: false,
  indexedAt: '2026-12-26T10:00:00.000Z',
  builtAtCommit: 'abc1234567',
  isStale: false,
  staleReasons: [],
  graphifyCliAvailable: false,
  mcpAvailable: false,
  details: 'OK',
};

describe('Graphify Change Impact Algorithms', () => {
  it('traverses reverse dependencies deterministically across defines, calls, imports, and handles circular edges without infinite loops', () => {
    const graph = makeSyntheticGraph();
    const { seedNodes } = resolveTargetSeeds(graph, {
      mode: 'node',
      label: 'useProject',
      nodeId: 'sym:src/context/ProjectContext.tsx#useProject',
      files: [{ path: 'src/context/ProjectContext.tsx', status: 'modified', changedLineRanges: [{ start: 125, end: 130 }] }],
    });

    const { affected } = traverseReverseDependencyImpact(graph, seedNodes);
    const affectedIds = affected.map((a) => a.node.id);

    expect(affectedIds).toContain('file:src/components/views/MeetingsView.tsx');
    expect(affectedIds).toContain('file:src/App.tsx');
    expect(affectedIds).toContain('file:src/__tests__/meetingsView.test.tsx');
    expect(new Set(affectedIds).size).toBe(affectedIds.length); // deduplicated

    const appImpact = affected.find((a) => a.node.id === 'file:src/App.tsx')!;
    expect(appImpact.impactKind).toBe('entry-point');
    expect(appImpact.causeChain.length).toBeGreaterThanOrEqual(2);

    // Circular import traversal terminates cleanly
    const cycleResult = traverseReverseDependencyImpact(graph, [
      graph.nodes.find((n) => n.id === 'file:src/services/graph/cycleA.ts')!,
    ]);
    expect(cycleResult.affected.map((a) => a.node.id)).toEqual(['file:src/services/graph/cycleB.ts']);
  });

  it('tracks unmapped files and handles renames via oldPath cleanly', () => {
    const graph = makeSyntheticGraph();
    const resolved = resolveTargetSeeds(graph, {
      mode: 'working-tree',
      label: 'Rename + Missing',
      files: [
        {
          path: 'src/components/views/RenamedMeetingsView.tsx',
          oldPath: 'src/components/views/MeetingsView.tsx',
          status: 'renamed',
        },
        {
          path: 'src/newUntrackedFeature.ts',
          status: 'added',
        },
      ],
    });

    expect(resolved.seedNodes.some((n) => n.sourcePath === 'src/components/views/MeetingsView.tsx')).toBe(true);
    expect(resolved.unmappedFiles.map((f) => f.path)).toEqual(['src/newUntrackedFeature.ts']);
  });

  it('triggers mandatory full-suite fallback when graph is stale, unmapped files exist, or config files change', () => {
    const staleGraph = makeSyntheticGraph({ isStale: true });
    const seed = [staleGraph.nodes.find((n) => n.id === 'file:src/components/views/MeetingsView.tsx')!];
    const { affected } = traverseReverseDependencyImpact(staleGraph, seed);

    const stalePlan = selectImpactedTests({
      graph: staleGraph,
      seedNodes: seed,
      affectedNodes: affected,
      unmappedFiles: [],
      target: { mode: 'file', label: 'MeetingsView', files: [{ path: 'src/components/views/MeetingsView.tsx', status: 'modified' }] },
      providerStatus: { ...VERIFIED_STATUS, isStale: true },
    });
    expect(stalePlan.selectedTests.map((t) => t.testFilePath)).toContain('src/__tests__/meetingsView.test.tsx');
    expect(stalePlan.fullSuiteFallbackRequired).toBe(true);
    expect(stalePlan.fallbackReasons[0]).toMatch(/stale/i);

    const freshGraph = makeSyntheticGraph({ isStale: false });
    const configPlan = selectImpactedTests({
      graph: freshGraph,
      seedNodes: [],
      affectedNodes: [],
      unmappedFiles: [{ path: 'package.json', status: 'modified' }],
      target: { mode: 'working-tree', label: 'package.json', files: [{ path: 'package.json', status: 'modified' }] },
      providerStatus: VERIFIED_STATUS,
    });
    expect(configPlan.fullSuiteFallbackRequired).toBe(true);
    expect(configPlan.fallbackReasons.some((r) => r.includes('configuration') || r.includes('package.json'))).toBe(true);
  });

  it('evaluates Architecture Guard against human-approved rules and isolates newly introduced vs existing violations', () => {
    const decisions: ProjectDecision[] = [
      {
        id: 'dec-repo',
        decisionCode: 'ADR-002',
        title: 'Repository Boundary for Firestore Access',
        category: 'Architecture',
        context: 'UI views must use repository adapters.',
        decisionMade: 'Use src/services/repositories.',
        consequences: 'Prevent direct Firestore calls from React views.',
        stakeholders: ['Engineering Lead'],
        date: '2026-04-01',
      },
    ];
    const rules = buildArchitectureRulesFromDecisions(decisions, true);
    const firestoreRule = rules.find((r) => r.id === 'rule-ui-no-direct-firestore')!;
    expect(firestoreRule.humanApproved).toBe(true);
    expect(firestoreRule.sourceDecisionCode).toBe('ADR-002');

    const baseGraph = makeSyntheticGraph({ addUiFirestoreEdge: false });
    const proposedGraph = makeSyntheticGraph({ addUiFirestoreEdge: true });

    const findingsNew = evaluateArchitectureGuard({
      proposedGraph,
      baseGraph,
      rules,
    });
    expect(findingsNew.length).toBe(1);
    expect(findingsNew[0].status).toBe('confirmed_violation');
    expect(findingsNew[0].delta).toBe('newly_introduced');

    // Removed violation when base has it and proposed fixes it
    const findingsFixed = evaluateArchitectureGuard({
      proposedGraph: baseGraph,
      baseGraph: proposedGraph,
      rules,
    });
    expect(findingsFixed[0].status).toBe('cleared');
    expect(findingsFixed[0].delta).toBe('removed_violation');

    // Unapproved custom rule stays potential_violation, never confirmed blocker
    const proposedOnlyRule: ArchitectureRule = {
      ...firestoreRule,
      id: 'candidate-only',
      status: 'proposed',
      humanApproved: false,
    };
    const potential = evaluateArchitectureGuard({
      proposedGraph,
      rules: [proposedOnlyRule],
    });
    expect(potential[0].status).toBe('potential_violation');
  });

  it('produces deterministic Merge Readiness verdicts (BLOCKED -> REVIEW REQUIRED -> ENGINEERING CHECKS PASSED)', () => {
    const cleanGraph = makeSyntheticGraph();
    const violationsGraph = makeSyntheticGraph({ addUiFirestoreEdge: true });
    const acceptedRule: ArchitectureRule[] = [
      {
        id: 'rule-ui-no-direct-firestore',
        title: 'No direct Firestore in views',
        description: 'Use repositories',
        sourceDecisionCode: 'ADR-002',
        status: 'accepted',
        ruleType: 'layer_boundary',
        forbiddenSourcePrefix: 'src/components/views/',
        forbiddenTargetPrefixOrId: 'ext:firebase/firestore',
        severity: 'blocker',
        humanApproved: true,
      },
    ];

    const blockedImpact = runChangeImpactAnalysis({
      graph: violationsGraph,
      target: {
        mode: 'file',
        label: 'MeetingsView.tsx',
        files: [{ path: 'src/components/views/MeetingsView.tsx', status: 'modified' }],
      },
      rules: acceptedRule,
      providerStatus: VERIFIED_STATUS,
      decisions: [],
      features: [],
      sprintFeatures: [],
      prds: [],
      devTasks: [],
      bugs: [],
      incidents: [],
      securityFindings: [],
      meetings: [],
      contextBlocks: [],
    });
    expect(blockedImpact.mergeReadiness.verdict).toBe('BLOCKED');
    expect(blockedImpact.riskClassification.level).toBe('HIGH');

    // Clean graph without test execution -> REVIEW REQUIRED
    const unexecuted = runChangeImpactAnalysis({
      graph: cleanGraph,
      target: {
        mode: 'file',
        label: 'MeetingsView.tsx',
        files: [{ path: 'src/components/views/MeetingsView.tsx', status: 'modified' }],
      },
      rules: acceptedRule,
      providerStatus: VERIFIED_STATUS,
      decisions: [],
      features: [],
      sprintFeatures: [],
      prds: [],
      devTasks: [],
      bugs: [],
      incidents: [],
      securityFindings: [],
      meetings: [],
      contextBlocks: [],
    });
    expect(unexecuted.mergeReadiness.verdict).toBe('REVIEW REQUIRED');

    // Passing full test run matching current commit -> ENGINEERING CHECKS PASSED with limitation disclosure
    const passingFullRun: VerificationExecutionRun = {
      runId: 'r1',
      scope: 'full',
      commandLabel: 'vitest run --maxWorkers=2',
      testFiles: ['ALL'],
      commitSha: 'abc1234567',
      passed: true,
      cancelled: false,
      exitCode: 0,
      durationMs: 2400,
      timestamp: '2026-12-26T10:05:00.000Z',
      passedFiles: 1,
      failedFiles: 0,
      passedTests: 10,
      failedTests: 0,
      failedTestDetails: [],
      output: 'ok',
    };
    const passedAssessment = evaluateMergeReadiness({
      architectureFindings: [],
      testPlan: unexecuted.testPlan,
      latestRun: passingFullRun,
      providerStatus: VERIFIED_STATUS,
      graph: cleanGraph,
      unmappedFiles: [],
    });
    expect(passedAssessment.verdict).toBe('ENGINEERING CHECKS PASSED');
    expect(passedAssessment.repositoryMergeMetadataChecked).toBe(false);
    expect(passedAssessment.documentedLimitations[0]).toMatch(/branch protection/i);

    // Deterministic risk classification returns LOW when bounded and passing
    const lowRisk = classifyChangeRisk({
      seedNodes: [],
      directImpacts: [],
      allAffected: [],
      impactedModules: ['Workspace Views'],
      architectureFindings: [],
      testPlan: {
        selectedTests: [
          {
            testFilePath: 'src/__tests__/meetingsView.test.tsx',
            selectionReason: 'Direct',
            relatedProductionNodeId: 'n1',
            relatedProductionLabel: 'MeetingsView',
            evidence: 'e4',
            extractionState: 'extracted',
          },
        ],
        fullSuiteFallbackRequired: false,
        fallbackReasons: [],
        unmappedFiles: [],
        recommendedCommandLabel: 'vitest run src/__tests__/meetingsView.test.tsx',
      },
      latestRun: passingFullRun,
      graphIsStale: false,
      unmappedFiles: [],
    });
    expect(lowRisk.level).toBe('LOW');
  });

  it('builds grounded NodeExplanation separating Verified vs Inferred vs Unknown and formats Markdown developer handoff', () => {
    const graph = makeSyntheticGraph();
    const node = graph.nodes.find((n) => n.id === 'file:src/context/ProjectContext.tsx')!;
    const explanation = buildNodeExplanation({ graph, node, history: null });

    expect(explanation.verifiedFacts.length).toBeGreaterThan(0);
    expect(explanation.unknownGaps.length).toBeGreaterThan(0);
    expect(explanation.directDependants.some((d) => d.id === 'sym:src/context/ProjectContext.tsx#useProject')).toBe(true);

    const handoff = formatCompleteDeveloperHandoff({ explanation, history: null });
    expect(handoff).toContain('Developer Engineering Handoff');
    expect(handoff).toContain('src/context/ProjectContext.tsx');
    expect(handoff).toContain('Verified Facts');
  });
});
