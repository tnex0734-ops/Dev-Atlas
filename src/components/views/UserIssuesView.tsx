import React from 'react';
import {
  AlertTriangle,
  Flame,
  ArrowRight,
  TrendingUp,
  BrainCircuit,
  CheckCircle2,
  Sparkles,
  Link,
  Layers,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { StatusBadge } from '../common/StatusBadge';
import { ProblemCluster } from '../../types';

export const UserIssuesView: React.FC = () => {
  const { problemClusters, promoteClusterToPRD, setActiveSection } = useProject();
  const [severityFilter, setSeverityFilter] = React.useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');
  const [statusFilter, setStatusFilter] = React.useState<'all' | string>('all');

  const filteredClusters = problemClusters.filter((c) => {
    const matchesSeverity = severityFilter === 'all' || c.severity === severityFilter;
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSeverity && matchesStatus;
  });

  const handlePromote = (cluster: ProblemCluster) => {
    promoteClusterToPRD(cluster.id);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ebebeb] pb-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-[#ee0000]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b]">
            Problem Clusters
          </h1>
          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2] text-[#52525b]">
            PostHog Issues ({filteredClusters.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter clusters by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as any)}
            className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181b]"
          >
            <option value="all">Severity: All</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            aria-label="Filter clusters by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181b]"
          >
            <option value="all">Status: All</option>
            <option value="investigating">Investigating</option>
            <option value="in-dev">In Dev</option>
            <option value="promoted">Promoted</option>
          </select>
        </div>
      </div>

      {/* Problem Clusters List */}
      <div className="space-y-5">
        {filteredClusters.map((cluster) => {
          const isCritical = cluster.severity === 'critical';
          const isPromoted = cluster.status === 'promoted' || cluster.status === 'in-dev';

          return (
            <div
              key={cluster.id}
              className={`rounded-[12px] border bg-white p-6 sm:p-7 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] transition-all ${isCritical
                ? 'border-[#fca5a5]'
                : 'border-[#ebebeb] hover:border-[#a1a1a1]'
                }`}
            >
              {/* Header row */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#f2f2f2] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusBadge
                      label={
                        cluster.sentiment === 'positive'
                          ? 'RESOLVED • VERIFIED WIN'
                          : `${cluster.severity.toUpperCase()} PRIORITY`
                      }
                      variant={
                        cluster.sentiment === 'positive'
                          ? 'green'
                          : cluster.severity === 'critical'
                            ? 'red'
                            : cluster.severity === 'high'
                              ? 'amber'
                              : 'neutral'
                      }
                      dot={cluster.severity === 'critical' || cluster.sentiment === 'positive'}
                    />
                    <span className="font-mono text-xs text-[#171717] bg-[#f5f5f5] px-2 py-0.5 rounded-[4px] border border-[#ebebeb] font-medium">
                      {cluster.userCount.toLocaleString()} Users Affected
                    </span>
                    <span className="text-xs font-mono text-[#52525b]">
                      {cluster.platform} • {cluster.productArea}
                    </span>
                  </div>

                  <h3 className="mt-2.5 font-sans font-semibold text-xl text-[#171717]">
                    {cluster.title}
                  </h3>
                </div>

                {/* Promotion Action */}
                <div className="flex items-center gap-3">
                  {isPromoted ? (
                    <div className="flex items-center gap-2 rounded-[6px] bg-[#ecfdf5] border border-[#a7f3d0] px-3 py-1.5 text-xs font-mono font-medium text-[#047857]">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Promoted to PRD & Task</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => handlePromote(cluster)}
                      className="flex items-center gap-2 rounded-[6px] bg-[#171717] px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#333333] transition-all shadow-[0px_1px_2px_rgba(0,0,0,0.08)]"
                    >
                      <Sparkles className="h-4 w-4 text-[#f5a623]" />
                      <span>Promote to PRD Requirement</span>
                    </button>
                  )}
                </div>
              </div>

              {/* AI Diagnostic Synthesis */}
              <div className="mt-5 space-y-4">
                <div className="rounded-[8px] border border-[#ebebeb] bg-[#fafafa] p-4">
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#ab570a] mb-1.5">
                    <BrainCircuit className="h-4 w-4" />
                    <span>AI Cluster Synthesis</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#4d4d4d] leading-relaxed">
                    {cluster.aiSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                  <div className="p-3.5 rounded-[8px] bg-[#fafafa] border border-[#ebebeb] space-y-1">
                    <span className="text-[#52525b] text-[11px] block font-semibold">LIKELY ROOT CAUSE</span>
                    <p className="text-[#171717] font-sans text-xs leading-normal">
                      {cluster.aiInsight.likelyCause}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-[8px] bg-[#fafafa] border border-[#ebebeb] space-y-1">
                    <span className="text-[#047857] text-[11px] block font-semibold">RECOMMENDED MITIGATION</span>
                    <p className="text-[#171717] font-sans text-xs leading-normal">
                      {cluster.aiInsight.recommendedAction}
                    </p>
                  </div>
                </div>

                <div
                  className={`p-3 rounded-[6px] border text-xs font-mono flex items-center justify-between ${
                    cluster.sentiment === 'positive' || cluster.status === 'promoted'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-[#fef2f2] border-[#fecaca] text-[#ee0000]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {cluster.sentiment === 'positive' || cluster.status === 'promoted' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-[#ee0000]" aria-hidden="true" />
                    )}
                    <span>
                      {cluster.sentiment === 'positive' || cluster.status === 'promoted'
                        ? `Outcome: ${cluster.trend}`
                        : `Velocity Alert: ${cluster.trend}`}
                    </span>
                  </div>
                  <span className="text-[#52525b]">{cluster.aiInsight.velocityNote}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-5 pt-4 border-t border-[#f2f2f2] flex items-center justify-between text-xs font-mono text-[#52525b]">
                <div>
                  Cluster Owner: <span className="text-[#171717] font-medium">{cluster.owner}</span> • Latest: {cluster.latestOccurrence}
                </div>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setActiveSection('feedback')}
                    className="hover:text-[#171717] text-[#52525b] transition-colors"
                  >
                    Inspect Raw Reviews
                  </button>
                  <button
                    onClick={() => setActiveSection('requirements')}
                    className="flex items-center gap-1 text-[#0070f3] hover:underline font-semibold"
                  >
                    <span>View PRD Hub</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
