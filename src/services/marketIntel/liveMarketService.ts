// Client service for live PostHog product telemetry/issues, competitor releases,
// and live Dev-Atlas repository commit metadata.

import { FeedbackItem, FeatureRequest } from '../../types';
import { CompetitorWatchlistItem } from '../../types/expansionTypes';
import { saveCompetitorWatchlist } from './competitorIntelService';

export interface LiveMarketPayload {
  targetProduct: string;
  liveFetched: boolean;
  capturedAt: string;
  posthogStatus: {
    indicator: string;
    description: string;
    updatedAt: string;
  } | null;
  npmWeeklyDownloads?: number | null;
  feedbackItems: FeedbackItem[];
  featureRequests: FeatureRequest[];
  competitorWatchlist: CompetitorWatchlistItem[];
  sourceErrors: string[];
}

export interface RepoCommitSummary {
  sha: string;
  shortSha: string;
  date: string;
  author: string;
  subject: string;
  url: string;
}

export interface LiveRepoSummaryPayload {
  repo: string;
  branch: string;
  headSha: string;
  shortSha: string;
  source: 'local-git' | 'github-live' | 'vercel-env' | 'fallback';
  capturedAt: string;
  commits: RepoCommitSummary[];
}

const MARKET_CACHE_KEY = 'devatlas_live_market_cache_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

export function getCachedLiveMarket(): LiveMarketPayload | null {
  try {
    const raw = sessionStorage.getItem(MARKET_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; payload: LiveMarketPayload };
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return parsed.payload;
  } catch {
    return null;
  }
}

export async function fetchLiveMarketIntel(forceRefresh = false): Promise<LiveMarketPayload | null> {
  if (!forceRefresh) {
    const cached = getCachedLiveMarket();
    if (cached && cached.liveFetched) return cached;
  }

  try {
    const resp = await fetch(`/api/market/live${forceRefresh ? '?refresh=1' : ''}`, {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as LiveMarketPayload;
    try {
      sessionStorage.setItem(MARKET_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), payload: data }));
    } catch {}
    return data;
  } catch {
    return null;
  }
}

/**
 * Merges live competitor releases into the local watchlist while preserving
 * user-added custom sources, following flags, digest settings, and human PM review states.
 */
export function mergeLiveCompetitorsIntoWatchlist(
  existing: CompetitorWatchlistItem[],
  liveItems: CompetitorWatchlistItem[]
): CompetitorWatchlistItem[] {
  if (!liveItems.length) return existing;

  const existingById = new Map(existing.map((c) => [c.id, c]));
  const mergedLive = liveItems.map((liveComp) => {
    const prev = existingById.get(liveComp.id);
    if (!prev) return liveComp;

    const prevEventsById = new Map(prev.events.map((e) => [e.eventId, e]));
    const mergedEvents =
      liveComp.events.length > 0
        ? liveComp.events.map((ev) => {
            const oldEv = prevEventsById.get(ev.eventId);
            return oldEv
              ? {
                  ...ev,
                  reviewState: oldEv.reviewState,
                  linkedInsightId: oldEv.linkedInsightId,
                  linkedPrdCode: oldEv.linkedPrdCode,
                }
              : ev;
          })
        : prev.events;

    const liveUrls = new Set(liveComp.sources.map((s) => s.url));
    const customSources = prev.sources.filter((s) => !liveUrls.has(s.url));

    return {
      ...liveComp,
      following: prev.following,
      digestFrequency: prev.digestFrequency,
      sources: [...liveComp.sources, ...customSources],
      events: mergedEvents,
    };
  });

  const liveIds = new Set(liveItems.map((l) => l.id));
  // Preserve any custom competitor explicitly added by PM (only exclude stale seed demo entries if live succeeded)
  const customCompetitors = existing.filter(
    (c) => !liveIds.has(c.id) && !c.id.endsWith('-DEMO')
  );

  const next = [...mergedLive, ...customCompetitors];
  saveCompetitorWatchlist(next);
  return next;
}

export async function fetchLiveRepoSummary(): Promise<LiveRepoSummaryPayload | null> {
  try {
    const resp = await fetch('/api/workspace/repo-summary', {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as LiveRepoSummaryPayload;
  } catch {
    return null;
  }
}
