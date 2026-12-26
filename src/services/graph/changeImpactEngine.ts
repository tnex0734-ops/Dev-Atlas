// Change Impact Intelligence & Node Explanation Engine.
// Implements 5 documented deterministic engineering algorithms:
//   1. Reverse-dependency BFS impact traversal (cycle-safe, shortest cause path)
//   2. Threshold-based deterministic change risk classification (no fake probabilities)
//   3. Dependency-based test impact selection with mandatory full-suite fallback triggers
//   4. Architecture decision guard delegation (base vs proposed edge comparison)
//   5. Grounded Node Intelligence & Markdown developer handoff synthesis

import {
  BugItem,
  ContextBlock,
  DevTask,
  IncidentItem,
  ProductFeature,
  ProductRequirement,
  ProjectDecision,
  ProjectMeeting,
  SecurityFinding,
  SprintFeature,
} from '../../types';
import {
  ArchitectureRule,
  ChangedFileSpec,
  ChangeImpactAnalysisResult,
  ChangeRiskClassification,
  ChangeTargetSpec,
  CodeGraph,
  CodeGraphEdge,
  CodeGraphNode,
  GraphEdgeType,
  GraphProviderStatus,
  ImpactAffectedNode,
  ImpactCauseHop,
  ImpactedProjectEntity,
  MergeReadinessAssessment,
  NodeExplanation,
  NodeHistory,
  RiskFactor,
  SelectedTestPlanItem,
  TestSelectionPlan,
  VerificationExecutionRun,
} from '../../types/graphTypes';
import { evaluateArchitectureGuard } from './architectureRuleEngine';

export const RISK_THRESHOLDS = {
  criticalModuleNames: new Set([
    'Context & State',
    'Security Module',
    'Domain Services',
    'Graphify Engine',
    'App Entry & Core',
    'Local Dev Bridge',
  ]),
  highDirectDependantThreshold: 5,
  highTotalImpactThreshold: 12,
  mediumTotalImpactThreshold: 4,
  mediumModuleSpreadThreshold: 2,
  configAndBoundaryFileRegex:
    /^(index\.html|package\.json|vite\.config\.ts|tsconfig.*\.json|firestore\.rules|storage\.rules)$/i,
} as const;

const DEPENDENCY_REVERSE_EDGE_TYPES = new Set<GraphEdgeType>([
  'imports',
  'imports_from',
  'calls',
  'references',
  'extends',
  'implements',
  'uses',
  'tests',
]);

