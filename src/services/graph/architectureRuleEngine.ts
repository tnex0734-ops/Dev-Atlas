// Deterministic Architecture Decision Rule Engine & Base-vs-Proposed Diff Guard.
// Guarantees:
// - Rules derived from real ProjectContext decisions when present; custom rules require explicit human approval before acting as blockers.
// - Never labels a demo rule fixture as a verified project architecture decision.
// - Compares base vs proposed graph edges when a base graph is supplied so PR checks distinguish newly introduced violations from pre-existing ones.

import { ProjectDecision } from '../../types';
import {
  ArchitectureRule,
  ArchitectureViolationFinding,
  CodeGraph,
  CodeGraphEdge,
  CodeGraphNode,
  ViolationDeltaStatus,
} from '../../types/graphTypes';

const RULES_STORAGE_KEY = 'devatlas_architecture_rules_v1';

const BOUNDARY_TEMPLATES: Array<{
  id: string;
  keywordRegex: RegExp;
  title: string;
  description: string;
  ruleType: ArchitectureRule['ruleType'];
  forbiddenSourcePrefix?: string;
  forbiddenTargetPrefixOrId?: string;
  severity: ArchitectureRule['severity'];
}> = [
  {
    id: 'rule-ui-no-direct-firestore',
    keywordRegex: /repository|firestore|local-first|adapter|database boundary/i,
    title: 'Presentation views must use repository adapters instead of calling Firestore directly',
    description:
      'Files under src/components/views/ should not directly import firebase/firestore; persist and read through src/services/repositories/.',
    ruleType: 'layer_boundary',
    forbiddenSourcePrefix: 'src/components/views/',
    forbiddenTargetPrefixOrId: 'ext:firebase/firestore',
    severity: 'blocker',
  },
  {
    id: 'rule-services-no-ui-views',
    keywordRegex: /architecture|layer|separation|mvc|service|engine|adapter/i,
    title: 'Domain & security services must not depend on React view components',
    description:
      'Files in src/services/ or src/security/services/ must stay UI-independent and must not import modules in src/components/views/.',
    ruleType: 'layer_boundary',
    forbiddenSourcePrefix: 'src/services/',
    forbiddenTargetPrefixOrId: 'src/components/views/',
    severity: 'blocker',
  },
  {
    id: 'rule-prod-no-test-imports',
    keywordRegex: /build|production|test|bundle|vite|vitest/i,
    title: 'Production source code must not import test files',
    description:
      'Production modules under src/components/, src/services/, src/context/, and server/ must never import from src/__tests__/.',
    ruleType: 'forbidden_dependency',
    forbiddenSourcePrefix: 'src/',
    forbiddenTargetPrefixOrId: 'src/__tests__/',
    severity: 'blocker',
  },
];

export function buildArchitectureRulesFromDecisions(
  decisions: ProjectDecision[],
  includeUnapprovedCandidates = true
): ArchitectureRule[] {
  const rules: ArchitectureRule[] = [];

  for (const tpl of BOUNDARY_TEMPLATES) {
    const matchingDecision = decisions.find((d) =>
      tpl.keywordRegex.test(
        `${d.title} ${d.context || ''} ${d.decisionMade || ''} ${d.consequences || ''} ${d.decisionCode}`
      )
    );

    if (matchingDecision) {
      rules.push({
        id: tpl.id,
        title: tpl.title,
        description: tpl.description,
        sourceDecisionId: matchingDecision.id,
        sourceDecisionCode: matchingDecision.decisionCode,
        sourceDocument: `Project Decision ${matchingDecision.decisionCode}: ${matchingDecision.title}`,
        status: 'accepted',
        ruleType: tpl.ruleType,
        forbiddenSourcePrefix: tpl.forbiddenSourcePrefix,
        forbiddenTargetPrefixOrId: tpl.forbiddenTargetPrefixOrId,
        severity: tpl.severity,
        humanApproved: true,
        approvedBy:
          matchingDecision.stakeholders?.[0] || 'Architecture Decision Record',
        approvedAt: matchingDecision.date,
        sourceReference: {
          documentPath: 'ProjectContext decisions',
          section: matchingDecision.decisionCode,
        },
      });
    } else if (includeUnapprovedCandidates) {
      rules.push({
        id: tpl.id,
        title: tpl.title,
        description: tpl.description,
        status: 'proposed',
        ruleType: tpl.ruleType,
        forbiddenSourcePrefix: tpl.forbiddenSourcePrefix,
        forbiddenTargetPrefixOrId: tpl.forbiddenTargetPrefixOrId,
        severity: 'warning',
        humanApproved: false,
      });
    }
  }

  // Merge human-persisted custom/approved rules cleanly
  for (const saved of loadSavedArchitectureRules()) {
    const existingIdx = rules.findIndex((r) => r.id === saved.id);
    if (existingIdx >= 0) {
      rules[existingIdx] = saved;
    } else {
      rules.push(saved);
    }
  }

  return rules;
}

