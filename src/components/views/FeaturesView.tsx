import React, { useState } from 'react';
import {
  Layers,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { StatusBadge } from '../common/StatusBadge';
import { RequirementStage } from '../../types';

export const FeaturesView: React.FC = () => {
  const { features, setActiveSection } = useProject();
  const [filterStage, setFilterStage] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const stages: Array<'All' | RequirementStage> = [
    'All',
    'Discovery',
    'In Design',
    'In Development',
    'Ready for QA',
    'Shipped',
  ];

  const filteredFeatures = features.filter((feat) => {
    const matchesStage = filterStage === 'All' || feat.stage === filterStage;
    const matchesSearch =
      feat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      feat.featureCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      feat.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      feat.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStage && matchesSearch;
  });

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ebebeb] pb-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-[#171717]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b]">
            Features Directory
          </h1>
          <span className="font-mono text-[11px] text-[#52525b]">({filteredFeatures.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-[#52525b]" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search features"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search features..."
              className="w-full rounded-lg border border-[#E4DDD2] bg-white pl-8 pr-3 py-1.5 text-xs text-[#171717] focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter features by stage"
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            {stages.map((st) => (
              <option key={st} value={st}>
                Stage: {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Features Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredFeatures.map((feat) => {
          const stageVariants: Record<RequirementStage, 'neutral' | 'purple' | 'amber' | 'blue' | 'green'> = {
            Discovery: 'neutral',
            'In Design': 'purple',
            'In Development': 'amber',
            'Ready for QA': 'blue',
            Shipped: 'green',
          };

          return (
            <div
              key={feat.id}
              className="rounded-[12px] border border-[#ebebeb] bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] flex flex-col justify-between hover:border-[#a1a1a1] transition-all"
            >
              <div>
                <div className="flex items-center justify-between border-b border-[#f2f2f2] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#171717] bg-[#f5f5f5] px-2 py-0.5 rounded-[4px] border border-[#ebebeb]">
                      {feat.featureCode}
                    </span>
                    <span className="text-xs font-mono text-[#52525b]">{feat.category}</span>
                  </div>
                  <StatusBadge label={feat.stage} variant={stageVariants[feat.stage]} size="sm" dot />
                </div>

                <h3 className="mt-3 font-sans font-semibold text-lg text-[#171717]">
                  {feat.name}
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#4d4d4d] leading-relaxed">
                  {feat.description}
                </p>

                {/* Progress bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-mono mb-1">
                    <span className="text-[#52525b]">Implementation Progress</span>
                    <span className="font-bold text-[#171717]">{feat.progress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#ebebeb] overflow-hidden">
                    <div
                      className="h-full bg-[#171717] rounded-full"
                      style={{ width: `${feat.progress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#f2f2f2] flex items-center justify-between text-xs font-mono">
                <div className="text-[#52525b]">
                  Owner: <span className="text-[#171717] font-medium">{feat.owner}</span> • Target: <span className="text-[#171717] font-medium">{feat.targetVersion}</span>
                </div>
                <button
                  onClick={() => setActiveSection('requirements')}
                  className="flex items-center gap-1 text-[#0070f3] hover:underline font-semibold"
                >
                  <span>{feat.associatedPRD}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
