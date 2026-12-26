// Typed internal graph contract for DevAtlas Knowledge Graph.
// Decouples DevAtlas UI and query services from upstream Graphify output formats.

export type GraphNodeType =
  | 'repository'
  | 'package'
  | 'module'
  | 'file'
  | 'class'
  | 'function'
  | 'method'
  | 'api'
  | 'database'
  | 'test'
  | 'document'
  | 'decision'
  | 'meeting'
  | 'task'
  | 'incident'
  | 'release';

export type GraphEdgeType =
  | 'imports'
  | 'imports_from'
  | 'calls'
  | 'contains'
  | 'defines'
  | 'references'
  | 'extends'
  | 'implements'
  | 'uses'
  | 'tests'
  | 'documents'
  | 'decided-in'
  | 'mitigated-by'
  | 'related-to';

export type GraphExtractionState = 'extracted' | 'inferred' | 'user-linked';

export interface CodeGraphNode {
  id: string;
  projectId: string;
  type: GraphNodeType;
  label: string;
  description?: string;
  sourcePath?: string;
  symbol?: string;
  lineStart?: number;
  lineEnd?: number;
  community?: number;
  communityName?: string;
  extractionState: GraphExtractionState;
  confidence?: number;
  sourceRevision?: string;
  indexedAt: string;
  linkedEntityType?: 'decision' | 'meeting' | 'task' | 'incident' | 'security' | 'prd' | 'context';
  linkedEntityId?: string;
  linkedEntityCode?: string;
}

export interface CodeGraphEdge {
  id: string;
  projectId: string;
  sourceNodeId: string;
  targetNodeId: string;
  type: GraphEdgeType;
  extractionState: GraphExtractionState;
  sourcePath?: string;
  lineStart?: number;
  lineEnd?: number;
  evidence?: string;
  confidence?: number;
}

export interface CodeGraphMetadata {
  schemaVersion: number;
  sourceEngine: 'graphify' | 'devatlas-local-ast';
  engineVersion?: string;
  extractionMode: 'code-only-local' | 'imported-json';
  repoName?: string;
  branch?: string;
  builtAtCommit?: string;
  indexedAt: string;
  excludedPatterns: string[];
  queryLogDisabled: boolean;
  isStale?: boolean;
  warnings: string[];
}

export interface CodeGraph {
  projectId: string;
  metadata: CodeGraphMetadata;
  nodes: CodeGraphNode[];
  edges: CodeGraphEdge[];
}

export interface GraphImpactStep {
  node: CodeGraphNode;
  depth: number;
  viaEdgeType: GraphEdgeType;
  viaExtractionState: GraphExtractionState;
  fromNodeId: string;
  fromNodeLabel: string;
  evidence?: string;
}

export interface GraphImpactResult {
  seedNode: CodeGraphNode;
  maxDepth: number;
  affectedNodes: GraphImpactStep[];
  truncated: boolean;
  weakestState: GraphExtractionState;
}

export interface GraphPathResult {
  fromNode: CodeGraphNode;
  toNode: CodeGraphNode;
  found: boolean;
  steps: Array<{
    from: CodeGraphNode;
    to: CodeGraphNode;
    edge: CodeGraphEdge;
  }>;
  weakestState: GraphExtractionState;
}

// ============================================================================
// Graphify & Change Impact Intelligence Contracts
// ============================================================================

export type GraphProviderId =
  | 'graphify-local'
  | 'graphify-mcp'
  | 'graph-artifact'
  | 'demo-fixture';

export type TruthStatus = 'verified' | 'partial' | 'demo' | 'unavailable';

export interface GraphProviderStatus {
  id: GraphProviderId;
  name: string;
  available: boolean;
  truthStatus: TruthStatus;
  engineLabel: string;
  repoName: string;
  branch: string;
  commitSha: string;
  shortSha: string;
  workingTreeDirty: boolean;
  indexedAt: string | null;
  builtAtCommit: string | null;
  isStale: boolean;
  staleReasons: string[];
  graphifyCliAvailable: boolean;
  mcpAvailable: boolean;
  details: string;
}