function normalizePath(p?: string): string {
  return (p || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
}

function isNonCodeDocPath(filePath: string): boolean {
  return /\.(md|txt|png|jpg|jpeg|svg|css|json)$/i.test(filePath) &&
    !/^(package\.json|tsconfig.*\.json)$/i.test(filePath);
}

/**
 * Resolves a ChangeTargetSpec into concrete seed nodes in the active CodeGraph plus
 * an explicit list of files that could not be resolved (e.g. deleted, new untracked, docs).
 */
export function resolveTargetSeeds(
  graph: CodeGraph,
  target: ChangeTargetSpec
): { seedNodes: CodeGraphNode[]; unmappedFiles: ChangedFileSpec[] } {
  const seedMap = new Map<string, CodeGraphNode>();
  const unmappedFiles: ChangedFileSpec[] = [];

  if (target.nodeId) {
    const exact = graph.nodes.find((n) => n.id === target.nodeId);
    if (exact) {
      seedMap.set(exact.id, exact);
    }
  }

  for (const file of target.files) {
    const cleanPath = normalizePath(file.path);
    const cleanOld = normalizePath(file.oldPath);
    const matchingNodes = graph.nodes.filter((n) => {
      const nodePath = normalizePath(n.sourcePath);
      if (!nodePath) return false;
      if (nodePath === cleanPath || (cleanOld && nodePath === cleanOld)) {
        // When hunk ranges are supplied, narrow symbol nodes to changed lines if possible
        if (
          file.changedLineRanges &&
          file.changedLineRanges.length > 0 &&
          n.type !== 'file' &&
          n.type !== 'test' &&
          n.lineStart !== undefined &&
          n.lineEnd !== undefined
        ) {
          return file.changedLineRanges.some(
            (r) => r.end >= n.lineStart! && r.start <= n.lineEnd!
          );
        }
        return true;
      }
      return false;
    });

    if (matchingNodes.length === 0) {
      unmappedFiles.push(file);
    } else {
      for (const n of matchingNodes) {
        seedMap.set(n.id, n);
      }
      // Always include the owning file node if any hunk matched symbols
      const fileNode = graph.nodes.find(
        (n) => (n.type === 'file' || n.type === 'test') && normalizePath(n.sourcePath) === cleanPath
      );
      if (fileNode) seedMap.set(fileNode.id, fileNode);
    }
  }

  return {
    seedNodes: Array.from(seedMap.values()),
    unmappedFiles,
  };
}

/**
 * Algorithm 1 — Normalized Reverse-Dependency BFS Impact Traversal.
 * Traverses every edge whose semantics mean "A depends on B", plus file<->symbol
 * containment propagation so editing either a symbol or its file reaches all callers & importers.
 */
export function traverseReverseDependencyImpact(
  graph: CodeGraph,
  seedNodes: CodeGraphNode[]
): {
  affected: ImpactAffectedNode[];
  upstreamDependencies: CodeGraphNode[];
} {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const reverseAdj = new Map<string, Array<{ dependantId: string; edge: CodeGraphEdge }>>();
  const forwardAdj = new Map<string, Array<{ targetId: string; edge: CodeGraphEdge }>>();

  const pushReverse = (targetId: string, dependantId: string, edge: CodeGraphEdge) => {
    const list = reverseAdj.get(targetId) || [];
    list.push({ dependantId, edge });
    reverseAdj.set(targetId, list);
  };

  for (const edge of graph.edges) {
    const fwd = forwardAdj.get(edge.sourceNodeId) || [];
    fwd.push({ targetId: edge.targetNodeId, edge });
    forwardAdj.set(edge.sourceNodeId, fwd);

    if (DEPENDENCY_REVERSE_EDGE_TYPES.has(edge.type)) {
      // sourceNodeId depends on targetNodeId => changing target impacts source
      pushReverse(edge.targetNodeId, edge.sourceNodeId, edge);
    } else if (edge.type === 'defines') {
      // Changing a symbol affects its owning file, AND changing a file touches its symbols
      pushReverse(edge.targetNodeId, edge.sourceNodeId, edge);
      pushReverse(edge.sourceNodeId, edge.targetNodeId, edge);
    }
  }

  const seedIds = new Set(seedNodes.map((s) => s.id));
  const visited = new Set<string>(seedIds);
  const queue: Array<{ nodeId: string; distance: number; chain: ImpactCauseHop[] }> = [];

  for (const seed of seedNodes) {
    queue.push({ nodeId: seed.id, distance: 0, chain: [] });
  }

  const affected: ImpactAffectedNode[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentNode = nodeMap.get(current.nodeId);
    if (!currentNode) continue;

    const incoming = reverseAdj.get(current.nodeId) || [];
    for (const { dependantId, edge } of incoming) {
      if (visited.has(dependantId)) continue;
      const depNode = nodeMap.get(dependantId);
      if (!depNode) continue;

      visited.add(dependantId);
      const nextDist = current.distance + 1;
      const hop: ImpactCauseHop = {
        fromId: currentNode.id,
        fromLabel: currentNode.label,
        edgeType: edge.type,
        targetId: depNode.id,
        targetLabel: depNode.label,
        extractionState: edge.extractionState,
        evidence: edge.evidence,
      };
      const nextChain = [...current.chain, hop];

      const isEntryPoint =
        depNode.sourcePath === 'src/App.tsx' ||
        depNode.sourcePath === 'src/main.tsx' ||
        depNode.sourcePath === 'server/localDevApiPlugin.ts' ||
        Boolean(depNode.sourcePath?.startsWith('src/components/views/'));

      const impactKind: ImpactAffectedNode['impactKind'] =
        depNode.type === 'test'
          ? 'test'
          : isEntryPoint
            ? 'entry-point'
            : nextDist === 1
              ? 'direct'
              : 'transitive';

      affected.push({
        node: depNode,
        distance: nextDist,
        causeChain: nextChain,
        impactKind,
        moduleName: depNode.communityName || 'General',
      });

      queue.push({
        nodeId: depNode.id,
        distance: nextDist,
        chain: nextChain,
      });
    }
  }

  // Upstream dependencies: nodes imported/called BY the seeds directly
  const upstreamMap = new Map<string, CodeGraphNode>();
  for (const seed of seedNodes) {
    for (const { targetId } of forwardAdj.get(seed.id) || []) {
      if (seedIds.has(targetId)) continue;
      const tgt = nodeMap.get(targetId);
      if (tgt) upstreamMap.set(tgt.id, tgt);
    }
  }

  affected.sort((a, b) => a.distance - b.distance || a.node.label.localeCompare(b.node.label));

  return {
    affected,
    upstreamDependencies: Array.from(upstreamMap.values()),
  };
}

/**
 * Connects changed files, symbols, branches, and PR numbers to existing DevAtlas entities
 * ONLY when verified paths/codes/identifiers match (never guesses via AI similarity).
 */
export function mapChangesToProjectEntities(params: {
  target: ChangeTargetSpec;
  seedNodes: CodeGraphNode[];
  affectedNodes: ImpactAffectedNode[];
  decisions: ProjectDecision[];
  features: ProductFeature[];
  sprintFeatures: SprintFeature[];
  prds: ProductRequirement[];
  devTasks: DevTask[];
  bugs: BugItem[];
  incidents: IncidentItem[];
  securityFindings: SecurityFinding[];
  meetings: ProjectMeeting[];
  contextBlocks: ContextBlock[];
}): ImpactedProjectEntity[] {
  const {
    target,
    seedNodes,
    affectedNodes,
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
  } = params;

  const entities: ImpactedProjectEntity[] = [];
  const seen = new Set<string>();

  const changedPaths = new Set<string>([
    ...target.files.map((f) => normalizePath(f.path)).filter(Boolean),
    ...seedNodes.map((n) => normalizePath(n.sourcePath)).filter(Boolean),
  ]);
  const allTouchedPaths = new Set<string>([
    ...changedPaths,
    ...affectedNodes.map((a) => normalizePath(a.node.sourcePath)).filter(Boolean),
  ]);
  const seedSymbols = new Set<string>(
    seedNodes
      .flatMap((n) => [n.symbol || '', n.label.replace(/\.(ts|tsx|js|jsx)$/i, '')])
      .filter((s) => s.length >= 4)
  );

  const pushEntity = (item: ImpactedProjectEntity) => {
    const key = `${item.entityType}:${item.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    entities.push(item);
  };

  // Match Security Findings via exact affectedFile
  for (const sf of securityFindings) {
    const sfFile = normalizePath(sf.affectedFile);
    if (!sfFile) continue;
    if (changedPaths.has(sfFile) || Array.from(allTouchedPaths).some((p) => p.endsWith(sfFile))) {
      pushEntity({
        entityType: 'security',
        id: sf.id,
        code: sf.findingCode,
        title: sf.title,
        classification: changedPaths.has(sfFile) ? 'directly_affected' : 'potentially_affected',
        evidence: `Explicit affectedFile "${sf.affectedFile}" in ${sf.findingCode} (${sf.severity}, ${sf.status})`,
        routeSection: 'security-hub',
      });
    }
  }

  // Match Sprint Features via branchName, prNumber, or exact module title references
  for (const sp of sprintFeatures) {
    if (
      (target.prNumber && sp.prNumber === target.prNumber) ||
      (target.headRef && sp.branchName === target.headRef)
    ) {
      pushEntity({
        entityType: 'feature',
        id: sp.id,
        code: sp.prNumber ? `PR #${sp.prNumber}` : sp.branchName || 'BRANCH',
        title: sp.title,
        classification: 'directly_affected',
        evidence: `Matched branch "${sp.branchName || '-'}"${sp.prNumber ? ` / PR #${sp.prNumber}` : ''}`,
        routeSection: 'board',
      });
    }
  }

  const containsExplicitRef = (text: string): { pathHit?: string; symbolHit?: string } => {
    for (const p of allTouchedPaths) {
      const base = p.split('/').pop() || p;
      if (text.includes(p) || (base.length >= 6 && text.includes(base))) {
        return { pathHit: p };
      }
    }
    for (const sym of seedSymbols) {
      if (text.includes(sym)) {
        return { symbolHit: sym };
      }
    }
    return {};
  };

  for (const dec of decisions) {
    const hit = containsExplicitRef(
      `${dec.title} ${dec.context || ''} ${dec.decisionMade || ''} ${dec.consequences || ''}`
    );
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'decision',
        id: dec.id,
        code: dec.decisionCode,
        title: dec.title,
        classification:
          hit.pathHit && changedPaths.has(hit.pathHit)
            ? 'directly_affected'
            : 'potentially_affected',
        evidence: hit.pathHit
          ? `Decision references path/file "${hit.pathHit}"`
          : `Decision references symbol "${hit.symbolHit}"`,
        routeSection: 'decisions',
      });
    }
  }

  for (const feat of features) {
    const hit = containsExplicitRef(`${feat.name} ${feat.description}`);
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'feature',
        id: feat.id,
        code: feat.featureCode,
        title: feat.name,
        classification: 'potentially_affected',
        evidence: hit.pathHit
          ? `Feature specification references "${hit.pathHit}"`
          : `Feature specification mentions "${hit.symbolHit}"`,
        routeSection: 'features',
      });
    }
  }

  for (const prd of prds) {
    const hit = containsExplicitRef(`${prd.title} ${prd.problemStatement || ''} ${prd.businessImpact || ''}`);
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'prd',
        id: prd.id,
        code: prd.reqCode,
        title: prd.title,
        classification: 'indirectly_related',
        evidence: hit.pathHit
          ? `PRD references "${hit.pathHit}"`
          : `PRD mentions "${hit.symbolHit}"`,
        routeSection: 'prds',
      });
    }
  }

  for (const task of devTasks) {
    const hit = containsExplicitRef(
      `${task.title} ${task.contextSummary || ''} ${task.requirementTitle || ''} ${task.branch || ''}`
    );
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'task',
        id: task.id,
        code: task.taskCode,
        title: task.title,
        classification: 'potentially_affected',
        evidence: hit.pathHit
          ? `Task matches file "${hit.pathHit}"`
          : `Task references "${hit.symbolHit}"`,
        routeSection: 'board',
      });
    }
  }

  for (const bug of bugs) {
    const hit = containsExplicitRef(`${bug.title} ${bug.relatedFeature || ''}`);
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'bug',
        id: bug.id,
        code: bug.bugCode,
        title: bug.title,
        classification: 'directly_affected',
        evidence: hit.pathHit
          ? `Bug record references "${hit.pathHit}"`
          : `Bug record references "${hit.symbolHit}"`,
        routeSection: 'bugs',
      });
    }
  }

  for (const inc of incidents) {
    const hit = containsExplicitRef(`${inc.title} ${inc.rootCause || ''}`);
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'incident',
        id: inc.id,
        code: inc.incidentCode,
        title: inc.title,
        classification: 'potentially_affected',
        evidence: hit.pathHit
          ? `Incident record mentions "${hit.pathHit}"`
          : `Incident record mentions "${hit.symbolHit}"`,
        routeSection: 'incidents',
      });
    }
  }

  for (const mtg of meetings) {
    const mtgText = `${mtg.title} ${mtg.summary || ''} ${mtg.decisions?.join(' ') || ''}`;
    const hit = containsExplicitRef(mtgText);
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'meeting',
        id: mtg.id,
        code: mtg.meetingCode,
        title: mtg.title,
        classification: 'indirectly_related',
        evidence: hit.pathHit
          ? `Meeting record mentions "${hit.pathHit}"`
          : `Meeting record references "${hit.symbolHit}"`,
        routeSection: 'meetings',
      });
    }
  }

  for (const blk of contextBlocks) {
    const hit = containsExplicitRef(`${blk.title} ${blk.content}`);
    if (hit.pathHit || hit.symbolHit) {
      pushEntity({
        entityType: 'context',
        id: blk.id,
        code: blk.category,
        title: blk.title,
        classification: 'indirectly_related',
        evidence: hit.pathHit
          ? `Context block references "${hit.pathHit}"`
          : `Context block mentions "${hit.symbolHit}"`,
        routeSection: 'memory',
      });
    }
  }

  return entities;
}

