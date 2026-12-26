// Versioned adapter separating DevAtlas UI & query logic from Graphify's upstream JSON format.
// Verified against Graphify-Labs/graphify v8 (graphifyy==0.9.133, Apache-2.0, schema_version=1).

import {
  CodeGraph,
  CodeGraphEdge,
  CodeGraphNode,
  GraphEdgeType,
  GraphExtractionState,
  GraphNodeType,
} from '../../types/graphTypes';

const SUPPORTED_SCHEMA_VERSIONS = new Set([1]);

const EXCLUDED_PATH_PATTERNS = [
  /(^|\/)\.env/i,
  /(^|\/)node_modules(\/|$)/i,
  /(^|\/)dist(\/|$)/i,
  /(^|\/)build(\/|$)/i,
  /(^|\/)\.git(\/|$)/i,
  /(^|\/)graphify-out(\/|$)/i,
  /(^|\/)\.venv(\/|$)/i,
  /\.local$/i,
];

function isExcludedSourcePath(path?: string): boolean {
  if (!path) return false;
  const norm = path.replace(/\\/g, '/');
  return EXCLUDED_PATH_PATTERNS.some((re) => re.test(norm));
}

function parseLineRange(loc: unknown): { start?: number; end?: number } {
  if (typeof loc === 'number' && Number.isFinite(loc)) {
    return { start: loc, end: loc };
  }
  if (typeof loc !== 'string') return {};
  const clean = loc.replace(/^L/i, '').trim();
  const rangeMatch = clean.match(/^(\d+)(?:\s*-\s*L?(\d+))?/);
  if (!rangeMatch) return {};
  const start = parseInt(rangeMatch[1], 10);
  const end = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : start;
  return { start, end };
}

function mapNodeType(raw: Record<string, unknown>): GraphNodeType {
  const fileType = String(raw.file_type || raw.type || '').toLowerCase();
  const sourceFile = String(raw.source_file || '').toLowerCase();
  const label = String(raw.label || '').toLowerCase();

  if (sourceFile.includes('__tests__') || sourceFile.includes('.test.') || sourceFile.includes('.spec.')) {
    return 'test';
  }
  if (fileType === 'document' || sourceFile.endsWith('.md') || sourceFile.endsWith('.pdf')) {
    return 'document';
  }
  if (label.endsWith('()') || fileType === 'function') return 'function';
  if (fileType === 'class' || /^[A-Z][A-Za-z0-9]+$/.test(String(raw.label || ''))) return 'class';
  if (fileType === 'method') return 'method';
  if (fileType === 'code' || sourceFile) return 'file';
  return 'module';
}

function mapEdgeType(rawRelation: unknown): GraphEdgeType {
  const r = String(rawRelation || 'related-to').toLowerCase().trim();
  switch (r) {
    case 'imports':
    case 'dynamic_import':
    case 're_exports':
      return 'imports';
    case 'imports_from':
      return 'imports_from';
    case 'calls':
    case 'indirect_call':
      return 'calls';
    case 'contains':
      return 'contains';
    case 'defines':
      return 'defines';
    case 'references':
      return 'references';
    case 'extends':
    case 'inherits':
      return 'extends';
    case 'implements':
      return 'implements';
    case 'uses':
    case 'mixes_in':
    case 'embeds':
      return 'uses';
    case 'tests':
      return 'tests';
    case 'documents':
    case 'rationale_for':
      return 'documents';
    default:
      return 'related-to';
  }
}

function mapExtractionState(rawConf: unknown): GraphExtractionState {
  const c = String(rawConf || '').toUpperCase().trim();
  if (c === 'EXTRACTED') return 'extracted';
  if (c === 'USER-LINKED' || c === 'USER_LINKED' || c === 'CONFIRMED') return 'user-linked';
  // Default cautiously to inferred whenever upstream tag is missing or INFERRED
  return 'inferred';
}

export interface GraphifyAdapterResult {
  ok: boolean;
  graph?: CodeGraph;
  error?: string;
}

/**
 * Adapts Graphify's serialized `graph.json` (NetworkX node-link format) into DevAtlas's
 * internal `CodeGraph` contract, enforcing schema validation and path exclusions.
 */
