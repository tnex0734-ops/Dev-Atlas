import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Compass,
  ExternalLink,
  Plus,
  RefreshCw,
  Rss,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import {
  addSourceToCompetitorWatchlist,
  loadCompetitorWatchlist,
  saveCompetitorWatchlist,
  updateCompetitorEventReview,
} from '../../services/marketIntel/competitorIntelService';
import { mergeLiveCompetitorsIntoWatchlist } from '../../services/marketIntel/liveMarketService';
import {
  CompetitorSourceEntry,
  CompetitorUpdateEvent,
  CompetitorWatchlistItem,
} from '../../types/expansionTypes';

export const CompetitorIntelligenceView: React.FC = () => {
  const {
    addPRD,
    logDecision,
    showToast,
    setActiveSection,
    liveMarketPayload,
    isSyncingLiveMarket,
    syncLiveProductMarket,
  } = useProject();

  const [watchlist, setWatchlist] = useState<CompetitorWatchlistItem[]>(() =>
    loadCompetitorWatchlist()
  );
  const [selectedCompetitorId, setSelectedCompetitorId] = useState<string>('ALL');
  const [selectedReviewFilter, setSelectedReviewFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string>(
    watchlist[0]?.events[0]?.eventId || ''
  );

  // Add official source modal/drawer state with strict validation
  const [isAddSourceOpen, setIsAddSourceOpen] = useState(false);
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] = useState('Product Analytics');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceKind, setSourceKind] =
    useState<CompetitorSourceEntry['kind']>('github-releases');
  const [sourceError, setSourceError] = useState<string | null>(null);

  useEffect(() => {
    if (liveMarketPayload?.liveFetched && liveMarketPayload.competitorWatchlist?.length > 0) {
      setWatchlist((prev) =>
        mergeLiveCompetitorsIntoWatchlist(prev, liveMarketPayload.competitorWatchlist)
      );
    }
  }, [liveMarketPayload]);

  const hasLiveCompetitorFetch = useMemo(
    () =>
      Boolean(liveMarketPayload?.liveFetched) ||
      watchlist.some((c) => c.events.some((e) => !e.fixtureOnly)),
    [liveMarketPayload, watchlist]
  );

  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const all: CompetitorUpdateEvent[] = [];
    watchlist.forEach((c) => {
      if (selectedCompetitorId !== 'ALL' && c.id !== selectedCompetitorId) return;
      c.events.forEach((ev) => {
        if (selectedReviewFilter !== 'ALL' && ev.reviewState !== selectedReviewFilter) return;
        if (
          q &&
          !`${ev.competitorName} ${ev.title} ${ev.evidenceExcerpt}`
            .toLowerCase()
            .includes(q)
        ) {
          return;
        }
        all.push(ev);
      });
    });
    return all.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  }, [watchlist, selectedCompetitorId, selectedReviewFilter, searchQuery]);

  const selectedEvent = useMemo(
    () => visibleEvents.find((e) => e.eventId === selectedEventId) || visibleEvents[0] || null,
    [visibleEvents, selectedEventId]
  );

  const selectedCompetitor = useMemo(
    () =>
      selectedEvent
        ? watchlist.find((c) => c.id === selectedEvent.competitorId) || null
        : null,
    [watchlist, selectedEvent]
  );

  const handleToggleFollow = (compId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = watchlist.map((c) =>
      c.id === compId ? { ...c, following: !c.following } : c
    );
    setWatchlist(next);
    saveCompetitorWatchlist(next);
  };

  const handleChangeDigest = (
    compId: string,
    freq: CompetitorWatchlistItem['digestFrequency']
  ) => {
    const next = watchlist.map((c) =>
      c.id === compId ? { ...c, digestFrequency: freq } : c
    );
    setWatchlist(next);
    saveCompetitorWatchlist(next);
  };

  const handleChangeReviewState = (
    eventId: string,
    reviewState: CompetitorUpdateEvent['reviewState']
  ) => {
    setWatchlist(updateCompetitorEventReview(watchlist, eventId, { reviewState }));
  };

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    setSourceError(null);
    const trimmedName = compName.trim();
    const trimmedUrl = sourceUrl.trim();
    if (trimmedName.length < 2) {
      setSourceError('Competitor name must be at least 2 characters.');
      return;
    }
    const existingDuplicate = watchlist.some((c) =>
      c.sources.some((s) => s.url.toLowerCase() === trimmedUrl.toLowerCase())
    );
    if (existingDuplicate) {
      setSourceError('This official source URL is already registered in your watchlist.');
      return;
    }
    const res = addSourceToCompetitorWatchlist(watchlist, {
      competitorName: trimmedName,
      category: compCategory.trim() || 'Analytics & Flags',
      url: trimmedUrl,
      kind: sourceKind,
      label: `${trimmedName} Official Releases`,
    });
    if (res.error) {
      setSourceError(res.error);
      return;
    }
    setWatchlist(res.list);
    setCompName('');
    setSourceUrl('');
    setIsAddSourceOpen(false);
    showToast('Official public source added to watchlist.', 'success');
  };

  const handleCreateReviewedInsightAndPRD = (ev: CompetitorUpdateEvent) => {
    const prdCode = `PRD-COMP-${ev.competitorName.slice(0, 3).toUpperCase()}-${Date.now()
      .toString()
      .slice(-2)}`;

    addPRD({
      reqCode: prdCode,
      title: `Competitive Parity (${ev.competitorName}): ${ev.title}`,
      problemStatement: `Confirmed release from ${ev.sourceTitle} (${ev.publishedAt || 'undated'}): ${ev.evidenceExcerpt}`,
      businessImpact: `PM-reviewed market interpretation: ${ev.interpretation}`,
      userStories: [
        `As a PostHog PM, evaluate capabilities introduced in ${ev.competitorName} ${ev.title} with source provenance.`,
      ],
      acceptanceCriteria: [
        `Verified reference: ${ev.sourceUrl}`,
        'Confirm customer demand before prioritizing roadmap work',
      ],
      priority: 'P1',
      targetRelease: 'v2.1.0',
      stage: 'Discovery',
      leadPM: 'tnex0734-ops',
      leadDesigner: 'Design Systems',
      leadDev: 'DevAtlas Core',
    });

    logDecision({
      title: `Competitor Review: ${ev.competitorName} — ${ev.title}`,
      category: 'Product',
      decisionType: 'verbal',
      context: `Verified release (${ev.sourceUrl}, ${ev.publishedAt || 'undated'}): ${ev.evidenceExcerpt}`,
      decisionMade: `Created ${prdCode} from confirmed competitor release evidence.`,
      consequences: ev.interpretation,
      stakeholders: ['tnex0734-ops (PM)'],
      status: 'active',
    });

    setWatchlist(
      updateCompetitorEventReview(watchlist, ev.eventId, {
        reviewState: 'linked-to-insight',
        linkedPrdCode: prdCode,
      })
    );
    showToast(`Linked ${prdCode} and recorded decision.`, 'success');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#EBE5DC] pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Compass className="h-5 w-5 text-[#C2410C]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b] text-balance">
            Competitor Intelligence
          </h1>
          <span
            className={`font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
              hasLiveCompetitorFetch
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-amber-100 text-amber-950 border-amber-300'
            }`}
          >
            {hasLiveCompetitorFetch
              ? 'Live GitHub Releases'
              : 'Source-backed demo fixture — not a live fetch'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncingLiveMarket}
            onClick={() => void syncLiveProductMarket(true)}
            className="btn-secondary-dark text-xs py-1.5 px-3 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncingLiveMarket ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isSyncingLiveMarket ? 'Syncing...' : 'Sync Releases'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('requirements')}
            className="btn-secondary-dark text-xs py-1.5 px-3"
          >
            <span>PRDs</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceError(null);
              setIsAddSourceOpen((v) => !v);
            }}
            className="btn-primary-orange text-xs py-1.5 px-3.5"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Source</span>
          </button>
        </div>
      </header>

      {/* Tracked Competitors Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {watchlist.map((comp) => {
          const isActive = selectedCompetitorId === comp.id;
          const latest = comp.events[0];
          return (
            <div
              key={comp.id}
              onClick={() => setSelectedCompetitorId(isActive ? 'ALL' : comp.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedCompetitorId(isActive ? 'ALL' : comp.id);
                }
              }}
              className={`rounded-xl border p-3 transition-colors cursor-pointer space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6039] ${
                isActive
                  ? 'border-[#FF6039] bg-[#FFF9F6]'
                  : 'border-[#EBE5DC] bg-white hover:border-[#D6CFC3]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181b] truncate">
                  {comp.name}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleToggleFollow(comp.id, e)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border cursor-pointer shrink-0 ${
                    comp.following
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-[#FAF7F2] text-[#52525b] border-[#E4DDD2]'
                  }`}
                >
                  {comp.following ? 'Following' : 'Follow'}
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#52525b] tabular-nums">
                <span className="truncate">{latest?.publishedAt || 'Configured'}</span>
                <span className="font-semibold text-[#18181b]">{comp.events.length}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Official URL Form (Validated + Accessible) */}
      {isAddSourceOpen && (
        <form
          onSubmit={handleAddSource}
          noValidate
          className="rounded-xl border border-[#FF6039]/50 bg-white p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#18181b]">
              Register Public Official Source
            </h2>
            <button
              type="button"
              onClick={() => setIsAddSourceOpen(false)}
              className="text-xs text-[#52525b] hover:text-[#18181b] cursor-pointer"
            >
              Close
            </button>
          </div>

          {sourceError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{sourceError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label htmlFor="comp-name-input" className="sr-only">
                Competitor Name
              </label>
              <input
                id="comp-name-input"
                type="text"
                placeholder="Competitor name (e.g. Sentry)"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                className="w-full rounded-lg border border-[#E4DDD2] px-3 py-2 text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="comp-url-input" className="sr-only">
                Official Release URL
              </label>
              <input
                id="comp-url-input"
                type="url"
                placeholder="https://github.com/org/repo/releases"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full rounded-lg border border-[#E4DDD2] px-3 py-2 font-mono text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-kind-select" className="sr-only">
                Source Type
              </label>
              <select
                id="comp-kind-select"
                value={sourceKind}
                onChange={(e) => setSourceKind(e.target.value as CompetitorSourceEntry['kind'])}
                className="w-full rounded-lg border border-[#E4DDD2] px-3 py-2 text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              >
                <option value="github-releases">GitHub Releases API</option>
                <option value="rss-atom">RSS / Atom Feed</option>
                <option value="official-changelog">Official Changelog</option>
                <option value="official-release-page">Official Releases Page</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <div>
              <label htmlFor="comp-cat-input" className="sr-only">
                Category
              </label>
              <input
                id="comp-cat-input"
                type="text"
                placeholder="Category (e.g. Feature Flags)"
                value={compCategory}
                onChange={(e) => setCompCategory(e.target.value)}
                className="w-full rounded-lg border border-[#E4DDD2] px-3 py-2 text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddSourceOpen(false)}
                className="btn-secondary-dark text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary-orange text-xs">
                Save Source
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Dropdown Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-[#EBE5DC] bg-white p-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-[#52525b]" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search competitor releases"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search releases, versions, or keywords..."
            className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] pl-8 pr-3 py-1.5 text-xs text-[#18181b] focus:bg-white focus:border-[#FF6039] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by competitor"
            value={selectedCompetitorId}
            onChange={(e) => setSelectedCompetitorId(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            <option value="ALL">Competitor: All</option>
            {watchlist.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.events.length})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by review status"
            value={selectedReviewFilter}
            onChange={(e) => setSelectedReviewFilter(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            <option value="ALL">Review: All</option>
            <option value="unreviewed">Unreviewed</option>
            <option value="reviewed">Reviewed</option>
            <option value="linked-to-insight">Linked to PRD</option>
            <option value="dismissed">Dismissed</option>
          </select>
        </div>
      </div>

      {/* Master-Detail Split Workspace */}
      {visibleEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E4DDD2] bg-white p-10 text-center space-y-2">
          <Compass className="h-7 w-7 text-[#52525b] mx-auto" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#18181b]">No matching competitor releases</div>
          <button
            type="button"
            onClick={() => {
              setSelectedCompetitorId('ALL');
              setSelectedReviewFilter('ALL');
              setSearchQuery('');
            }}
            className="btn-secondary-dark text-xs"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Feed */}
          <div className="xl:col-span-5 space-y-2">
            {visibleEvents.map((ev) => {
              const active = selectedEvent?.eventId === ev.eventId;
              return (
                <button
                  key={ev.eventId}
                  type="button"
                  onClick={() => setSelectedEventId(ev.eventId)}
                  className={`w-full text-left rounded-xl border p-3.5 space-y-1 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#FF6039] bg-[#FFF9F6]'
                      : 'border-[#EBE5DC] bg-white hover:border-[#D6CFC3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-bold text-[#18181b] tabular-nums">
                      {ev.competitorName} • {ev.publishedAt || 'Undated'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200 text-[10px]">
                        {ev.classification}
                      </span>
                      {ev.linkedPrdCode && (
                        <span className="font-mono px-1.5 py-0.5 rounded bg-[#18181b] text-white text-[10px]">
                          {ev.linkedPrdCode}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-[#18181b] truncate">
                    {ev.title}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Intelligence Inspector */}
          {selectedEvent && (
            <div className="xl:col-span-7 rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3EFE8] pb-3.5">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#18181b]">
                      {selectedEvent.competitorName}
                    </span>
                    <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                      {selectedEvent.classification} fact
                    </span>
                    {selectedEvent.fixtureOnly && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                        Source-backed demo fixture — not a live fetch
                      </span>
                    )}
                  </div>
                  <h2 className="type-section-title text-[#18181b] text-balance">
                    {selectedEvent.title}
                  </h2>
                  <p className="text-xs font-mono text-[#52525b] tabular-nums">
                    Published {selectedEvent.publishedAt || 'Unlisted'} • Captured {selectedEvent.capturedAt.slice(0, 10)} • {selectedEvent.contentHash}
                  </p>
                </div>

                <a
                  href={selectedEvent.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#C2410C] hover:border-[#FF6039] shrink-0"
                >
                  <Rss className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{selectedEvent.sourceTitle}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              {/* Strictly Separated Confirmed Source Evidence vs AI Interpretation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <section
                  aria-label="Confirmed source fact"
                  className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-950">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    <span>Confirmed Source Evidence</span>
                  </div>
                  <p className="text-[#18181b] leading-relaxed text-pretty">
                    {selectedEvent.evidenceExcerpt}
                  </p>
                </section>

                <section
                  aria-label="AI inference interpretation"
                  className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                    <BrainCircuit className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
                    <span>{selectedEvent.interpretationLabel}</span>
                  </div>
                  <p className="text-[#3f3f46] leading-relaxed text-pretty">
                    {selectedEvent.interpretation}
                  </p>
                  <p className="text-[11px] font-mono text-amber-900">
                    Confidence: {selectedEvent.confidence}
                  </p>
                </section>
              </div>

              {(selectedEvent.previousSnapshotExcerpt || selectedEvent.currentSnapshotExcerpt) && (
                <details className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] p-3 text-xs">
                  <summary className="cursor-pointer font-semibold text-[#18181b] select-none">
                    Compare Changelog Snapshot Diff
                  </summary>
                  <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded bg-white border border-[#EBE5DC] p-2.5">
                      <div className="text-[10px] font-mono uppercase text-[#52525b] mb-1">Previous</div>
                      <p className="text-[#3f3f46]">{selectedEvent.previousSnapshotExcerpt}</p>
                    </div>
                    <div className="rounded bg-white border border-[#EBE5DC] p-2.5">
                      <div className="text-[10px] font-mono uppercase text-[#18181b] mb-1">Current</div>
                      <p className="text-[#18181b]">{selectedEvent.currentSnapshotExcerpt}</p>
                    </div>
                  </div>
                </details>
              )}

              {/* Actions & Dropdown Controls */}
              <div className="pt-3 border-t border-[#F3EFE8] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedCompetitor && (
                    <select
                      aria-label={`Digest frequency for ${selectedCompetitor.name}`}
                      value={selectedCompetitor.digestFrequency}
                      onChange={(e) =>
                        handleChangeDigest(
                          selectedCompetitor.id,
                          e.target.value as CompetitorWatchlistItem['digestFrequency']
                        )
                      }
                      className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-medium text-[#18181b]"
                    >
                      <option value="daily">Digest: Daily</option>
                      <option value="weekly">Digest: Weekly</option>
                      <option value="manual">Digest: Manual</option>
                    </select>
                  )}

                  <select
                    aria-label="Update release review status"
                    value={selectedEvent.reviewState}
                    onChange={(e) =>
                      handleChangeReviewState(
                        selectedEvent.eventId,
                        e.target.value as CompetitorUpdateEvent['reviewState']
                      )
                    }
                    className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-medium text-[#18181b]"
                  >
                    <option value="unreviewed">Status: Unreviewed</option>
                    <option value="reviewed">Status: Reviewed</option>
                    <option value="linked-to-insight">Status: Linked to PRD</option>
                    <option value="dismissed">Status: Dismissed</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => handleCreateReviewedInsightAndPRD(selectedEvent)}
                  className="btn-primary-orange text-xs py-2 px-4"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Reviewed PM Insight &amp; Link PRD</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