/**
 * Algorithm 3 — Dependency-Based Test Impact Selection with Mandatory Safety Fallback.
 */
export function selectImpactedTests(params: {
  graph: CodeGraph;
  seedNodes: CodeGraphNode[];
  affectedNodes: ImpactAffectedNode[];
  unmappedFiles: ChangedFileSpec[];
  target: ChangeTargetSpec;
  providerStatus?: GraphProviderStatus;
}): TestSelectionPlan {
  const { graph, seedNodes, affectedNodes, unmappedFiles, target, providerStatus } = params;

  const candidateProdNodes = new Map<string, CodeGraphNode>();
  for (const s of seedNodes) candidateProdNodes.set(s.id, s);
  for (const a of affectedNodes) {
    if (a.node.type !== 'test') candidateProdNodes.set(a.node.id, a.node);
  }

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const testMap = new Map<string, SelectedTestPlanItem>();

  // Direct changed test files always included
  for (const s of seedNodes) {
    if (s.type === 'test' && s.sourcePath) {
      testMap.set(s.sourcePath, {
        testFilePath: s.sourcePath,
        testNodeId: s.id,
        selectionReason: 'Test file directly selected or modified in target changeset.',
        relatedProductionNodeId: s.id,
        relatedProductionLabel: s.label,
        evidence: `${s.sourcePath} is part of target change`,
        extractionState: s.extractionState,
      });
    }
  }

  // Test nodes linked via `tests` or `imports` to any candidate production node
  for (const edge of graph.edges) {
    if (edge.type !== 'tests' && edge.type !== 'imports' && edge.type !== 'references') continue;
    const srcNode = nodeMap.get(edge.sourceNodeId);
    if (!srcNode || srcNode.type !== 'test' || !srcNode.sourcePath) continue;
    if (testMap.has(srcNode.sourcePath)) continue;

    const prodNode = candidateProdNodes.get(edge.targetNodeId);
    if (!prodNode) continue;

    const isSeed = seedNodes.some((s) => s.id === prodNode.id);
    testMap.set(srcNode.sourcePath, {
      testFilePath: srcNode.sourcePath,
      testNodeId: srcNode.id,
      selectionReason: isSeed
        ? `Directly tests changed target "${prodNode.label}".`
        : `Tests impacted downstream module "${prodNode.label}".`,
      relatedProductionNodeId: prodNode.id,
      relatedProductionLabel: prodNode.label,
      evidence: edge.evidence || `${srcNode.sourcePath} --${edge.type}--> ${prodNode.label}`,
      extractionState: edge.extractionState,
    });
  }

  const selectedTests = Array.from(testMap.values()).sort((a, b) =>
    a.testFilePath.localeCompare(b.testFilePath)
  );

  // Critical Safety Fallback checks (never silently skip full suite on uncertainty!)
  const fallbackReasons: string[] = [];

  if (graph.metadata.isStale || providerStatus?.isStale) {
    fallbackReasons.push(
      'Code graph is stale relative to current commit or dirty working tree; selected subset may miss new edges.'
    );
  }
  if (providerStatus?.truthStatus === 'demo' || providerStatus?.truthStatus === 'unavailable') {
    fallbackReasons.push(
      `Provider is in ${providerStatus.truthStatus.toUpperCase()} mode; test impact mapping cannot be verified without live repository AST.`
    );
  }

  const unmappedSourceFiles = unmappedFiles.filter((f) => !isNonCodeDocPath(f.path));
  if (unmappedSourceFiles.length > 0) {
    fallbackReasons.push(
      `${unmappedSourceFiles.length} non-documentation file(s) could not be resolved to AST nodes (${unmappedSourceFiles.map((f) => f.path).slice(0, 3).join(', ')}).`
    );
  }

  const unresolvedDeleteOrRename = target.files.filter(
    (f) =>
      (f.status === 'deleted' || f.status === 'renamed') &&
      unmappedFiles.some((u) => u.path === f.path)
  );
  if (unresolvedDeleteOrRename.length > 0) {
    fallbackReasons.push('Deleted or renamed file impact cannot be safely bounded without full suite verification.');
  }

  const configOrBoundaryTouched = target.files.some((f) =>
    RISK_THRESHOLDS.configAndBoundaryFileRegex.test(normalizePath(f.path))
  );
  if (configOrBoundaryTouched) {
    fallbackReasons.push(
      'Root configuration, TypeScript config, index.html, or security rules changed; full regression suite required.'
    );
  }

  const hasCodeTarget =
    seedNodes.length > 0 || target.files.some((f) => !isNonCodeDocPath(f.path));
  if (hasCodeTarget && selectedTests.length === 0) {
    fallbackReasons.push(
      'No mapped tests reference the target or impacted production symbols; full suite fallback triggered.'
    );
  }

  const fullSuiteFallbackRequired = fallbackReasons.length > 0;
  const recommendedCommandLabel =
    selectedTests.length > 0 && !fullSuiteFallbackRequired
      ? `vitest run --maxWorkers=2 ${selectedTests.map((t) => t.testFilePath).join(' ')}`
      : 'vitest run --maxWorkers=2 (Full Suite Fallback)';

  return {
    selectedTests,
    fullSuiteFallbackRequired,
    fallbackReasons,
    unmappedFiles: unmappedFiles.map((f) => f.path),
    recommendedCommandLabel,
  };
}

