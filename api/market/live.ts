// Vercel Serverless Function: GET /api/market/live
// Multi-source public telemetry & feedback aggregator for PostHog + 5 real PostHog competitors:
// 1. Apple App Store RSS (MiniHog PostHog Analytics client reviews, iOS ratings)
// 2. GitHub Issues across PostHog/posthog (Web/Cloud), PostHog/posthog-android (Android), PostHog/posthog-ios (iOS)
// 3. Hacker News Algolia API (real developer & founder discussions about PostHog)
// 4. Stack Overflow StackExchange API (tagged=posthog support threads)
// 5. PostHog Statuspage JSON + npmjs weekly posthog-js download volume
// 6. GitHub Releases for GrowthBook, Mixpanel, Amplitude, Plausible Analytics, LaunchDarkly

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
  closed_at?: string | null;
  state?: string;
  state_reason?: string | null;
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

interface AppleRssEntry {
  id?: { label?: string };
  author?: { name?: { label?: string } };
  'im:rating'?: { label?: string };
  'im:version'?: { label?: string };
  title?: { label?: string };
  content?: { label?: string };
  updated?: { label?: string };
  link?: { attributes?: { href?: string } };
}

interface HNAlgoliaHit {
  objectID: string;
  title?: string;
  author?: string;
  points?: number;
  num_comments?: number;
  created_at?: string;
  url?: string | null;
}

interface StackOverflowQuestion {
  question_id: number;
  title?: string;
  score?: number;
  answer_count?: number;
  link?: string;
  creation_date?: number;
  owner?: { display_name?: string };
}

