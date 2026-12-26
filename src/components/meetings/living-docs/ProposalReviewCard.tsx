import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import { DocumentChangeProposal, DocxAnchorInfo } from '../../../types/livingDocs';
import { canApproveProposal } from '../../../services/livingDocs/meetingOutcomeProposalService';
import { BeforeAfterDiff } from './BeforeAfterDiff';

interface ProposalReviewCardProps {
  proposal: DocumentChangeProposal;
  availableHeadings: DocxAnchorInfo[];
  isBusy?: boolean;
  onJumpToSegment: (segmentId: string) => void;
  onUpdateProposal: (proposalId: string, updates: Partial<DocumentChangeProposal>) => void;
  onApprove: (proposalId: string) => void;
  onReject: (proposalId: string) => void;
  onToggleSelect: (proposalId: string, selected: boolean) => void;
}

const KIND_LABELS: Record<DocumentChangeProposal['kind'], string> = {
  confirmed_decision: 'Confirmed Decision',
  requirement: 'Requirement',
  technical_change: 'Technical Change',
  operational_update: 'Operational Update',
  meeting_record: 'Meeting Record',
  action_item: 'Action Item',
  unresolved_question: 'Unresolved Question',
};

const STATUS_BADGE: Record<
  DocumentChangeProposal['status'],
  { label: string; className: string }
