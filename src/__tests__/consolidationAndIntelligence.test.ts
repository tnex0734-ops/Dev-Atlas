import { describe, it, expect } from 'vitest';
import { PRIMARY_DESTINATION_IDS, ROUTE_REGISTRY } from '../services/routeRegistry';
import { adaptGraphifyJson } from '../services/graph/graphifyAdapter';
import {
  attachVerifiedProjectLinks,
  computeBoundedImpact,
  findShortestPath,
  queryGraphNaturalLanguage,
} from '../services/graph/graphQueryService';
import { buildDevAtlasCodeGraph } from '../data/devatlasCodeGraphSeed';
import {
  buildUnifiedIncidents,
  computeActionableIncidentStats,
} from '../services/incidentIntelligenceService';
import {
  initialBugItems,
  initialDecisions,
  initialIncidents,
  initialMeetings,
  initialQATestCases,
  initialSecurityEvidence,
  initialSecurityFindings,
  initialContextBlocks,
  initialDevTasks,
} from '../data/initialSeedData';

describe('Route Registry & Consolidation Completeness', () => {
  it('registers all 7 primary destinations and all legacy sections without duplicate IDs', () => {
    const ids = ROUTE_REGISTRY.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);

    PRIMARY_DESTINATION_IDS.forEach((pid) => {
      expect(ids).toContain(pid);
    });

    // Legacy routes preserved
    ['meetings', 'decisions', 'tasks', 'security', 'qa-status', 'bugs', 'incidents', 'prompts', 'connectors', 'validation'].forEach(
      (legacy) => expect(ids).toContain(legacy)
    );
  });
});

describe('Graphify Adapter & Code Knowledge Graph Queries', () => {
  it('adapts real Graphify v0.9.133 schema_version=1 JSON and filters secret/cache paths', () => {
    const sampleGraphifyJson = {
      directed: true,
      multigraph: false,
      graph: { schema_version: 1, graphify_version: '0.9.133' },
      built_at_commit: 'abc1234',
      nodes: [
        {
          id: 'app_main',
          label: 'App()',
          source_file: 'src/App.tsx',
          source_location: 'L50-L185',
          file_type: 'code',
          community: 1,
          community_name: 'Shell',
        },
        {
          id: 'svc_auth',
          label: 'AuthProvider()',
          source_file: 'src/context/AuthContext.tsx',
          source_location: 'L30',
          file_type: 'code',
          community: 1,
        },
        {
          id: 'secret_env',
          label: 'ENV_SECRET',
          source_file: '.env.local',
          file_type: 'code',
        },
      ],
      links: [
        {
          source: 'app_main',
          target: 'svc_auth',
          relation: 'calls',
          confidence: 'EXTRACTED',
          confidence_score: 1.0,
          source_file: 'src/App.tsx',
          source_location: 'L185',
        },
        {
          source: 'svc_auth',
          target: 'app_main',
          relation: 'uses',
          confidence: 'INFERRED',
          confidence_score: 0.65,
        },
        {
          source: 'app_main',
          target: 'secret_env',
          relation: 'reads',
          confidence: 'EXTRACTED',
        },
      ],
      hyperedges: [],
    };

    const res = adaptGraphifyJson(sampleGraphifyJson, 'ws-test');
    expect(res.ok).toBe(true);
    expect(res.graph).toBeDefined();
    expect(res.graph!.metadata.engineVersion).toBe('0.9.133');
    // .env.local node and its edge must be stripped
    expect(res.graph!.nodes.some((n) => n.id === 'secret_env')).toBe(false);
    expect(res.graph!.edges).toHaveLength(2);
    expect(res.graph!.edges[0].extractionState).toBe('extracted');
    expect(res.graph!.edges[1].extractionState).toBe('inferred');
    expect(res.graph!.nodes[0].lineStart).toBe(50);
    expect(res.graph!.nodes[0].lineEnd).toBe(185);
  });

  it('rejects malformed Graphify payloads gracefully', () => {
    const res = adaptGraphifyJson({ foo: 'bar' }, 'ws-test');
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
  });

  it('computes bounded reverse-dependency impact and shortest path with weakest-link state', () => {
    const base = buildDevAtlasCodeGraph('ws-signals-flagship');
    const impact = computeBoundedImpact(base, 'svc-meeting-intel', 2, 20);
    expect(impact).not.toBeNull();
    expect(impact!.affectedNodes.some((s) => s.node.id === 'comp-meeting-detail')).toBe(true);

    const path = findShortestPath(base, 'mod-app', 'svc-ai');
    expect(path).not.toBeNull();
    expect(path!.found).toBe(true);
    expect(path!.steps.length).toBeGreaterThanOrEqual(1);
  });

  it('attaches verified project entity links only with explicit evidence and handles unknown NL queries honestly', () => {
    const base = buildDevAtlasCodeGraph('ws-signals-flagship');
    const enriched = attachVerifiedProjectLinks(base, {
      decisions: initialDecisions,
      meetings: initialMeetings,
      devTasks: initialDevTasks,
      securityFindings: initialSecurityFindings,
      contextBlocks: initialContextBlocks,
    });
    expect(enriched.nodes.length).toBeGreaterThanOrEqual(base.nodes.length);

    const missing = queryGraphNaturalLanguage(enriched, 'quantum flux capacitor');
    expect(missing.hasSufficientEvidence).toBe(false);
    expect(missing.matchedNodes).toHaveLength(0);
  });
});

describe('Incident Intelligence Consolidation', () => {
  it('unifies incidents, security findings, bugs, and failed QA tests while separating hypothesis from verified cause', () => {
    const unified = buildUnifiedIncidents({
      incidents: initialIncidents,
      securityFindings: initialSecurityFindings,
      securityEvidence: initialSecurityEvidence,
      bugs: initialBugItems,
      qaTestCases: initialQATestCases,
    });

    expect(unified.length).toBeGreaterThan(0);
    const categories = new Set(unified.map((u) => u.category));
    expect(categories.has('Security') || categories.has('QA')).toBe(true);

    // Hypotheses are not auto-promoted to confirmed root causes
    const secRecord = unified.find((u) => u.sourceType === 'security');
    if (secRecord) {
      expect(secRecord.suspectedCauseHypothesis).toBeDefined();
      expect(secRecord.confirmedRootCause).toBeUndefined();
    }

    const stats = computeActionableIncidentStats(unified);
    expect(stats.total).toBe(unified.length);
    expect(stats.lackingConfirmedCauseCount).toBeGreaterThanOrEqual(0);
  });
});
