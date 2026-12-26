// Vercel Serverless Function: GET /api/market/live
// Self-contained ESM handler fetching real public PostHog product feedback/issues/features
// and official public releases of PostHog's real competitors (GrowthBook, Mixpanel, Amplitude, Plausible, LaunchDarkly).

import type { IncomingMessage, ServerResponse } from 'node:http';

const COMPETITOR_REPOS = [
  {
    competitorId: 'COMP-GROWTHBOOK',
    competitorName: 'GrowthBook',
    category: 'Feature Flags & Experimentation Platform',
    repo: 'growthbook/growthbook',
    docsUrl: 'https://github.com/growthbook/growthbook/releases',
  },
  {
    competitorId: 'COMP-MIXPANEL',
    competitorName: 'Mixpanel',
    category: 'Product Analytics & Session Replay',
    repo: 'mixpanel/mixpanel-js',
    docsUrl: 'https://github.com/mixpanel/mixpanel-js/releases',
  },
  {
    competitorId: 'COMP-AMPLITUDE',
    competitorName: 'Amplitude',
    category: 'Digital Analytics & Session Replay',
    repo: 'amplitude/Amplitude-TypeScript',
    docsUrl: 'https://github.com/amplitude/Amplitude-TypeScript/releases',
  },
  {
    competitorId: 'COMP-PLAUSIBLE',
    competitorName: 'Plausible Analytics',
    category: 'Privacy-First Web Analytics',
    repo: 'plausible/analytics',
    docsUrl: 'https://github.com/plausible/analytics/releases',
  },
  {
    competitorId: 'COMP-LAUNCHDARKLY',
    competitorName: 'LaunchDarkly',
    category: 'Enterprise Feature Management SDK',
    repo: 'launchdarkly/js-client-sdk',
    docsUrl: 'https://github.com/launchdarkly/js-client-sdk/releases',
  },
] as const;

interface GitHubIssue {
  number: number;
  title: string;
  body?: string | null;
  html_url: string;
  created_at: string;
  comments: number;
  pull_request?: unknown;
  user?: { login?: string | null };
  labels?: Array<{ name?: string }>;
  reactions?: { total_count?: number };
}

interface GitHubRelease {
  tag_name: string;
  name?: string | null;
  body?: string | null;
  html_url: string;
  published_at?: string | null;
}

function sendJson(res: ServerResponse, status: number, payload: unknown, cacheControl = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function cleanExcerpt(raw: string | null | undefined, maxLen = 220): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*`_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 3).trim()}...`;
}

function inferProductArea(labels: string[], title: string): string {
  const hay = `${labels.join(' ')} ${title}`.toLowerCase();
  if (hay.includes('flag') || hay.includes('experiment')) return 'Feature Flags & Experiments';
  if (hay.includes('survey')) return 'Surveys';
  if (hay.includes('replay') || hay.includes('heatmap') || hay.includes('toolbar')) return 'Session Replay & Toolbar';
  if (hay.includes('access') || hay.includes('rbac') || hay.includes('auth') || hay.includes('api key')) return 'Auth & Access Control';
  if (hay.includes('insight') || hay.includes('analytics') || hay.includes('funnel')) return 'Product Analytics';
  if (hay.includes('migration') || hay.includes('self-host') || hay.includes('docker')) return 'Cloud & Self-Hosting';
  return 'PostHog Platform';
}

function buildGithubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'DevAtlas-MarketIntel/1.0',
    Accept: 'application/vnd.github+json',
  };
  const token = (process.env.GITHUB_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJsonWithTimeout<T>(url: string, headers: Record<string, string>, timeoutMs = 6500): Promise<{ ok: boolean; status: number; data?: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { headers, signal: controller.signal });
    if (!resp.ok) {
      return { ok: false, status: resp.status };
    }
    const data = (await resp.json()) as T;
    return { ok: true, status: resp.status, data };
  } catch {
    return { ok: false, status: 502 };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const reqUrl = new URL(req.url || '/api/market/live', 'http://localhost');
  const forceRefresh = reqUrl.searchParams.get('refresh') === '1';
  const cacheHeader = forceRefresh
    ? 'no-store'
    : 'public, s-maxage=1800, stale-while-revalidate=3600';

  const ghHeaders = buildGithubHeaders();
  const capturedAt = new Date().toISOString();
  const sourceErrors: string[] = [];

  const [bugsRes, featuresRes, statusRes, ...competitorResponses] = await Promise.all([
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog/issues?labels=bug&state=open&sort=comments&direction=desc&per_page=10',
      ghHeaders
    ),
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog/issues?labels=enhancement&state=open&sort=reactions-%2B1&direction=desc&per_page=8',
      ghHeaders
    ),
    fetchJsonWithTimeout<{ status?: { indicator?: string; description?: string }; page?: { updated_at?: string } }>(
      'https://www.posthogstatus.com/api/v2/summary.json',
      { 'User-Agent': 'DevAtlas-MarketIntel/1.0', Accept: 'application/json' }
    ),
    ...COMPETITOR_REPOS.map((comp) =>
      fetchJsonWithTimeout<GitHubRelease[]>(
        `https://api.github.com/repos/${comp.repo}/releases?per_page=2`,
        ghHeaders
      )
    ),
  ]);

  if (!bugsRes.ok) {
    sourceErrors.push(`PostHog/posthog bug issues request failed (HTTP ${bugsRes.status}).`);
  }
  if (!featuresRes.ok) {
    sourceErrors.push(`PostHog/posthog feature request query failed (HTTP ${featuresRes.status}).`);
  }

  const feedbackItems = (bugsRes.data || [])
    .filter((issue) => !issue.pull_request)
    .slice(0, 8)
    .map((issue) => {
      const labels = (issue.labels || []).map((l) => l.name || '').filter(Boolean);
      const reactions = issue.reactions?.total_count || 0;
      const votes = reactions + (issue.comments || 0);
      const area = inferProductArea(labels, issue.title);
      const excerpt = cleanExcerpt(issue.body, 220) || issue.title;
      return {
        id: `ph-issue-${issue.number}`,
        source: 'GitHub Issues' as const,
        userHandle: `@${issue.user?.login || 'community'}`,
        comment: `${issue.title} — ${excerpt}`,
        date: issue.created_at.slice(0, 10),
        sentiment: 'negative' as const,
        platform: 'Web' as const,
        appVersion: 'PostHog Cloud / OSS',
        upvotes: votes,
        aiSummary: `PostHog #${issue.number}: ${issue.title}`,
        aiKeyTakeaway: `${issue.comments} discussion comments, ${reactions} reactions in ${area}.`,
        aiRecommendedAction: `Review upstream reproduction details in PostHog issue #${issue.number}.`,
        severity: (votes >= 20 ? 'high' : 'medium') as 'high' | 'medium',
        impactScore: Math.min(96, Math.max(58, 55 + votes * 2)),
        affectedUsersEstimate: Math.max(25, votes * 14),
        productArea: area,
        tags: ['PostHog', ...labels.slice(0, 3)],
        sourceUrl: issue.html_url,
        externalRef: `PostHog/posthog#${issue.number}`,
      };
    });

  const featureRequests = (featuresRes.data || [])
    .filter((issue) => !issue.pull_request)
    .slice(0, 6)
    .map((issue) => {
      const labels = (issue.labels || []).map((l) => l.name || '').filter(Boolean);
      const reactions = issue.reactions?.total_count || 0;
      const area = inferProductArea(labels, issue.title);
      return {
        id: `ph-fr-${issue.number}`,
        title: issue.title,
        description: cleanExcerpt(issue.body, 190) || `Open community enhancement #${issue.number} on PostHog/posthog.`,
        requesterCount: Math.max(issue.comments || 0, reactions),
        category: area,
        targetQuarter: 'Open Community Request',
        status: 'Under Consideration' as const,
        originSource: `PostHog/posthog#${issue.number}`,
        sourceUrl: issue.html_url,
        externalRef: `PostHog/posthog#${issue.number}`,
      };
    });

  const competitorWatchlist = COMPETITOR_REPOS.map((comp, idx) => {
    const resp = competitorResponses[idx];
    if (!resp?.ok) {
      sourceErrors.push(`${comp.competitorName} releases fetch failed (HTTP ${resp?.status ?? 502}).`);
    }
    const releases = (resp?.data || []).slice(0, 2);
    return {
      id: comp.competitorId,
      name: comp.competitorName,
      category: comp.category,
      following: true,
      digestFrequency: 'weekly' as const,
      sources: [
        {
          sourceId: `SRC-${comp.competitorId}`,
          kind: 'github-releases' as const,
          url: comp.docsUrl,
          label: `${comp.repo} Official Releases`,
          status: (resp?.ok ? 'live-fetched' : 'rate-limited') as 'live-fetched' | 'rate-limited',
          lastCheckedAt: capturedAt,
          robotsPolicyNote: 'Public GitHub Releases API queried with User-Agent attribution.',
        },
      ],
      events: releases.map((rel) => {
        const publishedAt = rel.published_at ? rel.published_at.slice(0, 10) : null;
        const releaseTitle = (rel.name || rel.tag_name || 'Release').trim();
        const snippet = cleanExcerpt(rel.body, 220) || `Published release ${rel.tag_name} on ${comp.repo}.`;
        return {
          eventId: `LIVE-${comp.competitorId}-${rel.tag_name}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
          competitorId: comp.competitorId,
          competitorName: comp.competitorName,
          publishedAt,
          capturedAt,
          category: 'sdk-and-platform-release',
          title: releaseTitle,
          classification: 'confirmed' as const,
          evidenceExcerpt: snippet,
          contentHash: `gh-${comp.repo.replace('/', '-')}-${rel.tag_name}`,
          sourceUrl: rel.html_url,
          sourceTitle: `${comp.competitorName} ${rel.tag_name}`,
          interpretation: `Evaluate ${comp.competitorName} ${rel.tag_name} changelog against PostHog instrumentation and experimentation parity.`,
          interpretationLabel: 'AI/product interpretation — not a source fact',
          confidence: 'medium' as const,
          reviewState: 'unreviewed' as const,
          fixtureOnly: false,
        };
      }),
    };
  });

  const liveFetched = feedbackItems.length > 0 || competitorWatchlist.some((c) => c.events.length > 0);

  sendJson(
    res,
    200,
    {
      targetProduct: 'PostHog (PostHog/posthog)',
      liveFetched,
      capturedAt,
      posthogStatus: statusRes.ok
        ? {
            indicator: statusRes.data?.status?.indicator || 'none',
            description: statusRes.data?.status?.description || 'All Systems Operational',
            updatedAt: statusRes.data?.page?.updated_at || capturedAt,
          }
        : null,
      feedbackItems,
      featureRequests,
      competitorWatchlist,
      sourceErrors,
    },
    cacheHeader
  );
}