export interface IndexRepositoryRequest {
  projectId: string;
  engine?: 'local-ts-ast' | 'graphify-cli';
}

export interface IndexRepositoryResult {
  graph: CodeGraph;
  status: GraphProviderStatus;
  durationMs: number;
  warnings: string[];
}

export interface GitCommitEntry {
  sha: string;
  shortSha: string;
  author: string;
  date: string;
  subject: string;
}

export interface NodeHistory {
  available: boolean;
  filePath?: string;
  headSha?: string;
  commits: GitCommitEntry[];
  symbolCommits: Array<{ sha: string; summary: string }>;
  hasUncommittedChanges: boolean;
  uncommittedStatus?: string;
  uncommittedDiff?: string;
  sourceSnippet?: string;
  snippetLineStart?: number;
  snippetLineEnd?: number;
  unavailableReason?: string;
}

export interface NodeExplanation {
  node: CodeGraphNode;
  architecturalLayer: string;
  verifiedFacts: Array<{ claim: string; sourceRef: string }>;
  inferredInsights: Array<{ claim: string; rationale: string }>;
  unknownGaps: string[];
  inputsSummary: string;
  outputsSummary: string;
  callers: CodeGraphNode[];
  callees: CodeGraphNode[];
  dataAndApiBoundaries: CodeGraphNode[];
  stateDependencies: CodeGraphNode[];
  directDependants: CodeGraphNode[];
  transitiveDependants: CodeGraphNode[];
  relatedTests: CodeGraphNode[];
  patternsDetected: string[];
  failureBehaviorNote: string;
}

export type ArchitectureRuleType =
  | 'forbidden_dependency'
  | 'required_dependency'
  | 'layer_boundary'
  | 'approved_pattern'
  | 'custom';

export interface ArchitectureRule {
  id: string;
  title: string;
  description: string;
  sourceDecisionId?: string;
  sourceDecisionCode?: string;
  sourceDocument?: string;
  status: 'accepted' | 'proposed' | 'deprecated';
  scope?: string[];
  ruleType: ArchitectureRuleType;
  forbiddenSourcePrefix?: string;
  forbiddenTargetPrefixOrId?: string;
  requiredTargetPrefix?: string;
  severity: 'blocker' | 'warning' | 'info';
  humanApproved: boolean;
  approvedBy?: string;
  approvedAt?: string;
  isDemo?: boolean;
  sourceReference?: {
    documentPath?: string;
    section?: string;
  };
}

export type ViolationDeltaStatus =
  | 'newly_introduced'
  | 'existing_violation'
  | 'removed_violation'
  | 'potential'
  | 'unchanged';

export interface ArchitectureViolationFinding {
  rule: ArchitectureRule;
  status: 'confirmed_violation' | 'potential_violation' | 'unable_to_verify' | 'cleared';
  delta: ViolationDeltaStatus;
  sourceNodeId?: string;
  sourcePath?: string;
  targetNodeId?: string;
  targetPath?: string;
  evidencePath: string;
  reason: string;
  confidence: GraphExtractionState;
}

export type ChangedFileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';

export interface ChangedFileSpec {
  path: string;
  oldPath?: string;
  status: ChangedFileStatus;
  additions?: number;
  deletions?: number;
  changedLineRanges?: Array<{ start: number; end: number }>;
}

export interface ChangeTargetSpec {
  mode: 'node' | 'file' | 'working-tree' | 'commit' | 'branch-compare' | 'pr';
  label: string;
  nodeId?: string;
  files: ChangedFileSpec[];
  commitSha?: string;
  baseRef?: string;
  headRef?: string;
  prNumber?: number;
}

export interface ImpactCauseHop {
  fromId: string;
  fromLabel: string;
  edgeType: GraphEdgeType;
  targetId: string;
  targetLabel: string;
  extractionState: GraphExtractionState;
  evidence?: string;
}

