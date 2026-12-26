// Authentic PostHog market intelligence & competitor fallback snapshots
// paired with live /api/market/live GitHub API fetching (PostHog/posthog + GrowthBook, Mixpanel, Amplitude, Plausible, LaunchDarkly).
// Contains zero placeholder .invalid URLs; keeps 18-row synthetic CSV fixture for CSV importer verification.

import { CompetitorWatchlistItem } from '../types/expansionTypes';

export const DEMO_PRODUCT_FEEDBACK_CSV = `feedback_id,source,created_at,app_version,text,expected_demo_topic,rating,source_url
FB-DEMO-001,Synthetic in-app feedback,2026-12-03,4.2.1,Search filters reset after returning from a detail page,Navigation state,2,
FB-DEMO-002,Synthetic support example,2026-12-04,4.2.1,I have to re-enter my filters when I navigate back,Navigation state,,
FB-DEMO-003,Synthetic in-app feedback,2026-12-05,4.2.1,The selected project changes when I switch between roles,Role and project continuity,2,
FB-DEMO-004,Synthetic in-app feedback,2026-12-07,4.2.1,Please keep my selected tab after I open a task and return,Navigation state,3,
FB-DEMO-005,Synthetic support example,2026-12-08,4.2.2,Filters are cleared when I move between the list and a record,Navigation state,2,
FB-DEMO-006,Synthetic in-app feedback,2026-12-09,4.2.2,I cannot tell whether my upload finished,Upload status,2,
FB-DEMO-007,Synthetic support example,2026-12-10,4.2.2,Please show progress for large file uploads,Upload status,,
FB-DEMO-008,Synthetic in-app feedback,2026-12-11,4.2.2,The upload looked stuck even though it eventually completed,Upload status,2,
FB-DEMO-009,Synthetic in-app feedback,2026-12-12,4.2.2,I need a clear message when an upload fails and a retry option,Upload status,3,
FB-DEMO-010,Synthetic in-app feedback,2026-12-13,4.2.2,The meeting summary is useful but action owners are not obvious,Meeting follow-up,3,
FB-DEMO-011,Synthetic support example,2026-12-14,4.2.2,I cannot see which transcript line supports this decision,Meeting follow-up,2,
FB-DEMO-012,Synthetic in-app feedback,2026-12-15,4.2.2,Please let me approve meeting decisions before updating project docs,Meeting follow-up,4,
FB-DEMO-013,Synthetic in-app feedback,2026-12-16,4.2.2,It is difficult to find the latest architecture decision,Documentation discovery,2,
FB-DEMO-014,Synthetic support example,2026-12-17,4.2.2,The API authentication guidance is buried in the docs,Documentation discovery,3,
FB-DEMO-015,Synthetic in-app feedback,2026-12-18,4.2.2,Search should show which document a result came from,Documentation discovery,3,
FB-DEMO-016,Synthetic in-app feedback,2026-12-19,4.2.2,The GitHub connection status is unclear after reconnecting,Integration status,2,
FB-DEMO-017,Synthetic support example,2026-12-20,4.2.2,Please show when the last successful sync happened,Integration status,3,
FB-DEMO-018,Synthetic in-app feedback,2026-12-21,4.2.2,The new onboarding guide made setup much easier,Onboarding,5,`;

export interface FeedbackConnectorPolicy {
  id: string;
  name: string;
  status: 'Available' | 'Setup needed' | 'Restricted';
  detail: string;
  rateLimitNote: string;
}

