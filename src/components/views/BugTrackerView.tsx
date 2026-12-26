import React, { useState } from 'react';
import {
  ShieldAlert,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Filter,
  Layers,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import { BugItem } from '../../types';

export const BugTrackerView: React.FC = () => {
  const { bugs, addBugItem, setActiveSection } = useProject();
  const [filterSeverity, setFilterSeverity] = useState<string>('All');
  const [isLogBugModalOpen, setLogBugModalOpen] = useState(false);
  const [bugFormError, setBugFormError] = useState<string | null>(null);

  // New bug form
  const [bugTitle, setBugTitle] = useState('');
  const [bugSeverity, setBugSeverity] = useState<BugItem['severity']>('Critical P0');
  const [bugFeature, setBugFeature] = useState('DevAtlas Core');
  const [isMismatch, setIsMismatch] = useState(false);
  const [bugAssignee, setBugAssignee] = useState('tnex0734-ops');

  const severities = ['All', 'Critical P0', 'High P1', 'Medium P2', 'Low P3'];

  const filteredBugs = bugs.filter(
    (b) => filterSeverity === 'All' || b.severity === filterSeverity
  );

  const handleCreateBug = (e: React.FormEvent) => {
    e.preventDefault();
    setBugFormError(null);
    if (bugTitle.trim().length < 5) {
      setBugFormError('Enter a descriptive bug title (at least 5 characters).');
      return;
    }
    if (!bugFeature.trim()) {
      setBugFormError('Specify the related feature or module.');
      return;
    }

    addBugItem({
      title: bugTitle.trim(),
      severity: bugSeverity,
      status: 'Open',
      originVersion: 'v2.0.0',
      relatedFeature: bugFeature.trim(),
      isFigmaMismatch: isMismatch,
      reporter: 'QA Team',
      assignee: bugAssignee.trim() || 'Unassigned',
    });

    setLogBugModalOpen(false);
    setBugTitle('');
    setBugFormError(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ebebeb] pb-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#ee0000]" aria-hidden="true" />
          <h1 className="type-page-title text-[#18181b]">
            Bug Tracker ({filteredBugs.length})
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter bugs by severity"
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            {severities.map((s) => (
              <option key={s} value={s}>
                Severity: {s}
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              setBugFormError(null);
              setLogBugModalOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-[6px] bg-[#171717] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#333333] transition-all"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log Bug</span>
          </button>
        </div>
      </div>

      {/* Bugs Grid */}
      <div className="space-y-4">
        {filteredBugs.map((bug) => {
          const isCritical = bug.severity === 'Critical P0';

          return (
            <div
              key={bug.id}
              className={`rounded-[12px] border bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${
                isCritical
                  ? 'border-[#fecaca] shadow-[0px_2px_4px_rgba(238,0,0,0.04)]'
                  : 'border-[#ebebeb] hover:border-[#a1a1a1]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#ee0000] bg-[#fef2f2] px-2 py-0.5 rounded-[4px] border border-[#fecaca]">
                    {bug.bugCode}
                  </span>
                  <StatusBadge
                    label={bug.severity}
                    variant={isCritical ? 'red' : 'amber'}
                    size="sm"
                    dot={isCritical}
                  />
                  <StatusBadge label={bug.status} variant="neutral" size="sm" />
                  {bug.isFigmaMismatch && (
                    <span
                      onClick={() => setActiveSection('validation')}
                      className="cursor-pointer font-mono text-[10px] bg-[#fffbeb] text-[#ab570a] px-2 py-0.5 rounded-[4px] border border-[#fde68a] font-medium hover:underline"
                    >
                      🎨 Figma Mismatch Pin
                    </span>
                  )}
                </div>

                <h3 className="font-sans font-semibold text-base sm:text-lg text-[#171717]">
                  {bug.title}
                </h3>

                <p className="text-xs font-mono text-[#52525b]">
                  Feature: <span className="text-[#171717] font-medium">{bug.relatedFeature}</span> • Version: <span className="text-[#171717] font-medium">{bug.originVersion}</span> • Reporter: {bug.reporter}
                </p>
              </div>

              <div className="text-left md:text-right font-mono text-xs text-[#52525b] shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-[#f2f2f2]">
                <span>Assignee: </span>
                <strong className="text-[#171717] block text-sm">{bug.assignee}</strong>
                <span className="text-[10px] text-[#52525b] block mt-1">{bug.detectedAt}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Log Bug Modal */}
      <Modal
        isOpen={isLogBugModalOpen}
        onClose={() => setLogBugModalOpen(false)}
        title="Log Bug or Visual Regression"
        subtitle="Specify defect details, severity level, and related product feature."
      >
        <form onSubmit={handleCreateBug} noValidate className="space-y-4">
          {bugFormError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {bugFormError}
            </div>
          )}
          <div>
            <label htmlFor="bug-title-input" className="block text-xs font-mono text-[#52525b] uppercase tracking-wider mb-1">
              Bug Title / Failure Summary
            </label>
            <input
              id="bug-title-input"
              type="text"
              required
              value={bugTitle}
              onChange={(e) => {
                setBugTitle(e.target.value);
                if (bugFormError) setBugFormError('');
              }}
              placeholder="e.g. Unhandled NullPointerException on Google Pay challenge abort"
              className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-2.5 text-xs sm:text-sm text-[#171717] focus:border-[#171717] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="bug-severity-select" className="block text-xs font-mono text-[#52525b] uppercase tracking-wider mb-1">
                Severity Level
              </label>
              <select
                id="bug-severity-select"
                value={bugSeverity}
                onChange={(e) => setBugSeverity(e.target.value as any)}
                className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-2.5 text-xs text-[#171717] font-mono focus:border-[#171717] focus:bg-white focus:outline-none"
              >
                <option value="Critical P0">Critical P0 - Blocker</option>
                <option value="High P1">High P1 - Major</option>
                <option value="Medium P2">Medium P2 - Normal</option>
                <option value="Low P3">Low P3 - Minor</option>
              </select>
            </div>
            <div>
              <label htmlFor="bug-feature-input" className="block text-xs font-mono text-[#52525b] uppercase tracking-wider mb-1">
                Related Feature Area
              </label>
              <input
                id="bug-feature-input"
                type="text"
                value={bugFeature}
                onChange={(e) => {
                  setBugFeature(e.target.value);
                  if (bugFormError) setBugFormError('');
                }}
                className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-2.5 text-xs text-[#171717] font-mono focus:border-[#171717] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-[6px] bg-[#fafafa] border border-[#ebebeb]">
            <input
              type="checkbox"
              id="figmaMismatch"
              checked={isMismatch}
              onChange={(e) => setIsMismatch(e.target.checked)}
              className="h-4 w-4 rounded border-[#ebebeb] text-[#171717] focus:ring-[#171717]"
            />
            <label htmlFor="figmaMismatch" className="text-xs text-[#171717] font-medium cursor-pointer">
              Tag as Figma Visual Spec Mismatch (links to Validation Studio)
            </label>
          </div>

          <div>
            <label htmlFor="bug-assignee-input" className="block text-xs font-mono text-[#52525b] uppercase tracking-wider mb-1">
              Assignee Engineer
            </label>
            <input
              id="bug-assignee-input"
              type="text"
              value={bugAssignee}
              onChange={(e) => {
                setBugAssignee(e.target.value);
                if (bugFormError) setBugFormError('');
              }}
              className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-2.5 text-xs text-[#171717] font-mono focus:border-[#171717] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="pt-4 border-t border-[#ebebeb] flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setLogBugModalOpen(false)}
              className="rounded-[6px] border border-[#ebebeb] bg-white px-4 py-2 text-xs text-[#4d4d4d] hover:bg-[#fafafa]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-[6px] bg-[#171717] px-5 py-2 text-xs font-medium text-white hover:bg-[#333333] transition-all shadow-[0px_1px_2px_rgba(0,0,0,0.08)]"
            >
              Log Bug Ticket
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
