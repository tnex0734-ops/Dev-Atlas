// Authentic PM hackathon fixtures matching docs/11_PM_DEMO_RUNBOOK.md and Devatless_Expansion_Kit_v2/demo-data.
// Contains zero placeholder .invalid URLs; uses verified official Linear/Notion public changelog URLs.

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
  'Source-backed demo fixture — not a live fetch. Pre-curated from official Linear and Notion release pages.';

export const COMPETITOR_WATCHLIST_SEED: CompetitorWatchlistItem[] = [
  {
    id: 'COMP-LINEAR-DEMO',
    name: 'Linear',
    category: 'Product development and issue management',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-LINEAR-CHANGELOG',
        kind: 'official-changelog',
        url: 'https://linear.app/changelog',
        label: 'Linear official changelog',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T06:30:00Z',
        robotsPolicyNote: 'Public official changelog page; snapshot captured as demo fixture.',
      },
    ],
    events: [
      {
        eventId: 'EVT-LINEAR-SIGNALS-2026-12-17',
        competitorId: 'COMP-LINEAR-DEMO',
        competitorName: 'Linear',
        publishedAt: '2026-12-17',
        capturedAt: '2026-12-26T06:30:00Z',
        category: 'customer-feedback-intelligence',
        title: 'Signals (Preview)',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official changelog describes identifying recurring customer problems across feedback and opening the original conversations.',
        previousSnapshotExcerpt:
          'Customer requests tracked manually inside triage inbox without grouped signal clustering.',
        currentSnapshotExcerpt:
          'Signals (Preview): automatically surfaces recurring customer problems across intake feedback and links back to original threads.',
        contentHash: 'sha-linear-signals-20261217',
        sourceUrl: 'https://linear.app/changelog',
        sourceTitle: 'Linear Changelog',
        interpretation:
          'This strengthens the feedback-to-product-planning workflow; potential overlap with Devatless Feedback Intelligence.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
      {
        eventId: 'EVT-LINEAR-DOCS-2026-12-03',
        competitorId: 'COMP-LINEAR-DEMO',
        competitorName: 'Linear',
        publishedAt: '2026-12-03',
        capturedAt: '2026-12-26T06:30:00Z',
        category: 'documentation-and-workflows',
        title: 'Linear Documents',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official changelog describes keeping specs, plans and decisions alongside projects, with automations to keep documents current.',
        previousSnapshotExcerpt: 'Project overviews supported short markdown descriptions linked externally.',
        currentSnapshotExcerpt:
          'Linear Documents keeps specs, plans, and project decisions alongside execution work with automation hooks.',
        contentHash: 'sha-linear-docs-20261203',
        sourceUrl: 'https://linear.app/changelog/2026-12-03-linear-documents',
        sourceTitle: 'Linear Documents — Changelog',
        interpretation:
          'Signals growing demand for documentation that stays connected to project work.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
  {
    id: 'COMP-NOTION-DEMO',
    name: 'Notion',
    category: 'Workspace and documentation',
    following: true,
    digestFrequency: 'weekly',
    sources: [
      {
        sourceId: 'SRC-NOTION-RELEASES',
        kind: 'official-release-page',
        url: 'https://www.notion.com/releases',
        label: 'Notion official releases',
        status: 'source-backed-demo-fixture',
        lastCheckedAt: '2026-12-26T06:30:00Z',
        robotsPolicyNote: 'Public official release page; snapshot captured as demo fixture.',
      },
    ],
    events: [
      {
        eventId: 'EVT-NOTION-CUSTOMBLOCKS-2026-12-16',
        competitorId: 'COMP-NOTION-DEMO',
        competitorName: 'Notion',
        publishedAt: '2026-12-16',
        capturedAt: '2026-12-26T06:30:00Z',
        category: 'extensibility',
        title: 'Custom Blocks (Beta)',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official release page describes custom blocks, database views and full-screen pages powered by workspace data.',
        previousSnapshotExcerpt: 'Standard embeds and read-only view blocks for third-party content.',
        currentSnapshotExcerpt:
          'Custom Blocks (Beta) lets workspaces render custom interactive views and full-screen pages over workspace records.',
        contentHash: 'sha-notion-blocks-20261216',
        sourceUrl: 'https://www.notion.com/releases',
        sourceTitle: 'Notion — What’s New',
        interpretation:
          'Extensible workspace interfaces may increase the expectation for custom internal tools.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
      {
        eventId: 'EVT-NOTION-NOTETAKER-2026-12-01',
        competitorId: 'COMP-NOTION-DEMO',
        competitorName: 'Notion',
        publishedAt: '2026-12-01',
        capturedAt: '2026-12-26T06:30:00Z',
        category: 'meeting-intelligence-and-memory',
        title: 'Notion Notetaker',
        classification: 'confirmed',
        evidenceExcerpt:
          'Official release page describes meeting notes integrated with workspace knowledge and longer-term team memory.',
        previousSnapshotExcerpt: 'Manual meeting note pages without integrated team memory linking.',
        currentSnapshotExcerpt:
          'Notion Notetaker connects meeting transcripts and action takeaways directly with team knowledge pages.',
        contentHash: 'sha-notion-notetaker-20261201',
        sourceUrl: 'https://www.notion.com/releases',
        sourceTitle: 'Notion — What’s New',
        interpretation:
          'Meeting capture is increasingly connected to reusable team knowledge, an adjacent product direction for Devatless.',
        interpretationLabel: 'AI/product interpretation — not a source fact',
        confidence: 'high',
        reviewState: 'unreviewed',
        fixtureOnly: true,
      },
    ],
  },
];