export const PM_FEEDBACK_CONNECTOR_REGISTRY: FeedbackConnectorPolicy[] = [
  {
    id: 'csv-upload',
    name: 'CSV / Authorised Export Upload',
    status: 'Available',
    detail: 'Always works locally with column mapping, duplicate detection, and provenance retention.',
    rateLimitNote: 'Client-side batch processing (unlimited local imports)',
  },
  {
    id: 'app-store-connect',
    name: 'Apple App Store Connect Reviews API',
    status: 'Setup needed',
    detail: 'Requires App Store Connect API key + JWT issuer scopes for authorised org apps.',
    rateLimitNote: 'Official Apple REST API quota respected',
  },
  {
    id: 'google-play-api',
    name: 'Google Play Developer Reviews API',
    status: 'Setup needed',
    detail: 'Requires Android Publisher OAuth scope (androidpublisher) for managed apps.',
    rateLimitNote: 'Official Google Play Developer quota respected',
  },
  {
    id: 'public-rss',
    name: 'Public Release Notes / Support RSS Feeds',
    status: 'Available',
    detail: 'Requires explicit public RSS/Atom URL; checks robots/rate-limit policy.',
    rateLimitNote: 'Polite interval polling only (no crawler/scraper)',
  },
  {
    id: 'reddit-api',
    name: 'Reddit Customer Discussions',
    status: 'Restricted',
    detail: 'Commercial Reddit API access requires active API permission/contract. Scraping disallowed.',
    rateLimitNote: 'Blocked without commercial API agreement',
  },
];

export const COMPETITOR_DEMO_FIXTURE_NOTICE =
  'Official public release monitoring for PostHog competitors (GrowthBook, Mixpanel, Amplitude, Plausible, LaunchDarkly).';

