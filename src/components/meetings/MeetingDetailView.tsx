import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Download,
  Users,
  BrainCircuit,
  FileCheck2,
  FileText,
  Sparkles,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  ShieldCheck,
  Loader2,
  Scale,
  Lock,
  Check,
  X,
  Undo2,
} from 'lucide-react';
import {
  MeetingActionItem,
  MeetingDecisionItem,
  MeetingType,
  ProjectMeeting,
} from '../../types';
import { AIProviderConfig } from '../../types/aiTypes';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import {
  analyzeMeetingWithAI,
  recomputeReportFromEditedMeeting,
  slugifySpeakerId,
} from '../../services/meetingIntelligenceService';
import { formatSectionAsText } from '../../services/meetingExportService';
import {
  computeMeetingDocumentFingerprint,
  downloadMeetingDocx,
} from '../../services/livingDocs/docxGeneratorService';
import { livingDocumentRepository } from '../../services/livingDocs/livingDocumentRepository';
import {
  MEETING_TYPES,
  copyTextToClipboard,
  formatReadableDate,
  getProcessingStatusVariant,
  getSpeakerInitials,
  toIsoDateInput,
} from './meetingUiHelpers';
import { TranscriptTab } from './TranscriptTab';
import { SpeakersTab } from './SpeakersTab';
import { DecisionsTab } from './DecisionsTab';
import { ActionItemsTab } from './ActionItemsTab';
import { MeetingReportTab } from './MeetingReportTab';

import { useOptionalAuth } from '../../context/AuthContext';
import { RoleType } from '../../types';
import { DocumentationUpdatesPanel } from './living-docs/DocumentationUpdatesPanel';

export type MeetingDetailTab =
  | 'overview'
  | 'transcript'
  | 'speakers'
  | 'decisions'
  | 'actions'
  | 'docs'
  | 'report';

interface MeetingDetailViewProps {
  meeting: ProjectMeeting;
  projectId?: string;
  activeRole?: RoleType;
  onBack: () => void;
  onUpdateMeeting: (meetingId: string, updates: Partial<ProjectMeeting>) => void;
  onToggleActionItem: (meetingId: string, actionId: string, done: boolean) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onAskAI: (meeting: ProjectMeeting) => void;
  onNavigateSection: (section: 'decisions' | 'tasks') => void;
  onToast: (
    text: string,
    type?: 'success' | 'info' | 'error' | 'amber',
    action?: { label: string; onClick: () => void }
  ) => void;
  providerConfig: AIProviderConfig;
}

