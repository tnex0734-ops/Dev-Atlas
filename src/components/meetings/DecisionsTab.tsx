import React, { useMemo, useState } from 'react';
import {
  Scale,
  Clock,
  ArrowRight,
  Copy,
  Pencil,
  Check,
  X,
  Code,
  MessageSquare,
  HelpCircle,
  Lightbulb,
} from 'lucide-react';
import { MeetingDecisionItem, ProjectMeeting } from '../../types';
import { copyTextToClipboard } from './meetingUiHelpers';
import { formatSectionAsText } from '../../services/meetingExportService';

interface DecisionsTabProps {
  meeting: ProjectMeeting;
  onUpdateDecision: (decisionId: string, updates: Partial<MeetingDecisionItem>) => void;
  onJumpToSegment: (segmentId: string) => void;
  onOpenDecisionsLog: () => void;
  onCopySuccess: (msg: string) => void;
}

type StatusFilter = 'all' | 'confirmed' | 'proposed' | 'unresolved';

export const DecisionsTab: React.FC<DecisionsTabProps> = ({
  meeting,
  onUpdateDecision,
  onJumpToSegment,
  onOpenDecisionsLog,
  onCopySuccess,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftText, setDraftText] = useState('');
  const [draftWhy, setDraftWhy] = useState('');
  const [draftStatus, setDraftStatus] = useState<'confirmed' | 'proposed' | 'unresolved'>('confirmed');

  const decisions = meeting.decisions || [];

  const counts = useMemo(() => {
    const c = { confirmed: 0, proposed: 0, unresolved: 0 };
    decisions.forEach((d) => {
      const s = d.decisionStatus || 'confirmed';
      c[s]++;
    });
    return c;
  }, [decisions]);

  const filtered = useMemo(() => {
    if (filter === 'all') return decisions;
    return decisions.filter((d) => (d.decisionStatus || 'confirmed') === filter);
  }, [decisions, filter]);

  const startEdit = (dec: MeetingDecisionItem) => {
    setEditingId(dec.id);
    setDraftTitle(dec.title || '');
    setDraftText(dec.text);
    setDraftWhy(dec.whySelected || '');
    setDraftStatus(dec.decisionStatus || 'confirmed');
  };

  const saveEdit = (decId: string) => {
    if (!draftText.trim()) return;
    onUpdateDecision(decId, {
      title: draftTitle.trim() || undefined,
      text: draftText.trim(),
      whySelected: draftWhy.trim() || undefined,
      decisionStatus: draftStatus,
      humanEdited: true,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${decisions.length})` },
              { id: 'confirmed', label: `Confirmed (${counts.confirmed})` },
              { id: 'proposed', label: `Proposed / Suggestions (${counts.proposed})` },
              { id: 'unresolved', label: `Unresolved (${counts.unresolved})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                filter === item.id
                  ? 'bg-[#18181b] text-white border-[#18181b]'
                  : 'bg-[#FAF7F2] text-[#52525b] border-[#EBE5DC] hover:border-[#FF6039]/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(formatSectionAsText(meeting, 'decisions'));
            if (ok) onCopySuccess('Copied decisions section');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181b] hover:text-[#C2410C] shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy decisions
        </button>
      </div>

      {/* Explicit legend clarifying confirmed vs proposed */}
      <p className="text-xs text-[#52525b] px-1">
        Suggestions and proposals are kept distinct from <strong className="text-[#18181b]">confirmed decisions</strong>. Edit any record to confirm, downgrade, or clarify rationale.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center space-y-2">
          <Scale className="h-8 w-8 text-[#52525b] mx-auto" />
          <h3 className="text-sm font-semibold text-[#18181b]">No items in this category</h3>
          <p className="text-xs text-[#52525b]">
            {decisions.length === 0
              ? 'No decisions or proposals were detected in this meeting.'
              : 'Switch the status filter to inspect other items.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((dec) => {
            const status = dec.decisionStatus || 'confirmed';
            const isTech = dec.type === 'technical';
            const isEditing = editingId === dec.id;

            const statusBadgeStyle =
              status === 'confirmed'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : status === 'proposed'
                ? 'bg-sky-50 text-sky-800 border-sky-200'
                : 'bg-amber-50 text-amber-900 border-amber-200';

            const leftBorder =
              status === 'confirmed'
                ? 'border-l-emerald-600'
                : status === 'proposed'
                ? 'border-l-sky-600'
                : 'border-l-amber-500';

            return (
              <article
                key={dec.id}
                className={`rounded-xl border border-[#EBE5DC] border-l-4 ${leftBorder} bg-white p-5 space-y-3`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder="Decision title"
                        className="sm:col-span-2 rounded-lg border border-[#EBE5DC] px-3 py-1.5 text-sm font-semibold text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                      />
                      <select
                        value={draftStatus}
                        onChange={(e) => setDraftStatus(e.target.value as 'confirmed' | 'proposed' | 'unresolved')}
                        className="rounded-lg border border-[#EBE5DC] px-2.5 py-1.5 text-xs font-semibold text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="proposed">Proposed (Suggestion)</option>
                        <option value="unresolved">Unresolved</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      className="w-full rounded-lg border border-[#EBE5DC] px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draftWhy}
                      onChange={(e) => setDraftWhy(e.target.value)}
                      placeholder="Why it was selected (optional rationale)"
                      className="w-full rounded-lg border border-[#EBE5DC] px-3 py-1.5 text-xs text-[#52525b] focus:border-[#FF6039] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#EBE5DC] px-3 py-1.5 text-xs font-semibold text-[#52525b] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(dec.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save changes
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${statusBadgeStyle}`}
                        >
                          {status === 'confirmed' ? (
                            <Check className="h-3 w-3" />
                          ) : status === 'proposed' ? (
                            <Lightbulb className="h-3 w-3" />
                          ) : (
                            <HelpCircle className="h-3 w-3" />
                          )}
                          {status}
                        </span>

                        {dec.outcomeState && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#EBE5DC] text-[#18181b]">
                            {dec.outcomeState}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#EBE5DC] text-[#52525b]">
                          {isTech ? <Code className="h-3 w-3" /> : <MessageSquare className="h-3 w-3" />}
                          {isTech ? 'Technical' : 'Product / Verbal'}
                        </span>

                        {dec.linkedDecisionCode && (
                          <span className="font-mono text-[11px] font-bold text-[#18181b] bg-white border border-[#EBE5DC] px-2 py-0.5 rounded">
                            {dec.linkedDecisionCode}
                          </span>
                        )}

                        {dec.humanEdited && (
                          <span className="font-mono text-[10px] text-[#52525b]">Edited</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {dec.timestamp && dec.sourceSegmentIds?.[0] && (
                          <button
                            type="button"
                            onClick={() => onJumpToSegment(dec.sourceSegmentIds![0])}
                            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#C2410C] bg-[#FFF8F5] border border-[#FFD6CC] px-2 py-0.5 rounded hover:bg-[#FFF0EC] cursor-pointer"
                            title="Jump to source transcript segment"
                          >
                            <Clock className="h-3 w-3" />
                            {dec.timestamp}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(dec)}
                          className="p-1.5 rounded-lg text-[#52525b] hover:text-[#18181b] hover:bg-[#FAF7F2] cursor-pointer"
                          title="Edit decision"
                          aria-label={`Edit decision ${dec.title || dec.text}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      {dec.title && (
                        <h4 className="text-base font-bold text-[#18181b]">{dec.title}</h4>
                      )}
                      <p className="mt-1 text-sm text-[#27272a] leading-relaxed">{dec.text}</p>
                    </div>

                    {(dec.whySelected || dec.supportingDiscussion) && (
                      <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3 space-y-1.5 text-xs text-[#52525b]">
                        {dec.whySelected && (
                          <p>
                            <strong className="text-[#18181b]">Why selected:</strong> {dec.whySelected}
                          </p>
                        )}
                        {dec.supportingDiscussion && (
                          <p>
                            <strong className="text-[#18181b]">Supporting discussion:</strong> {dec.supportingDiscussion}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f3efe8] text-xs text-[#52525b]">
                      <div>
                        {dec.peopleInvolved && dec.peopleInvolved.length > 0 ? (
                          <span>
                            <strong className="text-[#18181b]">Involved:</strong>{' '}
                            {dec.peopleInvolved.join(', ')}
                          </span>
                        ) : (
                          <span className="italic text-[#52525b]">People involved not explicitly specified</span>
                        )}
                      </div>

                      {dec.linkedDecisionId && (
                        <button
                          type="button"
                          onClick={onOpenDecisionsLog}
                          className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline cursor-pointer"
                        >
                          Inspect in Decisions Log
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
