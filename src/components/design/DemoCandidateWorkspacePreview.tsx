import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  FileWarning,
  FolderOpen,
  Inbox,
  Lock,
  Send,
  Settings,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { ReviewViewportPreset } from '../../types/expansionTypes';

interface DemoCandidateWorkspacePreviewProps {
  viewport: ReviewViewportPreset;
  isInteractiveDiscrepancyFixed: boolean;
  onToggleDiscrepancyFix: () => void;
}

type FauxTab = 'documents' | 'overview' | 'activity';

// Faux product UI browser screen (DEMO PRODUCTION PREVIEW) sized to align symmetrically
// beside the 520px live Figma Embed 2.0 preview. Built strictly as an illustrative mock
// screen — visibly labelled DEMO PRODUCTION PREVIEW and never claimed as live production.
export const DemoCandidateWorkspacePreview: React.FC<DemoCandidateWorkspacePreviewProps> = ({
  viewport,
  isInteractiveDiscrepancyFixed,
  onToggleDiscrepancyFix,
}) => {
  const [selectedDocType, setSelectedDocType] = useState('Identity document');
  const [requestCount, setRequestCount] = useState(0);
  const [activeTab, setActiveTab] = useState<FauxTab>('documents');

  const isMobile = viewport === 'mobile';
  const showSidebar = viewport === 'desktop';

  return (
    <div
      data-testid="demo-candidate-workspace-preview"
      className="flex flex-col h-[520px] rounded-lg border border-[#E4DDD2] bg-white overflow-hidden font-sans text-[#18181b] shadow-[0_12px_32px_-16px_rgba(24,24,27,0.16)]"
    >
      {/* Browser chrome bar (38px fixed height) */}
      <div className="h-[38px] shrink-0 flex items-center justify-between gap-2 px-3 bg-[#F6F2EC] border-b border-[#E4DDD2]">
        <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D6CFC3]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D6CFC3]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D6CFC3]" />
        </div>

        <div className="flex-1 min-w-0 max-w-[260px] mx-auto flex items-center justify-center gap-1.5 h-[24px] px-2.5 rounded-full bg-white border border-[#E4DDD2] text-[11px] text-[#52525b] overflow-hidden">
          <Lock className="h-3 w-3 shrink-0 text-[#52525b]" aria-hidden="true" />
          <span className="font-mono truncate">
            app.devatless.local/demo/candidate-workspace
          </span>
        </div>

        <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
          {isMobile ? 'DEMO' : 'DEMO PREVIEW'}
        </span>
      </div>

      {/* App interior shell */}
      <div className="flex flex-1 min-h-0 overflow-hidden bg-white">
        {/* Quiet full-height sidebar rail (wide desktop viewports only to prevent crowding) */}
        {showSidebar && (
          <aside
            aria-hidden="true"
            className="hidden 2xl:flex w-[132px] shrink-0 flex-col justify-between bg-[#FAF7F2] border-r border-[#EBE5DC] p-3"
          >
            <div className="space-y-4">
              <div className="px-2 text-[12px] font-semibold tracking-tight text-[#18181b]">
                Workspace
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[#52525b]">
                  <Inbox className="h-3.5 w-3.5 shrink-0" />
                  <span className="h-2 w-12 rounded-full bg-[#E4DDD2]" />
                </div>
                <div className="flex items-center gap-2 rounded-md bg-white border border-[#EBE5DC] px-2 py-1.5 font-medium text-[#18181b] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <Users className="h-3.5 w-3.5 shrink-0 text-[#18181b]" />
                  <span>Candidates</span>
                </div>
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[#52525b]">
                  <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                  <span className="h-2 w-16 rounded-full bg-[#E4DDD2]" />
                </div>
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[#52525b]">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="h-2 w-10 rounded-full bg-[#E4DDD2]" />
                </div>
              </div>

              <div className="pt-2 border-t border-[#EBE5DC] space-y-2.5 px-2">
                <div className="h-2 w-14 rounded-full bg-[#EAE4DA]" />
                <div className="h-2 w-20 rounded-full bg-[#F0EBE2]" />
                <div className="h-2 w-12 rounded-full bg-[#F0EBE2]" />
              </div>
            </div>

            <div className="flex items-center gap-2 px-2 pt-3 border-t border-[#EBE5DC] text-[#52525b]">
              <Settings className="h-3.5 w-3.5 shrink-0" />
              <span className="h-2 w-14 rounded-full bg-[#E4DDD2]" />
            </div>
          </aside>
        )}

        {/* Main faux application screen */}
        <div className="flex-1 min-w-0 flex flex-col justify-between overflow-hidden">
          <div className="flex-1 min-h-0 overflow-auto p-4 space-y-4">
            {/* Subject header row */}
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  aria-hidden="true"
                  className="h-9 w-9 shrink-0 rounded-full bg-[#F3ECE1] border border-[#E4DDD2] flex items-center justify-center text-[12px] font-semibold text-[#18181b]"
                >
                  CD
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-[1.3] text-[#18181b]">
                    Candidate Demo 001 — Frontend Engineer
                  </div>
                  <div className="text-[11px] leading-[1.3] text-[#52525b]">
                    Synthetic profile • Stage: Document verification
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleDiscrepancyFix();
                }}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer"
              >
                <SlidersHorizontal className="h-3 w-3 text-[#C2410C]" aria-hidden="true" />
                <span>{isInteractiveDiscrepancyFixed ? 'Reset Demo Discrepancies' : 'Simulate Fix'}</span>
              </button>
            </div>

            {/* Quiet KPI strip */}
            <div className={`grid ${isMobile ? 'grid-cols-2' : 'grid-cols-3'} gap-2.5`}>
              <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-2">
                <div className="text-[11px] text-[#52525b]">Checklist</div>
                <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-[#18181b]">
                  1 / 2
                </div>
              </div>
              <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-2">
                <div className="text-[11px] text-[#52525b]">Pending item</div>
                <div className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-amber-900">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>1 missing</span>
                </div>
              </div>
              {!isMobile && (
                <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-2">
                  <div className="text-[11px] text-[#52525b]">Requests sent</div>
                  <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-[#18181b]">
                    {requestCount}
                  </div>
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-4 border-b border-[#EBE5DC] text-[12px]">
              {(
                [
                  ['documents', 'Documents'],
                  ['overview', 'Overview'],
                  ['activity', 'Activity'],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTab(tabId);
                  }}
                  className={`pb-2 -mb-px border-b-2 font-medium transition-colors cursor-pointer ${
                    activeTab === tabId
                      ? 'border-[#18181b] text-[#18181b]'
                      : 'border-transparent text-[#52525b] hover:text-[#18181b]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Active tab content */}
            {activeTab === 'documents' && (
              <div className="space-y-2.5">
                <div className="rounded-lg border border-[#EBE5DC] divide-y divide-[#EBE5DC] bg-white">
                  {/* Real rows: focused story */}
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-[12px]">
                    <div className="min-w-0">
                      <div className="font-medium text-[#18181b]">Resume (PDF/DOCX)</div>
                      <div className="text-[11px] text-[#52525b] tabular-nums">
                        Uploaded 2h ago • 1.4 MB
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Complete
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-[12px] bg-[#FFFBF5]">
                    <div className="min-w-0">
                      <div className="font-medium text-[#18181b]">Identity document</div>
                      <div className="text-[11px] text-[#52525b]">
                        Required before offer review
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                      <FileWarning className="h-3 w-3" aria-hidden="true" />
                      Missing
                    </span>
                  </div>

                  {/* Quiet filler rows so the checklist reads as a real populated screen */}
                  <div
                    aria-hidden="true"
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="h-2.5 w-32 rounded-full bg-[#ECE7DF]" />
                      <div className="h-2 w-20 rounded-full bg-[#F3EFE8]" />
                    </div>
                    <div className="h-5 w-16 rounded-full bg-[#F3EFE8]" />
                  </div>
                  <div
                    aria-hidden="true"
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="h-2.5 w-28 rounded-full bg-[#ECE7DF]" />
                      <div className="h-2 w-24 rounded-full bg-[#F3EFE8]" />
                    </div>
                    <div className="h-5 w-14 rounded-full bg-[#F3EFE8]" />
                  </div>
                </div>

                {/* Discrepancy #2: helper text toggle */}
                {isInteractiveDiscrepancyFixed ? (
                  <p className="text-[11px] leading-[1.4] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                    Accepted formats: PDF or DOCX up to 10 MB via expiring upload link (Figma helper spec matched).
                  </p>
                ) : (
                  <p className="text-[11px] leading-[1.4] text-rose-800 bg-rose-50/70 border border-rose-200 rounded-md px-3 py-1.5">
                    [Discrepancy PIN-002: Upload helper text omitted in current build]
                  </p>
                )}
              </div>
            )}

            {activeTab === 'overview' && (
              <div className="space-y-3" aria-label="Candidate overview preview">
                <div className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 space-y-2">
                  <div className="text-[12px] font-semibold text-[#18181b]">Review status</div>
                  <div className="text-[11px] text-[#52525b]">
                    Awaiting identity verification upload before advancing to hiring panel.
                  </div>
                </div>
                <div className="space-y-2.5 rounded-lg border border-[#EBE5DC] p-3" aria-hidden="true">
                  <div className="h-2.5 w-3/5 rounded-full bg-[#ECE7DF]" />
                  <div className="h-2 w-4/5 rounded-full bg-[#F3EFE8]" />
                  <div className="h-2 w-2/5 rounded-full bg-[#F3EFE8]" />
                </div>
              </div>
            )}

            {activeTab === 'activity' && (
              <div className="rounded-lg border border-[#EBE5DC] divide-y divide-[#EBE5DC] text-[11px]">
                <div className="flex items-center justify-between px-3 py-2.5">
                  <span className="text-[#18181b]">Resume uploaded by candidate</span>
                  <span className="text-[#52525b] tabular-nums">2h ago</span>
                </div>
                <div className="flex items-center justify-between px-3 py-2.5">
                  <span className="text-[#18181b]">Checklist generated (demo rule)</span>
                  <span className="text-[#52525b] tabular-nums">Yesterday</span>
                </div>
                {requestCount > 0 && (
                  <div className="flex items-center justify-between px-3 py-2.5 bg-[#FFFBF5]">
                    <span className="font-medium text-[#18181b]">
                      Requested {selectedDocType} ({requestCount}x)
                    </span>
                    <span className="text-[#52525b]">Just now</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action footer — Discrepancy #1 toggles spacing (pt-3 vs pt-6) */}
          <div
            className={`shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 pb-3 border-t border-[#EBE5DC] bg-[#FAF7F2] ${
              isInteractiveDiscrepancyFixed ? 'pt-3' : 'pt-6'
            }`}
          >
            <select
              aria-label="Select missing document to request"
              value={selectedDocType}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setSelectedDocType(e.target.value)}
              className="rounded-md border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-[12px] text-[#18181b]"
            >
              <option value="Identity document">Identity document</option>
              <option value="Education proof">Education proof</option>
            </select>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRequestCount((c) => c + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181b] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#3f3f46] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Request Document{requestCount > 0 ? ` (${requestCount})` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
