// Bounded Knowledge Graph query, impact analysis, path tracing, and verified entity linking.
// Never invents edges between code and team memory without real identifier/path corroboration.

import {
  CodeGraph,
  CodeGraphEdge,
  CodeGraphNode,
  GraphExtractionState,
  GraphImpactResult,
  GraphImpactStep,
  GraphNodeType,
  GraphPathResult,
} from '../../types/graphTypes';
import {
  ContextBlock,
  DevTask,
  ProjectDecision,
  ProjectMeeting,
  SecurityFinding,
} from '../../types';

function combineState(a: GraphExtractionState, b: GraphExtractionState): GraphExtractionState {
  if (a === 'inferred' || b === 'inferred') return 'inferred';
  if (a === 'user-linked' || b === 'user-linked') return 'user-linked';
  return 'extracted';
}

export function searchGraphNodes(
  graph: CodeGraph,
  query: string,
  options?: {
    typeFilter?: 'all' | GraphNodeType;
    stateFilter?: 'all' | GraphExtractionState;
    communityFilter?: 'all' | number;
    limit?: number;
  }
): CodeGraphNode[] {
  const q = query.trim().toLowerCase();
  const filtered = graph.nodes.filter((n) => {
    if (options?.typeFilter && options.typeFilter !== 'all' && n.type !== options.typeFilter) {
      return false;
    }
    if (
      options?.stateFilter &&
      options.stateFilter !== 'all' &&
      n.extractionState !== options.stateFilter
    ) {
      return false;
    }
    if (
      options?.communityFilter !== undefined &&
      options.communityFilter !== 'all' &&
      n.community !== options.communityFilter
    ) {
      return false;
    }
    if (!q) return true;
    const hay = [
      n.label,
      n.symbol || '',
      n.sourcePath || '',
      n.communityName || '',
      n.description || '',
      n.linkedEntityCode || '',
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  return filtered.slice(0, options?.limit ?? 150);
}

export function getNodeNeighbors(
  graph: CodeGraph,
  nodeId: string
): {
  incoming: Array<{ node: CodeGraphNode; edge: CodeGraphEdge }>;
  outgoing: Array<{ node: CodeGraphNode; edge: CodeGraphEdge }>;
} {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const incoming: Array<{ node: CodeGraphNode; edge: CodeGraphEdge }> = [];
  const outgoing: Array<{ node: CodeGraphNode; edge: CodeGraphEdge }> = [];

  for (const edge of graph.edges) {
    if (edge.targetNodeId === nodeId) {
      const src = nodeMap.get(edge.sourceNodeId);
      if (src) incoming.push({ node: src, edge });
    }
    if (edge.sourceNodeId === nodeId) {
      const tgt = nodeMap.get(edge.targetNodeId);
      if (tgt) outgoing.push({ node: tgt, edge });
    }
  }

  return { incoming, outgoing };
}

/**
 * Bounded reverse-dependency impact traversal ("What might be affected by changing this node?").
 * Traverses incoming edges (callers, importers, tests, referencing files) up to `maxDepth`.
 */
export function computeBoundedImpact(
  graph: CodeGraph,
  seedNodeId: string,
  maxDepth = 3,
  maxResults = 40
): GraphImpactResult | null {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const seed = nodeMap.get(seedNodeId);
  if (!seed) return null;

  const visited = new Set<string>([seedNodeId]);
  const queue: Array<{ nodeId: string; depth: number }> = [{ nodeId: seedNodeId, depth: 0 }];
  const affectedNodes: GraphImpactStep[] = [];
  let truncated = false;
  let weakestState: GraphExtractionState = seed.extractionState;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;

    for (const edge of graph.edges) {
      // Reverse walk: nodes that depend on `current.nodeId`
      if (edge.targetNodeId !== current.nodeId) continue;
      if (visited.has(edge.sourceNodeId)) continue;

      const dependent = nodeMap.get(edge.sourceNodeId);
      const fromNode = nodeMap.get(current.nodeId);
      if (!dependent || !fromNode) continue;

      visited.add(dependent.id);
      weakestState = combineState(weakestState, edge.extractionState);

      affectedNodes.push({
        node: dependent,
        depth: current.depth + 1,
        viaEdgeType: edge.type,
        viaExtractionState: edge.extractionState,
        fromNodeId: fromNode.id,
        fromNodeLabel: fromNode.label,
        evidence: edge.evidence,
      });

      if (affectedNodes.length >= maxResults) {
        truncated = true;
        break;
      }

      queue.push({ nodeId: dependent.id, depth: current.depth + 1 });
    }

    if (truncated) break;
  }

  return {
    seedNode: seed,
    maxDepth,
    affectedNodes,
    truncated,
    weakestState,
  };
}

/**
 * Shortest path between two nodes across the graph (undirected traversal preserving edge direction metadata).
 */
export function findShortestPath(
  graph: CodeGraph,
  fromNodeId: string,
  toNodeId: string
): GraphPathResult | null {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const fromNode = nodeMap.get(fromNodeId);
  const toNode = nodeMap.get(toNodeId);
  if (!fromNode || !toNode) return null;

  if (fromNodeId === toNodeId) {
    return {
      fromNode,
      toNode,
      found: true,
      steps: [],
      weakestState: fromNode.extractionState,
    };
  }

  const adj = new Map<string, Array<{ nextId: string; edge: CodeGraphEdge }>>();
  for (const edge of graph.edges) {
    if (!adj.has(edge.sourceNodeId)) adj.set(edge.sourceNodeId, []);
    if (!adj.has(edge.targetNodeId)) adj.set(edge.targetNodeId, []);
    adj.get(edge.sourceNodeId)!.push({ nextId: edge.targetNodeId, edge });
    adj.get(edge.targetNodeId)!.push({ nextId: edge.sourceNodeId, edge });
  }

  const visited = new Set<string>([fromNodeId]);
  const parent = new Map<string, { prevId: string; edge: CodeGraphEdge }>();
  const queue: string[] = [fromNodeId];
  let found = false;

  while (queue.length > 0 && !found) {
    const cur = queue.shift()!;
    for (const neighbor of adj.get(cur) || []) {
      if (visited.has(neighbor.nextId)) continue;
      visited.add(neighbor.nextId);
      parent.set(neighbor.nextId, { prevId: cur, edge: neighbor.edge });
      if (neighbor.nextId === toNodeId) {
        found = true;
        break;
      }
      queue.push(neighbor.nextId);
    }
  }

  if (!found) {
    return {
      fromNode,
      toNode,
      found: false,
      steps: [],
      weakestState: 'inferred',
    };
  }

  const steps: GraphPathResult['steps'] = [];
  let cursor = toNodeId;
  let weakestState: GraphExtractionState = 'extracted';

  while (cursor !== fromNodeId) {
    const link = parent.get(cursor)!;
    const a = nodeMap.get(link.prevId)!;
    const b = nodeMap.get(cursor)!;
    weakestState = combineState(weakestState, link.edge.extractionState);
    steps.unshift({ from: a, to: b, edge: link.edge });
    cursor = link.prevId;
  }

  return {
    fromNode,
    toNode,
    found: true,
    steps,
    weakestState,
  };
}

/**
 * Enriches a code graph with verified links to DevAtlas decisions, meetings, tasks, and security findings.
 * Links are created ONLY when real identifiers, file paths, or branches explicitly match — never guessed.
 */
export function attachVerifiedProjectLinks(
  graph: CodeGraph,
  projectData: {
    decisions: ProjectDecision[];
    meetings: ProjectMeeting[];
    devTasks: DevTask[];
    securityFindings: SecurityFinding[];
    contextBlocks: ContextBlock[];
  }
): CodeGraph {
  const existingIds = new Set(graph.nodes.map((n) => n.id));
  const newNodes: CodeGraphNode[] = [...graph.nodes];
  const newEdges: CodeGraphEdge[] = [...graph.edges];
  const indexedAt = graph.metadata.indexedAt;
  let extraEdgeCounter = graph.edges.length + 1;

  // Match security findings with explicit `affectedFile`
  for (const finding of projectData.securityFindings) {
    if (!finding.affectedFile) continue;
    const normAff = finding.affectedFile.replace(/\\/g, '/').toLowerCase();
    const matchedCode = graph.nodes.filter(
      (n) => n.sourcePath && n.sourcePath.replace(/\\/g, '/').toLowerCase().includes(normAff)
    );
    if (matchedCode.length === 0) continue;

    const secNodeId = `entity-sec-${finding.id}`;
    if (!existingIds.has(secNodeId)) {
      existingIds.add(secNodeId);
      newNodes.push({
        id: secNodeId,
        projectId: graph.projectId,
        type: 'incident',
        label: `${finding.findingCode}: ${finding.title}`,
        description: finding.description,
        communityName: 'Security & Incidents',
        extractionState: 'extracted',
        indexedAt,
        linkedEntityType: 'security',
        linkedEntityId: finding.id,
        linkedEntityCode: finding.findingCode,
      });
    }
    for (const codeNode of matchedCode) {
      newEdges.push({
        id: `ge-ver-${extraEdgeCounter++}`,
        projectId: graph.projectId,
        sourceNodeId: secNodeId,
        targetNodeId: codeNode.id,
        type: 'references',
        extractionState: 'extracted',
        sourcePath: finding.affectedFile,
        lineStart: finding.affectedLine,
        evidence: `Finding ${finding.findingCode} references ${finding.affectedFile}`,
      });
    }
  }

  // Match decisions explicitly referencing code paths or known subsystem labels in decision context/title
  for (const dec of projectData.decisions) {
    const corpus = `${dec.title} ${dec.context} ${dec.decisionMade}`.toLowerCase();
    const matchedNodes = graph.nodes.filter((n) => {
      if (!n.sourcePath) return false;
      const base = n.sourcePath.split('/').pop()?.replace(/\.(tsx?|jsx?|py)$/, '').toLowerCase();
      return Boolean(base && base.length > 4 && corpus.includes(base));
    });
    if (matchedNodes.length === 0) continue;

    const decNodeId = `entity-dec-${dec.id}`;
    if (!existingIds.has(decNodeId)) {
      existingIds.add(decNodeId);
      newNodes.push({
        id: decNodeId,
        projectId: graph.projectId,
        type: 'decision',
        label: `${dec.decisionCode}: ${dec.title}`,
        description: dec.decisionMade,
        communityName: 'Decisions & Team Memory',
        extractionState: 'user-linked',
        indexedAt,
        linkedEntityType: 'decision',
        linkedEntityId: dec.id,
        linkedEntityCode: dec.decisionCode,
      });
    }
    for (const codeNode of matchedNodes) {
      newEdges.push({
        id: `ge-ver-${extraEdgeCounter++}`,
        projectId: graph.projectId,
        sourceNodeId: decNodeId,
        targetNodeId: codeNode.id,
        type: 'decided-in',
        extractionState: 'user-linked',
        evidence: `${dec.decisionCode} explicitly mentions ${codeNode.label}`,
      });
    }
  }

  return {
    ...graph,
    nodes: newNodes,
    edges: newEdges,
  };
}

export function queryGraphNaturalLanguage(
  graph: CodeGraph,
  question: string
): {
  summary: string;
  matchedNodes: CodeGraphNode[];
  relatedEdges: CodeGraphEdge[];
  hasSufficientEvidence: boolean;
} {
  const clean = question.trim().toLowerCase();
  if (!clean) {
    return {
      summary: 'Enter a symbol, module, file name, or question to query the code graph.',
      matchedNodes: [],
      relatedEdges: [],
      hasSufficientEvidence: false,
    };
  }

  const tokens = clean
    .replace(/[^a-z0-9_.-]+/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t.length > 2 &&
        ![
          'what', 'which', 'how', 'why', 'does', 'this', 'that', 'with', 'from',
          'connected', 'affected', 'changing', 'change', 'explains', 'explain',
          'module', 'file', 'node', 'component', 'where', 'show', 'find',
        ].includes(t)
    );

  if (tokens.length === 0) {
    return {
      summary: 'Insufficient query keywords to match nodes in the graph.',
      matchedNodes: [],
      relatedEdges: [],
      hasSufficientEvidence: false,
    };
  }

  const scored = graph.nodes
    .map((node) => {
      const hay = `${node.label} ${node.sourcePath || ''} ${node.description || ''} ${node.communityName || ''}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
      return { node, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  if (scored.length === 0) {
    return {
      summary: `No nodes in the current graph match "${question}". Try searching by file name, symbol, or import a fresh Graphify graph.json.`,
      matchedNodes: [],
      relatedEdges: [],
      hasSufficientEvidence: false,
    };
  }

  const primaryIds = new Set(scored.map((s) => s.node.id));
  const relatedEdges = graph.edges.filter(
    (e) => primaryIds.has(e.sourceNodeId) || primaryIds.has(e.targetNodeId)
  );
  const neighborIds = new Set<string>(primaryIds);
  relatedEdges.slice(0, 25).forEach((e) => {
    neighborIds.add(e.sourceNodeId);
    neighborIds.add(e.targetNodeId);
  });

  const matchedNodes = graph.nodes.filter((n) => neighborIds.has(n.id)).slice(0, 20);
  const isImpactQ = /\b(affect|impact|break|depend|caller|use)\b/.test(clean);

  if (isImpactQ && scored[0]) {
    const impact = computeBoundedImpact(graph, scored[0].node.id, 2, 15);
    const affectedLabels = impact?.affectedNodes.map((a) => a.node.label) || [];
    return {
      summary:
        affectedLabels.length > 0
          ? `Reverse traversal from "${scored[0].node.label}" (${scored[0].node.sourcePath || 'node'}) reaches ${affectedLabels.length} dependent node(s) within 2 hops (weakest link: ${impact?.weakestState}).`
          : `No reverse dependents were found pointing to "${scored[0].node.label}" in the indexed graph.`,
      matchedNodes,
      relatedEdges: relatedEdges.slice(0, 25),
      hasSufficientEvidence: true,
    };
  }

  return {
    summary: `Found ${scored.length} direct match(es) and ${relatedEdges.length} connected relationship(s) in the graph.`,
    matchedNodes,
    relatedEdges: relatedEdges.slice(0, 25),
    hasSufficientEvidence: true,
  };
}