export const MeetingDetailView: React.FC<MeetingDetailViewProps> = ({
  meeting,
  projectId,
  activeRole = 'dev',
  onBack,
  onUpdateMeeting,
  onToggleActionItem,
  onDeleteMeeting,
  onAskAI,
  onNavigateSection,
  onToast,
  providerConfig,
}) => {
  const [activeTab, setActiveTab] = useState<MeetingDetailTab>('overview');
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<string | null>(null);
  const [showPipelineDetails, setShowPipelineDetails] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);

  // Executive summary inline editing
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');

  // Edit metadata / attach transcript modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(meeting.title);
  const [editDate, setEditDate] = useState(toIsoDateInput(meeting.date));
  const [editTime, setEditTime] = useState(meeting.time || '');
  const [editDuration, setEditDuration] = useState(String(meeting.durationMinutes || 30));
  const [editType, setEditType] = useState<MeetingType>(meeting.meetingType || 'General');
  const [editTeam, setEditTeam] = useState(meeting.projectOrTeam || '');
  const [editDescription, setEditDescription] = useState(meeting.description || '');
  const [editRawTranscript, setEditRawTranscript] = useState(meeting.transcriptSource?.rawText || '');
  const [useExternalAI, setUseExternalAI] = useState(false);

  // Edit history for Undo support inside meeting edits
  const [undoHistory, setUndoHistory] = useState<ProjectMeeting[]>([]);
  const undoHistoryRef = useRef<ProjectMeeting[]>([]);
  undoHistoryRef.current = undoHistory;

  const pushMeetingUndo = (): ProjectMeeting => {
    const snapshot = JSON.parse(JSON.stringify(meeting)) as ProjectMeeting;
    const nextHistory = [...undoHistoryRef.current.slice(-14), snapshot];
    undoHistoryRef.current = nextHistory;
    setUndoHistory(nextHistory);
    return snapshot;
  };

  const handleUndoLastEdit = () => {
    const current = undoHistoryRef.current;
    if (current.length === 0) return;
    const prevMeeting = current[current.length - 1];
    const nextHistory = current.slice(0, -1);
    undoHistoryRef.current = nextHistory;
    setUndoHistory(nextHistory);
    onUpdateMeeting(meeting.id, {
      title: prevMeeting.title,
      date: prevMeeting.date,
      time: prevMeeting.time,
      durationMinutes: prevMeeting.durationMinutes,
      meetingType: prevMeeting.meetingType,
      projectOrTeam: prevMeeting.projectOrTeam,
      description: prevMeeting.description,
      attendees: prevMeeting.attendees,
      summary: prevMeeting.summary,
      status: prevMeeting.status,
      processingStatus: prevMeeting.processingStatus,
      processingError: prevMeeting.processingError,
      discussionPoints: prevMeeting.discussionPoints,
      decisions: prevMeeting.decisions,
      actionItems: prevMeeting.actionItems,
      unresolvedQuestions: prevMeeting.unresolvedQuestions,
      transcriptSource: prevMeeting.transcriptSource,
      transcriptSegments: prevMeeting.transcriptSegments,
      intelligenceReport: prevMeeting.intelligenceReport,
    });
    onToast(`Reverted last edit to ${meeting.meetingCode}`, 'info');
  };

  const hasApiKey = Boolean(providerConfig.apiKey && providerConfig.apiKey.trim().length > 0);
  const report = meeting.intelligenceReport;
  const procStatus = meeting.processingStatus || (report ? 'Analyzed' : 'Needs Review');

  const counts = useMemo(() => {
    const confirmed = meeting.decisions.filter((d) => !d.decisionStatus || d.decisionStatus === 'confirmed').length;
    const pendingActions = meeting.actionItems.filter((a) => !a.done).length;
    const segmentsCount = meeting.transcriptSegments?.length || 0;
    const speakersCount = report?.speakerContributions.length || 0;
    return { confirmed, pendingActions, segmentsCount, speakersCount };
  }, [meeting, report]);

  const jumpToTranscriptSegment = (segmentId: string) => {
    setHighlightedSegmentId(segmentId);
    setActiveTab('transcript');
  };

  const openEditModal = () => {
    setEditTitle(meeting.title);
    setEditDate(toIsoDateInput(meeting.date));
    setEditTime(meeting.time || '');
    setEditDuration(String(meeting.durationMinutes || 30));
    setEditType(meeting.meetingType || 'General');
    setEditTeam(meeting.projectOrTeam || '');
    setEditDescription(meeting.description || '');
    setEditRawTranscript(meeting.transcriptSource?.rawText || '');
    setUseExternalAI(false);
    setIsEditModalOpen(true);
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;

    const rawChanged = editRawTranscript.trim() !== (meeting.transcriptSource?.rawText || '').trim();
    const safeDuration = Math.max(1, parseInt(editDuration, 10) || meeting.durationMinutes || 30);
    const nextDate = editDate ? formatReadableDate(editDate) : meeting.date;

    const baseUpdates: Partial<ProjectMeeting> = {
      title: editTitle.trim(),
      date: nextDate,
      time: editTime.trim() || undefined,
      durationMinutes: safeDuration,
      meetingType: editType,
      projectOrTeam: editTeam.trim() || undefined,
      description: editDescription.trim() || undefined,
    };

    if (rawChanged && editRawTranscript.trim()) {
      setIsReanalyzing(true);
      try {
        pushMeetingUndo();
        const result = await analyzeMeetingWithAI({
          title: editTitle.trim(),
          description: editDescription.trim() || undefined,
          meetingType: editType,
          projectOrTeam: editTeam.trim() || undefined,
          date: nextDate,
          durationMinutes: safeDuration,
          participants: meeting.attendees,
          rawTranscript: editRawTranscript,
          useExternalAI: useExternalAI && hasApiKey,
          providerConfig,
        });

        onUpdateMeeting(meeting.id, {
          ...baseUpdates,
          attendees: result.participants,
          summary: result.summary,
          discussionPoints: result.discussionPoints,
          decisions: result.decisions,
          actionItems: result.actionItems,
          unresolvedQuestions: result.unresolvedQuestions,
          processingStatus:
            result.report.warnings.length > 0 || result.report.evidenceStatus !== 'sufficient'
              ? 'Needs Review'
              : 'Analyzed',
          processingError: undefined,
          transcriptSource: {
            inputMethod: meeting.transcriptSource?.inputMethod === 'demo' ? 'demo' : 'pasted',
            fileName: meeting.transcriptSource?.fileName,
            importedAt: new Date().toISOString(),
            rawText: editRawTranscript,
            speakerLabelsRetained: true,
            diarizationAvailable: false,
            audioTranscriptionNote:
              'Speaker labels retained from text. Automatic audio diarization is not configured.',
          },
          transcriptSegments: result.segments,
          intelligenceReport: result.report,
        });
        onToast('Meeting updated and transcript re-analyzed', 'success');
      } catch (err) {
        onUpdateMeeting(meeting.id, {
          ...baseUpdates,
          processingStatus: 'Failed',
          processingError: err instanceof Error ? err.message : 'Analysis failed.',
        });
        onToast('Transcript analysis failed. Details preserved.', 'error');
      } finally {
        setIsReanalyzing(false);
        setIsEditModalOpen(false);
      }
      return;
    }

    pushMeetingUndo();
    onUpdateMeeting(meeting.id, baseUpdates);
    setIsEditModalOpen(false);
    onToast('Meeting details updated', 'success', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const handleReanalyze = async () => {
    const raw = meeting.transcriptSource?.rawText || '';
    if (!raw.trim()) {
      openEditModal();
      return;
    }
    setIsReanalyzing(true);
    try {
      pushMeetingUndo();
      const result = await analyzeMeetingWithAI({
        title: meeting.title,
        description: meeting.description,
        meetingType: meeting.meetingType,
        projectOrTeam: meeting.projectOrTeam,
        date: meeting.date,
        durationMinutes: meeting.durationMinutes,
        participants: meeting.attendees,
        rawTranscript: raw,
        existingSegments: meeting.transcriptSegments,
        useExternalAI: false,
        providerConfig,
      });

      onUpdateMeeting(meeting.id, {
        attendees: result.participants,
        summary: result.summary,
        discussionPoints: result.discussionPoints,
        decisions: result.decisions,
        actionItems: result.actionItems,
        unresolvedQuestions: result.unresolvedQuestions,
        transcriptSegments: result.segments,
        intelligenceReport: result.report,
        processingStatus:
          result.report.warnings.length > 0 || result.report.evidenceStatus !== 'sufficient'
            ? 'Needs Review'
            : 'Analyzed',
        processingError: undefined,
      });
      onToast('Re-analyzed transcript with local pipeline', 'success');
    } catch (err) {
      onUpdateMeeting(meeting.id, {
        processingStatus: 'Failed',
        processingError: err instanceof Error ? err.message : 'Failed to analyze.',
      });
      onToast('Analysis failed', 'error');
    } finally {
      setIsReanalyzing(false);
    }
  };

  const handleUpdateSegmentSpeaker = (segmentId: string, newName: string, newRole?: string) => {
    pushMeetingUndo();
    const nextSegments = (meeting.transcriptSegments || []).map((s) =>
      s.id === segmentId
        ? {
            ...s,
            speakerName: newName,
            speakerId: slugifySpeakerId(newName),
            speakerRole: newRole,
            speakerConfidence: 'explicit' as const,
          }
        : s
    );

    // Ensure attendee list reflects renamed speaker without losing existing roles
    const nextAttendees = [...meeting.attendees];
    if (!nextAttendees.some((a) => a.name.toLowerCase() === newName.toLowerCase())) {
      nextAttendees.push({
        name: newName,
        role: newRole || 'Participant',
        speakerId: slugifySpeakerId(newName),
      });
    }

    const nextReport = report
      ? recomputeReportFromEditedMeeting({
          title: meeting.title,
          description: meeting.description,
          meetingType: meeting.meetingType,
          segments: nextSegments,
          participants: nextAttendees,
          decisions: meeting.decisions,
          actionItems: meeting.actionItems,
          existingReport: report,
        })
      : undefined;

    onUpdateMeeting(meeting.id, {
      transcriptSegments: nextSegments,
      attendees: nextAttendees,
      intelligenceReport: nextReport,
    });
    onToast(`Speaker label updated to "${newName}" (original raw transcript preserved)`, 'info', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const handleUpdateDecision = (decisionId: string, updates: Partial<MeetingDecisionItem>) => {
    pushMeetingUndo();
    const nextDecisions = meeting.decisions.map((d) => (d.id === decisionId ? { ...d, ...updates } : d));
    const nextReport = report
      ? recomputeReportFromEditedMeeting({
          title: meeting.title,
          description: meeting.description,
          meetingType: meeting.meetingType,
          segments: meeting.transcriptSegments || [],
          participants: meeting.attendees,
          decisions: nextDecisions,
          actionItems: meeting.actionItems,
          existingReport: report,
        })
      : undefined;
    onUpdateMeeting(meeting.id, {
      decisions: nextDecisions,
      intelligenceReport: nextReport,
    });
    onToast('Decision updated and marked human-edited', 'success', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const handleUpdateAction = (actionId: string, updates: Partial<MeetingActionItem>) => {
    pushMeetingUndo();
    const nextActions = meeting.actionItems.map((a) => (a.id === actionId ? { ...a, ...updates } : a));
    const nextReport = report
      ? recomputeReportFromEditedMeeting({
          title: meeting.title,
          description: meeting.description,
          meetingType: meeting.meetingType,
          segments: meeting.transcriptSegments || [],
          participants: meeting.attendees,
          decisions: meeting.decisions,
          actionItems: nextActions,
          existingReport: report,
        })
      : undefined;
    onUpdateMeeting(meeting.id, {
      actionItems: nextActions,
      intelligenceReport: nextReport,
    });
    onToast('Action item updated', 'success', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const handleAddAction = (action: Omit<MeetingActionItem, 'id'>) => {
    pushMeetingUndo();
    const newItem: MeetingActionItem = {
      ...action,
      id: `mact-${Date.now()}`,
    };
    const nextActions = [...meeting.actionItems, newItem];
    const nextReport = report
      ? recomputeReportFromEditedMeeting({
          title: meeting.title,
          description: meeting.description,
          meetingType: meeting.meetingType,
          segments: meeting.transcriptSegments || [],
          participants: meeting.attendees,
          decisions: meeting.decisions,
          actionItems: nextActions,
          existingReport: report,
        })
      : undefined;
    onUpdateMeeting(meeting.id, {
      actionItems: nextActions,
      intelligenceReport: nextReport,
      status: 'Action Required',
    });
    onToast('Action item added', 'success', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const handleSaveSummaryEdit = () => {
    if (!summaryDraft.trim()) return;
    pushMeetingUndo();
    const nextReport = report
      ? {
          ...report,
          executiveSummary: {
            ...report.executiveSummary,
            overviewParagraph: summaryDraft.trim(),
          },
          humanReviewed: true,
          humanReviewedAt: new Date().toISOString(),
          humanEditedFields: Array.from(new Set([...(report.humanEditedFields || []), 'executiveSummary'])),
        }
      : undefined;
    onUpdateMeeting(meeting.id, {
      summary: summaryDraft.trim(),
      intelligenceReport: nextReport,
    });
    setIsEditingSummary(false);
    onToast('Executive summary updated', 'success', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const handleMarkReviewed = () => {
    if (!report) return;
    pushMeetingUndo();
    onUpdateMeeting(meeting.id, {
      processingStatus: 'Analyzed',
      intelligenceReport: {
        ...report,
        humanReviewed: true,
        humanReviewedAt: new Date().toISOString(),
      },
    });
    onToast('Meeting report marked as human-reviewed', 'success', {
      label: 'Undo',
      onClick: handleUndoLastEdit,
    });
  };

  const copySection = async (key: 'executive-summary' | 'what-happened' | 'unresolved' | 'next-steps', label: string) => {
    const ok = await copyTextToClipboard(formatSectionAsText(meeting, key));
    if (ok) onToast(`Copied ${label}`, 'info');
  };

  const auth = useOptionalAuth();

  const resolvedProjectId = projectId || meeting.workspaceId || 'ws-signals-flagship';
  const reviewerUserId = auth?.user?.uid || (!auth || auth.isDemoMode ? 'demo-local-reviewer' : '');
  const reviewerName =
    auth?.profile?.displayName ||
    auth?.user?.displayName ||
    (auth && !auth.isDemoMode ? '' : 'Demo Workspace Reviewer');
  const reviewerRole: RoleType = auth?.projectRole || activeRole;
  const isProjectMember = Boolean(auth?.user || !auth || auth.isDemoMode);

  const meetingFingerprint = useMemo(
    () => computeMeetingDocumentFingerprint(meeting),
    [meeting]
  );

  useEffect(() => {
    void livingDocumentRepository
      .syncAutoMeetingDocxIfExists({
        projectId: resolvedProjectId,
        meeting,
        actorUserId: reviewerName || reviewerUserId || 'Meeting Intelligence',
        actorRole: reviewerRole,
      })
      .catch(() => undefined);
  }, [resolvedProjectId, meeting, meetingFingerprint, reviewerName, reviewerUserId, reviewerRole]);

  const handleQuickDownloadDocx = async () => {
    try {
      const res = await downloadMeetingDocx(meeting);
      onToast(`Downloaded ${res.fileName}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not build .docx file.', 'error');
    }
  };

  const tabs: Array<{ id: MeetingDetailTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'transcript', label: 'Transcript', count: counts.segmentsCount || undefined },
    { id: 'speakers', label: 'Speakers', count: counts.speakersCount || undefined },
    { id: 'decisions', label: 'Decisions', count: meeting.decisions.length },
    { id: 'actions', label: 'Action Items', count: meeting.actionItems.length },
    { id: 'docs', label: 'Documentation Updates' },
    { id: 'report', label: 'Report' },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Back breadcrumb */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525b] hover:text-[#18181b] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Meetings
      </button>

      {/* ── Meeting Header Card ── */}
      <header className="rounded-2xl border border-[#EBE5DC] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#18181b] bg-[#FAF7F2] border border-[#EBE5DC] px-2.5 py-0.5 rounded-md">
                {meeting.meetingCode}
              </span>
              {meeting.isDemoData && (
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300">
                  {meeting.demoLabel || 'DEMO DATA'}
                </span>
              )}
              <StatusBadge label={procStatus} variant={getProcessingStatusVariant(procStatus)} size="sm" />
              <span className="text-xs font-medium text-[#52525b] bg-[#FAF7F2] border border-[#EBE5DC] px-2 py-0.5 rounded-md">
                {meeting.meetingType || 'General'}
              </span>
              {report && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525b] bg-[#FAF7F2] border border-[#EBE5DC] px-2 py-0.5 rounded-md">
                  <Lock className="h-3 w-3" />
                  {report.externalTransferPerformed ? report.providerLabel : 'Local pipeline'}
                </span>
              )}
            </div>

            <h1 className="type-page-title text-[#18181b]">
              {meeting.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52525b] tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#18181b]">
                <Calendar className="h-3.5 w-3.5 text-[#C2410C]" />
                {meeting.date}{meeting.time ? ` • ${meeting.time}` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#18181b]">
                <Clock className="h-3.5 w-3.5 text-[#C2410C]" />
                {meeting.durationMinutes} min
              </span>
              {meeting.projectOrTeam && <span>{meeting.projectOrTeam}</span>}
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#52525b]" />
                {meeting.attendees.length} participants
              </span>
            </div>

            {/* Participants strip */}
            {meeting.attendees.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {meeting.attendees.map((person, idx) => (
                  <span
                    key={`${person.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] border border-[#EBE5DC] pl-1 pr-2.5 py-0.5 text-xs text-[#18181b]"
                  >
                    <span className="h-4 w-4 rounded-full bg-[#18181b] text-white flex items-center justify-center text-[9px] font-bold">
                      {getSpeakerInitials(person.name)}
                    </span>
                    <span className="font-semibold">{person.name}</span>
                    {person.role && <span className="text-[#52525b] text-[11px]">({person.role})</span>}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReanalyze}
              disabled={isReanalyzing}
              className="btn-secondary-dark text-xs py-2 px-3"
            >
              {isReanalyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF6039]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#FF6039]" />
              )}
              <span>{meeting.transcriptSource?.rawText ? 'Re-analyze' : 'Attach Transcript'}</span>
            </button>

            <button type="button" onClick={openEditModal} className="btn-secondary-dark text-xs py-2 px-3">
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={handleUndoLastEdit}
              disabled={undoHistory.length === 0}
              className="btn-secondary-dark text-xs py-2 px-3 disabled:opacity-45 disabled:cursor-not-allowed"
              aria-label="Undo last meeting edit"
              title="Revert the most recent edit in this meeting"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo{undoHistory.length > 0 ? ` (${undoHistory.length})` : ''}</span>
            </button>

            <button type="button" onClick={() => onAskAI(meeting)} className="btn-secondary-dark text-xs py-2 px-3">
              <BrainCircuit className="h-3.5 w-3.5 text-[#C2410C]" />
              <span>Ask DevAtlas about this meeting</span>
            </button>

            <button type="button" onClick={() => setActiveTab('report')} className="btn-primary-orange text-xs py-2 px-4">
              <FileText className="h-3.5 w-3.5" />
              <span>Report & Export</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete meeting ${meeting.meetingCode} ("${meeting.title}")?`)) {
                  onDeleteMeeting(meeting.id);
                }
              }}
              className="p-2 rounded-lg border border-[#EBE5DC] text-[#52525b] hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete meeting"
              aria-label="Delete meeting"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Error notice if failed */}
        {meeting.processingError && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Processing error: {meeting.processingError}</span>
          </div>
        )}

        {/* Concise Pipeline & Human Review Strip */}
        {report && (
          <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#52525b]">
                <span className="font-semibold text-[#18181b]">
                  Evidence: <span className="capitalize">{report.evidenceStatus}</span>
                </span>
                <span>•</span>
                <span>
                  {report.pipelineStages.length} pipeline stages completed
                </span>
                {report.warnings.length > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-amber-900 font-semibold">
                      {report.warnings.length} notice{report.warnings.length === 1 ? '' : 's'} to review
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3">
                {report.humanReviewed ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Human Reviewed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleMarkReviewed}
                    className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Mark Reviewed
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPipelineDetails((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#52525b] hover:text-[#18181b] font-semibold cursor-pointer"
                >
                  Pipeline Details
                  {showPipelineDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {showPipelineDetails && (
              <div className="mt-3 pt-3 border-t border-[#EBE5DC] space-y-2.5">
                {report.warnings.length > 0 && (
                  <ul className="space-y-1 text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    {report.warnings.map((w, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {report.pipelineStages.map((st, idx) => (
                    <div key={idx} className="rounded-lg bg-white border border-[#EBE5DC] p-2">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold">
                        <span className="text-[#18181b]">{st.stage}</span>
                        <span
                          className={
                            st.status === 'completed'
                              ? 'text-emerald-800'
                              : st.status === 'warning'
                              ? 'text-amber-900'
                              : 'text-[#52525b]'
                          }
                        >
                          {st.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#52525b] mt-0.5">{st.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* ── Main Navigation Tabs ── */}
      <nav aria-label="Meeting sections" className="flex items-center gap-1 border-b border-[#EBE5DC] overflow-x-auto pb-px">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-[#FF6039] text-[#18181b]'
                  : 'border-transparent text-[#52525b] hover:text-[#18181b] hover:border-[#D6CFC3]'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-[#FFF0EC] text-[#C2410C]' : 'bg-[#F3EFE8] text-[#52525b]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ── Tab Body ── */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Quick Live Word Document (.docx) Strip */}
          <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <FileCheck2 className="h-4 w-4 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#18181b]">
                  Documented Meeting Format (.docx) &amp; Live Sync
                </p>
                <p className="text-[#52525b] text-[11px] mt-0.5">
                  Preview this meeting as a formatted Word document, patch an existing project `.docx`, or download directly.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('docs')}
                className="btn-secondary-dark text-xs py-1.5 px-3"
              >
                <FileText className="h-3.5 w-3.5 text-[#C2410C]" />
                <span>View / Sync Live .docx</span>
              </button>
              <button
                type="button"
                onClick={() => void handleQuickDownloadDocx()}
                className="btn-primary-orange text-xs py-1.5 px-3"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .docx</span>
              </button>
            </div>
          </div>

          {/* Executive Summary */}
          <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3efe8] pb-3">
              <div>
                <h2 className="type-section-title text-[#18181b]">Executive Summary</h2>
                <p className="text-xs sm:text-sm text-[#52525b] mt-1">Concise briefing for anyone who did not attend.</p>
              </div>
              <div className="flex items-center gap-2">
                {!isEditingSummary && (
                  <button
                    type="button"
                    onClick={() => {
                      setSummaryDraft(report?.executiveSummary.overviewParagraph || meeting.summary);
                      setIsEditingSummary(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525b] hover:text-[#18181b] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => copySection('executive-summary', 'Executive Summary')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525b] hover:text-[#C2410C] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
            </div>

            {isEditingSummary ? (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  className="w-full rounded-lg border border-[#EBE5DC] p-3 text-sm text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingSummary(false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#EBE5DC] px-3 py-1.5 text-xs font-semibold text-[#52525b] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSummaryEdit}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Save Summary
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#18181b] leading-relaxed">
                {report?.executiveSummary.overviewParagraph || meeting.summary}
              </p>
            )}

            {report && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
                <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52525b] mb-1">
                    Why It Happened
                  </div>
                  <p className="text-[#27272a] leading-relaxed">{report.executiveSummary.purpose}</p>
                </div>
                <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52525b] mb-1">
                    What Was Discussed
                  </div>
                  <p className="text-[#27272a] leading-relaxed">{report.executiveSummary.whatWasDiscussed}</p>
                </div>
                <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52525b] mb-1">
                    Purpose Achieved:{' '}
                    <span
                      className={
                        report.executiveSummary.purposeAchieved === 'yes'
                          ? 'text-emerald-800'
                          : report.executiveSummary.purposeAchieved === 'partially'
                          ? 'text-amber-900'
                          : 'text-[#52525b]'
                      }
                    >
                      {report.executiveSummary.purposeAchieved.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[#27272a] leading-relaxed">{report.executiveSummary.purposeNote}</p>
                </div>
              </div>
            )}

            {/* Quick grounded counts row */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#f3efe8] text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('decisions')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#18181b] hover:text-[#C2410C] cursor-pointer"
              >
                <Scale className="h-3.5 w-3.5 text-[#FF6039]" />
                {counts.confirmed} confirmed decision{counts.confirmed === 1 ? '' : 's'} →
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('actions')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#18181b] hover:text-[#C2410C] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                {counts.pendingActions} open action item{counts.pendingActions === 1 ? '' : 's'} →
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('transcript')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#18181b] hover:text-[#C2410C] cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-[#52525b]" />
                {counts.segmentsCount > 0 ? `${counts.segmentsCount} transcript segments →` : 'No transcript attached'}
              </button>
            </div>
          </section>

          {/* Meeting Outcomes (Agreed, Concerns, Resolved Disagreements, Unresolved) */}
          {meeting.outcomes && (
            <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <h2 className="type-section-title text-[#18181b]">Meeting Outcomes</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {[
                  { title: 'Agreed Points', items: meeting.outcomes.agreedPoints },
                  { title: 'Concerns Raised', items: meeting.outcomes.concernsRaised },
                  { title: 'Resolved Disagreements', items: meeting.outcomes.resolvedDisagreements },
                  { title: 'Unresolved Questions', items: meeting.outcomes.unresolvedQuestions },
                ].map((box) => (
                  <div key={box.title} className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3.5 space-y-1.5">
                    <div className="font-semibold text-[#18181b]">{box.title}</div>
                    {box.items.length > 0 ? (
                      <ul className="space-y-1 text-[#3f3f46]">
                        {box.items.map((item, idx) => (
                          <li key={idx} className="flex gap-1.5">
                            <span className="text-[#52525b]">•</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[#52525b]">None recorded.</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* What Happened in the Meeting? */}
          <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#f3efe8] pb-3">
              <div>
                <h2 className="type-section-title text-[#18181b]">What Happened in the Meeting?</h2>
                <p className="text-xs sm:text-sm text-[#52525b] mt-1">Structured breakdown of topics, problems, solutions, opinions, and outcomes.</p>
              </div>
              <button
                type="button"
                onClick={() => copySection('what-happened', 'What Happened')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525b] hover:text-[#C2410C] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>

            {report && report.whatHappened.topics.length > 0 ? (
              <>
                <div className="space-y-3">
                  {report.whatHappened.topics.map((topic) => (
                    <div key={topic.id} className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#18181b]">{topic.topic}</h3>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-[#52525b]">
                          <span>{topic.speakers.join(', ')}</span>
                          {topic.startTimestamp && topic.sourceSegmentIds[0] && (
                            <button
                              type="button"
                              onClick={() => jumpToTranscriptSegment(topic.sourceSegmentIds[0])}
                              className="inline-flex items-center gap-1 text-[#C2410C] font-semibold bg-white border border-[#FFD6CC] px-2 py-0.5 rounded hover:bg-[#FFF0EC] cursor-pointer"
                            >
                              <Clock className="h-3 w-3" />
                              {topic.startTimestamp}
                              {topic.endTimestamp && topic.endTimestamp !== topic.startTimestamp ? `–${topic.endTimestamp}` : ''}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-[#27272a] leading-relaxed">{topic.summary}</p>
                      <p className="text-xs text-[#18181b]">
                        <strong>Outcome:</strong> {topic.outcome}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 text-xs">
                  {[
                    { label: 'Problems Raised', items: report.whatHappened.problemsRaised, accent: 'text-rose-800' },
                    { label: 'Proposed Solutions', items: report.whatHappened.proposedSolutions, accent: 'text-sky-800' },
                    { label: 'Different Opinions', items: report.whatHappened.differentOpinions, accent: 'text-amber-900' },
                    { label: 'Agreements', items: report.whatHappened.agreements, accent: 'text-emerald-800' },
                    { label: 'Disagreements', items: report.whatHappened.disagreements, accent: 'text-rose-800' },
                    { label: 'Final Outcomes', items: report.whatHappened.finalOutcomes, accent: 'text-[#C2410C]' },
                  ].map((col) => (
                    <div key={col.label} className="rounded-lg border border-[#EBE5DC] bg-white p-3 space-y-1.5">
                      <h4 className={`font-mono text-[10px] font-bold uppercase tracking-wider ${col.accent}`}>
                        {col.label} ({col.items.length})
                      </h4>
                      {col.items.length > 0 ? (
                        <ul className="space-y-1 text-[#27272a] leading-relaxed">
                          {col.items.slice(0, 3).map((item, i) => (
                            <li key={i} className="flex gap-1.5">
                              <span className="text-[#52525b]">•</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[#52525b] italic">None explicitly noted.</p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : meeting.discussionPoints.length > 0 ? (
              <div className="space-y-2">
                {meeting.discussionPoints.map((pt, idx) => (
                  <div key={idx} className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3.5 text-xs">
                    <div className="flex items-center justify-between font-bold text-[#18181b]">
                      <span>{pt.topic}</span>
                      {pt.speaker && <span className="font-mono text-[11px] text-[#52525b]">{pt.speaker}</span>}
                    </div>
                    <p className="text-[#52525b] mt-1 leading-relaxed">{pt.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#52525b] italic">
                Insufficient transcript evidence to break down discussion topics. Attach a transcript to analyze.
              </p>
            )}
          </section>

          {/* Unresolved Questions + Risks & Blockers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#f3efe8] pb-2.5">
                <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#18181b]">
                  <HelpCircle className="h-4 w-4 text-amber-700" />
                  Unresolved Questions & Open Items
                </h2>
                <button
                  type="button"
                  onClick={() => copySection('unresolved', 'Unresolved Questions')}
                  className="text-[11px] font-semibold text-[#52525b] hover:text-[#C2410C] cursor-pointer"
                >
                  Copy
                </button>
              </div>
              {report && report.unresolvedItems.length > 0 ? (
                <ul className="space-y-2 text-xs">
                  {report.unresolvedItems.map((u) => (
                    <li key={u.id} className="rounded-lg bg-amber-50/60 border border-amber-200 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase text-amber-900">
                          {u.kind.replace('-', ' ')}
                        </span>
                        {u.timestamp && u.sourceSegmentIds[0] && (
                          <button
                            type="button"
                            onClick={() => jumpToTranscriptSegment(u.sourceSegmentIds[0])}
                            className="font-mono text-[11px] text-[#C2410C] hover:underline cursor-pointer"
                          >
                            {u.timestamp}
                          </button>
                        )}
                      </div>
                      <p className="text-[#18181b] leading-relaxed">{u.text}</p>
                      {u.raisedBy && <p className="text-[11px] text-[#52525b]">Raised by {u.raisedBy}</p>}
                    </li>
                  ))}
                </ul>
              ) : meeting.unresolvedQuestions.length > 0 ? (
                <ul className="space-y-2 text-xs">
                  {meeting.unresolvedQuestions.map((q, i) => (
                    <li key={i} className="rounded-lg bg-amber-50/60 border border-amber-200 p-3 text-[#18181b]">
                      {q}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#52525b] italic">No unresolved questions surfaced.</p>
              )}
            </section>

            <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#f3efe8] pb-2.5">
                <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#18181b]">
                  <AlertTriangle className="h-4 w-4 text-rose-700" />
                  Risks, Dependencies & Blockers
                </h2>
              </div>
              {report && report.risksAndBlockers.length > 0 ? (
                <ul className="space-y-2 text-xs">
                  {report.risksAndBlockers.map((r) => (
                    <li key={r.id} className="rounded-lg bg-rose-50/50 border border-rose-200 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase text-rose-800">{r.kind}</span>
                        {r.timestamp && r.sourceSegmentIds[0] && (
                          <button
                            type="button"
                            onClick={() => jumpToTranscriptSegment(r.sourceSegmentIds[0])}
                            className="font-mono text-[11px] text-[#C2410C] hover:underline cursor-pointer"
                          >
                            {r.timestamp}
                          </button>
                        )}
                      </div>
                      <p className="text-[#18181b] leading-relaxed">{r.text}</p>
                      {r.raisedBy && <p className="text-[11px] text-[#52525b]">Noted by {r.raisedBy}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#52525b] italic">No explicit risks, dependencies, or blockers detected.</p>
              )}
            </section>
          </div>

          {/* Next Steps (Confirmed Commitments vs AI Suggestions) */}
          {report && report.nextSteps.length > 0 && (
            <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#f3efe8] pb-2.5">
                <h2 className="text-sm font-semibold text-[#18181b]">Next Steps</h2>
                <button
                  type="button"
                  onClick={() => copySection('next-steps', 'Next Steps')}
                  className="text-[11px] font-semibold text-[#52525b] hover:text-[#C2410C] cursor-pointer"
                >
                  Copy
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    Confirmed Commitments
                  </h3>
                  {report.nextSteps.filter((s) => s.kind === 'confirmed-commitment').length > 0 ? (
                    report.nextSteps
                      .filter((s) => s.kind === 'confirmed-commitment')
                      .map((s) => (
                        <div key={s.id} className="rounded-lg bg-emerald-50/40 border border-emerald-200 p-3">
                          <p className="font-medium text-[#18181b]">{s.text}</p>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525b]">
                            <span>
                              {s.owner ? `Owner: ${s.owner}` : 'Unassigned'}
                              {s.dueDate ? ` • ${s.dueDate}` : ''}
                            </span>
                            {s.timestamp && s.sourceSegmentIds[0] && (
                              <button
                                type="button"
                                onClick={() => jumpToTranscriptSegment(s.sourceSegmentIds[0])}
                                className="font-mono text-[#C2410C] hover:underline cursor-pointer"
                              >
                                {s.timestamp}
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                  ) : (
                    <p className="text-[#52525b] italic">No confirmed commitments recorded.</p>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-800">
                    AI Suggestions / Follow-ups
                  </h3>
                  {report.nextSteps.filter((s) => s.kind === 'ai-suggestion').length > 0 ? (
                    report.nextSteps
                      .filter((s) => s.kind === 'ai-suggestion')
                      .map((s) => (
                        <div key={s.id} className="rounded-lg bg-sky-50/40 border border-sky-200 p-3">
                          <p className="text-[#18181b]">{s.text}</p>
                          {s.timestamp && s.sourceSegmentIds[0] && (
                            <button
                              type="button"
                              onClick={() => jumpToTranscriptSegment(s.sourceSegmentIds[0])}
                              className="mt-1 font-mono text-[11px] text-[#C2410C] hover:underline cursor-pointer"
                            >
                              Source: {s.timestamp}
                            </button>
                          )}
                        </div>
                      ))
                  ) : (
                    <p className="text-[#52525b] italic">No follow-up suggestions.</p>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'transcript' && (
        <TranscriptTab
          meeting={meeting}
          highlightedSegmentId={highlightedSegmentId}
          onClearHighlight={() => setHighlightedSegmentId(null)}
          onUpdateSegmentSpeaker={handleUpdateSegmentSpeaker}
          onCopySuccess={(msg) => onToast(msg, 'info')}
          onJumpToTab={(t) => setActiveTab(t)}
        />
      )}

      {activeTab === 'speakers' && (
        <SpeakersTab meeting={meeting} onJumpToSegment={jumpToTranscriptSegment} />
      )}

      {activeTab === 'decisions' && (
        <DecisionsTab
          meeting={meeting}
          onUpdateDecision={handleUpdateDecision}
          onJumpToSegment={jumpToTranscriptSegment}
          onOpenDecisionsLog={() => onNavigateSection('decisions')}
          onCopySuccess={(msg) => onToast(msg, 'info')}
        />
      )}

      {activeTab === 'actions' && (
        <ActionItemsTab
          meeting={meeting}
          onToggleDone={(actionId, done) => onToggleActionItem(meeting.id, actionId, done)}
          onUpdateAction={handleUpdateAction}
          onAddAction={handleAddAction}
          onJumpToSegment={jumpToTranscriptSegment}
          onOpenTasks={() => onNavigateSection('tasks')}
          onCopySuccess={(msg) => onToast(msg, 'info')}
        />
      )}

      {activeTab === 'docs' && (
        <DocumentationUpdatesPanel
          meeting={meeting}
          projectId={resolvedProjectId}
          reviewerUserId={reviewerUserId}
          reviewerName={reviewerName}
          reviewerRole={reviewerRole}
          isProjectMember={isProjectMember}
          isDemoSession={!auth || auth.isDemoMode}
          onJumpToSegment={jumpToTranscriptSegment}
          onToast={onToast}
        />
      )}

      {activeTab === 'report' && (
        <MeetingReportTab
          meeting={meeting}
          onReopenTranscript={() => setActiveTab('transcript')}
          onOpenLivingDocs={() => setActiveTab('docs')}
          onJumpToSegment={jumpToTranscriptSegment}
          onCopySuccess={(msg) => onToast(msg, 'success')}
          onWarning={(msg) => onToast(msg, 'amber')}
        />
      )}

      {/* ── Edit Metadata / Attach Transcript Modal ── */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => !isReanalyzing && setIsEditModalOpen(false)}
        title="Edit Meeting Details & Transcript"
        subtitle="Update metadata or attach/replace the transcript to regenerate grounded insights."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveMetadata} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#52525b] mb-1">Title</label>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-lg border border-[#EBE5DC] px-3 py-2 text-sm text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#52525b] mb-1">Date</label>
              <input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="w-full rounded-lg border border-[#EBE5DC] px-2.5 py-2 text-xs focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52525b] mb-1">Time</label>
              <input
                type="text"
                value={editTime}
                onChange={(e) => setEditTime(e.target.value)}
                className="w-full rounded-lg border border-[#EBE5DC] px-2.5 py-2 text-xs focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52525b] mb-1">Duration (min)</label>
              <input
                type="number"
                min={1}
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
                className="w-full rounded-lg border border-[#EBE5DC] px-2.5 py-2 text-xs font-mono focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52525b] mb-1">Type</label>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value as MeetingType)}
                className="w-full rounded-lg border border-[#EBE5DC] px-2 py-2 text-xs focus:border-[#FF6039] focus:outline-none"
              >
                {MEETING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#52525b] mb-1">Project / Team</label>
            <input
              type="text"
              value={editTeam}
              onChange={(e) => setEditTeam(e.target.value)}
              className="w-full rounded-lg border border-[#EBE5DC] px-3 py-2 text-xs focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#52525b] mb-1">Description / Purpose</label>
            <textarea
              rows={2}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="w-full rounded-lg border border-[#EBE5DC] px-3 py-2 text-xs focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#52525b] mb-1">
              Transcript (changing this re-runs Meeting Intelligence analysis)
            </label>
            <textarea
              rows={6}
              value={editRawTranscript}
              onChange={(e) => setEditRawTranscript(e.target.value)}
              placeholder="Paste speaker-attributed transcript here..."
              className="w-full rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2 text-xs font-mono focus:border-[#FF6039] focus:bg-white focus:outline-none"
            />
          </div>

          {hasApiKey && (
            <label className="flex items-start gap-2 text-xs text-[#52525b] cursor-pointer">
              <input
                type="checkbox"
                checked={useExternalAI}
                onChange={(e) => setUseExternalAI(e.target.checked)}
                className="mt-0.5 accent-[#FF6039]"
              />
              <span>
                Use configured external AI provider ({providerConfig.provider.toUpperCase()} / {providerConfig.model}) when re-analyzing transcript.
              </span>
            </label>
          )}

          <div className="pt-3 border-t border-[#EBE5DC] flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              disabled={isReanalyzing}
              className="btn-secondary-dark text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={isReanalyzing} className="btn-primary-orange text-xs">
              {isReanalyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Analyzing…</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
