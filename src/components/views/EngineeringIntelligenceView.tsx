import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Search,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Clock,
  ShieldCheck,
  Wrench,
  BookOpen,
  Sparkles,
  Plus,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAI } from '../../context/AIContext';
import {
  IncidentHumanOverride,
  buildUnifiedIncidents,
  computeActionableIncidentStats,
} from '../../services/incidentIntelligenceService';
import { IncidentCategory, IncidentPreventiveAction, IncidentRecord } from '../../types/incidentTypes';

const CATEGORIES: Array<'All' | IncidentCategory> = [
  'All',
  'QA',
  'Security',
  'Runtime',
  'Deployment',
  'Integration',
];

export const EngineeringIntelligenceView: React.FC = () => {
  const {
    incidents,
    securityFindings,
    securityEvidence,
    bugs,
    qaTestCases,
    setActiveSection,
    retestFinding,
    recordMemoryEvent,
    showToast,
  } = useProject();
  const { openStudio, sendMessage } = useAI();

  const [categoryFilter, setCategoryFilter] = useState<'All' | IncidentCategory>('All');
  const [focusFilter, setFocusFilter] = useState<'all' | 'open' | 'unverified-cause' | 'needs-retest'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [overrides, setOverrides] = useState<Record<string, IncidentHumanOverride>>({});

  // Human root cause & preventive action editors
  const [rootCauseDraft, setRootCauseDraft] = useState('');
  const [newPreventionText, setNewPreventionText] = useState('');
  const [newPreventionKind, setNewPreventionKind] = useState<IncidentPreventiveAction['kind']>('regression-test');

  const allIncidents = useMemo(
    () =>
      buildUnifiedIncidents({
        incidents,
        securityFindings,
        securityEvidence,
        bugs,
        qaTestCases,
        overrides,
      }),
    [incidents, securityFindings, securityEvidence, bugs, qaTestCases, overrides]
  );

  const stats = useMemo(() => computeActionableIncidentStats(allIncidents), [allIncidents]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allIncidents.filter((rec) => {
      if (categoryFilter !== 'All' && rec.category !== categoryFilter) return false;
      if (focusFilter === 'open' && rec.stage === 'resolved') return false;
      if (focusFilter === 'unverified-cause' && rec.confirmedRootCause) return false;
      if (focusFilter === 'needs-retest' && rec.verification?.retestStatus === 'passed') return false;
      if (q) {
        return `${rec.code} ${rec.title} ${rec.description} ${rec.affectedArea} ${rec.category}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [allIncidents, categoryFilter, focusFilter, searchQuery]);

  const selected: IncidentRecord | undefined =
    allIncidents.find((r) => r.id === selectedId) || filtered[0] || allIncidents[0];

  const handleConfirmRootCause = (rec: IncidentRecord) => {
    const summary = rootCauseDraft.trim() || rec.suspectedCauseHypothesis?.summary;
    if (!summary) return;
    const now = new Date().toISOString().split('T')[0];
    setOverrides((prev) => ({
      ...prev,
      [rec.id]: {
        ...prev[rec.id],
        confirmedRootCause: {
          summary,
          verifiedBy: 'Engineering Reviewer',
          verifiedAt: now,
        },
      },
    }));
    recordMemoryEvent({
      eventType: 'validated',
      state: 'validated',
      title: `Root Cause Verified: ${rec.code}`,
      summary,
      entityType: 'incident',
      entityId: rec.code,
      entityLabel: `${rec.code}: ${rec.title}`,
      whyChanged: 'Human reviewer confirmed root cause from incident evidence.',
      author: 'Engineering Reviewer',
      role: 'qa',
      source: 'manual',
      rationaleRecorded: true,
    });
    setRootCauseDraft('');
    showToast(`Confirmed root cause recorded for ${rec.code}`, 'success');
  };

  const handleAddPreventiveAction = (rec: IncidentRecord) => {
    if (!newPreventionText.trim()) return;
    const existing = overrides[rec.id]?.preventiveActions || rec.preventiveActions;
    const next: IncidentPreventiveAction[] = [
      ...existing,
      {
        id: `prev-${Date.now()}`,
        kind: newPreventionKind,
        text: newPreventionText.trim(),
        done: false,
      },
    ];
    setOverrides((prev) => ({
      ...prev,
      [rec.id]: { ...prev[rec.id], preventiveActions: next },
    }));
    setNewPreventionText('');
    showToast('Preventive action added', 'success');
  };

  const handleTogglePrevention = (rec: IncidentRecord, actionId: string) => {
    const existing = overrides[rec.id]?.preventiveActions || rec.preventiveActions;
    const next = existing.map((a) => (a.id === actionId ? { ...a, done: !a.done } : a));
    setOverrides((prev) => ({
      ...prev,
      [rec.id]: { ...prev[rec.id], preventiveActions: next },
    }));
  };

  const handleRetest = async (rec: IncidentRecord) => {
    if (rec.sourceType === 'security') {
      await retestFinding(rec.sourceId);
      return;
    }
    setOverrides((prev) => ({
      ...prev,
      [rec.id]: {
        ...prev[rec.id],
        retestNote: 'Human verification check marked retest passed.',
      },
    }));
    showToast(`Verification logged for ${rec.code}`, 'info');
  };

  const handleAskAboutIncident = (rec: IncidentRecord) => {
    openStudio('qa');
    setTimeout(() => {
      sendMessage(
        `Analyze incident [${rec.code}] "${rec.title}" (${rec.category}, affected: ${rec.affectedArea}). Separate confirmed evidence from hypotheses and suggest concrete prevention checks.`
      );
    }, 150);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <header className="border-b border-[#E4DDD2] pb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-[#C2410C]" />
          <h1 className="type-page-title text-[#18181b]">
            Engineering Intelligence
          </h1>
        </div>

        {/* Direct access to preserved specialist subviews */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => setActiveSection('security')} className="btn-secondary-dark text-xs py-1.5 px-3">
            Security Center
          </button>
          <button type="button" onClick={() => setActiveSection('qa-status')} className="btn-secondary-dark text-xs py-1.5 px-3">
            QA Test Matrix
          </button>
          <button type="button" onClick={() => setActiveSection('bugs')} className="btn-secondary-dark text-xs py-1.5 px-3">
            Bug Tracker
          </button>
          <button type="button" onClick={() => setActiveSection('release-readiness')} className="btn-secondary-dark text-xs py-1.5 px-3">
            Release Gate
          </button>
        </div>
      </header>

      {/* Actionable Signals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setFocusFilter(focusFilter === 'open' ? 'all' : 'open')}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
            focusFilter === 'open' ? 'border-[#FF6039] bg-[#FFF9F6]' : 'border-[#E4DDD2] bg-white hover:border-[#18181b]/40'
          }`}
        >
          <div className="text-[11px] font-mono font-bold uppercase text-[#52525b]">Unresolved Issues</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#18181b]">{stats.openCount}</div>
        </button>

        <button
          type="button"
          onClick={() => setFocusFilter(focusFilter === 'unverified-cause' ? 'all' : 'unverified-cause')}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
            focusFilter === 'unverified-cause' ? 'border-[#FF6039] bg-[#FFF9F6]' : 'border-[#E4DDD2] bg-white hover:border-[#18181b]/40'
          }`}
        >
          <div className="text-[11px] font-mono font-bold uppercase text-[#52525b]">Missing Root Cause</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#C2410C]">{stats.lackingConfirmedCauseCount}</div>
        </button>

        <button
          type="button"
          onClick={() => setFocusFilter(focusFilter === 'needs-retest' ? 'all' : 'needs-retest')}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
            focusFilter === 'needs-retest' ? 'border-[#FF6039] bg-[#FFF9F6]' : 'border-[#E4DDD2] bg-white hover:border-[#18181b]/40'
          }`}
        >
          <div className="text-[11px] font-mono font-bold uppercase text-[#52525b]">Awaiting Retest</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#18181b]">{stats.lackingRetestCount}</div>
        </button>

        <div className="rounded-xl border border-[#E4DDD2] bg-white p-4">
          <div className="text-[11px] font-mono font-bold uppercase text-[#52525b]">Open Preventions</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#18181b]">{stats.openPreventionCount}</div>
          {stats.recurringAreas.length > 0 && (
            <div className="text-xs text-[#52525b] mt-0.5 truncate">
              {stats.recurringAreas[0].area} ({stats.recurringAreas[0].count})
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#E4DDD2] bg-white p-3.5 flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter incidents by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | IncidentCategory)}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#18181b] focus:border-[#FF6039] focus:bg-white focus:outline-none cursor-pointer"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter incidents by verification status"
            value={focusFilter}
            onChange={(e) => setFocusFilter(e.target.value as typeof focusFilter)}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#18181b] focus:border-[#FF6039] focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="open">Unresolved Only</option>
            <option value="unverified-cause">Missing Root Cause</option>
            <option value="needs-retest">Awaiting Retest</option>
          </select>
        </div>

        <div className="relative md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#52525b]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by code, area, or symptom..."
            aria-label="Filter incidents"
            className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] pl-8 pr-3 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Master-Detail Incident Workspace */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center space-y-2">
          <CheckCircle2 className="h-8 w-8 text-emerald-700 mx-auto" />
          <h3 className="text-base font-bold text-[#18181b]">No incident records match this filter</h3>
          <p className="text-xs text-[#52525b]">Clear filters or switch category to inspect all QA, security, and runtime items.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Incident List */}
          <div className="lg:col-span-5 space-y-2.5">
            {filtered.map((rec) => {
              const isSelected = selected?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedId(rec.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'border-[#FF6039] bg-[#FFF9F6]'
                      : 'border-[#E4DDD2] bg-white hover:border-[#18181b]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-[#18181b] bg-[#FAF7F2] border border-[#E4DDD2] px-2 py-0.5 rounded">
                        {rec.code}
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-[#52525b] border border-[#E4DDD2] px-1.5 py-0.5 rounded">
                        {rec.category}
                      </span>
                      {rec.severity && (
                        <span
                          className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                            rec.severity === 'critical'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : rec.severity === 'high'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {rec.severity}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] capitalize text-[#52525b]">
                      {rec.stage.replace('-', ' ')}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-[#18181b]">{rec.title}</div>
                  <div className="text-xs text-[#52525b] flex items-center justify-between">
                    <span className="truncate">{rec.affectedArea}</span>
                    {rec.confirmedRootCause ? (
                      <span className="text-emerald-800 font-semibold shrink-0">Cause verified</span>
                    ) : (
                      <span className="text-[#C2410C] font-semibold shrink-0">Hypothesis only</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Incident Detail */}
          {selected && (
            <div className="lg:col-span-7 rounded-xl border border-[#E4DDD2] bg-white p-5 sm:p-6 space-y-5">
              {/* Header */}
              <div className="border-b border-[#f3efe8] pb-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#18181b] bg-[#FAF7F2] border border-[#E4DDD2] px-2 py-0.5 rounded">
                      {selected.code}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#52525b]">
                      {selected.category} • {selected.rawStatus}
                    </span>
                    {selected.isDemoData && (
                      <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-300">
                        DEMO DATA
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAskAboutIncident(selected)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask DevAtlas about incident
                  </button>
                </div>

                <h2 className="type-card-title text-lg sm:text-xl font-semibold text-[#18181b]">{selected.title}</h2>
                <p className="text-xs sm:text-sm text-[#3f3f46] leading-relaxed">{selected.description}</p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#52525b] font-mono pt-1">
                  <span>Affected: <strong className="text-[#18181b]">{selected.affectedArea}</strong></span>
                  {selected.firstObserved && <span>Observed: {selected.firstObserved}</span>}
                  {selected.affectedUsersCount !== undefined && (
                    <span>Users: {selected.affectedUsersCount.toLocaleString()}</span>
                  )}
                </div>
              </div>

              {/* Lifecycle Stepper */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b]">
                  Incident Lifecycle
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  {['Signal', 'Evidence', 'Investigation', 'Root Cause', 'Remediation', 'Verification', 'Prevention'].map(
                    (step) => (
                      <span
                        key={step}
                        className="px-2 py-0.5 rounded border border-[#E4DDD2] bg-[#FAF7F2] text-[#3f3f46]"
                      >
                        {step}
                      </span>
                    )
                  )}
                </div>
              </div>

              {/* AI Hypothesis vs Human-Verified Root Cause */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-amber-900">
                    Suspected Cause (Hypothesis — Unverified)
                  </div>
                  <p className="text-[#18181b] leading-relaxed">
                    {selected.suspectedCauseHypothesis?.summary || 'No hypothesis recorded yet.'}
                  </p>
                  {selected.suspectedCauseHypothesis?.confidenceNote && (
                    <p className="text-[11px] text-[#52525b]">{selected.suspectedCauseHypothesis.confidenceNote}</p>
                  )}
                </div>

                <div
                  className={`rounded-lg border p-3.5 space-y-2 ${
                    selected.confirmedRootCause
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-[#E4DDD2] bg-[#FAF7F2]'
                  }`}
                >
                  <div className="font-mono text-[10px] font-bold uppercase text-[#18181b]">
                    Confirmed Root Cause (Human Verified)
                  </div>
                  {selected.confirmedRootCause ? (
                    <>
                      <p className="text-[#18181b] font-medium leading-relaxed">{selected.confirmedRootCause.summary}</p>
                      <p className="text-[11px] text-emerald-800">
                        Verified by {selected.confirmedRootCause.verifiedBy} ({selected.confirmedRootCause.verifiedAt})
                      </p>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[#52525b] italic">Not yet verified by a human engineer.</p>
                      <input
                        type="text"
                        value={rootCauseDraft}
                        onChange={(e) => setRootCauseDraft(e.target.value)}
                        placeholder="Enter verified root cause (or confirm hypothesis)..."
                        className="w-full rounded border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmRootCause(selected)}
                        className="inline-flex items-center gap-1 rounded bg-[#18181b] text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        Confirm Root Cause
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Remediation & Verification */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-[#E4DDD2] bg-white p-3.5 space-y-1">
                  <div className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[#52525b]">
                    <Wrench className="h-3 w-3" />
                    Remediation
                  </div>
                  <p className="text-[#18181b] leading-relaxed">
                    {selected.remediation?.steps || 'Pending triage and assignment.'}
                  </p>
                  {selected.remediation?.owner && (
                    <p className="text-[11px] text-[#52525b]">Owner: {selected.remediation.owner}</p>
                  )}
                </div>

                <div className="rounded-lg border border-[#E4DDD2] bg-white p-3.5 space-y-2">
                  <div className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[#52525b]">
                    <CheckCircle2 className="h-3 w-3" />
                    Retest &amp; Verification
                  </div>
                  <p className="text-[#18181b] font-semibold capitalize">
                    Status: {selected.verification?.retestStatus || 'not-run'}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleRetest(selected)}
                    className="rounded border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer"
                  >
                    Run / Record Retest
                  </button>
                </div>
              </div>

              {/* Preventive Actions */}
              <div className="space-y-2.5 pt-1 border-t border-[#f3efe8]">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525b] flex items-center gap-1.5">
                  <BookOpen className="h-3 w-3" />
                  Prevention &amp; Guardrails ({selected.preventiveActions.length})
                </div>
                <div className="space-y-1.5">
                  {selected.preventiveActions.map((act) => (
                    <label
                      key={act.id}
                      className="flex items-start gap-2 rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] p-2.5 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={act.done}
                        onChange={() => handleTogglePrevention(selected, act.id)}
                        className="mt-0.5 accent-[#FF6039]"
                      />
                      <div className="flex-1">
                        <span className="font-mono text-[10px] font-bold uppercase text-[#52525b] mr-1.5">
                          [{act.kind}]
                        </span>
                        <span className={act.done ? 'line-through text-[#52525b]' : 'text-[#18181b]'}>
                          {act.text}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <select
                    value={newPreventionKind}
                    onChange={(e) => setNewPreventionKind(e.target.value as IncidentPreventiveAction['kind'])}
                    className="rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="regression-test">Regression Test</option>
                    <option value="guardrail">Guardrail</option>
                    <option value="alert">Alert</option>
                    <option value="runbook">Runbook</option>
                    <option value="documentation">Documentation</option>
                  </select>
                  <input
                    type="text"
                    value={newPreventionText}
                    onChange={(e) => setNewPreventionText(e.target.value)}
                    placeholder="Add preventive test, alert, or runbook step..."
                    className="flex-1 rounded-lg border border-[#E4DDD2] bg-white px-3 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddPreventiveAction(selected)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Timeline */}
              <div className="space-y-2 pt-2 border-t border-[#f3efe8]">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525b] flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Event Timeline
                </div>
                <div className="space-y-1.5">
                  {selected.timeline.map((ev) => (
                    <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                      <span className="font-mono text-[10px] text-[#52525b] shrink-0 pt-0.5">{ev.timestamp}</span>
                      <div>
                        <span className="font-semibold text-[#18181b]">{ev.title}</span>
                        <p className="text-[#52525b]">{ev.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Specialist Deep Links */}
              <div className="pt-2 border-t border-[#f3efe8] flex flex-wrap gap-2">
                {selected.evidenceLinks.map((lnk, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSection(lnk.section)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    {lnk.label}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