function sendJson(res: ServerResponse, status: number, payload: unknown, cacheControl = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function cleanExcerpt(raw: string | null | undefined, maxLen = 210): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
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

async function fetchJsonWithTimeout<T>(url: string, headers: Record<string, string>, timeoutMs = 6000): Promise<{ ok: boolean; status: number; data?: T }> {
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
  const stdHeaders = { 'User-Agent': 'DevAtlas-MarketIntel/1.0', Accept: 'application/json' };
  const capturedAt = new Date().toISOString();
  const sourceErrors: string[] = [];

  const [
    coreBugsRes,
    resolvedBugsRes,
    androidIssuesRes,
    iosIssuesRes,
    featuresRes,
    appStoreRes,
    hnRes,
    soRes,
    statusRes,
    npmRes,
    ...competitorResponses
  ] = await Promise.all([
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog/issues?labels=bug&state=open&sort=comments&direction=desc&per_page=8',
      ghHeaders
    ),
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog/issues?labels=bug&state=closed&sort=comments&direction=desc&per_page=5',
      ghHeaders
    ),
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog-android/issues?state=open&sort=comments&direction=desc&per_page=4',
      ghHeaders
    ),
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog-ios/issues?state=open&sort=comments&direction=desc&per_page=4',
      ghHeaders
    ),
    fetchJsonWithTimeout<GitHubIssue[]>(
      'https://api.github.com/repos/PostHog/posthog/issues?labels=enhancement&state=open&sort=reactions-%2B1&direction=desc&per_page=6',
      ghHeaders
    ),
    fetchJsonWithTimeout<{ feed?: { entry?: AppleRssEntry[] } }>(
      'https://itunes.apple.com/us/rss/customerreviews/id=6477490339/json',
      stdHeaders
    ),
    fetchJsonWithTimeout<{ hits?: HNAlgoliaHit[] }>(
      'https://hn.algolia.com/api/v1/search?query=PostHog&tags=story&numericFilters=points%3E20&hitsPerPage=4',
      stdHeaders
    ),
    fetchJsonWithTimeout<{ items?: StackOverflowQuestion[] }>(
      'https://api.stackexchange.com/2.3/questions?order=desc&sort=activity&tagged=posthog&site=stackoverflow&pagesize=4',
      stdHeaders
    ),
    fetchJsonWithTimeout<{ status?: { indicator?: string; description?: string }; page?: { updated_at?: string } }>(
      'https://www.posthogstatus.com/api/v2/summary.json',
      stdHeaders
    ),
    fetchJsonWithTimeout<{ downloads?: number; start?: string; end?: string }>(
      'https://api.npmjs.org/downloads/point/last-week/posthog-js',
      stdHeaders
    ),
    ...COMPETITOR_REPOS.map((comp) =>
      fetchJsonWithTimeout<GitHubRelease[]>(
        `https://api.github.com/repos/${comp.repo}/releases?per_page=3`,
        ghHeaders
      )
    ),
  ]);

  if (!coreBugsRes.ok) sourceErrors.push(`PostHog/posthog bugs HTTP ${coreBugsRes.status}`);
  if (!resolvedBugsRes.ok) sourceErrors.push(`PostHog/posthog resolved HTTP ${resolvedBugsRes.status}`);
  if (!appStoreRes.ok) sourceErrors.push(`Apple App Store RSS HTTP ${appStoreRes.status}`);
  if (!hnRes.ok) sourceErrors.push(`Hacker News Algolia HTTP ${hnRes.status}`);
  if (!soRes.ok) sourceErrors.push(`StackOverflow API HTTP ${soRes.status}`);

  const appStoreItems = (appStoreRes.data?.feed?.entry || [])
    .slice(1, 7)
    .map((entry, idx) => {
      const ratingNum = Number(entry['im:rating']?.label || '4');
      const title = cleanExcerpt(entry.title?.label, 90) || 'App Store Review';
      const content = cleanExcerpt(entry.content?.label, 220) || title;
      const lower = `${title} ${content}`.toLowerCase();
      const mentionsFailure =
        lower.includes('unable to') ||
        lower.includes('nothing happens') ||
        lower.includes('does not work') ||
        lower.includes('could not proceed') ||
        lower.includes('invalid');
      const sentiment: 'positive' | 'neutral' | 'negative' =
        ratingNum <= 2 ? 'negative' : ratingNum >= 4 && !mentionsFailure ? 'positive' : 'neutral';
      const author = entry.author?.name?.label || `ios_user_${idx + 1}`;
      return {
        id: `ph-appstore-${entry.id?.label || idx + 1}`,
        source: 'App Store' as const,
        userHandle: `@${author.replace(/\s+/g, '')}`,
        rating: ratingNum,
        comment: `${title} — ${content}`,
        date: (entry.updated?.label || capturedAt).slice(0, 10),
        sentiment,
        platform: 'iOS' as const,
        appVersion: `MiniHog v${entry['im:version']?.label || '1.0.6'}`,
        upvotes: Math.max(4, ratingNum * 6),
        aiSummary: `App Store (${ratingNum}★): ${title}`,
        severity: (ratingNum <= 2 ? 'high' : mentionsFailure ? 'medium' : 'low') as 'high' | 'medium' | 'low',
        impactScore: ratingNum <= 2 ? 82 : mentionsFailure ? 74 : 65,
        affectedUsersEstimate: 75,
        productArea: 'iOS Mobile Client (MiniHog)',
        tags: ['App Store', 'PostHog', 'iOS'],
        sourceUrl: entry.link?.attributes?.href || 'https://apps.apple.com/us/app/id6477490339',
        externalRef: 'App Store #6477490339',
      };
    });

  const resolvedGithubItems = (resolvedBugsRes.data || [])
    .filter((issue) => !issue.pull_request && (!issue.state_reason || issue.state_reason === 'completed'))
    .slice(0, 2)
    .map((issue) => {
      const labels = (issue.labels || []).map((l) => l.name || '').filter(Boolean);
      const reactions = issue.reactions?.total_count || 0;
      const votes = Math.max(10, reactions + (issue.comments || 0));
      const closedDate = (issue.closed_at || issue.created_at).slice(0, 10);
      return {
        id: `ph-resolved-${issue.number}`,
        source: 'GitHub Issues' as const,
        userHandle: `@${issue.user?.login || 'community'}`,
        rating: 5,
        comment: `Resolved Fix (#${issue.number}): ${issue.title} — Completed & closed on ${closedDate} (${issue.comments} discussion comments).`,
        date: closedDate,
        sentiment: 'positive' as const,
        platform: 'Web' as const,
        appVersion: 'PostHog Resolved',
        upvotes: votes,
        aiSummary: `Resolved Fix #${issue.number}: ${issue.title}`,
        severity: 'low' as const,
        impactScore: Math.min(92, Math.max(66, 58 + Math.round((issue.comments || 10) / 2))),
        affectedUsersEstimate: Math.max(80, votes * 6),
        productArea: inferProductArea(labels, issue.title),
        tags: ['PostHog', 'Resolved Fix', ...labels.slice(0, 1)],
        sourceUrl: issue.html_url,
        externalRef: `PostHog/posthog#${issue.number}`,
      };
    });

  const coreGithubItems = (coreBugsRes.data || [])
    .filter((issue) => !issue.pull_request)
    .slice(0, 5)
    .map((issue) => {
      const labels = (issue.labels || []).map((l) => l.name || '').filter(Boolean);
      const reactions = issue.reactions?.total_count || 0;
      const votes = reactions + (issue.comments || 0);
      const area = inferProductArea(labels, issue.title);
      return {
        id: `ph-issue-${issue.number}`,
        source: 'GitHub Issues' as const,
        userHandle: `@${issue.user?.login || 'community'}`,
        comment: `${issue.title} — ${cleanExcerpt(issue.body, 190) || issue.title}`,
        date: issue.created_at.slice(0, 10),
        sentiment: 'negative' as const,
        platform: (area === 'Cloud & Self-Hosting' || area === 'Auth & Access Control'
          ? 'Backend / Cloud'
          : 'Web') as 'Backend / Cloud' | 'Web',
        appVersion: 'PostHog Cloud / OSS',
        upvotes: votes,
        aiSummary: `PostHog #${issue.number}: ${issue.title}`,
        severity: (votes >= 20 ? 'high' : 'medium') as 'high' | 'medium',
        impactScore: Math.min(96, Math.max(58, 55 + votes * 2)),
        affectedUsersEstimate: Math.max(40, votes * 14),
        productArea: area,
        tags: ['PostHog', ...labels.slice(0, 2)],
        sourceUrl: issue.html_url,
        externalRef: `PostHog/posthog#${issue.number}`,
      };
    });

  const androidSdkItems = (androidIssuesRes.data || [])
    .filter((issue) => !issue.pull_request)
    .slice(0, 2)
    .map((issue) => {
      const votes = (issue.reactions?.total_count || 0) + (issue.comments || 0);
      return {
        id: `ph-issue-android-${issue.number}`,
        source: 'GitHub Issues' as const,
        userHandle: `@${issue.user?.login || 'android_dev'}`,
        comment: `${issue.title} — ${cleanExcerpt(issue.body, 180) || issue.title}`,
        date: issue.created_at.slice(0, 10),
        sentiment: 'negative' as const,
        platform: 'Android' as const,
        appVersion: 'posthog-android',
        upvotes: votes,
        aiSummary: `Android SDK #${issue.number}: ${issue.title}`,
        severity: 'high' as const,
        impactScore: 84,
        affectedUsersEstimate: Math.max(60, votes * 18),
        productArea: 'Android Mobile SDK',
        tags: ['Android', 'PostHog SDK'],
        sourceUrl: issue.html_url,
        externalRef: `PostHog/posthog-android#${issue.number}`,
      };
    });

  const iosSdkItems = (iosIssuesRes.data || [])
    .filter((issue) => !issue.pull_request)
    .slice(0, 2)
    .map((issue) => {
      const votes = (issue.reactions?.total_count || 0) + (issue.comments || 0);
      return {
        id: `ph-issue-ios-${issue.number}`,
        source: 'GitHub Issues' as const,
        userHandle: `@${issue.user?.login || 'ios_dev'}`,
        comment: `${issue.title} — ${cleanExcerpt(issue.body, 180) || issue.title}`,
        date: issue.created_at.slice(0, 10),
        sentiment: 'negative' as const,
        platform: 'iOS' as const,
        appVersion: 'posthog-ios',
        upvotes: votes,
        aiSummary: `iOS SDK #${issue.number}: ${issue.title}`,
        severity: 'high' as const,
        impactScore: 80,
        affectedUsersEstimate: Math.max(45, votes * 12),
        productArea: 'iOS Mobile SDK',
        tags: ['iOS', 'PostHog SDK'],
        sourceUrl: issue.html_url,
        externalRef: `PostHog/posthog-ios#${issue.number}`,
      };
    });

  const hnItems = (hnRes.data?.hits || []).slice(0, 3).map((hit) => ({
    id: `ph-hn-${hit.objectID}`,
    source: 'Hacker News' as const,
    userHandle: `@${hit.author || 'hn_user'}`,
    rating: (hit.points || 0) > 200 ? 5 : 4,
    comment: `${hit.title || 'PostHog discussion'} (${hit.points || 0} points, ${hit.num_comments || 0} comments on Hacker News).`,
    date: (hit.created_at || capturedAt).slice(0, 10),
    sentiment: ((hit.title || '').toLowerCase().includes('attack') ? 'neutral' : 'positive') as 'neutral' | 'positive',
    platform: 'Web' as const,
    appVersion: 'Community',
    upvotes: hit.points || 0,
    aiSummary: `HN (${hit.points || 0} pts): ${hit.title || 'PostHog story'}`,
    severity: 'low' as const,
    impactScore: Math.min(95, Math.max(60, Math.round((hit.points || 50) / 4))),
    affectedUsersEstimate: (hit.num_comments || 10) * 6,
    productArea: 'Developer Community',
    tags: ['Hacker News', 'Community'],
    sourceUrl: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
    externalRef: `HN #${hit.objectID}`,
  }));

  const soItems = (soRes.data?.items || []).slice(0, 2).map((q) => {
    const title = cleanExcerpt(q.title, 130) || 'PostHog Question';
    return {
      id: `ph-so-${q.question_id}`,
      source: 'Stack Overflow' as const,
      userHandle: `@${(q.owner?.display_name || 'so_dev').replace(/\s+/g, '_')}`,
      comment: `${title} (${q.answer_count || 0} answers, score ${q.score || 0}).`,
      date: q.creation_date ? new Date(q.creation_date * 1000).toISOString().slice(0, 10) : capturedAt.slice(0, 10),
      sentiment: 'neutral' as const,
      platform: 'Cross-Platform' as const,
      appVersion: 'posthog-js',
      upvotes: Math.max(1, (q.score || 0) + (q.answer_count || 0)),
      aiSummary: `Stack Overflow: ${title}`,
      severity: 'medium' as const,
      impactScore: 65,
      affectedUsersEstimate: Math.max(30, (q.score || 1) * 20),
      productArea: 'SDK Integration Q&A',
      tags: ['Stack Overflow', 'SDK'],
      sourceUrl: q.link || `https://stackoverflow.com/questions/${q.question_id}`,
      externalRef: `SO #${q.question_id}`,
    };
  });

  const feedbackItems = [
    ...appStoreItems,
    ...resolvedGithubItems,
    ...androidSdkItems,
    ...iosSdkItems,
    ...hnItems,
    ...soItems,
    ...coreGithubItems,
  ];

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
        description: cleanExcerpt(issue.body, 190) || `Open enhancement #${issue.number} on PostHog/posthog.`,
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
      sourceErrors.push(`${comp.competitorName} releases HTTP ${resp?.status ?? 502}`);
    }
    const releases = (resp?.data || []).slice(0, 3);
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
        const snippet = cleanExcerpt(rel.body, 210) || `Published release ${rel.tag_name} on ${comp.repo}.`;
        const bodyLower = `${releaseTitle} ${snippet}`.toLowerCase();
        const isPatchOrFix =
          bodyLower.includes('security') ||
          bodyLower.includes('vulnerability') ||
          bodyLower.includes('cve-') ||
          bodyLower.includes('ghsa-') ||
          bodyLower.includes('bug fix') ||
          bodyLower.includes('fixes');
        return {
          eventId: `LIVE-${comp.competitorId}-${rel.tag_name}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
          competitorId: comp.competitorId,
          competitorName: comp.competitorName,
          publishedAt,
          capturedAt,
          category: isPatchOrFix ? 'security-and-bugfix-patch' : 'feature-and-sdk-launch',
          title: releaseTitle,
          classification: 'confirmed' as const,
          evidenceExcerpt: snippet,
          contentHash: `gh-${comp.repo.replace('/', '-')}-${rel.tag_name}`,
          sourceUrl: rel.html_url,
          sourceTitle: `${comp.competitorName} ${rel.tag_name}`,
          interpretation: `Evaluate ${comp.competitorName} ${rel.tag_name} against PostHog SDK, flag evaluation, and analytics parity.`,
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
      targetProduct: 'PostHog Multi-Source (App Store, GitHub, HN, Stack Overflow)',
      liveFetched,
      capturedAt,
      posthogStatus: statusRes.ok
        ? {
            indicator: statusRes.data?.status?.indicator || 'none',
            description: statusRes.data?.status?.description || 'All Systems Operational',
            updatedAt: statusRes.data?.page?.updated_at || capturedAt,
          }
        : null,
      npmWeeklyDownloads: npmRes.ok ? npmRes.data?.downloads || null : null,
      feedbackItems,
      featureRequests,
      competitorWatchlist,
      sourceErrors,
    },
    cacheHeader
  );
}
