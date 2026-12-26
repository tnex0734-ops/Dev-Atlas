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
  const [selectedEventId, setSelectedEventId] = useState<string>(
    watchlist[0]?.events[0]?.eventId || ''
  );

  useEffect(() => {
    if (liveMarketPayload?.liveFetched && liveMarketPayload.competitorWatchlist?.length > 0) {
      setWatchlist((prev) => mergeLiveCompetitorsIntoWatchlist(prev, liveMarketPayload.competitorWatchlist));
    }
  }, [liveMarketPayload]);

  // Add official source form
  const [isAddSourceOpen, setIsAddSourceOpen] = useState(false);
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] = useState('Product Management');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [sourceKind, setSourceKind] =
    useState<CompetitorSourceEntry['kind']>('official-changelog');
  const [sourceError, setSourceError] = useState<string | null>(null);

  const visibleEvents = useMemo(() => {
    const all: CompetitorUpdateEvent[] = [];
    watchlist.forEach((c) => {
      if (selectedCompetitorId === 'ALL' || c.id === selectedCompetitorId) {
        c.events.forEach((ev) => {
          if (selectedReviewFilter === 'ALL' || ev.reviewState === selectedReviewFilter) {
            all.push(ev);
          }
        });
      }
    });
    return all.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  }, [watchlist, selectedCompetitorId, selectedReviewFilter]);

  const hasLiveCompetitorFetch = useMemo(
    () =>
      Boolean(liveMarketPayload?.liveFetched) ||
      watchlist.some((c) => c.events.some((e) => !e.fixtureOnly)),
    [liveMarketPayload, watchlist]
  );

  const selectedEvent = useMemo(
    () => visibleEvents.find((e) => e.eventId === selectedEventId) || visibleEvents[0] || null,
    [visibleEvents, selectedEventId]
  );

  const handleToggleFollow = (compId: string) => {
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

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    setSourceError(null);
    const res = addSourceToCompetitorWatchlist(watchlist, {
      competitorName: compName,
      category: compCategory,
      url: sourceUrl,
      kind: sourceKind,
      label: sourceLabel,
    });
    if (res.error) {
      setSourceError(res.error);
      return;
    }
    setWatchlist(res.list);
    setCompName('');
    setSourceUrl('');
    setSourceLabel('');
    setIsAddSourceOpen(false);
    showToast(
      'Added public competitor source to registry (scheduled fetching requires backend worker)',
      'success'
    );
  };

  const handleCreateReviewedInsightAndPRD = (ev: CompetitorUpdateEvent) => {
    const prdCode = `PRD-COMP-${ev.competitorName.slice(0, 3).toUpperCase()}-${Date.now()
      .toString()
      .slice(-2)}`;

    addPRD({
      reqCode: prdCode,
      title: `Competitive Response (${ev.competitorName}): ${ev.title}`,
      problemStatement: `Confirmed competitor release from ${ev.sourceTitle} (${ev.publishedAt || 'undated'}): ${ev.evidenceExcerpt}`,
      businessImpact: `PM-reviewed market interpretation: ${ev.interpretation}`,
      userStories: [
        `As a Product Manager, I want DevAtlas to address workflow patterns highlighted by ${ev.competitorName} ${ev.title} while maintaining provenance.`,
      ],
      acceptanceCriteria: [
        `Reference verified source: ${ev.sourceUrl}`,
        `Validate customer evidence before shipping roadmap changes`,
      ],
      priority: 'P1',
      targetRelease: 'Q1 2027',
      stage: 'Discovery',
      leadPM: 'Sarah Chen',
      leadDesigner: 'Elena Rostova',
      leadDev: 'Alex Rivera',
    });

    logDecision({
      title: `PM Insight Reviewed: ${ev.competitorName} — ${ev.title}`,
      category: 'Product',
      decisionType: 'verbal',
      context: `Source-backed competitor release (${ev.sourceUrl}, ${ev.publishedAt || 'undated'}): ${ev.evidenceExcerpt}`,
      decisionMade: `Promoted confirmed changelog evidence into ${prdCode} after PM review.`,
      consequences: ev.interpretation,
      stakeholders: ['Sarah Chen (PM)'],
      status: 'active',
    });

    setWatchlist(
      updateCompetitorEventReview(watchlist, ev.eventId, {
        reviewState: 'linked-to-insight',
        linkedPrdCode: prdCode,
      })
    );
    showToast(`Created reviewed PM insight & linked ${prdCode}`, 'success');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[#EBE5DC] pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Compass className="h-5 w-5 text-[#C2410C]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b]">Competitor Intelligence</h1>
          <span
            className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
              hasLiveCompetitorFetch
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-amber-100 text-amber-950 border-amber-300'
            }`}
          >
            {hasLiveCompetitorFetch
              ? 'Live GitHub Releases • PostHog Competitors'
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
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingLiveMarket ? 'animate-spin' : ''}`} aria-hidden="true" />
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
            onClick={() => setIsAddSourceOpen((v) => !v)}
            className="btn-primary-orange text-xs py-1.5 px-3.5"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Source</span>
          </button>
        </div>
      </div>

      {/* Clean Dropdown Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-white p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by competitor"
            value={selectedCompetitorId}
            onChange={(e) => setSelectedCompetitorId(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            <option value="ALL">Competitor: All ({watchlist.length})</option>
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
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            <option value="ALL">Review: All</option>
            <option value="unreviewed">Unreviewed</option>
            <option value="linked-to-insight">Linked to PRD</option>
          </select>
        </div>

        <details className="text-xs">
          <summary className="cursor-pointer font-semibold text-[#C2410C] hover:underline select-none">
            Watchlist Feeds &amp; Digest Controls ({watchlist.length})
          </summary>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {watchlist.map((comp) => (
              <div
                key={comp.id}
                className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#18181b]">{comp.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleFollow(comp.id)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                      comp.following
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                        : 'bg-white text-[#52525b] border-[#E4DDD2]'
                    }`}
                  >
                    {comp.following ? 'Following' : 'Follow'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label={`Digest frequency for ${comp.name}`}
                    value={comp.digestFrequency}
                    onChange={(e) =>
                      handleChangeDigest(
                        comp.id,
                        e.target.value as CompetitorWatchlistItem['digestFrequency']
                      )
                    }
                    className="rounded border border-[#E4DDD2] bg-white px-2 py-1 text-[11px] text-[#18181b]"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="manual">Manual</option>
                  </select>
                  {comp.sources[0] && (
                    <a
                      href={comp.sources[0].url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-[#C2410C] hover:underline truncate"
                    >
                      <Rss className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Releases</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </details>
      </div>

      {/* Add official URL form */}
      {isAddSourceOpen && (
        <form
          onSubmit={handleAddSource}
          className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#18181b]">
              Register Public Official Competitor Source
            </h2>
            <span className="text-[11px] text-[#52525b]">
              Respects robots.txt, rate limits &amp; terms — no login/paywall bypass or scraping
            </span>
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
            <input
              type="text"
              required
              placeholder="Competitor name (e.g. Jira)"
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              className="rounded-lg border border-[#E4DDD2] px-3 py-2 text-[#18181b]"
            />
            <input
              type="url"
              required
              placeholder="https://company.com/changelog or RSS"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              className="md:col-span-2 rounded-lg border border-[#E4DDD2] px-3 py-2 font-mono text-[#18181b]"
            />
            <select
              aria-label="Source kind"
              value={sourceKind}
              onChange={(e) => setSourceKind(e.target.value as CompetitorSourceEntry['kind'])}
              className="rounded-lg border border-[#E4DDD2] px-3 py-2 text-[#18181b]"
            >
              <option value="official-changelog">Official Changelog</option>
              <option value="official-release-page">Official Releases Page</option>
              <option value="rss-atom">RSS / Atom Feed</option>
              <option value="github-releases">Public GitHub Releases API</option>
            </select>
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
              Save Source Config
            </button>
          </div>
        </form>
      )}

      {/* Verified Timeline + Side-by-Side Diff & AI Separation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 space-y-2.5">
          <h2 className="type-card-title text-[#18181b]">
            Verified Release Timeline ({visibleEvents.length})
          </h2>
          {visibleEvents.map((ev) => {
            const active = selectedEvent?.eventId === ev.eventId;
            return (
              <button
                key={ev.eventId}
                type="button"
                onClick={() => setSelectedEventId(ev.eventId)}
                className={`w-full text-left rounded-xl border p-4 space-y-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#FF6039] bg-[#FFF9F6]'
                    : 'border-[#EBE5DC] bg-white hover:border-[#D6CFC3]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-[#18181b]">
                    {ev.competitorName} • {ev.publishedAt || 'Undated'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                      {ev.classification}
                    </span>
                    {ev.linkedPrdCode && (
                      <span className="font-mono px-1.5 py-0.5 rounded bg-[#18181b] text-white">
                        {ev.linkedPrdCode}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-sm font-semibold text-[#18181b]">{ev.title}</div>
                <p className="text-xs text-[#52525b] text-pretty">{ev.evidenceExcerpt}</p>
              </button>
            );
          })}
        </div>

        {/* Detail Inspector */}
        {selectedEvent && (
          <div className="xl:col-span-7 rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3EFE8] pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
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
                <h3 className="type-section-title text-[#18181b]">{selectedEvent.title}</h3>
                <p className="text-xs font-mono text-[#52525b] mt-0.5">
                  Published: {selectedEvent.publishedAt || 'Unlisted'} • Captured:{' '}
                  {selectedEvent.capturedAt} • Hash: {selectedEvent.contentHash}
                </p>
              </div>

              <a
                href={selectedEvent.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#C2410C] hover:border-[#FF6039]"
              >
                <span>{selectedEvent.sourceTitle}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {/* Confirmed Source Evidence vs AI Interpretation (Strictly Separated UI Blocks!) */}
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
                  Confidence: {selectedEvent.confidence} • Marked as inference, not competitor roadmap fact.
                </p>
              </section>
            </div>

            {/* Snapshot Before/After Excerpts */}
            {(selectedEvent.previousSnapshotExcerpt || selectedEvent.currentSnapshotExcerpt) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] p-3">
                  <div className="text-[10px] font-mono uppercase font-semibold text-[#52525b] mb-1">
                    Previous Snapshot Excerpt
                  </div>
                  <p className="text-[#3f3f46]">{selectedEvent.previousSnapshotExcerpt}</p>
                </div>
                <div className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] p-3">
                  <div className="text-[10px] font-mono uppercase font-semibold text-[#18181b] mb-1">
                    Current Snapshot Excerpt
                  </div>
                  <p className="text-[#18181b]">{selectedEvent.currentSnapshotExcerpt}</p>
                </div>
              </div>
            )}

            {/* Human Review Promotion to Existing PRD */}
            <div className="pt-3 border-t border-[#F3EFE8] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#52525b]">
                Status:{' '}
                <strong className="text-[#18181b] capitalize">
                  {selectedEvent.reviewState.replace(/-/g, ' ')}
                </strong>
              </span>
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
    </div>
  );
};