export function buildDemoArchitectureRuleFixtures(): ArchitectureRule[] {
  return [
    {
      id: 'demo-rule-auth-boundary',
      title: 'DEMO FIXTURE: Keep Google OAuth credentials isolated in server/ bridge modules',
      description:
        'Illustrative demo rule showing how secret-handling boundaries are evaluated against AST edges.',
      sourceDecisionCode: 'DEMO-ADR-SEC',
      sourceDocument: 'DEMO FIXTURE — NOT A REAL PROJECT ADR',
      status: 'proposed',
      ruleType: 'layer_boundary',
      forbiddenSourcePrefix: 'src/components/',
      forbiddenTargetPrefixOrId: 'server/',
      severity: 'warning',
      humanApproved: false,
      isDemo: true,
    },
  ];
}

export function loadSavedArchitectureRules(): ArchitectureRule[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArchitectureRule[]) : [];
  } catch {
    return [];
  }
}

export function saveArchitectureRules(rules: ArchitectureRule[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage failures cleanly
  }
}

function resolveNodePath(node: CodeGraphNode | undefined): string {
  if (!node) return '';
  return node.sourcePath || node.id;
}

function edgeViolatesRule(
  edge: CodeGraphEdge,
  sourceNode: CodeGraphNode | undefined,
  targetNode: CodeGraphNode | undefined,
  rule: ArchitectureRule
): boolean {
  if (!sourceNode || !targetNode) return false;
  if (edge.type === 'defines' || edge.type === 'tests') return false;

  const srcPath = resolveNodePath(sourceNode);
  const tgtPath = resolveNodePath(targetNode);

  // Exclude self or test-to-test imports for prod->test guard
  if (
    rule.id === 'rule-prod-no-test-imports' &&
    (srcPath.startsWith('src/__tests__/') || /\.(test|spec)\./i.test(srcPath))
  ) {
    return false;
  }

  if (
    (rule.ruleType === 'forbidden_dependency' || rule.ruleType === 'layer_boundary') &&
    rule.forbiddenSourcePrefix &&
    rule.forbiddenTargetPrefixOrId
  ) {
    const srcMatches = srcPath.startsWith(rule.forbiddenSourcePrefix);
    const tgtMatches =
      targetNode.id === rule.forbiddenTargetPrefixOrId ||
      tgtPath.startsWith(rule.forbiddenTargetPrefixOrId);
    return srcMatches && tgtMatches;
  }

  return false;
}

function edgeSignature(edge: CodeGraphEdge): string {
  return `${edge.sourceNodeId}|${edge.type}|${edge.targetNodeId}`;
}

/**
 * Algorithm 4 — Deterministic Architecture Guard.
 * Compares edges against accepted human-approved rules and distinguishes newly
 * introduced violations from pre-existing ones whenever a baseGraph is provided.
 */