/**
 * Algorithm 2 — Transparent Threshold-Based Engineering Risk Classification.
 */
export function classifyChangeRisk(params: {
  seedNodes: CodeGraphNode[];
  directImpacts: ImpactAffectedNode[];
  allAffected: ImpactAffectedNode[];
  impactedModules: string[];
  architectureFindings: ReturnType<typeof evaluateArchitectureGuard>;
  testPlan: TestSelectionPlan;
  latestRun?: VerificationExecutionRun | null;
  graphIsStale: boolean;
  unmappedFiles: ChangedFileSpec[];
}): ChangeRiskClassification {
  const {
    seedNodes,
    directImpacts,
    allAffected,
    impactedModules,
    architectureFindings,
    testPlan,
    latestRun,
    graphIsStale,
    unmappedFiles,
  } = params;

  const factors: RiskFactor[] = [];
  const confirmedBlockers = architectureFindings.filter(
    (f) => f.status === 'confirmed_violation' && f.rule.severity === 'blocker'
  );
  const potentialViolations = architectureFindings.filter(
    (f) => f.status === 'potential_violation'
  );

  const criticalHits = [
    ...seedNodes.filter((n) => RISK_THRESHOLDS.criticalModuleNames.has(n.communityName || '')),
    ...allAffected
      .map((a) => a.node)
      .filter((n) => RISK_THRESHOLDS.criticalModuleNames.has(n.communityName || '')),
  ];
  const uniqueCriticalModules = Array.from(
    new Set(criticalHits.map((n) => n.communityName).filter(Boolean))
  );

  if (confirmedBlockers.length > 0) {
    factors.push({
      id: 'arch-blocker',
      label: 'Confirmed blocking architecture violation',
      severity: 'high',
      metric: `${confirmedBlockers.length}`,
      detail: `${confirmedBlockers.length} dependency edge(s) violate accepted human-approved architecture rules.`,
    });
  }

  if (latestRun && !latestRun.passed) {
    factors.push({
      id: 'failing-tests',
      label: 'Latest verification run failed',
      severity: 'high',
      metric: `exit ${latestRun.exitCode}`,
      detail: `${latestRun.failedTests || 'Checks'} test failure(s) recorded at commit ${latestRun.commitSha.slice(0, 7)}.`,
    });
  }

  const productionAffectedCount = allAffected.filter((a) => a.node.type !== 'test').length;
  if (
    directImpacts.length >= RISK_THRESHOLDS.highDirectDependantThreshold ||
    productionAffectedCount >= RISK_THRESHOLDS.highTotalImpactThreshold
  ) {
    factors.push({
      id: 'high-blast-radius',
      label: 'High dependency fan-in / blast radius',
      severity: 'high',
      metric: `${directImpacts.length} direct / ${productionAffectedCount} total`,
      detail: `Reaches >= ${RISK_THRESHOLDS.highDirectDependantThreshold} direct dependants or >= ${RISK_THRESHOLDS.highTotalImpactThreshold} total production nodes.`,
    });
  } else if (
    productionAffectedCount >= RISK_THRESHOLDS.mediumTotalImpactThreshold ||
    impactedModules.length >= RISK_THRESHOLDS.mediumModuleSpreadThreshold
  ) {
    factors.push({
      id: 'cross-module-impact',
      label: 'Cross-module dependency reach',
      severity: 'medium',
      metric: `${impactedModules.length} module(s)`,
      detail: `Touches ${productionAffectedCount} production node(s) across ${impactedModules.length} architectural modules.`,
    });
  }

  if (uniqueCriticalModules.length > 0 && productionAffectedCount > 0) {
    factors.push({
      id: 'critical-modules',
      label: 'Reaches core runtime or security layers',
      severity: uniqueCriticalModules.length >= 2 || productionAffectedCount >= 6 ? 'high' : 'medium',
      metric: uniqueCriticalModules.join(', '),
      detail: `Change or dependants touch critical modules (${uniqueCriticalModules.join(', ')}).`,
    });
  }

  if (testPlan.selectedTests.length === 0 || testPlan.fullSuiteFallbackRequired) {
    factors.push({
      id: 'test-uncertainty',
      label: 'Test selection uncertainty / full suite fallback flagged',
      severity: testPlan.selectedTests.length === 0 ? 'high' : 'medium',
      metric: `${testPlan.selectedTests.length} mapped`,
      detail:
        testPlan.fallbackReasons[0] ||
        'Direct dependency-test mapping is incomplete; full regression run required.',
    });
  }

  if (graphIsStale) {
    factors.push({
      id: 'stale-graph',
      label: 'Graph freshness warning',
      severity: 'medium',
      detail: 'Graph index predates current commit or uncommitted working-tree edits.',
    });
  }

  if (unmappedFiles.some((f) => !isNonCodeDocPath(f.path))) {
    factors.push({
      id: 'unmapped-files',
      label: 'Unmapped code files in changeset',
      severity: 'medium',
      metric: `${unmappedFiles.length}`,
      detail: 'One or more changed source files are absent from the indexed AST graph.',
    });
  }

  if (potentialViolations.length > 0) {
    factors.push({
      id: 'potential-arch',
      label: 'Unapproved candidate architecture findings',
      severity: 'low',
      metric: `${potentialViolations.length}`,
      detail: 'Potential rule matches require human rule approval before gating merges.',
    });
  }

  if (factors.length === 0) {
    factors.push({
      id: 'bounded-scope',
      label: 'Bounded local impact scope',
      severity: 'low',
      metric: `${productionAffectedCount} prod nodes`,
      detail: 'Few affected modules, no rule violations detected, and deterministic dependency edges.',
    });
  }

  const highCount = factors.filter((f) => f.severity === 'high').length;
  const mediumCount = factors.filter((f) => f.severity === 'medium').length;
  const level: ChangeRiskClassification['level'] =
    highCount > 0 ? 'HIGH' : mediumCount >= 2 ? 'MEDIUM' : mediumCount === 1 && productionAffectedCount >= 3 ? 'MEDIUM' : 'LOW';

  return {
    level,
    factors,
    thresholdsSummary: `HIGH if blocking ADR violation, test failure, >=${RISK_THRESHOLDS.highDirectDependantThreshold} direct dependants, >=${RISK_THRESHOLDS.highTotalImpactThreshold} impacted prod nodes, or zero mapped tests; MEDIUM if >=${RISK_THRESHOLDS.mediumTotalImpactThreshold} prod nodes or >=${RISK_THRESHOLDS.mediumModuleSpreadThreshold} modules.`,
  };
}

