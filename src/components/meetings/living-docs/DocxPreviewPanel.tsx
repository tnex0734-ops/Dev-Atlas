import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  HardDrive,
  Loader2,
  RefreshCw,
  Save,
} from 'lucide-react';
import { LivingDocument } from '../../../types/livingDocs';
import { renderDocxBlobPreview } from '../../../services/livingDocs/docxPreviewService';
import { formatDateTime } from '../meetingUiHelpers';

interface DocxPreviewPanelProps {
  document: LivingDocument | null;
  blob: Blob | null;
  refreshKey: number;
  isLoading?: boolean;
  error?: string | null;
  onDownload: () => Promise<void>;
  onSaveCopyToDisk?: () => Promise<void>;
  onRefreshPreview: () => Promise<void>;
}

export const DocxPreviewPanel: React.FC<DocxPreviewPanelProps> = ({
  document,
  blob,
  refreshKey,
  isLoading = false,
  error = null,
  onDownload,
  onSaveCopyToDisk,
  onRefreshPreview,
}) => {
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  const supportsFilePicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';

  useEffect(() => {
    let cancelled = false;
    const container = previewContainerRef.current;
    if (!container) return;

    if (!blob) {
      container.replaceChildren();
      setRenderError(null);
      return;
    }

    setIsRendering(true);
    setRenderError(null);

    renderDocxBlobPreview(blob, container)
      .then(() => {
        if (!cancelled) {
          setIsRendering(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setIsRendering(false);
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Unable to render live DOCX preview for this binary.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [blob, refreshKey]);

  const sizeKb = document ? Math.max(1, Math.round(document.byteSize / 1024)) : 0;

  return (
    <section
      aria-label="Live DOCX Document Preview"
      className="rounded-xl border border-[#EBE5DC] bg-white overflow-hidden flex flex-col"
    >
      {/* Header metadata bar */}
      <div className="border-b border-[#EBE5DC] bg-[#FAF7F2] px-4 py-3.5 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <FileText className="h-4 w-4 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[#18181b] truncate">
                  {document ? document.fileName : 'No DOCX linked yet'}
                </h3>
                {document && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#18181b] text-white">
                    v{document.currentRevision}
                  </span>
                )}
                {document?.isDemoData && (
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-[#FFF0EC] text-[#C2410C] border border-[#FFD6C9]">
                    DEMO DATA
                  </span>
                )}
              </div>
              {document && (
                <p className="mt-1 text-xs text-[#52525b] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="inline-flex items-center gap-1 font-medium text-[#3f3f46]">
                    <HardDrive className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                    {document.isDemoData && document.documentKind !== 'meeting-report'
                      ? 'Local demo document — stored in this browser'
                      : document.documentKind === 'meeting-report'
                        ? 'Live Meeting Report DOCX — auto-updates from meeting data'
                        : 'Existing Word document — stored & updated in this browser'}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono tabular-nums">{sizeKb} KB</span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono tabular-nums" title={document.currentSha256}>
                    SHA-256 {document.currentSha256.slice(0, 12)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>Updated {formatDateTime(document.updatedAt)}</span>
                </p>
              )}
            </div>
          </div>

          {document && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void onRefreshPreview()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3f3f46] hover:border-[#FF6039] hover:text-[#18181b] cursor-pointer"
                aria-label="Refresh DOCX preview"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh</span>
              </button>
              {supportsFilePicker && onSaveCopyToDisk && (
                <button
                  type="button"
                  onClick={() => void onSaveCopyToDisk()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3f3f46] hover:border-[#FF6039] hover:text-[#18181b] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Copy</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onDownload()}
                className="btn-primary-orange text-xs py-1.5 px-3"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download DOCX (v{document.currentRevision})</span>
              </button>
            </div>
          )}
        </div>

        {document && (
          <p className="text-[11px] text-[#52525b]">
            Preview rendered directly from the immutable IndexedDB `.docx` Blob. Downloading exports a new file rather than silently overwriting any external local copy.
          </p>
        )}
      </div>

      {/* Preview body */}
      <div className="relative min-h-[420px] max-h-[760px] overflow-auto bg-[#F3EFE8]/60 p-4">
        {(isLoading || isRendering) && (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="mb-3 flex items-center gap-2 rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-xs text-[#3f3f46]"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C2410C]" aria-hidden="true" />
            <span>Rendering Word document package...</span>
          </div>
        )}

        {(error || renderError) && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">DOCX Preview Unavailable</p>
              <p className="mt-0.5 text-pretty">{error || renderError}</p>
            </div>
          </div>
        )}

        {!document && !isLoading && (
          <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-[#52525b]">
            <FileText className="h-8 w-8 text-[#a1a1aa] mb-2" aria-hidden="true" />
            <p className="font-semibold text-[#18181b]">No Word document linked to this meeting</p>
            <p className="mt-1 max-w-sm text-pretty">
              Import a `.docx` specification or handbook above, or load the included Signals Lab demo handbook to review grounded documentation updates.
            </p>
          </div>
        )}

        <div
          ref={previewContainerRef}
          data-testid="docx-preview-surface"
          className="docx-preview-host bg-white rounded-lg shadow-sm border border-[#E4DDD2] min-h-[360px]"
        />
      </div>
    </section>
  );
};
