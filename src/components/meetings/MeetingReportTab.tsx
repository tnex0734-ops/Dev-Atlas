import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Printer,
  FileText,
  Clock,
  FileJson,
  FileCheck2,
  Loader2,
  Eye,
  ArrowUpRight,
} from 'lucide-react';
import { ProjectMeeting } from '../../types';
import {
  ExportableReportSection,
  downloadTextFile,
  exportReportAsPrintablePDF,
  formatReportAsMarkdown,
  formatReportAsPlainText,
  formatSectionAsText,
} from '../../services/meetingExportService';
import {
  computeMeetingDocumentFingerprint,
  downloadMeetingDocx,
  generateMeetingDocxPackage,
} from '../../services/livingDocs/docxGeneratorService';
import { renderDocxBlobPreview } from '../../services/livingDocs/docxPreviewService';
import { copyTextToClipboard } from './meetingUiHelpers';

interface MeetingReportTabProps {
  meeting: ProjectMeeting;
  onReopenTranscript: () => void;
  onOpenLivingDocs?: () => void;
  onJumpToSegment: (segmentId: string) => void;
  onCopySuccess: (msg: string) => void;
  onWarning: (msg: string) => void;
}

export const MeetingReportTab: React.FC<MeetingReportTabProps> = ({
  meeting,
  onReopenTranscript,
  onOpenLivingDocs,
  onJumpToSegment,
  onCopySuccess,
  onWarning,
}) => {
  const report = meeting.intelligenceReport;
  const safeBaseName = `${meeting.meetingCode.toLowerCase()}-meeting-report`;

  const [reportFormatMode, setReportFormatMode] = useState<'structured' | 'docx'>('structured');
  const [docxMeta, setDocxMeta] = useState<{
    fileName: string;
    byteSize: number;
    sha256: string;
    blob: Blob;
  } | null>(null);
  const [isBuildingDocx, setIsBuildingDocx] = useState(false);
  const [docxError, setDocxError] = useState<string | null>(null);
  const docxHostRef = useRef<HTMLDivElement | null>(null);

  const meetingFingerprint = useMemo(
    () => computeMeetingDocumentFingerprint(meeting),
    [meeting]
  );

  useEffect(() => {
    if (reportFormatMode !== 'docx') return;
    let cancelled = false;
    setIsBuildingDocx(true);
    setDocxError(null);
    generateMeetingDocxPackage(meeting)
      .then(async (pkg) => {
        if (cancelled) return;
        setDocxMeta({
          fileName: pkg.fileName,
          byteSize: pkg.byteSize,
          sha256: pkg.sha256,
          blob: pkg.blob,
        });
        if (docxHostRef.current) {
          await renderDocxBlobPreview(pkg.blob, docxHostRef.current);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDocxError(
            err instanceof Error ? err.message : 'Unable to compile live Word DOCX preview.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsBuildingDocx(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportFormatMode, meeting, meetingFingerprint]);

  const handleDownloadDocx = async () => {
    try {
      const res = await downloadMeetingDocx(meeting);
      onCopySuccess(`Downloaded ${res.fileName} (${Math.max(1, Math.round(res.byteSize / 1024))} KB)`);
    } catch (err) {
      onWarning(err instanceof Error ? err.message : 'Unable to generate Word (.docx) file.');
    }
  };

  const copySection = async (section: ExportableReportSection, label: string) => {
    const ok = await copyTextToClipboard(formatSectionAsText(meeting, section));
    if (ok) onCopySuccess(`Copied ${label}`);
    else onWarning('Could not access clipboard in this browser.');
  };

  const handleCopyFullSummary = async () => {
    const ok = await copyTextToClipboard(formatReportAsMarkdown(meeting));
    if (ok) onCopySuccess('Copied full meeting report (Markdown)');
    else onWarning('Could not access clipboard in this browser.');
  };

  const handleExportPDF = () => {
    const opened = exportReportAsPrintablePDF(meeting);
    if (!opened) {
      onWarning('Popup blocked — allow popups or download Markdown/Text minutes instead.');
    }
  };

  const sectionWrapper = (
    num: string,
    title: string,
    copyKey: ExportableReportSection | null,
    children: React.ReactNode
  ) => (
    <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-[#f3efe8] pb-2.5">
        <h3 className="text-base font-semibold text-[#18181b]">
          <span className="font-mono text-[#C2410C] mr-2 tabular-nums">{num}.</span>
          {title}
        </h3>
        {copyKey && (
          <button
            type="button"
            onClick={() => copySection(copyKey, title)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525b] hover:text-[#C2410C] cursor-pointer"
          >
            <Copy className="h-3 w-3" />
            Copy
          </button>
        )}
      </div>
      {children}
    </section>
  );

  return (
    <div className="space-y-4">
      {/* Export Actions Bar */}
      <div className="rounded-xl border border-[#EBE5DC] bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="type-section-title text-[#18181b]">Shareable Meeting Intelligence Report</h2>
          <p className="text-xs sm:text-sm text-[#52525b] mt-1">
            Structured 10-section report ready for stakeholders who did not attend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void handleDownloadDocx()} className="btn-primary-orange text-xs py-2 px-3.5">
            <Download className="h-3.5 w-3.5" />
            Word (.docx)
          </button>
          <button type="button" onClick={handleCopyFullSummary} className="btn-secondary-dark text-xs py-2 px-3">
            <Copy className="h-3.5 w-3.5" />
            Copy Summary
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(`${safeBaseName}.md`, formatReportAsMarkdown(meeting), 'text/markdown;charset=utf-8');
              onCopySuccess('Downloaded Markdown report');
            }}
            className="btn-secondary-dark text-xs py-2 px-3"
          >
            <Download className="h-3.5 w-3.5" />
            Markdown (.md)
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(`${safeBaseName}.txt`, formatReportAsPlainText(meeting), 'text/plain;charset=utf-8');
              onCopySuccess('Downloaded plain-text minutes');
            }}
            className="btn-secondary-dark text-xs py-2 px-3"
          >
            <FileText className="h-3.5 w-3.5" />
            Minutes (.txt)
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(`${safeBaseName}.json`, JSON.stringify(meeting, null, 2), 'application/json;charset=utf-8');
              onCopySuccess('Downloaded structured JSON');
            }}
            className="btn-secondary-dark text-xs py-2 px-3"
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON
          </button>
          <button type="button" onClick={handleExportPDF} className="btn-secondary-dark text-xs py-2 px-3">
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button type="button" onClick={onReopenTranscript} className="btn-secondary-dark text-xs py-2 px-3">
            Reopen Transcript
          </button>
        </div>
      </div>

      {/* Report View Mode Toggle: Structured Sections vs Live Word (.docx) Document */}
      <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex rounded-lg border border-[#E4DDD2] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setReportFormatMode('structured')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
              reportFormatMode === 'structured'
                ? 'bg-[#18181b] text-white'
                : 'text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Structured Report
          </button>
          <button
            type="button"
            onClick={() => setReportFormatMode('docx')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
              reportFormatMode === 'docx'
                ? 'bg-[#18181b] text-white'
                : 'text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Live Word Document (.docx)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[#52525b]">
            {reportFormatMode === 'docx'
              ? 'Real OOXML .docx compiled live from meeting outcomes'
              : 'Switch to Live Word Document (.docx) to preview formatted Word pages'}
          </span>
          {onOpenLivingDocs && (
            <button
              type="button"
              onClick={onOpenLivingDocs}
              className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline cursor-pointer"
            >
              <span>Update Existing .docx</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {reportFormatMode === 'docx' && (
        <section
          aria-label="Live Word Document Report Preview"
          className="rounded-xl border border-[#EBE5DC] bg-white overflow-hidden"
        >
          <div className="border-b border-[#EBE5DC] bg-[#FAF7F2] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#C2410C]" />
              <strong className="text-[#18181b]">
                {docxMeta?.fileName || `${meeting.meetingCode}_Minutes.docx`}
              </strong>
              {docxMeta && (
                <span className="font-mono text-[11px] text-[#52525b] tabular-nums">
                  {Math.max(1, Math.round(docxMeta.byteSize / 1024))} KB • SHA-256{' '}
                  {docxMeta.sha256.slice(0, 12)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleDownloadDocx()}
              className="btn-primary-orange text-xs py-1.5 px-3"
            >
              <Download className="h-3.5 w-3.5" />
              Download Word (.docx)
            </button>
          </div>
          <div className="p-4 bg-[#F3EFE8]/60 min-h-[420px] max-h-[760px] overflow-auto">
            {isBuildingDocx && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-xs text-[#3f3f46]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C2410C]" />
                <span>Compiling live .docx package from meeting intelligence...</span>
              </div>
            )}
            {docxError && (
              <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                {docxError}
              </div>
            )}
            <div
              ref={docxHostRef}
              className="docx-preview-host bg-white rounded-lg shadow-sm border border-[#E4DDD2] min-h-[360px]"
            />
          </div>
        </section>
      )}

      {reportFormatMode === 'structured' && (
        <>
          {meeting.isDemoData && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">
              DEMO DATA — This report summarizes a synthetic illustrative transcript for demonstration purposes.
            </div>
          )}

          {/* 1. Meeting Information */}
      {sectionWrapper(
        '1',
        'Meeting Information',
        null,
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <dt className="text-[#52525b]">Title & ID</dt>
            <dd className="font-semibold text-[#18181b]">{meeting.meetingCode}: {meeting.title}</dd>
          </div>
          <div>
            <dt className="text-[#52525b]">Date & Time</dt>
            <dd className="font-semibold text-[#18181b]">
              {meeting.date}{meeting.time ? ` • ${meeting.time}` : ''} ({meeting.durationMinutes} min)
            </dd>
          </div>
          <div>
            <dt className="text-[#52525b]">Type / Project</dt>
            <dd className="font-semibold text-[#18181b]">
              {meeting.meetingType || 'General'}{meeting.projectOrTeam ? ` • ${meeting.projectOrTeam}` : ''}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#52525b]">Participants ({meeting.attendees.length})</dt>
            <dd className="font-medium text-[#18181b]">
              {meeting.attendees.map((a) => `${a.name} (${a.role})`).join(', ') || 'None specified'}
            </dd>
          </div>
          <div>
            <dt className="text-[#52525b]">Analysis Engine</dt>
            <dd className="font-medium text-[#18181b]">
              {report?.providerLabel || 'Manual summary record'}
            </dd>
          </div>
        </dl>
      )}

      {/* 2. Executive Summary */}
      {sectionWrapper(
        '2',
        'Executive Summary',
        'executive-summary',
        report ? (
          <div className="space-y-2 text-xs sm:text-sm text-[#27272a] leading-relaxed">
            <p>{report.executiveSummary.overviewParagraph}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                <span className="font-bold text-[#18181b] block mb-0.5">Why the meeting happened</span>
                {report.executiveSummary.purpose}
              </div>
              <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                <span className="font-bold text-[#18181b] block mb-0.5">
                  Purpose achieved: {report.executiveSummary.purposeAchieved.toUpperCase()}
                </span>
                {report.executiveSummary.purposeNote}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#27272a]">{meeting.summary}</p>
        )
      )}

      {/* 3. What Happened in the Meeting */}
      {sectionWrapper(
        '3',
        'What Happened in the Meeting',
        'what-happened',
        report ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#27272a]">
            {[
              { label: 'Problems Raised', items: report.whatHappened.problemsRaised },
              { label: 'Proposed Solutions', items: report.whatHappened.proposedSolutions },
              { label: 'Different Opinions', items: report.whatHappened.differentOpinions },
              { label: 'Agreements', items: report.whatHappened.agreements },
              { label: 'Disagreements', items: report.whatHappened.disagreements },
              { label: 'Final Outcomes', items: report.whatHappened.finalOutcomes },
            ].map((grp) => (
              <div key={grp.label} className="space-y-1">
                <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#52525b]">{grp.label}</h4>
                {grp.items.length > 0 ? (
                  <ul className="space-y-1 leading-relaxed">
                    {grp.items.map((x, i) => (
                      <li key={i} className="flex gap-1.5"><span className="text-[#52525b]">•</span><span>{x}</span></li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[#52525b] italic">None explicitly recorded.</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#52525b] italic">No transcript analysis attached.</p>
        )
      )}

      {/* 4. Topic-wise Discussion */}
      {sectionWrapper(
        '4',
        'Topic-wise Discussion',
        'topics',
        (report?.whatHappened.topics || []).length > 0 ? (
          <div className="space-y-2.5 text-xs">
            {report!.whatHappened.topics.map((t) => (
              <div key={t.id} className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#18181b]">{t.topic}</span>
                  {t.startTimestamp && t.sourceSegmentIds[0] && (
                    <button
                      type="button"
                      onClick={() => onJumpToSegment(t.sourceSegmentIds[0])}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#C2410C] hover:underline cursor-pointer"
                    >
                      <Clock className="h-3 w-3" />
                      {t.startTimestamp}{t.endTimestamp && t.endTimestamp !== t.startTimestamp ? `–${t.endTimestamp}` : ''}
                    </button>
                  )}
                </div>
                <p className="text-[#52525b] leading-relaxed">{t.summary}</p>
                <p className="text-[#18181b]"><strong>Outcome:</strong> {t.outcome}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            {meeting.discussionPoints.map((dp, i) => (
              <div key={i} className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                <span className="font-bold text-[#18181b]">{dp.topic}</span>
                <p className="text-[#52525b] mt-0.5">{dp.summary}</p>
              </div>
            ))}
          </div>
        )
      )}

      {/* 5. Speaker-wise Contributions */}
      {sectionWrapper(
        '5',
        'Speaker-wise Contributions',
        'speakers',
        (report?.speakerContributions || []).length > 0 ? (
          <div className="space-y-2.5 text-xs">
            {report!.speakerContributions.map((sc) => (
              <div key={sc.speakerId} className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#18181b]">
                    {sc.speakerName}{sc.speakerRole ? ` (${sc.speakerRole})` : ''}
                  </span>
                  <span className="font-mono text-[11px] text-[#52525b]">
                    {sc.segmentCount} segments • {sc.sharePercent}% share
                  </span>
                </div>
                {sc.suggestions.length > 0 && <p><strong>Suggestions:</strong> {sc.suggestions.join('; ')}</p>}
                {sc.concerns.length > 0 && <p><strong>Concerns:</strong> {sc.concerns.join('; ')}</p>}
                {sc.acceptedResponsibilities.length > 0 && (
                  <p><strong>Accepted responsibilities:</strong> {sc.acceptedResponsibilities.join('; ')}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#52525b] italic">No speaker-attributed transcript available.</p>
        )
      )}

      {/* 6. Key Decisions */}
      {sectionWrapper(
        '6',
        'Key Decisions',
        'decisions',
        meeting.decisions.length > 0 ? (
          <div className="space-y-2 text-xs">
            {meeting.decisions.map((d) => (
              <div key={d.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                <div className="space-y-0.5 flex-1 min-w-0">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#52525b] mr-2">
                    [{(d.decisionStatus || 'confirmed').toUpperCase()}]
                  </span>
                  <span className="font-semibold text-[#18181b]">{d.title || d.text}</span>
                  {d.title && <p className="text-[#52525b]">{d.text}</p>}
                </div>
                {d.timestamp && d.sourceSegmentIds?.[0] && (
                  <button
                    type="button"
                    onClick={() => onJumpToSegment(d.sourceSegmentIds![0])}
                    className="font-mono text-[11px] text-[#C2410C] hover:underline shrink-0 cursor-pointer"
                  >
                    {d.timestamp}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#52525b] italic">No decisions recorded.</p>
        )
      )}

      {/* 7. Action Items and Owners */}
      {sectionWrapper(
        '7',
        'Action Items and Owners',
        'action-items',
        meeting.actionItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EBE5DC] text-[10px] font-mono uppercase text-[#52525b]">
                  <th className="py-2 pr-3">Task</th>
                  <th className="py-2 px-3">Owner</th>
                  <th className="py-2 px-3">Due Date</th>
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f3efe8]">
                {meeting.actionItems.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 text-[#18181b] font-medium">{a.text}</td>
                    <td className="py-2 px-3 whitespace-nowrap">{a.owner}</td>
                    <td className="py-2 px-3 whitespace-nowrap text-[#52525b]">{a.dueDate || 'Not specified'}</td>
                    <td className="py-2 px-3 whitespace-nowrap capitalize">{(a.category || 'assigned').replace('-', ' ')}</td>
                    <td className="py-2 pl-3 whitespace-nowrap capitalize">{a.done ? 'Done' : a.status || 'Open'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-[#52525b] italic">No action items recorded.</p>
        )
      )}

      {/* 8. Unresolved Questions */}
      {sectionWrapper(
        '8',
        'Unresolved Questions',
        'unresolved',
        (report?.unresolvedItems || []).length > 0 ? (
          <ul className="space-y-1.5 text-xs text-[#27272a]">
            {report!.unresolvedItems.map((u) => (
              <li key={u.id} className="flex flex-wrap items-start justify-between gap-2">
                <span>
                  <span className="font-mono text-[10px] font-bold uppercase text-amber-900 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded mr-2">
                    {u.kind.replace('-', ' ')}
                  </span>
                  {u.text}
                </span>
                {u.timestamp && u.sourceSegmentIds[0] && (
                  <button
                    type="button"
                    onClick={() => onJumpToSegment(u.sourceSegmentIds[0])}
                    className="font-mono text-[11px] text-[#C2410C] hover:underline cursor-pointer"
                  >
                    {u.timestamp}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : meeting.unresolvedQuestions.length > 0 ? (
          <ul className="space-y-1 text-xs text-[#27272a]">
            {meeting.unresolvedQuestions.map((q, i) => (
              <li key={i}>• {q}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#52525b] italic">No unresolved questions recorded.</p>
        )
      )}

      {/* 9. Risks and Blockers */}
      {sectionWrapper(
        '9',
        'Risks and Blockers',
        'risks',
        (report?.risksAndBlockers || []).length > 0 ? (
          <ul className="space-y-1.5 text-xs text-[#27272a]">
            {report!.risksAndBlockers.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2">
                <span>
                  <span className="font-mono text-[10px] font-bold uppercase text-rose-800 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded mr-2">
                    {r.kind}
                  </span>
                  {r.text}
                </span>
                {r.timestamp && r.sourceSegmentIds[0] && (
                  <button
                    type="button"
                    onClick={() => onJumpToSegment(r.sourceSegmentIds[0])}
                    className="font-mono text-[11px] text-[#C2410C] hover:underline cursor-pointer"
                  >
                    {r.timestamp}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#52525b] italic">No explicit risks or blockers detected.</p>
        )
      )}

      {/* 10. Next Steps */}
      {sectionWrapper(
        '10',
        'Next Steps',
        'next-steps',
        (report?.nextSteps || []).length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <h4 className="font-mono text-[11px] font-bold uppercase text-emerald-800">Confirmed Commitments</h4>
              {report!.nextSteps.filter((s) => s.kind === 'confirmed-commitment').length > 0 ? (
                <ul className="space-y-1.5">
                  {report!.nextSteps
                    .filter((s) => s.kind === 'confirmed-commitment')
                    .map((s) => (
                      <li key={s.id} className="rounded-lg bg-emerald-50/40 border border-emerald-200 p-2">
                        <span className="font-medium text-[#18181b]">{s.text}</span>
                        <div className="text-[11px] text-[#52525b] mt-0.5">
                          {s.owner ? `Owner: ${s.owner}` : 'Owner: Unassigned'}
                          {s.dueDate ? ` • ${s.dueDate}` : ''}
                        </div>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-[#52525b] italic">No confirmed commitments extracted.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <h4 className="font-mono text-[11px] font-bold uppercase text-sky-800">AI Suggestions & Follow-ups</h4>
              {report!.nextSteps.filter((s) => s.kind === 'ai-suggestion').length > 0 ? (
                <ul className="space-y-1.5">
                  {report!.nextSteps
                    .filter((s) => s.kind === 'ai-suggestion')
                    .map((s) => (
                      <li key={s.id} className="rounded-lg bg-sky-50/40 border border-sky-200 p-2 text-[#18181b]">
                        {s.text}
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-[#52525b] italic">No additional suggestions.</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#52525b] italic">No next steps recorded.</p>
        )
      )}
        </>
      )}
    </div>
  );
};