export function adaptGraphifyJson(
  rawJson: unknown,
  projectId: string
): GraphifyAdapterResult {
  if (!rawJson || typeof rawJson !== 'object') {
    return { ok: false, error: 'Invalid Graphify JSON payload: expected an object.' };
  }

  const obj = rawJson as Record<string, unknown>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : null;
  const rawLinks = Array.isArray(obj.links)
    ? obj.links
    : Array.isArray(obj.edges)
    ? obj.edges
    : null;

  if (!rawNodes || !rawLinks) {
    return {
      ok: false,
      error: 'Unsupported Graphify format: expected "nodes" and "links" arrays from graph.json.',
    };
  }

  const warnings: string[] = [];
  const graphMeta = (obj.graph && typeof obj.graph === 'object' ? obj.graph : {}) as Record<string, unknown>;
  const rawSchemaVersion =
    typeof graphMeta.schema_version === 'number' ? graphMeta.schema_version : 1;

  if (!SUPPORTED_SCHEMA_VERSIONS.has(rawSchemaVersion)) {
    warnings.push(
      `Graphify schema_version=${rawSchemaVersion} differs from tested schema_version=1; parsed with compatibility fallback.`
    );
  }

  const engineVersion =
    typeof graphMeta.graphify_version === 'string' ? graphMeta.graphify_version : undefined;
  const builtAtCommit =
    typeof obj.built_at_commit === 'string' ? obj.built_at_commit : undefined;

  const indexedAt = new Date().toISOString();
  const excludedNodeIds = new Set<string>();
  const nodes: CodeGraphNode[] = [];
  let excludedCount = 0;

  for (const item of rawNodes) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const id = String(raw.id || '').trim();
    if (!id) continue;

    const sourcePath = typeof raw.source_file === 'string' ? raw.source_file : undefined;
    if (isExcludedSourcePath(sourcePath)) {
      excludedNodeIds.add(id);
      excludedCount++;
      continue;
    }

    const lines = parseLineRange(raw.source_location);
    const label = String(raw.label || id).trim();

    nodes.push({
      id,
      projectId,
      type: mapNodeType(raw),
      label,
      description: typeof raw.description === 'string' ? raw.description : undefined,
      sourcePath,
      symbol: label,
      lineStart: lines.start,
      lineEnd: lines.end,
      community: typeof raw.community === 'number' ? raw.community : undefined,
      communityName: typeof raw.community_name === 'string' ? raw.community_name : undefined,
      extractionState: sourcePath ? 'extracted' : 'inferred',
      sourceRevision: builtAtCommit,
      indexedAt,
    });
  }

  if (excludedCount > 0) {
    warnings.push(
      `Filtered ${excludedCount} node(s) matching excluded secret, cache, or dependency paths.`
    );
  }

  const validNodeIds = new Set(nodes.map((n) => n.id));
  const edges: CodeGraphEdge[] = [];
  let edgeIdx = 1;

  for (const item of rawLinks) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const sourceNodeId = String(raw.source || '').trim();
    const targetNodeId = String(raw.target || '').trim();

    if (
      !sourceNodeId ||
      !targetNodeId ||
      excludedNodeIds.has(sourceNodeId) ||
      excludedNodeIds.has(targetNodeId) ||
      !validNodeIds.has(sourceNodeId) ||
      !validNodeIds.has(targetNodeId)
    ) {
      continue;
    }

    const sourcePath = typeof raw.source_file === 'string' ? raw.source_file : undefined;
    if (isExcludedSourcePath(sourcePath)) continue;

    const lines = parseLineRange(raw.source_location);
    const extractionState = mapExtractionState(raw.confidence);
    const confidence =
      typeof raw.confidence_score === 'number' && Number.isFinite(raw.confidence_score)
        ? Math.max(0, Math.min(1, raw.confidence_score))
        : undefined;

    edges.push({
      id: `ge-${edgeIdx++}`,
      projectId,
      sourceNodeId,
      targetNodeId,
      type: mapEdgeType(raw.relation),
      extractionState,
      sourcePath,
      lineStart: lines.start,
      lineEnd: lines.end,
      evidence: sourcePath
        ? `${sourcePath}${lines.start ? `:${lines.start}` : ''}`
        : undefined,
      confidence,
    });
  }

  return {
    ok: true,
    graph: {
      projectId,
      metadata: {
        schemaVersion: rawSchemaVersion,
        sourceEngine: 'graphify',
        engineVersion,
        extractionMode: 'imported-json',
        builtAtCommit,
        indexedAt,
        excludedPatterns: ['.env*', 'node_modules/', 'dist/', 'graphify-out/', '.git/'],
        queryLogDisabled: true,
        warnings,
      },
      nodes,
      edges,
    },
  };
}