/**
 * Deterministic Merge Readiness Decision Engine (Algorithm 4/Verdict).
 * AI cannot override this decision order.
 */
export function evaluateMergeReadiness(params: {
  architectureFindings: ReturnType<typeof evaluateArchitectureGuard>;
  testPlan: TestSelectionPlan;
  latestRun?: VerificationExecutionRun | null;
  providerStatus?: GraphProviderStatus;
  graph: CodeGraph;
  unmappedFiles: ChangedFileSpec[];
}): MergeReadinessAssessment {
  const { architectureFindings, testPlan, latestRun, providerStatus, graph, unmappedFiles } = params;
  const evaluatedAt = new Date().toISOString();

  const blockingConditions: string[] = [];
  const reasons: string[] = [];
  const documentedLimitations: string[] = [
    'Repository merge requirements (GitHub branch protection rules, required status checks, merge conflicts, and human PR approvals) were not queried remotely.',
  ];

  const confirmedBlockers = architectureFindings.filter(
    (f) => f.status === 'confirmed_violation' && f.rule.severity === 'blocker'
  );
  if (confirmedBlockers.length > 0) {
    for (const b of confirmedBlockers) {
      blockingConditions.push(
        `Blocking rule "${b.rule.title}" triggered by ${b.evidencePath}`
      );
    }
  }

  if (latestRun && !latestRun.passed) {
    blockingConditions.push(
      `Verification run ${latestRun.commandLabel} failed (exit code ${latestRun.exitCode}).`
    );
  }

  if (blockingConditions.length > 0) {
    return {
      verdict: 'BLOCKED',
      headline: 'Blocked by verified architecture violation or failing test verification.',
      reasons: blockingConditions,
      documentedLimitations,
      blockingConditions,
      repositoryMergeMetadataChecked: false,
      evaluatedAt,
    };
  }

  // REVIEW REQUIRED checks
  if (providerStatus?.truthStatus === 'demo' || providerStatus?.truthStatus === 'unavailable') {
    reasons.push(
      `Active provider is "${providerStatus.name}" (${providerStatus.truthStatus.toUpperCase()}). Real workspace indexing and Vitest execution are required before engineering sign-off.`
    );
  }

  if (graph.metadata.isStale || providerStatus?.isStale) {
    reasons.push(
      'Code graph is stale relative to current HEAD or working-tree modifications; re-index the repository first.'
    );
  }

  const unmappedCode = unmappedFiles.filter((f) => !isNonCodeDocPath(f.path));
  if (unmappedCode.length > 0) {
    reasons.push(
      `Unmapped code change(s) (${unmappedCode.map((u) => u.path).join(', ')}) prevent complete dependency impact resolution.`
    );
  }

  const currentCommit = providerStatus?.commitSha;
  const runMatchesCommit =
    latestRun &&
    latestRun.passed &&
    (!currentCommit || currentCommit === 'unavailable' || latestRun.commitSha === currentCommit);

  const runSatisfiesPlan = Boolean(
    runMatchesCommit &&
      (!testPlan.fullSuiteFallbackRequired || latestRun?.scope === 'full')
  );

  if (!latestRun) {
    reasons.push(
      testPlan.fullSuiteFallbackRequired
        ? 'Full regression suite fallback is required and has not been executed yet.'
        : `${testPlan.selectedTests.length} affected test suite(s) selected; not executed yet.`
    );
  } else if (!runMatchesCommit) {
    reasons.push(
      `Last passing test run (${latestRun.commitSha.slice(0, 7)}) does not match current commit (${currentCommit?.slice(0, 7) || 'unknown'}).`
    );
  } else if (testPlan.fullSuiteFallbackRequired && latestRun.scope !== 'full') {
    reasons.push(
      `Targeted tests ran (${latestRun.scope}), but full-suite fallback is required due to: ${testPlan.fallbackReasons[0]}`
    );
  }

  if (reasons.length > 0) {
    return {
      verdict: 'REVIEW REQUIRED',
      headline: 'Important verification evidence is missing, stale, or incomplete.',
      reasons,
      documentedLimitations,
      blockingConditions: [],
      repositoryMergeMetadataChecked: false,
      evaluatedAt,
    };
  }

  // Passing state: distinguish CONDITIONAL PASS vs ENGINEERING CHECKS PASSED
  const potentialCount = architectureFindings.filter(
    (f) => f.status === 'potential_violation'
  ).length;
  if (potentialCount > 0 || testPlan.selectedTests.length === 0) {
    documentedLimitations.push(
      `${potentialCount} unapproved candidate architecture finding(s) remain under advisory review.`
    );
  }
  if (providerStatus?.truthStatus === 'partial') {
    documentedLimitations.push('Loaded from static JSON artifact without live Git ref comparison.');
  }

  const isConditional = potentialCount > 0 || providerStatus?.truthStatus === 'partial' || latestRun?.scope === 'affected';

  return {
    verdict: isConditional ? 'CONDITIONAL PASS' : 'ENGINEERING CHECKS PASSED',
    headline: isConditional
      ? 'Affected engineering checks passed with documented scope boundaries.'
      : 'Full configured local verification checks passed against current repository AST.',
    reasons: [
      `Executed "${latestRun!.commandLabel}" -> ${latestRun!.passedFiles} file(s) & ${latestRun!.passedTests} test(s) passed in ${Math.round(latestRun!.durationMs / 100) / 10}s.`,
      'Zero confirmed blocking architecture rule violations detected on the active graph.',
    ],
    documentedLimitations,
    blockingConditions: [],
    repositoryMergeMetadataChecked: false,
    evaluatedAt,
  };
}

