import React, { useState } from 'react';
import {
  Flame,
  ThumbsUp,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { StatusBadge } from '../common/StatusBadge';

export const FeatureRequestsView: React.FC = () => {
  const { featureRequests, upvoteFeatureRequest, setActiveSection } = useProject();
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const categories = ['All', ...Array.from(new Set(featureRequests.map((r) => r.category)))];
  const visibleRequests = featureRequests.filter(
    (r) => categoryFilter === 'All' || r.category === categoryFilter
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ebebeb] pb-4">
        <div className="flex items-center gap-2">
          <Flame className="h-5 w-5 text-[#171717]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b]">
            Feature Requests
          </h1>
          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2] text-[#52525b]">
            PostHog/posthog ({visibleRequests.length})
          </span>
        </div>

        <select
          aria-label="Filter feature requests by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181b]"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              Area: {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Leaderboard list */}
      <div className="space-y-4">
        {visibleRequests.map((req, idx) => {
          const statusVariants = {
            'Under Consideration': 'neutral',
            Planned: 'amber',
            'In Progress': 'neutral',
            Shipped: 'green',
          } as const;

          return (
            <div
              key={req.id}
              className="rounded-[12px] border border-[#ebebeb] bg-white p-5 sm:p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-6 hover:border-[#a1a1a1] transition-all"
            >
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center justify-center rounded-[8px] bg-[#fafafa] border border-[#ebebeb] p-3 min-w-[70px]">
                  <span className="font-mono text-xs text-[#52525b]">RANK</span>
                  <span className="font-sans text-xl font-bold text-[#171717]">#{idx + 1}</span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#52525b]">{req.category}</span>
                    <span className="text-[#ebebeb]">•</span>
                    <span className="font-mono text-xs text-[#0070f3]">{req.targetQuarter}</span>
                    <StatusBadge label={req.status} variant={statusVariants[req.status]} size="sm" />
                  </div>

                  <h3 className="font-sans font-semibold text-base sm:text-lg text-[#171717]">
                    {req.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-[#4d4d4d] max-w-2xl leading-relaxed">
                    {req.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-[#52525b]">
                    <span>Origin: {req.originSource}</span>
                    {req.sourceUrl && (
                      <a
                        href={req.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#C2410C] hover:underline"
                      >
                        <span>GitHub</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Upvote Button */}
              <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-3 shrink-0">
                <button
                  onClick={() => upvoteFeatureRequest(req.id)}
                  className="flex items-center gap-2 rounded-[6px] border border-[#ebebeb] bg-[#fafafa] px-4 py-2 text-xs font-mono font-medium text-[#171717] hover:bg-white hover:border-[#171717] transition-all"
                >
                  <ThumbsUp className="h-4 w-4 text-[#171717]" />
                  <span>{req.requesterCount.toLocaleString()} Upvotes</span>
                </button>

                {req.linkedReqCode && (
                  <button
                    onClick={() => setActiveSection('requirements')}
                    className="text-[11px] font-mono text-[#0070f3] hover:underline flex items-center gap-1"
                  >
                    <span>Linked {req.linkedReqCode}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
