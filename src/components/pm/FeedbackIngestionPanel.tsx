import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Edit3,
  FileSpreadsheet,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  DEMO_PRODUCT_FEEDBACK_CSV,
  PM_FEEDBACK_CONNECTOR_REGISTRY,
} from '../../data/pmDemoFixtures';
import {
  buildFeedbackImportPreview,
  computeDerivedClusters,
  CsvImportPreview,
} from '../../services/marketIntel/feedbackIngestionService';
import {
  DerivedFeedbackCluster,
  FeedbackImportRecord,
} from '../../types/expansionTypes';

const IMPORT_STORAGE_KEY = 'devatlas_pm_imported_feedback_v1';

interface FeedbackIngestionPanelProps {
  onPromoteClusterToPRD: (cluster: DerivedFeedbackCluster) => void;
  onToast: (text: string, type?: 'success' | 'info' | 'error' | 'amber') => void;
}

export const FeedbackIngestionPanel: React.FC<FeedbackIngestionPanelProps> = ({
  onPromoteClusterToPRD,
  onToast,
}) => {
  const csvFileRef = useRef<HTMLInputElement | null>(null);

  const [committedRecords, setCommittedRecords] = useState<FeedbackImportRecord[]>(() => {
    try {
      const saved = localStorage.getItem(IMPORT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [previewBatch, setPreviewBatch] = useState<CsvImportPreview | null>(null);
  const [editingClusterTopic, setEditingClusterTopic] = useState<string | null>(null);
  const [topicDraft, setTopicDraft] = useState<string>('');
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);

  const saveRecords = (next: FeedbackImportRecord[]) => {
    setCommittedRecords(next);
    try {
      localStorage.setItem(IMPORT_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const derivedClusters = useMemo(
    () => computeDerivedClusters(committedRecords),
    [committedRecords]
  );

  const selectedCluster = useMemo(
    () => derivedClusters.find((c) => c.id === selectedClusterId) || derivedClusters[0] || null,
    [derivedClusters, selectedClusterId]
  );

  const handleLoadDemoCsv = () => {
    const preview = buildFeedbackImportPreview(DEMO_PRODUCT_FEEDBACK_CSV, {
      existingRecords: committedRecords,
      isSyntheticDemo: true,
    });
    setPreviewBatch(preview);
    onToast(
      `Prepared import preview: ${preview.rows.length} synthetic rows (${preview.validCount} unique, ${preview.duplicateCount} duplicate)`,
      'info'
    );
  };

  const handleUploadCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      onToast('Select a valid .csv feedback export file.', 'error');
      return;
    }
    const text = await file.text();
    const preview = buildFeedbackImportPreview(text, {
      existingRecords: committedRecords,
      isSyntheticDemo: false,
    });
    setPreviewBatch(preview);
  };

  const handleCommitBatch = () => {
    if (!previewBatch) return;
    const uniqueIncoming = previewBatch.rows.filter((r) => !r.isDuplicate);
    if (uniqueIncoming.length === 0) {
      onToast('All rows in this batch match existing content hashes (0 new records added).', 'amber');
      setPreviewBatch(null);
      return;
    }
    const next = [...committedRecords, ...previewBatch.rows];
    saveRecords(next);
    setPreviewBatch(null);
    onToast(
      `Committed ${uniqueIncoming.length} unique feedback records (${previewBatch.duplicateCount} duplicate(s) flagged & preserved).`,
      'success'
    );
  };

  const handleSaveClusterTopicCorrection = (oldTopic: string) => {
    const nextTopic = topicDraft.trim();
    if (!nextTopic) return;
    const updated = committedRecords.map((r) => {
      const effectiveTopic = r.humanTopicOverride?.trim() || r.aiSuggestedTopic;
      return effectiveTopic === oldTopic ? { ...r, humanTopicOverride: nextTopic } : r;
    });
    saveRecords(updated);
    setEditingClusterTopic(null);
    onToast(`Updated topic classification from "${oldTopic}" to "${nextTopic}"`, 'success');
  };

  const uniqueCommittedCount = committedRecords.filter((r) => !r.isDuplicate).length;
  const duplicateCommittedCount = committedRecords.filter((r) => r.isDuplicate).length;

  return (
    <section
      aria-label="Product Feedback CSV Ingestion and Derived Clusters"
      className="rounded-2xl border border-[#EBE5DC] bg-white p-5 space-y-5"
    >
      {/* Header + Action Buttons */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F3EFE8] pb-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h2 className="type-section-title text-[#18181b]">
              Feedback Ingestion &amp; Provenance Pipeline
            </h2>
            <span className="font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
              Synthetic / Authorized Exports Only
            </span>
          </div>
          <p className="text-xs text-[#52525b]">
            Preview CSV mappings &amp; content-hash deduplication before committing. All cluster counts and average ratings are computed strictly from stored records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={csvFileRef}
            type="file"
            accept=".csv"
            onChange={(e) => void handleUploadCsv(e)}
            className="hidden"
            aria-label="Upload feedback CSV"
          />
          <button
            type="button"
            onClick={() => csvFileRef.current?.click()}
            className="btn-secondary-dark text-xs py-2 px-3"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload CSV</span>
          </button>
          <button
            type="button"
            onClick={handleLoadDemoCsv}
            className="btn-primary-orange text-xs py-2 px-3.5"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Load 18-Row Demo Feedback CSV</span>
          </button>
        </div>
      </div>

      {/* Honest Source Connector Capabilities */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
        {PM_FEEDBACK_CONNECTOR_REGISTRY.map((conn) => (
          <div
            key={conn.id}
            className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-2.5 space-y-1"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-semibold text-[#18181b] text-[11px] leading-tight">
                {conn.name}
              </span>
              <span
                className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                  conn.status === 'Available'
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    : conn.status === 'Restricted'
                    ? 'bg-rose-50 text-rose-900 border border-rose-200'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                {conn.status}
              </span>
            </div>
            <p className="text-[11px] text-[#52525b] text-pretty">{conn.detail}</p>
          </div>
        ))}
      </div>

      {/* Import Preview (Required before committing!) */}
      {previewBatch && (
        <div
          data-testid="feedback-import-preview"
          className="rounded-xl border border-[#FF6039] bg-[#FFF9F6] p-4 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#18181b] text-sm">
                Import Preview ({previewBatch.rows.length} rows parsed)
              </span>
              {previewBatch.isSyntheticDemo && (
                <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                  SYNTHETIC DEMO FIXTURE — Not live user feedback
                </span>
              )}
              <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded bg-white border border-[#E4DDD2]">
                Valid unique: {previewBatch.validCount} • Duplicates: {previewBatch.duplicateCount} • Invalid:{' '}
                {previewBatch.invalidRows.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewBatch(null)}
                className="btn-secondary-dark text-xs py-1.5 px-3"
              >
                Discard Preview
              </button>
              <button
                type="button"
                onClick={handleCommitBatch}
                className="btn-primary-orange text-xs py-1.5 px-3.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Commit Import to Workspace</span>
              </button>
            </div>
          </div>

          {/* Field Mapping Summary */}
          <div className="flex flex-wrap gap-2 text-[11px] text-[#3f3f46]">
            {Object.entries(previewBatch.columnMapping).map(([target, srcCol]) => (
              <span
                key={target}
                className="rounded bg-white border border-[#E4DDD2] px-2 py-0.5 font-mono"
              >
                {target} ← {srcCol}
              </span>
            ))}
          </div>

          {/* Preview sample rows */}
          <div className="max-h-48 overflow-auto rounded-lg border border-[#E4DDD2] bg-white">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#FAF7F2] border-b border-[#EBE5DC] text-[#52525b]">
                <tr>
                  <th className="px-2.5 py-1.5">ID</th>
                  <th className="px-2.5 py-1.5">Date</th>
                  <th className="px-2.5 py-1.5">Version</th>
                  <th className="px-2.5 py-1.5">Verbatim Text</th>
                  <th className="px-2.5 py-1.5">Suggested Topic</th>
                </tr>
              </thead>
              <tbody>
                {previewBatch.rows.slice(0, 6).map((row) => (
                  <tr key={row.id} className="border-b border-[#F3EFE8]">
                    <td className="px-2.5 py-1.5 font-mono">{row.id}</td>
                    <td className="px-2.5 py-1.5 font-mono">{row.createdAt}</td>
                    <td className="px-2.5 py-1.5 font-mono">{row.appVersion}</td>
                    <td className="px-2.5 py-1.5 text-[#18181b]">{row.text}</td>
                    <td className="px-2.5 py-1.5 font-medium text-[#C2410C]">
                      {row.aiSuggestedTopic}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Derived Clusters computed strictly from committed records */}
      {committedRecords.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              <span className="font-semibold text-[#18181b]">
                Derived Clusters from Imported Records ({derivedClusters.length} clusters •{' '}
                {uniqueCommittedCount} unique • {duplicateCommittedCount} duplicate(s))
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                saveRecords([]);
                setSelectedClusterId(null);
              }}
              className="text-[11px] font-semibold text-rose-800 hover:underline cursor-pointer"
            >
              Clear Imported Batch
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Cluster List */}
            <div className="lg:col-span-5 space-y-2">
              {derivedClusters.map((clu) => {
                const isSelected = selectedCluster?.id === clu.id;
                const isEditing = editingClusterTopic === clu.topic;
                return (
                  <div
                    key={clu.id}
                    className={`rounded-xl border p-3 text-xs space-y-2 transition-colors ${
                      isSelected
                        ? 'border-[#FF6039] bg-[#FFF9F6]'
                        : 'border-[#EBE5DC] bg-[#FAF7F2]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedClusterId(clu.id)}
                        className="text-left font-semibold text-[#18181b] hover:text-[#C2410C] cursor-pointer flex-1"
                      >
                        {clu.topic}
                      </button>
                      <span className="font-mono tabular-nums font-bold px-2 py-0.5 rounded bg-white border border-[#E4DDD2] text-[#18181b]">
                        {clu.count} records
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525b] font-mono">
                      <span>
                        {clu.firstSeen} → {clu.lastSeen}
                      </span>
                      <span>
                        {clu.avgRating !== null ? `Avg ${clu.avgRating}★ (${clu.ratingCount})` : 'No ratings'}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          aria-label={`Correct topic label for ${clu.topic}`}
                          value={topicDraft}
                          onChange={(e) => setTopicDraft(e.target.value)}
                          className="flex-1 rounded border border-[#E4DDD2] bg-white px-2 py-1 text-xs text-[#18181b]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveClusterTopicCorrection(clu.topic)}
                          className="inline-flex items-center gap-1 rounded bg-[#18181b] text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <Save className="h-3 w-3" aria-hidden="true" />
                          <span>Save Topic</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingClusterTopic(clu.topic);
                            setTopicDraft(clu.topic);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3f3f46] hover:text-[#18181b] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>Correct Topic</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPromoteClusterToPRD(clu)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C2410C] hover:underline cursor-pointer"
                        >
                          <span>Promote Cluster → PRD</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Representative Verbatim Records for Selected Cluster */}
            {selectedCluster && (
              <div className="lg:col-span-7 rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE5DC] pb-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#18181b]">
                      {selectedCluster.topic} — Verbatim Evidence ({selectedCluster.count})
                    </h3>
                    <p className="text-[11px] text-[#52525b]">
                      Window: {selectedCluster.firstSeen} to {selectedCluster.lastSeen} • Original text preserved separately from AI labels.
                    </p>
                  </div>
                </div>

                <ul className="space-y-2 max-h-72 overflow-auto">
                  {selectedCluster.records.map((rec) => (
                    <li
                      key={rec.id}
                      className="rounded-lg border border-[#EBE5DC] bg-white p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#52525b]">
                        <span>
                          <strong className="text-[#18181b]">{rec.id}</strong> • {rec.source} • v
                          {rec.appVersion}
                        </span>
                        <span>
                          {rec.createdAt}
                          {rec.rating !== undefined ? ` • ${rec.rating}★` : ''}
                        </span>
                      </div>
                      <p className="text-[#18181b] text-pretty">“{rec.text}”</p>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#52525b]">
                        <span>AI suggestion: {rec.aiSuggestedTopic}</span>
                        {rec.humanTopicOverride && (
                          <span className="text-emerald-800 font-semibold">
                            PM Override: {rec.humanTopicOverride}
                          </span>
                        )}
                        <span>Hash: {rec.contentHash}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
