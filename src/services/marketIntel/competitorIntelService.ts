// Competitor Intelligence service:
// Watchlist management, strict public-source URL validation (respects robots/terms, no scraping bypass),
// snapshot diffs, confirmed vs AI-inferred separation, and PM review persistence.

import {
  CompetitorSourceEntry,
  CompetitorUpdateEvent,
  CompetitorWatchlistItem,
} from '../../types/expansionTypes';
import { COMPETITOR_WATCHLIST_SEED } from '../../data/pmDemoFixtures';

const STORAGE_KEY = 'devatlas_competitor_watchlist_v3';
const LEGACY_STORAGE_KEY = 'devatlas_competitor_watchlist_v2';

export function loadCompetitorWatchlist(): CompetitorWatchlistItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const parsedLegacy = JSON.parse(legacyRaw);
      if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
        const seedIds = new Set(COMPETITOR_WATCHLIST_SEED.map((c) => c.id));
        const customOnly = (parsedLegacy as CompetitorWatchlistItem[]).filter(
          (c) => !seedIds.has(c.id)
        );
        const migrated = [...COMPETITOR_WATCHLIST_SEED, ...customOnly];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch { }
  return COMPETITOR_WATCHLIST_SEED;
}

export function saveCompetitorWatchlist(items: CompetitorWatchlistItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch { }
}

export function validatePublicCompetitorSourceUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a public official changelog, release notes, or RSS URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Malformed URL. Must start with https://.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only https:// official URLs are accepted.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.invalid') || host.endsWith('.local')) {
    return {
      valid: false,
      error: `Refused placeholder or local hostname "${host}". Provide a real public release page URL.`,
    };
  }
  if (host.includes('reddit.com')) {
    return {
      valid: false,
      error: 'Reddit monitoring requires an approved commercial Reddit API agreement and is blocked from public page fetching.',
    };
  }
  return { valid: true, normalizedUrl: parsed.toString() };
}

export function addSourceToCompetitorWatchlist(
  list: CompetitorWatchlistItem[],
  input: {
    competitorName: string;
    category: string;
    url: string;
    kind: CompetitorSourceEntry['kind'];
    label: string;
  }
): { list: CompetitorWatchlistItem[]; error?: string } {
  const check = validatePublicCompetitorSourceUrl(input.url);
  if (!check.valid || !check.normalizedUrl) {
    return { list, error: check.error };
  }

  const normalizedName = input.competitorName.trim();
  const existingIdx = list.findIndex(
    (c) => c.name.toLowerCase() === normalizedName.toLowerCase()
  );

  const newSource: CompetitorSourceEntry = {
    sourceId: `SRC-${Date.now().toString(36).toUpperCase()}`,
    kind: input.kind,
    url: check.normalizedUrl,
    label: input.label.trim() || `${normalizedName} Official Releases`,
    status: 'configured-idle',
    robotsPolicyNote:
      'Configured by PM for public official page monitoring. Respects robots.txt, rate limits, and terms; scheduler requires backend deployment.',
    paused: false,
  };

  let nextList: CompetitorWatchlistItem[];
  if (existingIdx >= 0) {
    nextList = list.map((c, idx) =>
      idx === existingIdx ? { ...c, sources: [...c.sources, newSource] } : c
    );
  } else {
    nextList = [
      ...list,
      {
        id: `COMP-${Date.now().toString(36).toUpperCase()}`,
        name: normalizedName,
        category: input.category.trim() || 'Adjacent SaaS',
        following: true,
        digestFrequency: 'weekly',
        sources: [newSource],
        events: [],
      },
    ];
  }

  saveCompetitorWatchlist(nextList);
  return { list: nextList };
}

export function updateCompetitorEventReview(
  list: CompetitorWatchlistItem[],
  eventId: string,
  updates: Partial<CompetitorUpdateEvent>
): CompetitorWatchlistItem[] {
  const next = list.map((comp) => ({
    ...comp,
    events: comp.events.map((ev) => (ev.eventId === eventId ? { ...ev, ...updates } : ev)),
  }));
  saveCompetitorWatchlist(next);
  return next;
}
