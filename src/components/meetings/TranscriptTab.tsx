import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Clock,
  Pencil,
  Check,
  X,
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Copy,
  Sparkles,
} from 'lucide-react';
import { MeetingDecisionItem, MeetingActionItem, ProjectMeeting, TranscriptSegment } from '../../types';
import { copyTextToClipboard, getSpeakerInitials, getSpeakerStyle } from './meetingUiHelpers';
import { formatSectionAsText } from '../../services/meetingExportService';

interface TranscriptTabProps {
  meeting: ProjectMeeting;
  highlightedSegmentId: string | null;
  onClearHighlight: () => void;
  onUpdateSegmentSpeaker: (segmentId: string, newName: string, newRole?: string) => void;
  onCopySuccess: (msg: string) => void;
  onJumpToTab: (tab: 'decisions' | 'actions' | 'speakers') => void;
}

export const TranscriptTab: React.FC<TranscriptTabProps> = ({
  meeting,
  highlightedSegmentId,
  onClearHighlight,
  onUpdateSegmentSpeaker,
  onCopySuccess,
  onJumpToTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState('all');
  const [importantOnly, setImportantOnly] = useState(false);
  const [showRawOriginal, setShowRawOriginal] = useState(false);
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');

  const segmentRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const segments = meeting.transcriptSegments || [];
  const speakerOrder = useMemo(
    () => Array.from(new Set(segments.map((s) => s.speakerId))),
    [segments]
  );

  const uniqueSpeakers = useMemo(() => {
    const map = new Map<string, { speakerId: string; name: string; role?: string; count: number; unknown: boolean }>();
    for (const s of segments) {
      if (!map.has(s.speakerId)) {
        map.set(s.speakerId, {
          speakerId: s.speakerId,
          name: s.speakerName,
          role: s.speakerRole,
          count: 0,
          unknown: s.speakerConfidence === 'unknown',
        });
      }
      map.get(s.speakerId)!.count++;
    }
    return Array.from(map.values());
  }, [segments]);

  const insightLookup = useMemo(() => {
    const map = new Map<string, { label: string; target: 'decisions' | 'actions' | 'speakers' }>();
    (meeting.decisions || []).forEach((d: MeetingDecisionItem) => {
      map.set(d.id, {
        label: d.decisionStatus === 'proposed' ? 'Proposal' : d.decisionStatus === 'unresolved' ? 'Unresolved' : 'Decision',
        target: 'decisions',
      });
    });
    (meeting.actionItems || []).forEach((a: MeetingActionItem) => {
      map.set(a.id, { label: 'Action', target: 'actions' });
    });
    return map;
  }, [meeting.decisions, meeting.actionItems]);

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return segments.filter((s) => {
      if (speakerFilter !== 'all' && s.speakerId !== speakerFilter) return false;
      if (importantOnly && !s.isHighlighted) return false;
      if (q) {
        const hay = `${s.speakerName} ${s.speakerRole || ''} ${s.timestamp} ${s.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [segments, searchQuery, speakerFilter, importantOnly]);

  // Scroll smoothly to highlighted segment when triggered from an AI insight
  useEffect(() => {
    if (!highlightedSegmentId) return;
    // Reset filters if the target segment would otherwise be hidden
    const target = segments.find((s) => s.id === highlightedSegmentId);
    if (!target) return;
    if (speakerFilter !== 'all' && target.speakerId !== speakerFilter) setSpeakerFilter('all');
    if (importantOnly && !target.isHighlighted) setImportantOnly(false);
    if (searchQuery.trim() && !`${target.speakerName} ${target.content}`.toLowerCase().includes(searchQuery.toLowerCase())) {
      setSearchQuery('');
    }
    const timer = setTimeout(() => {
      const node = segmentRefs.current[highlightedSegmentId];
      if (node && typeof node.scrollIntoView === 'function') {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [highlightedSegmentId, segments]);

  const jumpToSegment = (segId: string) => {
    const node = segmentRefs.current[segId];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const startEdit = (seg: TranscriptSegment) => {
    setEditingSegmentId(seg.id);
    setEditName(seg.speakerName);
    setEditRole(seg.speakerRole || '');
  };

  const saveEdit = (segId: string) => {
    if (!editName.trim()) return;
    onUpdateSegmentSpeaker(segId, editName.trim(), editRole.trim() || undefined);
    setEditingSegmentId(null);
  };

  const highlightSearchMatches = (text: string) => {
    const q = searchQuery.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'ig'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-amber-200/80 text-[#18181b] rounded px-0.5">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  if (segments.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center space-y-3">
        <FileText className="h-9 w-9 text-[#52525b] mx-auto" />
        <div>
          <h3 className="text-base font-bold text-[#18181b]">No verbatim transcript attached</h3>
          <p className="text-xs text-[#52525b] mt-1 max-w-md mx-auto">
            This meeting only contains summary notes. To view speaker-wise attribution and evidence-linked insights, attach or import a transcript via Edit / Re-analyze.
          </p>
        </div>
        {meeting.transcriptSource?.rawText && (
          <div className="max-w-2xl mx-auto text-left mt-4 rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3">
            <pre className="text-xs font-mono whitespace-pre-wrap text-[#52525b]">
              {meeting.transcriptSource.rawText}
            </pre>
          </div>
        )}
      </div>
    );
  }

  const timedSegments = filteredSegments.filter((s) => s.timestamp !== 'Unstamped');

  return (
    <div className="space-y-4">
      {/* Honesty / Speaker Label Preservation Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] px-4 py-2.5 text-xs text-[#52525b]">
        <div className="flex items-start sm:items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 text-[#52525b] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Speaker labels are preserved directly from the provided transcript. Automatic audio diarization is not configured. Edit any label to correct attribution without altering the original transcript.
          </span>
        </div>
        <button
          onClick={async () => {
            const ok = await copyTextToClipboard(formatSectionAsText(meeting, 'transcript'));
            if (ok) onCopySuccess('Copied transcript to clipboard');
          }}
          className="inline-flex items-center gap-1 font-semibold text-[#18181b] hover:text-[#C2410C] shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy transcript
        </button>
      </div>

      {/* Controls: Search + Speaker Chips + Important Only */}
      <div className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#52525b]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search spoken content, speaker, role, or timestamp..."
              aria-label="Search transcript"
              className="w-full rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] pl-9 pr-3 py-2 text-sm text-[#18181b] placeholder-[#52525b] focus:border-[#FF6039] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setImportantOnly((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
              importantOnly
                ? 'bg-[#FF6039] text-[#161616] border-[#FF6039]'
                : 'bg-white text-[#52525b] border-[#EBE5DC] hover:border-[#FF6039]/60'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Important only
          </button>
        </div>

        {/* Speaker filter chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpeakerFilter('all')}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
              speakerFilter === 'all'
                ? 'bg-[#18181b] text-white border-[#18181b]'
                : 'bg-[#FAF7F2] text-[#52525b] border-[#EBE5DC] hover:border-[#18181b]/40'
            }`}
          >
            All speakers ({segments.length})
          </button>
          {uniqueSpeakers.map((spk) => {
            const style = getSpeakerStyle(spk.speakerId, speakerOrder);
            const active = speakerFilter === spk.speakerId;
            return (
              <button
                key={spk.speakerId}
                type="button"
                onClick={() => setSpeakerFilter(active ? 'all' : spk.speakerId)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? style.chipActive
                    : 'bg-white text-[#18181b] border-[#EBE5DC] hover:border-[#18181b]/40'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? 'currentColor' : undefined }} />
                <span>{spk.name}</span>
                {spk.role && <span className={`font-normal ${active ? 'opacity-90' : 'text-[#52525b]'}`}>({spk.role})</span>}
                <span className={`font-mono text-[11px] tabular-nums ${active ? 'opacity-90' : 'text-[#52525b]'}`}>
                  {spk.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Timestamp Jump Bar */}
        {timedSegments.length > 1 && (
          <div className="flex items-center gap-2 pt-2 border-t border-[#f3efe8] overflow-x-auto pb-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#52525b] shrink-0">
              <Clock className="h-3 w-3" />
              Jump:
            </span>
            {timedSegments.map((s) => (
              <button
                key={`jump-${s.id}`}
                type="button"
                onClick={() => jumpToSegment(s.id)}
                className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#EBE5DC] text-[#52525b] hover:border-[#FF6039] hover:text-[#18181b] shrink-0 cursor-pointer"
                title={`${s.speakerName}: ${s.content.slice(0, 60)}`}
              >
                {s.timestamp}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Match count & active highlight notice */}
      <div className="flex items-center justify-between text-xs text-[#52525b] px-1">
        <span>
          Showing <strong className="text-[#18181b]">{filteredSegments.length}</strong> of {segments.length} transcript segment{segments.length === 1 ? '' : 's'}
        </span>
        {highlightedSegmentId && (
          <button
            onClick={onClearHighlight}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
          >
            <X className="h-3 w-3" />
            Clear evidence highlight
          </button>
        )}
      </div>

      {/* Transcript Segment List */}
      {filteredSegments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-8 text-center text-xs text-[#52525b]">
          No transcript segments match your current search or filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredSegments.map((seg) => {
            const style = getSpeakerStyle(seg.speakerId, speakerOrder);
            const isHighlightedTarget = highlightedSegmentId === seg.id;
            const isEditing = editingSegmentId === seg.id;
            const linkedChips = (seg.linkedInsightIds || [])
              .map((id) => ({ id, info: insightLookup.get(id) }))
              .filter((x) => Boolean(x.info));

            return (
              <div
                key={seg.id}
                ref={(el) => {
                  segmentRefs.current[seg.id] = el;
                }}
                id={`segment-${seg.id}`}
                className={`rounded-xl border border-l-4 p-4 transition-all ${style.border} ${
                  isHighlightedTarget
                    ? 'border-[#FF6039] bg-[#FFF4EE] ring-2 ring-[#FF6039]/30 shadow-sm'
                    : seg.isHighlighted
                    ? 'border-[#EBE5DC] bg-white'
                    : `border-[#EBE5DC] ${style.bgSoft}`
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${style.avatarBg} ${style.avatarText}`}
                      aria-hidden="true"
                    >
                      {getSpeakerInitials(seg.speakerName)}
                    </span>

                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Speaker name"
                          aria-label="Edit speaker name"
                          className="rounded-md border border-[#EBE5DC] bg-white px-2 py-1 text-xs font-semibold text-[#18181b] w-32 focus:border-[#FF6039] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editRole}
                          onChange={(e) => setEditRole(e.target.value)}
                          placeholder="Role (optional)"
                          aria-label="Edit speaker role"
                          className="rounded-md border border-[#EBE5DC] bg-white px-2 py-1 text-xs text-[#52525b] w-36 focus:border-[#FF6039] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(seg.id)}
                          className="p-1 rounded bg-[#18181b] text-white cursor-pointer"
                          title="Save speaker label"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSegmentId(null)}
                          className="p-1 rounded border border-[#EBE5DC] bg-white text-[#52525b] cursor-pointer"
                          title="Cancel"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-[#52525b] bg-white border border-[#EBE5DC] px-1.5 py-0.5 rounded">
                          {seg.timestamp}
                        </span>
                        <span className={`text-sm font-bold ${style.textAccent}`}>
                          {highlightSearchMatches(seg.speakerName)}
                        </span>
                        {seg.speakerRole && (
                          <span className="text-xs text-[#52525b]">({highlightSearchMatches(seg.speakerRole)})</span>
                        )}
                        {seg.speakerConfidence === 'unknown' && (
                          <span className="text-[10px] font-mono font-semibold text-zinc-600 bg-zinc-100 border border-zinc-300 px-1.5 py-0.5 rounded">
                            Unverified label
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {seg.topic && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#EBE5DC] text-[#3f3f46]">
                        {seg.topic}
                      </span>
                    )}
                    {seg.stance && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#E4DDD2] text-[#52525b]">
                        {seg.stance}
                      </span>
                    )}
                    {seg.highlightReason && (
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                          seg.highlightReason === 'Decision'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : seg.highlightReason === 'Proposal'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : seg.highlightReason === 'Action Item'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : seg.highlightReason === 'Concern' || seg.highlightReason === 'Unresolved'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                        }`}
                      >
                        {seg.highlightReason}
                      </span>
                    )}
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(seg)}
                        className="p-1 rounded text-[#52525b] hover:text-[#18181b] hover:bg-white cursor-pointer"
                        title="Correct speaker label"
                        aria-label={`Edit speaker label for segment at ${seg.timestamp}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm text-[#18181b] leading-relaxed pl-9">
                  “{highlightSearchMatches(seg.content)}”
                </p>

                {linkedChips.length > 0 && (
                  <div className="mt-2.5 pl-9 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono text-[#52525b] uppercase">Linked insights:</span>
                    {linkedChips.map(({ id, info }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onJumpToTab(info!.target)}
                        className="text-[11px] font-semibold text-[#C2410C] bg-[#FFF8F5] border border-[#FFD6CC] px-2 py-0.5 rounded-full hover:bg-[#FFF0EC] cursor-pointer"
                      >
                        View {info!.label} →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Original Unmodified Transcript Viewer */}
      {meeting.transcriptSource?.rawText && (
        <div className="rounded-xl border border-[#EBE5DC] bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRawOriginal((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-[#52525b] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-[#52525b]" />
              Original Unmodified Transcript (Preserved separately from AI interpretations)
              {meeting.transcriptSource.fileName && (
                <span className="font-mono text-[10px] text-[#52525b]">({meeting.transcriptSource.fileName})</span>
              )}
            </span>
            {showRawOriginal ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showRawOriginal && (
            <div className="border-t border-[#EBE5DC] bg-[#FAF7F2] p-4">
              <pre className="text-xs font-mono text-[#27272a] whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
                {meeting.transcriptSource.rawText}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
