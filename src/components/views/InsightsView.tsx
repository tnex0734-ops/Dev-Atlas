import React, { useState } from 'react';
import {
  BrainCircuit,
  TrendingUp,
  ShieldAlert,
  Sparkles,
  Compass,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';

export const InsightsView: React.FC = () => {
  const { strategicInsights, setActiveSection } = useProject();
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const visibleInsights = strategicInsights.filter(
    (i) => categoryFilter === 'All' || i.category === categoryFilter
  );

  const categoryIcons = {
    'Behavior Shift': <TrendingUp className="h-5 w-5 text-[#047857]" />,
    'UX Opportunity': <Sparkles className="h-5 w-5 text-[#ab570a]" />,
    'Competitive Threat': <Compass className="h-5 w-5 text-[#0070f3]" />,
    'Technical Debt': <ShieldAlert className="h-5 w-5 text-[#ee0000]" />,
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ebebeb] pb-4">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-5 w-5 text-[#171717]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b]">
            Strategic Insights
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter insights by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181b]"
          >
            <option value="All">Category: All</option>
            <option value="Competitive Threat">Competitive Threat</option>
            <option value="UX Opportunity">UX Opportunity</option>
            <option value="Technical Debt">Technical Debt</option>
            <option value="Behavior Shift">Behavior Shift</option>
          </select>
          <button
            type="button"
            onClick={() => setActiveSection('competitors')}
            className="btn-primary-orange text-xs py-1.5 px-3"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Competitor Intel</span>
          </button>
        </div>
      </div>

      {/* Insights Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleInsights.map((insight) => (
          <div
            key={insight.id}
            className="rounded-[12px] border border-[#ebebeb] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] flex flex-col justify-between hover:border-[#a1a1a1] transition-all"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#f2f2f2] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-[6px] bg-[#fafafa] border border-[#ebebeb]">
                    {categoryIcons[insight.category]}
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#171717]">
                    {insight.category}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#52525b]">{insight.date}</span>
              </div>

              <h3 className="mt-4 font-sans font-semibold text-lg text-[#171717] leading-snug">
                {insight.headline}
              </h3>

              <p className="mt-2 text-xs sm:text-sm text-[#4d4d4d] leading-relaxed">
                {insight.description}
              </p>

              {/* Impact & Confidence Scores */}
              <div className="mt-5 grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="p-2.5 rounded-[6px] bg-[#fafafa] border border-[#ebebeb]">
                  <span className="text-[#52525b] block text-[10px]">IMPACT POTENTIAL</span>
                  <span className="text-[#171717] font-bold text-sm">{insight.impactScore}/100</span>
                </div>
                <div className="p-2.5 rounded-[6px] bg-[#fafafa] border border-[#ebebeb]">
                  <span className="text-[#52525b] block text-[10px]">AI CONFIDENCE</span>
                  <span className="text-[#047857] font-bold text-sm">{insight.confidence}%</span>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[#f2f2f2]">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#52525b] block mb-1 font-semibold">
                Recommended Initiative:
              </span>
              <p className="text-xs text-[#171717] font-medium">
                {insight.recommendedInitiative}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