/**
 * Orchestrates full Change Impact Analysis across Algorithms 1-4 + Merge Assessment.
 */
export function runChangeImpactAnalysis(params: {
  graph: CodeGraph;
  baseGraph?: CodeGraph | null;
  target: ChangeTargetSpec;
  rules: ArchitectureRule[];
  providerStatus?: GraphProviderStatus;
  latestRun?: VerificationExecutionRun | null;
  decisions: ProjectDecision[];
  features: ProductFeature[];
  sprintFeatures: SprintFeature[];
  prds: ProductRequirement[];
  devTasks: DevTask[];
  bugs: BugItem[];
  incidents: IncidentItem[];
  securityFindings: SecurityFinding[];
  meetings: ProjectMeeting[];
  contextBlocks: ContextBlock[];
}): ChangeImpactAnalysisResult {
  const { graph, baseGraph, target, rules, providerStatus, latestRun } = params;
  const { seedNodes, unmappedFiles } = resolveTargetSeeds(graph, target);
  const { affected, upstreamDependencies } = traverseReverseDependencyImpact(graph, seedNodes);

  const directImpacts = affected.filter((a) => a.distance === 1 && a.node.type !== 'test');
  const transitiveImpacts = affected.filter((a) => a.distance >= 2 && a.node.type !== 'test');
  const impactedEntryPoints = affected.filter((a) => a.impactKind === 'entry-point');
  const impactedModules = Array.from(
    new Set([
      ...seedNodes.map((s) => s.communityName || 'General'),
      ...affected.map((a) => a.moduleName),
    ])
  ).sort();

  const focusNodeIds = new Set<string>([
    ...seedNodes.map((n) => n.id),
    ...affected.map((a) => a.node.id),
  ]);
  const focusFilePaths = new Set<string>([
    ...target.files.map((f) => normalizePath(f.path)).filter(Boolean),
    ...seedNodes.map((n) => normalizePath(n.sourcePath)).filter(Boolean),
    ...affected.map((a) => normalizePath(a.node.sourcePath)).filter(Boolean),
  ]);

  const architectureFindings = evaluateArchitectureGuard({
    proposedGraph: graph,
    baseGraph,
    rules,
    focusNodeIds,
    focusFilePaths,
  });

  const testPlan = selectImpactedTests({
    graph,
    seedNodes,
    affectedNodes: affected,
    unmappedFiles,
    target,
    providerStatus,
  });

  const riskClassification = classifyChangeRisk({
    seedNodes,
    directImpacts,
    allAffected: affected,
    impactedModules,
    architectureFindings,
    testPlan,
    latestRun,
    graphIsStale: Boolean(graph.metadata.isStale || providerStatus?.isStale),
    unmappedFiles,
  });

  const mergeReadiness = evaluateMergeReadiness({
    architectureFindings,
    testPlan,
    latestRun,
    providerStatus,
    graph,
    unmappedFiles,
  });

  const impactedProjectEntities = mapChangesToProjectEntities({
    target,
    seedNodes,
    affectedNodes: affected,
    decisions: params.decisions,
    features: params.features,
    sprintFeatures: params.sprintFeatures,
    prds: params.prds,
    devTasks: params.devTasks,
    bugs: params.bugs,
    incidents: params.incidents,
    securityFindings: params.securityFindings,
    meetings: params.meetings,
    contextBlocks: params.contextBlocks,
  });

  const warnings = [...(graph.metadata.warnings || [])];
  if (!baseGraph && (target.mode === 'commit' || target.mode === 'branch-compare' || target.mode === 'pr')) {
    warnings.push(
      'Base-commit graph snapshot was not pre-loaded; Architecture Guard checks the current graph without isolating pre-existing vs PR-only edges.'
    );
  }

  return {
    target,
    seedNodes,
    unmappedFiles,
    directImpacts,
    transitiveImpacts,
    allAffectedNodes: affected,
    upstreamDependencies,
    impactedModules,
    impactedEntryPoints,
    impactedProjectEntities,
    architectureFindings,
    testPlan,
    riskClassification,
    mergeReadiness,
    analyzedAtCommit: providerStatus?.commitSha || graph.metadata.builtAtCommit,
    graphIsStale: Boolean(graph.metadata.isStale || providerStatus?.isStale),
    warnings,
  };
}

/**
 * Algorithm 5 — Grounded Node Intelligence Builder.
 * Strictly separates Verified AST/Git facts from Inferred architectural observations & Unknowns.
 */
