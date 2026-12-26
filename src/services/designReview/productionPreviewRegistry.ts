// ProductionPreviewRegistry: maps Figma fileKey/nodeId pairs to distinct, interactive
// DevAtlas production-preview components (never duplicating the left Figma iframe/screenshot).

import {
  DesignReviewPin,
  ProductionPreviewMapping,
} from '../../types/expansionTypes';
import { toRestApiNodeId } from './figmaUrlService';

export const SEEDED_SPOTIFY_MIX_PREVIEW: ProductionPreviewMapping = {
  id: 'spotify-mix-mobile',
  title: 'Spotify Mix — Mobile Playlist Screen',
  route: '/demo/spotify-mix',
  figmaFileKeys: ['RNsq1KmSm8tEiNfECWmwNd'],
  nodeIds: ['0-1', '0:1'],
  mode: 'demo-fixture',
  label: 'DEMO PRODUCTION PREVIEW',
  viewport: { width: 390, height: 844 },
  fixtureComponentKey: 'spotify-mix-mobile',
  discrepancies: [],
};

export const SEEDED_CANDIDATE_WORKSPACE_PREVIEW: ProductionPreviewMapping = {
  id: 'candidate-workspace',
  title: 'Candidate Workspace — Desktop Review',
  route: '/demo/candidate-workspace',
  figmaFileKeys: ['DEMO_FILE_KEY'],
  nodeIds: ['1-1', '1:1', '5-3', '5:3'],
  mode: 'demo-fixture',
  label: 'DEMO PRODUCTION PREVIEW',
  viewport: { width: 1440, height: 960 },
  fixtureComponentKey: 'candidate-workspace',
  discrepancies: [
    {
      id: 'PIN-001',
      title: 'Primary CTA vertical alignment offset',
      detail:
        'The primary "Request Missing Document" button sits lower than the Figma frame footer spec; align vertical spacing with card header/footer.',
      severity: 'major',
    },
    {
      id: 'PIN-002',
      title: 'Missing helper text below completeness checklist',
      detail:
        'The Figma spec shows guidance copy under required checklist items ("Accepted: PDF/DOCX up to 10 MB"); omitted in current preview.',
      severity: 'minor',
    },
  ],
};

export const SEEDED_STREAMFLOW_CHECKOUT_PREVIEW: ProductionPreviewMapping = {
  id: 'streamflow-checkout',
  title: 'StreamFlow VIP Pass — Biometric Checkout Sheet',
  route: '/demo/validation-checkout',
  figmaFileKeys: ['fig-core-system-2026'],
  nodeIds: ['2-14', '2:14'],
  mode: 'demo-fixture',
  label: 'DEMO PRODUCTION PREVIEW',
  viewport: { width: 1280, height: 820 },
  fixtureComponentKey: 'streamflow-checkout',
  discrepancies: [
    {
      id: 'SF-DISC-01',
      title: 'Primary pay button height 38px vs 48px spec',
      detail: 'Touch target currently renders py-2.5 (38px) instead of 48px accessible minimum.',
      severity: 'major',
    },
  ],
};

export const DEMO_FIGMA_DEFAULT_PINS: DesignReviewPin[] = [
  {
    id: 'PIN-001',
    reviewId: 'REV-DEMO-001',
    nodeId: '1-1',
    x: 0.72,
    y: 0.31,
    viewport: 'desktop',
    severity: 'major',
    status: 'open',
    comment:
      'The primary action is lower than the Figma frame. Align its vertical position with the form footer.',
    author: 'Demo Designer',
    timestamp: '2026-12-26T06:00:00Z',
    commentOrigin: 'devatless-only',
    linkedTaskId: 'TASK-DEMO-001',
  },
  {
    id: 'PIN-002',
    reviewId: 'REV-DEMO-001',
    x: 0.22,
    y: 0.63,
    nodeId: '1-1',
    viewport: 'desktop',
    severity: 'minor',
    status: 'open',
    comment: 'The helper text is missing from the production preview.',
    author: 'Demo Designer',
    timestamp: '2026-12-26T06:05:00Z',
    commentOrigin: 'devatless-only',
  },
];

const REGISTRY_ENTRIES: ProductionPreviewMapping[] = [
  SEEDED_SPOTIFY_MIX_PREVIEW,
  SEEDED_CANDIDATE_WORKSPACE_PREVIEW,
  SEEDED_STREAMFLOW_CHECKOUT_PREVIEW,
];

export const ProductionPreviewRegistry = {
  listMappings(): ProductionPreviewMapping[] {
    return REGISTRY_ENTRIES;
  },

  getById(id: string): ProductionPreviewMapping | null {
    return REGISTRY_ENTRIES.find((m) => m.id === id) || null;
  },

  resolveForFigmaTarget(fileKey: string, nodeId?: string): ProductionPreviewMapping | null {
    const normalizedFileKey = fileKey.trim().toLowerCase();
    const normalizedNode = nodeId ? toRestApiNodeId(nodeId).toLowerCase() : undefined;

    for (const entry of REGISTRY_ENTRIES) {
      const fileMatch = entry.figmaFileKeys.some((k) => k.toLowerCase() === normalizedFileKey);
      if (!fileMatch) continue;
      if (!normalizedNode) return entry;
      const nodeMatch = entry.nodeIds.some((n) => {
        try {
          return toRestApiNodeId(n).toLowerCase() === normalizedNode;
        } catch {
          return n.toLowerCase() === normalizedNode;
        }
      });
      if (nodeMatch) return entry;
    }
    return null;
  },
};