> = {
  draft: {
    label: 'Draft (Insufficient evidence)',
    className: 'bg-[#F3EFE8] text-[#52525b] border-[#E4DDD2]',
  },
  needs_review: {
    label: 'Needs review',
    className: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  approved: {
    label: 'Approved for sync',
    className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-rose-50 text-rose-900 border-rose-200',
  },
  stale: {
    label: 'Stale — reload baseline',
    className: 'bg-rose-50 text-rose-900 border-rose-300',
  },
  synced: {
    label: 'Synced to DOCX',
    className: 'bg-[#18181b] text-white border-[#18181b]',
  },
  sync_failed: {
    label: 'Sync failed',
    className: 'bg-rose-50 text-rose-900 border-rose-300',
  },
};

export const ProposalReviewCard: React.FC<ProposalReviewCardProps> = ({
  proposal,
  availableHeadings,
  isBusy = false,
  onJumpToSegment,
  onUpdateProposal,
  onApprove,
  onReject,
  onToggleSelect,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(proposal.editedText ?? proposal.proposedText);

  const effectiveText = proposal.editedText ?? proposal.proposedText;
  const eligibility = canApproveProposal(proposal);
  const matchedHeading = availableHeadings.find(
    (h) => h.label.toLowerCase() === proposal.targetHeading.toLowerCase()
  );
  const hasMissingAnchor = availableHeadings.length > 0 && !matchedHeading;
  const hasAmbiguousAnchor = Boolean(matchedHeading && !matchedHeading.isUnique);

  const canSelect =
    eligibility.allowed &&
    proposal.status !== 'rejected' &&
    proposal.status !== 'synced' &&
    !isBusy;

  const statusMeta = STATUS_BADGE[proposal.status];

  const handleSaveEdit = () => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    onUpdateProposal(proposal.id, { editedText: trimmed });
    setIsEditing(false);
  };

  return (
    <article
      aria-label={proposal.title}
      className={`rounded-xl border p-4 space-y-3.5 transition-colors ${
        proposal.selectedForSync
          ? 'border-[#FF6039] bg-white'
          : 'border-[#EBE5DC] bg-white'
      }`}
    >
      {/* Top row: selection checkbox, kind/status badges, title */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <input
            id={`select-prop-${proposal.id}`}
            type="checkbox"
            checked={Boolean(proposal.selectedForSync)}
            disabled={!canSelect}
            onChange={(e) => onToggleSelect(proposal.id, e.target.checked)}
            aria-label={`Select ${proposal.title} for DOCX sync`}
            className="mt-1 size-4 accent-[#FF6039] cursor-pointer disabled:cursor-not-allowed"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2] text-[#3f3f46]">
                {KIND_LABELS[proposal.kind]}
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
              {proposal.editedText && proposal.editedText !== proposal.proposedText && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200">
                  Human edited
                </span>
              )}
            </div>
            <label
              htmlFor={`select-prop-${proposal.id}`}
              className="block text-sm font-semibold text-[#18181b] cursor-pointer"
            >
              {proposal.title}
            </label>
            <p className="mt-0.5 text-xs text-[#52525b] text-pretty">{proposal.rationale}</p>
          </div>
        </div>

        {/* Review actions */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {proposal.status !== 'synced' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraftText(effectiveText);
                  setIsEditing((prev) => !prev);
                }}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-semibold text-[#3f3f46] hover:border-[#FF6039] hover:text-[#18181b] cursor-pointer disabled:opacity-50"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEditing ? 'Close Edit' : 'Edit text'}</span>
              </button>
              <button
                type="button"
                onClick={() => onApprove(proposal.id)}
                disabled={!eligibility.allowed || isBusy}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Approve</span>
              </button>
              <button
                type="button"
                onClick={() => onReject(proposal.id)}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer disabled:opacity-45"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reject</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Validation / conflict / evidence warnings */}
      {!eligibility.allowed && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
          <span>{eligibility.reason}</span>
        </div>
      )}

      {(hasMissingAnchor || hasAmbiguousAnchor) && proposal.status !== 'synced' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              {hasAmbiguousAnchor
                ? `Heading "${proposal.targetHeading}" is ambiguous in the DOCX. Pick a unique heading below.`
                : `Target heading "${proposal.targetHeading}" was not found in this DOCX. Select an existing section below.`}
            </span>
          </div>
        </div>
      )}

      {/* Target section picker */}
      {availableHeadings.length > 0 && proposal.status !== 'synced' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label
            htmlFor={`target-heading-${proposal.id}`}
            className="font-semibold text-[#3f3f46]"
          >
            Target DOCX Section:
          </label>
          <select
            id={`target-heading-${proposal.id}`}
            value={proposal.targetHeading}
            disabled={isBusy}
            onChange={(e) => {
              const nextHeading = e.target.value;
              const anchor = availableHeadings.find((h) => h.label === nextHeading);
              onUpdateProposal(proposal.id, {
                targetHeading: nextHeading,
                targetAnchorId: anchor?.id,
                operation:
                  anchor &&
                  proposal.operation === 'replace_anchored_paragraph' &&
                  nextHeading !== proposal.targetHeading
                    ? 'append_after_heading'
                    : proposal.operation,
              });
            }}
            className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            {hasMissingAnchor && (
              <option value={proposal.targetHeading}>{proposal.targetHeading} (missing)</option>
            )}
            {availableHeadings.map((h) => (
              <option key={h.id} value={h.label}>
                {h.label}
                {!h.isUnique ? ' (ambiguous)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Editable text box OR Before/After Diff */}
      {isEditing ? (
        <div className="space-y-2 rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] p-3">
          <label
            htmlFor={`edit-proposal-text-${proposal.id}`}
            className="block text-xs font-semibold text-[#18181b]"
          >
            Edit exact text that will be written to {proposal.documentFileName}
          </label>
          <textarea
            id={`edit-proposal-text-${proposal.id}`}
            rows={4}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            className="w-full rounded-lg border border-[#E4DDD2] bg-white px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="btn-secondary-dark text-xs py-1 px-2.5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              className="btn-primary-orange text-xs py-1 px-3"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Word Text</span>
            </button>
          </div>
        </div>
      ) : (
        <BeforeAfterDiff
          operation={proposal.operation}
          targetHeading={proposal.targetHeading}
          beforeText={proposal.expectedCurrentText}
          afterText={effectiveText}
        />
      )}

      {/* Evidence links (clickable back to exact transcript timestamp/segment) */}
      <div className="pt-2 border-t border-[#F3EFE8] space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525b]">
          Supporting Transcript Evidence ({proposal.evidence.length})
        </div>
        {proposal.evidence.length > 0 ? (
          <div className="space-y-1.5">
            {proposal.evidence.map((ev) => (
              <div
                key={`${proposal.id}-${ev.segmentId}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-[#FAF7F2] px-2.5 py-2 text-xs"
              >
                <p className="text-[#3f3f46] text-pretty flex-1 min-w-[200px]">
                  <span className="font-semibold text-[#18181b]">{ev.speaker}:</span> “{ev.quote}”
                </p>
                <button
                  type="button"
                  onClick={() => onJumpToSegment(ev.segmentId)}
                  className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-semibold text-[#C2410C] hover:underline shrink-0 cursor-pointer"
                >
                  <span>Jump {ev.timestamp}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-rose-800 flex items-center gap-1.5">
            <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>No transcript evidence linked. Cannot approve for official DOCX sync.</span>
          </p>
        )}
      </div>

      {/* Reviewer metadata once reviewed */}
      {proposal.reviewedBy && (
        <div className="flex items-center gap-1.5 text-[11px] text-[#52525b]">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          <span>
            Reviewed by <strong className="text-[#18181b]">{proposal.reviewedBy}</strong> (
            {proposal.reviewerRole})
          </span>
        </div>
      )}
    </article>
  );
};
