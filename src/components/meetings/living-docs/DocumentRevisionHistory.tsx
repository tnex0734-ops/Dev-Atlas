import React from 'react';
import { CloudOff, Download, HardDrive, History, RotateCcw } from 'lucide-react';
import {
  DocumentAuditEvent,
  DocumentRevision,
  LivingDocument,
} from '../../../types/livingDocs';
import { getCloudAdaptersStatus } from '../../../services/livingDocs/adapters/CloudDocumentAdapters';
import { formatDateTime } from '../meetingUiHelpers';

interface DocumentRevisionHistoryProps {
  document: LivingDocument | null;
  revisions: DocumentRevision[];
  auditEvents: DocumentAuditEvent[];
  isBusy?: boolean;
  onDownloadRevision: (revisionNumber: number) => Promise<void>;
  onRestoreRevision: (revisionNumber: number) => Promise<void>;
}

export const DocumentRevisionHistory: React.FC<DocumentRevisionHistoryProps> = ({
  document,
  revisions,
  auditEvents,
  isBusy = false,
  onDownloadRevision,
  onRestoreRevision,
}) => {
  const cloudStatuses = getCloudAdaptersStatus();

  const sortedRevisions = [...revisions].sort((a, b) => b.revision - a.revision);
  const sortedEvents = [...auditEvents]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 12);

  return (
    <section
      aria-label="Document Revision History and Storage Status"
      className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          <h3 className="type-card-title text-[#18181b]">
            Immutable DOCX Revision History
          </h3>
        </div>
        {document && (
          <span className="font-mono tabular-nums text-xs text-[#52525b]">
            Current pointer: v{document.currentRevision}
          </span>
        )}
      </div>

      {/* Honest storage adapters status strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-950">
            <HardDrive className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>IndexedDB Local Demo: Active</span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-900">
            Full `.docx` Blobs and immutable versions persist across reloads in this browser.
          </p>
        </div>

        {cloudStatuses.map((status) => (
          <div
            key={status.provider}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-2.5"
          >
            <div className="flex items-center gap-1.5 font-semibold text-[#18181b]">
              <CloudOff className="h-3.5 w-3.5 text-[#52525b]" aria-hidden="true" />
              <span>{status.label}</span>
            </div>
            <p className="mt-1 text-[11px] text-[#52525b] text-pretty">{status.detail}</p>
          </div>
        ))}
      </div>

      {/* Revision list */}
      {sortedRevisions.length > 0 ? (
        <ul className="space-y-2.5">
          {sortedRevisions.map((rev) => {
            const isCurrent = rev.status === 'current';
            const kb = Math.max(1, Math.round(rev.byteSize / 1024));
            return (
              <li
                key={rev.id}
                className={`rounded-lg border px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                  isCurrent ? 'border-[#FF6039]/50 bg-[#FFF9F6]' : 'border-[#EBE5DC] bg-[#FAF7F2]'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums font-bold text-[#18181b]">
                      Revision v{rev.revision}
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                        isCurrent
                          ? 'bg-[#18181b] text-white'
                          : 'bg-[#E4DDD2] text-[#3f3f46]'
                      }`}
                    >
                      {isCurrent ? 'Current' : 'Superseded'}
                    </span>
                    {rev.sourceMeetingCode && (
                      <span className="font-mono text-[11px] text-[#C2410C] font-semibold">
                        {rev.sourceMeetingCode}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-[11px] text-[#52525b]">
                      {kb} KB • {rev.sha256.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[#3f3f46] text-pretty">
                    {rev.summaryNote || 'Document revision'} — approved by{' '}
                    <strong className="text-[#18181b]">{rev.approvedBy}</strong> (
                    {rev.reviewerRole || 'member'}) on {formatDateTime(rev.approvedAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onDownloadRevision(rev.revision)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download v{rev.revision}</span>
                  </button>
                  {!isCurrent && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onRestoreRevision(rev.revision)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3f3f46] hover:border-[#FF6039] hover:text-[#18181b] cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Restore as new version</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-[#52525b]">
          Link or import a `.docx` file to start tracking immutable document revisions.
        </p>
      )}

      {/* Recent audit events */}
      {sortedEvents.length > 0 && (
        <div className="pt-3 border-t border-[#F3EFE8] space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525b]">
            Documentation Sync Audit Log ({sortedEvents.length})
          </div>
          <ul className="space-y-1.5">
            {sortedEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-[#3f3f46] rounded bg-[#FAF7F2] px-2.5 py-1.5"
              >
                <span>
                  <span className="font-mono font-semibold text-[#18181b]">{ev.action}</span>
                  {ev.revision ? ` (v${ev.revision})` : ''} — {ev.detail}
                </span>
                <span className="font-mono tabular-nums text-[#52525b]">
                  {formatDateTime(ev.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