export function buildNodeExplanation(params: {
  graph: CodeGraph;
  node: CodeGraphNode;
  history?: NodeHistory | null;
}): NodeExplanation {
  const { graph, node, history } = params;
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  const incomingEdges = graph.edges.filter((e) => e.targetNodeId === node.id);
  const outgoingEdges = graph.edges.filter((e) => e.sourceNodeId === node.id);

  const callers = Array.from(
    new Map(
      incomingEdges
        .filter((e) => e.type !== 'defines' && e.type !== 'tests')
        .map((e) => nodeMap.get(e.sourceNodeId))
        .filter((n): n is CodeGraphNode => Boolean(n))
        .map((n) => [n.id, n])
    ).values()
  );

  const callees = Array.from(
    new Map(
      outgoingEdges
        .filter((e) => e.type !== 'defines' && e.sourceNodeId === node.id)
        .map((e) => nodeMap.get(e.targetNodeId))
        .filter((n): n is CodeGraphNode => Boolean(n && n.type !== 'database' && n.type !== 'api'))
        .map((n) => [n.id, n])
    ).values()
  );

  const dataAndApiBoundaries = Array.from(
    new Map(
      outgoingEdges
        .map((e) => nodeMap.get(e.targetNodeId))
        .filter((n): n is CodeGraphNode => Boolean(n && (n.type === 'database' || n.type === 'api' || n.type === 'package')))
        .map((n) => [n.id, n])
    ).values()
  );

  const stateDependencies = callees.filter(
    (c) => c.communityName === 'Context & State' || /Context/i.test(c.label)
  );

  const { affected } = traverseReverseDependencyImpact(graph, [node]);
  const directDependants = affected.filter((a) => a.distance === 1 && a.node.type !== 'test').map((a) => a.node);
  const transitiveDependants = affected.filter((a) => a.distance >= 2 && a.node.type !== 'test').map((a) => a.node);
  const relatedTests = affected.filter((a) => a.node.type === 'test').map((a) => a.node);

  const layer = node.communityName || 'Workspace Module';
  const refLabel = `${node.sourcePath || node.id}${node.lineStart ? `:${node.lineStart}${node.lineEnd ? `-${node.lineEnd}` : ''}` : ''}`;

  const verifiedFacts: Array<{ claim: string; sourceRef: string }> = [
    {
      claim: `${node.type.toUpperCase()} "${node.label}" belongs to module "${layer}".`,
      sourceRef: refLabel,
    },
    {
      claim: `${callers.length} direct incoming reference(s)/caller(s) and ${callees.length} direct outgoing internal dependency link(s) extracted in the active graph.`,
      sourceRef: `${graph.metadata.sourceEngine} (${node.extractionState})`,
    },
    {
      claim: `${relatedTests.length} test suite node(s) reference this target directly or transitively.`,
      sourceRef: relatedTests.map((t) => t.sourcePath || t.label).slice(0, 3).join(', ') || 'No mapped test nodes',
    },
  ];

  if (history?.sourceSnippet && history.sourceSnippet.trim()) {
    const hasThrowOrTry = /\btry\s*\{|\bcatch\b|\bthrow\b/i.test(history.sourceSnippet);
    if (hasThrowOrTry) {
      verifiedFacts.push({
        claim: 'Visible source slice contains explicit try/catch or throw error-handling logic.',
        sourceRef: `${node.sourcePath}:${history.snippetLineStart}-${history.snippetLineEnd}`,
      });
    }
  }

  const inferredInsights: Array<{ claim: string; rationale: string }> = [];
  if (layer === 'Context & State') {
    inferredInsights.push({
      claim: 'Likely serves as a shared React state provider consumed across multiple UI views.',
      rationale: 'Inferred from module placement in src/context/ and incoming hook/component consumers.',
    });
  } else if (layer === 'Domain Services' || layer === 'Graphify Engine') {
    inferredInsights.push({
      claim: 'Acts as a reusable domain logic service decoupled from React rendering.',
      rationale: 'Inferred from directory layer (src/services/) and incoming view/service references.',
    });
  } else if (layer === 'Workspace Views' || layer === 'Graphify UI') {
    inferredInsights.push({
      claim: 'Presentation layer component responsible for rendering interactive workspace state.',
      rationale: 'Inferred from JSX/React view placement and context/service imports.',
    });
  }

  if (dataAndApiBoundaries.length > 0) {
    inferredInsights.push({
      claim: `Interacts with external SDK boundary: ${dataAndApiBoundaries.map((d) => d.label).join(', ')}.`,
      rationale: 'Detected directly from import specifiers in source file.',
    });
  }

  const unknownGaps: string[] = [];
  if (!history?.available) {
    unknownGaps.push('Live source snippet and Git commit history were not loaded from local disk.');
  }
  if (relatedTests.length === 0) {
    unknownGaps.push('No automated test file directly imports or exercises this node in the indexed AST.');
  }
  unknownGaps.push('Runtime production performance, network latency, and full dynamic runtime values are outside static AST inspection.');

  const patternsDetected: string[] = [];
  if (stateDependencies.length > 0) patternsDetected.push('React Context Consumer');
  if (node.sourcePath?.includes('repositories/')) patternsDetected.push('Repository Pattern Adapter');
  if (node.sourcePath?.includes('Provider')) patternsDetected.push('Provider Abstraction Interface');
  if (dataAndApiBoundaries.some((b) => b.id.includes('firebase'))) patternsDetected.push('Firebase SDK Boundary');
  if (patternsDetected.length === 0) patternsDetected.push(`Module-scoped ${node.type}`);

  return {
    node,
    architecturalLayer: layer,
    verifiedFacts,
    inferredInsights,
    unknownGaps,
    inputsSummary:
      callers.length > 0
        ? `Invoked or imported by ${callers.slice(0, 5).map((c) => c.label).join(', ')}${callers.length > 5 ? ` (+${callers.length - 5} more)` : ''}.`
        : 'Entry point, root provider, or unreferenced export within indexed scope.',
    outputsSummary:
      node.description ||
      `${node.type} exported at ${refLabel}.`,
    callers,
    callees,
    dataAndApiBoundaries,
    stateDependencies,
    directDependants,
    transitiveDependants,
    relatedTests,
    patternsDetected,
    failureBehaviorNote: history?.sourceSnippet
      ? /\btry\s*\{|\bcatch\b|\bthrow\b/i.test(history.sourceSnippet)
        ? 'Contains explicit try/catch or throw handling in inspected lines; verify caller fallback state when async operations fail.'
        : 'No try/catch block observed within inspected line slice; errors propagate to enclosing callers or React error boundaries.'
      : 'Source snippet not loaded yet; inspect local file lines to verify exception handling.',
  };
}

// ============================================================================
// Copyable Developer Context & Handoff Formatters (Node Inspector Section 6)
// ============================================================================

export function formatNodeSummaryCopy(explanation: NodeExplanation): string {
  const n = explanation.node;
  return [
    `## Node Summary: ${n.label} (${n.type})`,
    `- Path: \`${n.sourcePath || n.id}\`${n.lineStart ? ` (lines ${n.lineStart}-${n.lineEnd || n.lineStart})` : ''}`,
    `- Module Layer: ${explanation.architecturalLayer}`,
    `- Extraction State: ${n.extractionState} (commit \`${n.sourceRevision?.slice(0, 7) || 'unknown'}\`)`,
    `- Direct Dependants: ${explanation.directDependants.length} | Transitive: ${explanation.transitiveDependants.length}`,
    `- Verified Facts:`,
    ...explanation.verifiedFacts.map((f) => `  - ${f.claim} [${f.sourceRef}]`),
  ].join('\n');
}

export function formatNodeArchitectureCopy(explanation: NodeExplanation): string {
  const n = explanation.node;
  return [
    `## Architecture Context: ${n.label}`,
    `- Architectural Layer: ${explanation.architecturalLayer}`,
    `- Detected Patterns (Verified/Inferred): ${explanation.patternsDetected.join(', ')}`,
    `- External API / DB Boundaries: ${explanation.dataAndApiBoundaries.map((b) => b.label).join(', ') || 'None detected'}`,
    `- State Management Dependencies: ${explanation.stateDependencies.map((s) => s.label).join(', ') || 'None detected'}`,
    `- Callers (${explanation.callers.length}): ${explanation.callers.map((c) => `\`${c.sourcePath || c.label}\``).slice(0, 8).join(', ') || 'None'}`,
    `- Callees (${explanation.callees.length}): ${explanation.callees.map((c) => `\`${c.sourcePath || c.label}\``).slice(0, 8).join(', ') || 'None'}`,
  ].join('\n');
}

export function formatNodeImplementationCopy(
  explanation: NodeExplanation,
  history?: NodeHistory | null
): string {
  const n = explanation.node;
  const recentCommits = history?.available && history.commits.length > 0
    ? history.commits.slice(0, 5).map((c) => `- \`${c.shortSha}\` (${c.date.slice(0, 10)}, ${c.author}): ${c.subject}`).join('\n')
    : '- No verified Git history loaded.';

  return [
    `## Implementation Context: ${n.label}`,
    `Source: \`${n.sourcePath || n.id}\`${n.lineStart ? `:${n.lineStart}-${n.lineEnd}` : ''}`,
    `### Inputs & Callers\n${explanation.inputsSummary}`,
    `### Failure Behaviour\n${explanation.failureBehaviorNote}`,
    `### Mapped Tests (${explanation.relatedTests.length})\n${explanation.relatedTests.map((t) => `- \`${t.sourcePath || t.label}\``).join('\n') || '- None directly mapped'}`,
    `### Recent Git History\n${recentCommits}`,
  ].join('\n\n');
}