export function evaluateArchitectureGuard(params: {
  proposedGraph: CodeGraph;
  baseGraph?: CodeGraph | null;
  rules: ArchitectureRule[];
  focusNodeIds?: Set<string>;
  focusFilePaths?: Set<string>;
}): ArchitectureViolationFinding[] {
  const { proposedGraph, baseGraph, rules, focusNodeIds, focusFilePaths } = params;
  const nodeMap = new Map(proposedGraph.nodes.map((n) => [n.id, n]));
  const baseNodeMap = baseGraph ? new Map(baseGraph.nodes.map((n) => [n.id, n])) : null;
  const baseEdgeSignatures = baseGraph
    ? new Set(baseGraph.edges.map(edgeSignature))
    : null;
  const proposedEdgeSignatures = new Set(proposedGraph.edges.map(edgeSignature));

  const findings: ArchitectureViolationFinding[] = [];
  const seenKeys = new Set<string>();

  for (const rule of rules) {
    if (rule.status === 'deprecated') continue;

    for (const edge of proposedGraph.edges) {
      const src = nodeMap.get(edge.sourceNodeId);
      const tgt = nodeMap.get(edge.targetNodeId);
      if (!edgeViolatesRule(edge, src, tgt, rule)) continue;

      // Focus check when scoping to a change set (keep full violation visibility if no focus filter)
      const isFocused =
        !focusNodeIds ||
        (focusNodeIds.size === 0 && (!focusFilePaths || focusFilePaths.size === 0)) ||
        focusNodeIds.has(edge.sourceNodeId) ||
        focusNodeIds.has(edge.targetNodeId) ||
        (src?.sourcePath ? focusFilePaths?.has(src.sourcePath) : false) ||
        (tgt?.sourcePath ? focusFilePaths?.has(tgt.sourcePath) : false);

      if (!isFocused) continue;

      const sig = edgeSignature(edge);
      const key = `${rule.id}::${sig}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      let delta: ViolationDeltaStatus = 'unchanged';
      if (baseEdgeSignatures) {
        delta = baseEdgeSignatures.has(sig) ? 'existing_violation' : 'newly_introduced';
      } else {
        delta = 'existing_violation';
      }

      const isEnforced = rule.humanApproved && rule.status === 'accepted';
      findings.push({
        rule,
        status: isEnforced ? 'confirmed_violation' : 'potential_violation',
        delta: isEnforced ? delta : 'potential',
        sourceNodeId: edge.sourceNodeId,
        sourcePath: src?.sourcePath,
        targetNodeId: edge.targetNodeId,
        targetPath: tgt?.sourcePath,
        evidencePath:
          edge.evidence ||
          `${src?.sourcePath || edge.sourceNodeId}${edge.lineStart ? `:${edge.lineStart}` : ''} -> ${tgt?.sourcePath || edge.targetNodeId}`,
        reason: isEnforced
          ? baseEdgeSignatures
            ? delta === 'newly_introduced'
              ? `Newly introduced edge violates accepted rule (${rule.sourceDecisionCode || rule.id}).`
              : `Pre-existing edge in current snapshot triggers accepted rule (${rule.sourceDecisionCode || rule.id}).`
            : `Matches accepted rule (${rule.sourceDecisionCode || rule.id}); base commit graph unavailable to isolate PR-only delta.`
          : 'Candidate architecture rule is not yet human-approved; flagged as potential finding only.',
        confidence: edge.extractionState,
      });
    }

    // Detect removed violations when baseGraph is supplied
    if (baseGraph && baseNodeMap) {
      for (const baseEdge of baseGraph.edges) {
        const sig = edgeSignature(baseEdge);
        if (proposedEdgeSignatures.has(sig)) continue;
        const src = baseNodeMap.get(baseEdge.sourceNodeId);
        const tgt = baseNodeMap.get(baseEdge.targetNodeId);
        if (!edgeViolatesRule(baseEdge, src, tgt, rule)) continue;

        findings.push({
          rule,
          status: 'cleared',
          delta: 'removed_violation',
          sourceNodeId: baseEdge.sourceNodeId,
          sourcePath: src?.sourcePath,
          targetNodeId: baseEdge.targetNodeId,
          targetPath: tgt?.sourcePath,
          evidencePath: `Removed edge: ${src?.sourcePath || baseEdge.sourceNodeId} -> ${tgt?.sourcePath || baseEdge.targetNodeId}`,
          reason: `Dependency triggering rule "${rule.title}" was removed compared to base graph.`,
          confidence: baseEdge.extractionState,
        });
      }
    }
  }

  return findings;
}
