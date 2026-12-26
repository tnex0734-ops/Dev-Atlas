import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  PenLine,
  RadioTower,
  Sparkles,
  Plus,
  Trash2,
  AlertCircle,
  ShieldCheck,
  Loader2,
  Lock,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { MeetingParticipant, MeetingType, ProjectMeeting, RoleType } from '../../types';
import { AIProviderConfig } from '../../types/aiTypes';
import { analyzeMeetingWithAI } from '../../services/meetingIntelligenceService';
import { DEMO_ONBOARDING_PARTICIPANTS, DEMO_ONBOARDING_TRANSCRIPT } from '../../data/demoMeetingData';
import { MEETING_TYPES, formatReadableDate } from './meetingUiHelpers';

interface CreateMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (meeting: Omit<ProjectMeeting, 'id' | 'meetingCode'>) => void;
  providerConfig: AIProviderConfig;
  workspaceName: string;
  hasConnectorConfig: boolean;
}

type InputTab = 'paste' | 'upload' | 'manual' | 'integrations';

const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.vtt', '.srt', '.json'];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export const CreateMeetingModal: React.FC<CreateMeetingModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  providerConfig,
  workspaceName,
  hasConnectorConfig,
}) => {
  const [activeTab, setActiveTab] = useState<InputTab>('paste');
  const [title, setTitle] = useState('');
  const [dateInput, setDateInput] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [timeInput, setTimeInput] = useState('10:00 AM');
  const [duration, setDuration] = useState('30');
  const [meetingType, setMeetingType] = useState<MeetingType>('Product Planning');
  const [projectOrTeam, setProjectOrTeam] = useState(workspaceName);
  const [roleTag, setRoleTag] = useState<RoleType>('pm');
  const [description, setDescription] = useState('');

  // Participants
  const [participants, setParticipants] = useState<MeetingParticipant[]>([
    { name: '', role: '' },
  ]);

  // Transcript state
  const [rawTranscript, setRawTranscript] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | undefined>();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [manualSummary, setManualSummary] = useState('');
  const [useExternalAI, setUseExternalAI] = useState(false);
  const [isDemoSampleLoaded, setIsDemoSampleLoaded] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasApiKey = Boolean(providerConfig.apiKey && providerConfig.apiKey.trim().length > 0);

  const resetForm = () => {
    setActiveTab('paste');
    setTitle('');
    setDescription('');
    setDuration('30');
    setRawTranscript('');
    setUploadedFileName(undefined);
    setUploadError(null);
    setManualSummary('');
    setSubmitError(null);
    setUseExternalAI(false);
    setIsDemoSampleLoaded(false);
    setParticipants([{ name: '', role: '' }]);
  };

  const handleClose = () => {
    if (!isSubmitting) {
      resetForm();
      onClose();
    }
  };

  const handleLoadDemoSample = () => {
    setTitle('Onboarding Flow Simplification & Responsive Validation');
    setDescription(
      'Review onboarding drop-off, align on 3-step simplification, design guidance, and responsive QA coverage.'
    );
    setMeetingType('Product Planning');
    setDuration('25');
    setTimeInput('10:00 AM');
    setParticipants(DEMO_ONBOARDING_PARTICIPANTS.map((p) => ({ name: p.name, role: p.role, affiliation: p.affiliation })));
    setRawTranscript(DEMO_ONBOARDING_TRANSCRIPT);
    setUploadedFileName(undefined);
    setUploadError(null);
    setIsDemoSampleLoaded(true);
    setActiveTab('paste');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    if (!SUPPORTED_EXTENSIONS.includes(ext)) {
      setUploadError(
        `Unsupported file type "${ext || 'unknown'}". Upload ${SUPPORTED_EXTENSIONS.join(', ')}.`
      );
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('File exceeds the 2 MB transcript limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        setUploadError('The uploaded file is empty.');
        return;
      }
      setRawTranscript(content);
      setUploadedFileName(file.name);
      setIsDemoSampleLoaded(false);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const updateParticipant = (index: number, field: keyof MeetingParticipant, value: string) => {
    setParticipants((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!title.trim()) {
      setSubmitError('Please enter a meeting title.');
      return;
    }

    const cleanParticipants = participants
      .map((p) => ({
        name: p.name.trim(),
        role: p.role.trim() || 'Participant',
        affiliation: p.affiliation?.trim() || undefined,
      }))
      .filter((p) => p.name.length > 0);

    const parsedDuration = parseInt(duration, 10);
    const safeDuration = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 30;
    const readableDate = formatReadableDate(dateInput);

    // Manual-only meeting without transcript
    if (activeTab === 'manual' && !rawTranscript.trim()) {
      onCreated({
        title: title.trim(),
        date: readableDate,
        time: timeInput.trim() || undefined,
        description: description.trim() || undefined,
        durationMinutes: safeDuration,
        meetingType,
        projectOrTeam: projectOrTeam.trim() || workspaceName,
        attendees: cleanParticipants,
        summary:
          manualSummary.trim() ||
          description.trim() ||
          'Manual meeting record created without a transcript. Add a transcript to run Meeting Intelligence analysis.',
        discussionPoints: manualSummary.trim()
          ? [{ topic: 'Manual Meeting Notes', summary: manualSummary.trim() }]
          : [],
        decisions: [],
        actionItems: [],
        unresolvedQuestions: [],
        status: 'Completed',
        processingStatus: 'Draft',
        roleTag,
        transcriptSource: {
          inputMethod: 'manual',
          importedAt: new Date().toISOString(),
          rawText: '',
          speakerLabelsRetained: false,
          diarizationAvailable: false,
          audioTranscriptionNote: 'No transcript supplied; audio transcription is not configured.',
        },
        isDemoData: false,
      });
      handleClose();
      return;
    }

    if (!rawTranscript.trim()) {
      setSubmitError('Paste or upload a transcript first, or switch to Manual Meeting Record.');
      return;
    }

    setIsSubmitting(true);
    try {
      const analysis = await analyzeMeetingWithAI({
        title: title.trim(),
        description: description.trim() || undefined,
        meetingType,
        projectOrTeam: projectOrTeam.trim() || workspaceName,
        date: readableDate,
        durationMinutes: parsedDuration > 0 ? parsedDuration : undefined,
        participants: cleanParticipants,
        rawTranscript,
        fileName: uploadedFileName,
        useExternalAI: useExternalAI && hasApiKey,
        providerConfig,
      });

      const hasWarnings =
        analysis.report.warnings.length > 0 || analysis.report.evidenceStatus !== 'sufficient';

      onCreated({
        title: title.trim(),
        date: readableDate,
        time: timeInput.trim() || undefined,
        description: description.trim() || undefined,
        durationMinutes: analysis.durationEstimateMinutes || safeDuration,
        meetingType,
        projectOrTeam: projectOrTeam.trim() || workspaceName,
        attendees: analysis.participants,
        summary: analysis.summary,
        discussionPoints: analysis.discussionPoints,
        decisions: analysis.decisions,
        actionItems: analysis.actionItems,
        unresolvedQuestions: analysis.unresolvedQuestions,
        status: analysis.actionItems.some((a) => !a.done) ? 'Action Required' : 'Completed',
        processingStatus:
          analysis.report.evidenceStatus === 'insufficient'
            ? 'Needs Review'
            : hasWarnings
            ? 'Needs Review'
            : 'Analyzed',
        roleTag,
        transcriptSource: {
          inputMethod: isDemoSampleLoaded
            ? 'demo'
            : activeTab === 'upload'
            ? 'file-upload'
            : 'pasted',
          fileName: uploadedFileName,
          importedAt: new Date().toISOString(),
          rawText: rawTranscript,
          speakerLabelsRetained: true,
          diarizationAvailable: false,
          audioTranscriptionNote:
            'Speaker labels are retained directly from the provided text. Automatic audio transcription and diarization are not configured.',
        },
        transcriptSegments: analysis.segments,
        intelligenceReport: analysis.report,
        isDemoData: isDemoSampleLoaded,
        demoLabel: isDemoSampleLoaded ? 'DEMO DATA' : undefined,
      });

      handleClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to analyze transcript.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Create or Import Meeting"
      subtitle="Analyze a pasted or uploaded transcript, or log manual meeting metadata. Original transcripts remain preserved separately from AI interpretations."
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Input Method Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#EBE5DC] pb-3">
          {(
            [
              { id: 'paste', label: 'Paste Transcript', icon: <FileText className="h-3.5 w-3.5" /> },
              { id: 'upload', label: 'Upload File', icon: <Upload className="h-3.5 w-3.5" /> },
              { id: 'manual', label: 'Manual Record', icon: <PenLine className="h-3.5 w-3.5" /> },
              { id: 'integrations', label: 'Integrations Status', icon: <RadioTower className="h-3.5 w-3.5" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#18181b] text-white border-[#18181b]'
                  : 'bg-[#FAF7F2] text-[#52525b] border-[#EBE5DC] hover:border-[#FF6039]/50 hover:text-[#18181b]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Integrations Honest Status Tab */}
        {activeTab === 'integrations' ? (
          <div className="space-y-3 rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 text-xs text-[#52525b]">
            <h4 className="text-sm font-bold text-[#18181b]">External Meeting & Audio Integrations</h4>
            <p className="leading-relaxed">
              Live OAuth connections for external conferencing platforms and automated audio/video transcription are{' '}
              <strong className="text-[#18181b]">not configured</strong> in this environment. No audio or external meetings are fetched automatically.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {[
                { name: 'Google Meet Live Sync', status: 'Not configured' },
                { name: 'Zoom Cloud Recordings', status: 'Not configured' },
                { name: 'Microsoft Teams', status: 'Not configured' },
                { name: 'Audio / Video Transcription & Diarization', status: 'Not configured' },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-lg bg-white border border-[#EBE5DC] px-3 py-2"
                >
                  <span className="font-medium text-[#18181b]">{item.name}</span>
                  <span className="font-mono text-[10px] font-semibold text-[#52525b] bg-[#FAF7F2] border border-[#EBE5DC] px-2 py-0.5 rounded">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
            {hasConnectorConfig && (
              <p className="text-xs text-[#52525b]">
                Note: Connector toggles stored in local browser state represent configuration placeholders, not live API tokens.
              </p>
            )}
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('paste')}
                className="btn-primary-orange text-xs py-2 px-4"
              >
                Paste Transcript Instead
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className="btn-secondary-dark text-xs py-2 px-3"
              >
                Upload .vtt / .srt / .txt
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Meeting Metadata */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="type-label text-xs font-mono font-semibold uppercase text-[#52525b]">
                  Meeting Metadata
                </span>
                <button
                  type="button"
                  onClick={handleLoadDemoSample}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] bg-[#FFF8F5] border border-[#FFD6CC] rounded-lg px-2.5 py-1 hover:bg-[#FFF0EC] transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Load DEMO Transcript (4 Roles)
                </button>
              </div>

              <div>
                <label htmlFor="mtg-title" className="block text-xs font-semibold text-[#52525b] mb-1">
                  Meeting Title <span className="text-rose-600">*</span>
                </label>
                <input
                  id="mtg-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Onboarding Simplification & QA Review"
                  className="w-full rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-sm text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="mtg-date" className="block text-xs font-semibold text-[#52525b] mb-1">
                    Date
                  </label>
                  <input
                    id="mtg-date"
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="mtg-time" className="block text-xs font-semibold text-[#52525b] mb-1">
                    Time
                  </label>
                  <input
                    id="mtg-time"
                    type="text"
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    placeholder="10:00 AM"
                    className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="mtg-duration" className="block text-xs font-semibold text-[#52525b] mb-1">
                    Duration (min)
                  </label>
                  <input
                    id="mtg-duration"
                    type="number"
                    min={1}
                    max={600}
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-2 text-xs font-mono text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="mtg-type" className="block text-xs font-semibold text-[#52525b] mb-1">
                    Meeting Type
                  </label>
                  <select
                    id="mtg-type"
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                    className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                  >
                    {MEETING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mtg-project" className="block text-xs font-semibold text-[#52525b] mb-1">
                    Project / Team (optional)
                  </label>
                  <input
                    id="mtg-project"
                    type="text"
                    value={projectOrTeam}
                    onChange={(e) => setProjectOrTeam(e.target.value)}
                    placeholder="e.g. Core Experience"
                    className="w-full rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="mtg-role-focus" className="block text-xs font-semibold text-[#52525b] mb-1">
                    Workspace Role Focus
                  </label>
                  <select
                    id="mtg-role-focus"
                    value={roleTag}
                    onChange={(e) => setRoleTag(e.target.value as RoleType)}
                    className="w-full rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                  >
                    <option value="pm">Product (PM)</option>
                    <option value="dev">Engineering (DEV)</option>
                    <option value="designer">Design (DESIGNER)</option>
                    <option value="qa">QA & Security (QA)</option>
                    <option value="ops">Operations (OPS)</option>
                    <option value="all">Cross-Functional (ALL)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="mtg-desc" className="block text-xs font-semibold text-[#52525b] mb-1">
                  Meeting Description / Purpose
                </label>
                <textarea
                  id="mtg-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Why did this meeting happen? What outcome was expected?"
                  className="w-full rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                />
              </div>

              {/* Participants */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525b]">
                    Participants (optional — extracted labels are also retained from transcript)
                  </span>
                  <button
                    type="button"
                    onClick={() => setParticipants((prev) => [...prev, { name: '', role: '' }])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add participant
                  </button>
                </div>
                <div className="space-y-2">
                  {participants.map((p, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) => updateParticipant(idx, 'name', e.target.value)}
                        placeholder="Name (e.g. Sarah)"
                        aria-label={`Participant ${idx + 1} name`}
                        className="col-span-5 rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={p.role}
                        onChange={(e) => updateParticipant(idx, 'role', e.target.value)}
                        placeholder="Role (e.g. Product Manager)"
                        aria-label={`Participant ${idx + 1} role`}
                        className="col-span-6 rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setParticipants((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ name: '', role: '' }]
                          )
                        }
                        className="col-span-1 flex items-center justify-center p-1.5 rounded-lg text-[#52525b] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        aria-label={`Remove participant ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Tab-specific Transcript / Manual Input */}
            {activeTab === 'paste' && (
              <div className="space-y-2 pt-2 border-t border-[#EBE5DC]">
                <div className="flex items-center justify-between">
                  <label htmlFor="mtg-transcript" className="text-xs font-semibold text-[#18181b]">
                    Transcript Content
                  </label>
                  <span className="font-mono text-xs text-[#52525b] tabular-nums">
                    {rawTranscript.trim() ? rawTranscript.split('\n').filter(Boolean).length : 0} lines
                  </span>
                </div>
                <textarea
                  id="mtg-transcript"
                  rows={7}
                  value={rawTranscript}
                  onChange={(e) => {
                    setRawTranscript(e.target.value);
                    setIsDemoSampleLoaded(false);
                  }}
                  placeholder={`10:02 — Sarah (Product Manager)\n"We need to prioritise the onboarding experience..."\n\n10:04 — Rahul (Engineering Lead)\n"We can simplify the process by reducing required steps..."`}
                  className="w-full rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2.5 text-xs font-mono text-[#18181b] focus:border-[#FF6039] focus:bg-white focus:outline-none leading-relaxed"
                />
                <p className="text-xs text-[#52525b]">
                  Supports <code className="font-mono">10:02 — Name (Role)</code>, <code className="font-mono">[00:02:15] Name:</code>, Zoom, Google Meet, Teams, WebVTT, SRT, JSON, or plain text. Missing speaker labels remain marked as <strong className="text-[#3f3f46]">Unknown Speaker</strong>.
                </p>
              </div>
            )}

            {activeTab === 'upload' && (
              <div className="space-y-3 pt-2 border-t border-[#EBE5DC]">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border-2 border-dashed border-[#D6CFC3] bg-[#FAF7F2] hover:border-[#FF6039] p-6 text-center cursor-pointer transition-colors"
                >
                  <Upload className="h-7 w-7 text-[#52525b] mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#18181b]">
                    {uploadedFileName ? uploadedFileName : 'Click to upload a transcript file'}
                  </p>
                  <p className="text-xs text-[#52525b] mt-1">
                    Supported formats: {SUPPORTED_EXTENSIONS.join(', ')} (max 2 MB)
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={SUPPORTED_EXTENSIONS.join(',')}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
                {uploadError && (
                  <div className="flex items-center gap-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
                {rawTranscript && !uploadError && (
                  <div className="rounded-lg border border-[#EBE5DC] bg-white p-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-emerald-800">File loaded ({rawTranscript.length} characters)</span>
                      <button
                        type="button"
                        onClick={() => {
                          setRawTranscript('');
                          setUploadedFileName(undefined);
                        }}
                        className="text-xs text-[#52525b] hover:text-rose-700 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono text-[#52525b] max-h-28 overflow-y-auto whitespace-pre-wrap">
                      {rawTranscript.slice(0, 600)}
                      {rawTranscript.length > 600 ? '\n…' : ''}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'manual' && (
              <div className="space-y-2 pt-2 border-t border-[#EBE5DC]">
                <label htmlFor="mtg-manual-summary" className="block text-xs font-semibold text-[#18181b]">
                  Manual Summary / Meeting Notes
                </label>
                <textarea
                  id="mtg-manual-summary"
                  rows={5}
                  value={manualSummary}
                  onChange={(e) => setManualSummary(e.target.value)}
                  placeholder="Write concise notes. Without a transcript, AI analysis will be skipped and the record saved as a Draft."
                  className="w-full rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:bg-white focus:outline-none leading-relaxed"
                />
              </div>
            )}

            {/* Privacy & AI Processing Safeguard */}
            {(activeTab === 'paste' || activeTab === 'upload') && (
              <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-3.5 space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <Lock className="h-4 w-4 text-[#52525b] shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    <div className="font-semibold text-[#18181b]">Privacy & AI Processing Mode</div>
                    <p className="text-[#52525b] leading-relaxed">
                      By default, transcripts are analyzed locally in your browser using the deterministic DevAtlas pipeline —{' '}
                      <strong className="text-[#18181b]">no transcript text leaves your device</strong>.
                    </p>
                  </div>
                </div>
                <label
                  className={`flex items-start gap-2 pt-2 border-t border-[#EBE5DC] ${
                    hasApiKey ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!hasApiKey}
                    checked={hasApiKey && useExternalAI}
                    onChange={(e) => setUseExternalAI(e.target.checked)}
                    className="mt-0.5 accent-[#FF6039]"
                  />
                  <span className="text-[#52525b]">
                    {hasApiKey
                      ? `Send transcript to my configured external AI provider (${providerConfig.provider.toUpperCase()} / ${providerConfig.model}) to enhance the executive summary. Falls back locally on error.`
                      : 'External AI enhancement unavailable (no API key configured in Dev AI Engine Settings).'}
                  </span>
                </label>
              </div>
            )}

            {isDemoSampleLoaded && (
              <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  This sample will be saved clearly labelled as <strong>DEMO DATA</strong>.
                </span>
              </div>
            )}

            {submitError && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="pt-4 border-t border-[#EBE5DC] flex items-center justify-end gap-3">
              <button type="button" onClick={handleClose} disabled={isSubmitting} className="btn-secondary-dark">
                Cancel
              </button>
              <button type="submit" disabled={isSubmitting} className="btn-primary-orange">
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Analyzing Transcript…</span>
                  </>
                ) : activeTab === 'manual' ? (
                  <span>Save Draft Record</span>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Analyze & Create Meeting</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
};