export function formatCompleteDeveloperHandoff(params: {
  explanation: NodeExplanation;
  history?: NodeHistory | null;
  impact?: ChangeImpactAnalysisResult | null;
  projectEntities?: ImpactedProjectEntity[];
}): string {
  const { explanation, history, impact, projectEntities } = params;
  const n = explanation.node;

  const historyLines =
    history?.available && history.commits.length > 0
      ? history.commits
          .slice(0, 5)
          .map((c) => `- \`${c.shortSha}\` | ${c.date.slice(0, 10)} | ${c.author}: ${c.subject}`)
      : ['- No verified Git history available in this session.'];

  const archLines = impact?.architectureFindings.length
    ? impact.architectureFindings.map(
        (f) => `- [${f.status}] **${f.rule.title}** — ${f.evidencePath}`
      )
    : ['- No triggered architecture findings detected in active rule set.'];

  const decisionLines = (projectEntities || []).length
    ? (projectEntities || []).map(
        (e) => `- [${e.code}] ${e.title} (${e.classification}): ${e.evidence}`
      )
    : ['- No verified project feature or decision mapping detected.'];

  return [
    `# Developer Engineering Handoff — ${n.label}`,
    ``,
    `## 1. Node Overview`,
    `- Node ID: \`${n.id}\``,
    `- Type: \`${n.type}\` | Layer: **${explanation.architecturalLayer}**`,
    `- File Path: \`${n.sourcePath || 'N/A'}\`${n.lineStart ? ` (lines ${n.lineStart}-${n.lineEnd})` : ''}`,
    `- Graph Source & Commit: \`${n.extractionState}\` @ \`${n.sourceRevision?.slice(0, 7) || 'unknown'}\``,
    ``,
    `## 2. Functionality (Verified vs Inferred)`,
    `### Verified Facts`,
    ...explanation.verifiedFacts.map((f) => `- ${f.claim} (\`${f.sourceRef}\`)`),
    `### Inferred Observations`,
    ...explanation.inferredInsights.map((i) => `- ${i.claim} — *${i.rationale}*`),
    ``,
    `## 3. Architecture & Boundaries`,
    `- External Boundaries: ${explanation.dataAndApiBoundaries.map((b) => b.label).join(', ') || 'None'}`,
    `- Direct Dependants (${explanation.directDependants.length}): ${explanation.directDependants.map((d) => `\`${d.sourcePath || d.label}\``).slice(0, 10).join(', ') || 'None'}`,
    `- Transitive Dependants (${explanation.transitiveDependants.length}): ${explanation.transitiveDependants.map((d) => `\`${d.label}\``).slice(0, 10).join(', ') || 'None'}`,
    ``,
    `## 4. Previous Git Changes`,
    ...historyLines,
    ``,
    `## 5. Related Architecture Rules & Project Entities`,
    ...archLines,
    ...decisionLines,
    ``,
    `## 6. Relevant Tests & Verification`,
    ...(explanation.relatedTests.length > 0
      ? explanation.relatedTests.map((t) => `- \`${t.sourcePath || t.label}\``)
      : ['- No direct tests mapped; run full Vitest regression suite if modifying this target.']),
    impact ? `- Current Merge Readiness Verdict: **${impact.mergeReadiness.verdict}** — ${impact.mergeReadiness.headline}` : '',
    ``,
    `## 7. Known Gaps & Suggested Next Steps`,
    ...explanation.unknownGaps.map((g) => `- ${g}`),
    `- Next Step: Inspect callers before altering public signatures and verify with \`npx vitest run\`.`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}