export interface ImpactAffectedNode {
  node: CodeGraphNode;
  distance: number;
  causeChain: ImpactCauseHop[];
  impactKind: 'direct' | 'transitive' | 'entry-point' | 'test';
  moduleName: string;
}

export interface ImpactedProjectEntity {
  entityType:
    | 'feature'
    | 'prd'
    | 'task'
    | 'bug'
    | 'incident'
    | 'decision'
    | 'security'
    | 'meeting'
    | 'context';
  id: string;
  code: string;
  title: string;
  classification:
    | 'directly_affected'
    | 'potentially_affected'
    | 'indirectly_related'
    | 'unverified';
  evidence: string;
  routeSection?: string;
}

export interface SelectedTestPlanItem {
  testFilePath: string;
  testNodeId?: string;
  selectionReason: string;
  relatedProductionNodeId: string;
  relatedProductionLabel: string;
  evidence: string;
  extractionState: GraphExtractionState;
}

export interface TestSelectionPlan {
  selectedTests: SelectedTestPlanItem[];
  fullSuiteFallbackRequired: boolean;
  fallbackReasons: string[];
  unmappedFiles: string[];
  recommendedCommandLabel: string;
}

export interface RiskFactor {
  id: string;
  label: string;
  severity: 'high' | 'medium' | 'low';
  detail: string;
  metric?: string;
}

export interface ChangeRiskClassification {
  level: 'HIGH' | 'MEDIUM' | 'LOW';
  factors: RiskFactor[];
  thresholdsSummary: string;
}

export type MergeReadinessVerdict =
  | 'BLOCKED'
  | 'REVIEW REQUIRED'
  | 'CONDITIONAL PASS'
  | 'ENGINEERING CHECKS PASSED';

export interface MergeReadinessAssessment {
  verdict: MergeReadinessVerdict;
  headline: string;
  reasons: string[];
  documentedLimitations: string[];
  blockingConditions: string[];
  repositoryMergeMetadataChecked: boolean;
  evaluatedAt: string;
}

export interface VerificationExecutionRun {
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

export interface ChangeImpactAnalysisResult {
  target: ChangeTargetSpec;
  seedNodes: CodeGraphNode[];
  unmappedFiles: ChangedFileSpec[];
  directImpacts: ImpactAffectedNode[];
  transitiveImpacts: ImpactAffectedNode[];
  allAffectedNodes: ImpactAffectedNode[];
  upstreamDependencies: CodeGraphNode[];
  impactedModules: string[];
  impactedEntryPoints: ImpactAffectedNode[];
  impactedProjectEntities: ImpactedProjectEntity[];
  architectureFindings: ArchitectureViolationFinding[];
  testPlan: TestSelectionPlan;
  riskClassification: ChangeRiskClassification;
  mergeReadiness: MergeReadinessAssessment;
  analyzedAtCommit?: string;
  graphIsStale: boolean;
  warnings: string[];
}

export interface GraphProvider {
  readonly id: GraphProviderId;
  readonly displayName: string;
  getStatus(): Promise<GraphProviderStatus>;
  indexRepository(request: IndexRepositoryRequest): Promise<IndexRepositoryResult>;
  getGraph(projectId: string): Promise<CodeGraph>;
  getNode(graph: CodeGraph, nodeId: string): CodeGraphNode | null;
  getNodeHistory(node: CodeGraphNode): Promise<NodeHistory>;
  fetchGitDiff(request: {
    mode: 'working-tree' | 'commit' | 'branch-compare';
    ref?: string;
    baseRef?: string;
    headRef?: string;
  }): Promise<{
    mode: string;
    label: string;
    baseRef: string;
    headRef: string;
    commitSha: string;
    files: ChangedFileSpec[];
  }>;
  executeTests(request: {
    approved: boolean;
    scope: 'affected' | 'full';
    testFiles: string[];
  }): Promise<VerificationExecutionRun>;
}