export const COMPETITOR_WATCHLIST_SEED: CompetitorWatchlistItem[] = [
  {
    id: 'COMP-GROWTHBOOK',
    name: 'GrowthBook',
    category: 'Feature Flags & Experimentation Platform',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-COMP-GROWTHBOOK',
        kind: 'github-releases',
        url: 'https://github.com/growthbook/growthbook/releases',
        label: 'growthbook/growthbook Official Releases',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T21:30:00Z',
        robotsPolicyNote: 'Public GitHub Releases API queried with User-Agent attribution.',
      },
    ],
    events: [
      {
        eventId: 'EVT-GROWTHBOOK-V5-2-2',
        competitorId: 'COMP-GROWTHBOOK',
        competitorName: 'GrowthBook',
        publishedAt: '2026-12-16',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'experimentation-and-feature-flags',
        title: 'GrowthBook v5.2.2',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official GitHub release growthbook/growthbook v5.2.2 published Dec 16, 2026 covering experimentation SDK evaluation and feature rule management.',
        previousSnapshotExcerpt:
          'GrowthBook v5.2.1 (Nov 16, 2026) baseline flag evaluation release.',
        currentSnapshotExcerpt:
          'GrowthBook v5.2.2 release published via GitHub Releases with updated experimentation rule checks.',
        contentHash: 'gh-growthbook-v5.2.2',
        sourceUrl: 'https://github.com/growthbook/growthbook/releases/tag/v5.2.2',
        sourceTitle: 'GrowthBook v5.2.2 — GitHub Releases',
        interpretation:
          'Direct open-source feature flag & warehouse-native experimentation overlap with PostHog Feature Flags & Experiments (#14796).',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
      {
        eventId: 'EVT-GROWTHBOOK-V5-2-0',
        competitorId: 'COMP-GROWTHBOOK',
        competitorName: 'GrowthBook',
        publishedAt: '2026-11-03',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'feature-and-sdk-launch',
        title: 'GrowthBook v5.2.0 — Interleaving Experiments (Beta)',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official GitHub release growthbook/growthbook v5.2.0 published Nov 03, 2026 launching Interleaving Experiments (beta) for search and ranking evaluation.',
        contentHash: 'gh-growthbook-v5.2.0',
        sourceUrl: 'https://github.com/growthbook/growthbook/releases/tag/v5.2.0',
        sourceTitle: 'GrowthBook v5.2.0 — GitHub Releases',
        interpretation:
          'Major experimentation launch differentiating GrowthBook search/ranking testing prior to subsequent security patch releases v5.2.1 and v5.2.2.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
  {
    id: 'COMP-MIXPANEL',
    name: 'Mixpanel',
    category: 'Product Analytics & Session Replay',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-COMP-MIXPANEL',
        kind: 'github-releases',
        url: 'https://github.com/mixpanel/mixpanel-js/releases',
        label: 'mixpanel/mixpanel-js Official Releases',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T21:30:00Z',
        robotsPolicyNote: 'Public GitHub Releases API queried with User-Agent attribution.',
      },
    ],
    events: [
      {
        eventId: 'EVT-MIXPANEL-V2-88-0',
        competitorId: 'COMP-MIXPANEL',
        competitorName: 'Mixpanel',
        publishedAt: '2026-12-21',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'sdk-and-session-replay',
        title: 'Security hardening and session recording fixes (v2.88.0)',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official mixpanel-js v2.88.0 release (Dec 21, 2026) ships security hardening and session recording fixes following v2.87.0 CNIL consent exemption and visual experiment targeting.',
        previousSnapshotExcerpt:
          'mixpanel-js v2.87.0 (Dec 02, 2026): CNIL consent exemption and visual experiment targeting.',
        currentSnapshotExcerpt:
          'mixpanel-js v2.88.0: security hardening and session recording reliability patches.',
        contentHash: 'gh-mixpanel-js-v2.88.0',
        sourceUrl: 'https://github.com/mixpanel/mixpanel-js/releases/tag/v2.88.0',
        sourceTitle: 'Mixpanel JS SDK v2.88.0 — GitHub Releases',
        interpretation:
          'Relevant comparison for PostHog Web Analytics, Session Replay, and Privacy compliance (#30826 / #83413).',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
      {
        eventId: 'EVT-MIXPANEL-V2-87-0',
        competitorId: 'COMP-MIXPANEL',
        competitorName: 'Mixpanel',
        publishedAt: '2026-12-02',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'feature-and-sdk-launch',
        title: 'CNIL consent exemption & visual experiment targeting (v2.87.0)',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official mixpanel-js v2.87.0 release (Dec 02, 2026) adds consent_mode: "exempt" for CNIL audience-measurement exemption and visual experiment targeting.',
        contentHash: 'gh-mixpanel-js-v2.87.0',
        sourceUrl: 'https://github.com/mixpanel/mixpanel-js/releases/tag/v2.87.0',
        sourceTitle: 'Mixpanel JS SDK v2.87.0 — GitHub Releases',
        interpretation:
          'Low-friction European privacy opt-in posture strengthens Mixpanel enterprise adoption ahead of v2.88.0 security hardening.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
  {
    id: 'COMP-AMPLITUDE',
    name: 'Amplitude',
    category: 'Digital Analytics & Session Replay',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-COMP-AMPLITUDE',
        kind: 'github-releases',
        url: 'https://github.com/amplitude/Amplitude-TypeScript/releases',
        label: 'amplitude/Amplitude-TypeScript Official Releases',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T21:30:00Z',
        robotsPolicyNote: 'Public GitHub Releases API queried with User-Agent attribution.',
      },
    ],
    events: [
      {
        eventId: 'EVT-AMPLITUDE-UNIFIED-1-3-8',
        competitorId: 'COMP-AMPLITUDE',
        competitorName: 'Amplitude',
        publishedAt: '2026-12-23',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'unified-telemetry-sdk',
        title: '@amplitude/unified@1.3.8 & @amplitude/session-replay-browser@1.56.1',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official Amplitude-TypeScript repository published @amplitude/unified@1.3.8 and @amplitude/session-replay-browser@1.56.1 on Dec 23, 2026.',
        previousSnapshotExcerpt: 'Separate analytics & replay browser packages prior to unified@1.3.8.',
        currentSnapshotExcerpt: 'Coordinated unified SDK + session replay browser package updates shipped Dec 23, 2026.',
        contentHash: 'gh-amplitude-ts-1.3.8',
        sourceUrl: 'https://github.com/amplitude/Amplitude-TypeScript/releases',
        sourceTitle: 'Amplitude TypeScript SDK Releases',
        interpretation:
          'Amplitude continues bundling analytics + session replay in one SDK footprint, directly competing with PostHog JS bundle adoption.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'medium',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
  {
    id: 'COMP-PLAUSIBLE',
    name: 'Plausible Analytics',
    category: 'Privacy-First Web Analytics',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-COMP-PLAUSIBLE',
        kind: 'github-releases',
        url: 'https://github.com/plausible/analytics/releases',
        label: 'plausible/analytics Official Releases',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T21:30:00Z',
        robotsPolicyNote: 'Public GitHub Releases API queried with User-Agent attribution.',
      },
    ],
    events: [
      {
        eventId: 'EVT-PLAUSIBLE-V3-2-2',
        competitorId: 'COMP-PLAUSIBLE',
        competitorName: 'Plausible Analytics',
        publishedAt: '2026-11-23',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'open-source-analytics',
        title: 'Plausible Analytics v3.2.2',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official plausible/analytics release v3.2.2 shipped Nov 23, 2026 on GitHub for self-hosted and cloud privacy-focused analytics.',
        contentHash: 'gh-plausible-v3.2.2',
        sourceUrl: 'https://github.com/plausible/analytics/releases/tag/v3.2.2',
        sourceTitle: 'Plausible Analytics v3.2.2 — GitHub Releases',
        interpretation:
          'Benchmark for lightweight self-hosted web analytics upgrades alongside PostHog self-hosted migration feedback (#40845).',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'medium',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
      {
        eventId: 'EVT-PLAUSIBLE-V3-2-0',
        competitorId: 'COMP-PLAUSIBLE',
        competitorName: 'Plausible Analytics',
        publishedAt: '2026-01-26',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'feature-and-sdk-launch',
        title: 'Plausible Analytics v3.2.0 — Limit to segment for shared links',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official plausible/analytics v3.2.0 release (Jan 26, 2026) shipped "Limit to segment" for shared dashboard links and fixed a tracker script bug from v3.1.0.',
        contentHash: 'gh-plausible-v3.2.0',
        sourceUrl: 'https://github.com/plausible/analytics/releases/tag/v3.2.0',
        sourceTitle: 'Plausible Analytics v3.2.0 — GitHub Releases',
        interpretation:
          'Complements PostHog B2B2C shared-dashboard demand (#14330), whereas Plausible v3.2.2 addressed a critical self-hosted RCE patch (GHSA-g297-gc38-5wjr).',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
  {
    id: 'COMP-LAUNCHDARKLY',
    name: 'LaunchDarkly',
    category: 'Enterprise Feature Management SDK',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-COMP-LAUNCHDARKLY',
        kind: 'github-releases',
        url: 'https://github.com/launchdarkly/js-client-sdk/releases',
        label: 'launchdarkly/js-client-sdk Official Releases',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T21:30:00Z',
        robotsPolicyNote: 'Public GitHub Releases API queried with User-Agent attribution.',
      },
    ],
    events: [
      {
        eventId: 'EVT-LAUNCHDARKLY-3-9-7',
        competitorId: 'COMP-LAUNCHDARKLY',
        competitorName: 'LaunchDarkly',
        publishedAt: '2026-11-20',
        capturedAt: '2026-12-26T21:30:00Z',
        category: 'feature-flags',
        title: 'LaunchDarkly JS Client SDK v3.9.7',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official launchdarkly/js-client-sdk release 3.9.7 published Nov 20, 2026 on GitHub.',
        contentHash: 'gh-launchdarkly-js-3.9.7',
        sourceUrl: 'https://github.com/launchdarkly/js-client-sdk/releases/tag/3.9.7',
        sourceTitle: 'LaunchDarkly JS SDK 3.9.7 — GitHub Releases',
        interpretation:
          'Reference SDK benchmark for deterministic flag override scaling vs PostHog #16885.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'medium',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
];
