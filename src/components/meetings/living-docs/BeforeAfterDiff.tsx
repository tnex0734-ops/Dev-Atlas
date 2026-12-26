import React from 'react';
import { DocumentPatchOperation } from '../../../types/livingDocs';

interface BeforeAfterDiffProps {
  operation: DocumentPatchOperation;
  targetHeading: string;
  beforeText?: string;
  afterText: string;
}

const OPERATION_LABEL: Record<DocumentPatchOperation, string> = {
  replace_anchored_paragraph: 'Replace anchored section paragraph',
  append_after_heading: 'Append entry after section heading',
  append_meeting_record: 'Append meeting record & open dependencies',
};

export const BeforeAfterDiff: React.FC<BeforeAfterDiffProps> = ({
  operation,
  targetHeading,
  beforeText,
  afterText,
}) => {
  const isReplace = operation === 'replace_anchored_paragraph';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525b]">
        <span>
          <strong className="font-semibold text-[#18181b]">Operation:</strong>{' '}
          {OPERATION_LABEL[operation]}
        </span>
        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2] text-[#3f3f46]">
          Anchor: {targetHeading}
        </span>
      </div>

      {isReplace ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525b] mb-1">
              Before (Current DOCX paragraph)
            </div>
            <p className="text-xs leading-relaxed text-[#3f3f46] text-pretty">
              {beforeText || 'Anchored baseline paragraph in target section.'}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-900 mb-1">
              After (Reviewed DOCX wording)
            </div>
            <p className="text-xs leading-relaxed text-[#18181b] text-pretty">{afterText}</p>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-900 mb-1">
            New Paragraph Inserted Under "{targetHeading}"
          </div>
          <p className="text-xs leading-relaxed text-[#18181b] text-pretty">{afterText}</p>
        </div>
      )}
    </div>
  );
};
