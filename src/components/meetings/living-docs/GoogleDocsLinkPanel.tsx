import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  History,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ProjectMeeting } from '../../../types';
import {
  DocumentSyncEvent,
  DocumentUpdateMode,
  DocumentUpdateProposal,
  GoogleOAuthStatus,
  LinkedDocument,
  SectionMappingEntry,
} from '../../../types/googleLivingDocs';
import { googleOAuthService } from '../../../services/livingDocs/google/googleOAuthService';
import { DEFAULT_SECTION_MAPPING } from '../../../services/livingDocs/google/documentSectionMapper';
import { computeLineDiff } from '../../../services/livingDocs/google/documentDiffService';
import { googleDocumentSyncService } from '../../../services/livingDocs/google/googleDocumentSyncService';
import { documentSyncRepository } from '../../../services/livingDocs/google/documentSyncRepository';
import { downloadDocumentTextAsDocx } from '../../../services/livingDocs/docxGeneratorService';

interface GoogleDocsLinkPanelProps {
  meeting: ProjectMeeting;
  projectId: string;
  actorUid: string;
  actorName: string;
  onJumpToSegment: (segmentId: string) => void;
  onToast: (text: string, type?: 'success' | 'info' | 'error' | 'amber') => void;
}

export const GoogleDocsLinkPanel: React.FC<GoogleDocsLinkPanelProps> = ({
  meeting,
  projectId,
  actorUid,
  actorName,
  onJumpToSegment,
  onToast,
}) => {
  const [linkedDoc, setLinkedDoc] = useState<LinkedDocument | null>(() => {
    const existing = documentSyncRepository.listLinkedDocuments(projectId, meeting.id);
    return existing[0] || null;
  });
  const [docUrlInput, setDocUrlInput] = useState(() => {
    const existing = documentSyncRepository.listLinkedDocuments(projectId, meeting.id)[0];
    return existing?.documentUrl && existing.documentUrl !== '#local-demo'
      ? existing.documentUrl
      : '';
  });
  const [updateMode, setUpdateMode] = useState<DocumentUpdateMode>('append-meeting-update');
  const [sectionMapping, setSectionMapping] = useState<SectionMappingEntry[]>(DEFAULT_SECTION_MAPPING);
  const [showMappingEditor, setShowMappingEditor] = useState(false);
  const [oauthStatus, setOauthStatus] = useState<GoogleOAuthStatus | null>(null);
  const [proposals, setProposals] = useState<DocumentUpdateProposal[]>([]);
  const [syncEvents, setSyncEvents] = useState<DocumentSyncEvent[]>(() =>
    linkedDoc ? documentSyncRepository.listSyncEvents(linkedDoc.id) : []
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [confirmPublishChecked, setConfirmPublishChecked] = useState(false);

  useEffect(() => {
    let active = true;
    void googleOAuthService.getConnectionStatus().then((st) => {
      if (active) setOauthStatus(st);
    });
    const handleDownloadLinkedSnapshot = async () => {
    if (!linkedDoc) return;
    const text =
      linkedDoc.liveTextContent ||
      (linkedDoc.sections || [])
        .map((s) => `${s.heading}\n${s.contentPreview}`)
        .join('\n\n') ||
      `Connected document: ${linkedDoc.name}`;
    try {
      const out = await downloadDocumentTextAsDocx(linkedDoc.name, text);
      onToast(`Downloaded ${out.fileName} snapshot`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to export DOCX copy.', 'error');
    }
  };

  return () => {
      active = false;
    };
  }, []);

  const approvedSelectedCount = useMemo(
    () => proposals.filter((p) => p.status === 'approved' && p.selected).length,
    [proposals]
  );

  const handleConnect = async (useLocalDemo: boolean, overrideUrl?: string) => {
    setPanelError(null);
    setIsConnecting(true);
    try {
      const targetUrl = (overrideUrl ?? docUrlInput).trim();
      const res = await googleDocumentSyncService.connectGoogleDocument({
        projectId,
        meeting,
        url: targetUrl,
        actorUid,
        actorName,
        connectedAccountHint: oauthStatus?.accountHint || undefined,
        updateMode,
        sectionMapping,
        useLocalDemo,
      });
      setLinkedDoc(res.linkedDocument);
      setProposals(res.proposals);
      setSyncEvents(documentSyncRepository.listSyncEvents(res.linkedDocument.id));
      setConfirmPublishChecked(false);
      onToast(
        useLocalDemo
          ? `Connected ${res.linkedDocument.name} (Local Demo Mode)`
          : `Connected live document: ${res.linkedDocument.name}`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect document.';
      setPanelError(msg);
      onToast(msg, 'error');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    const res = await googleOAuthService.disconnect();
    setOauthStatus(await googleOAuthService.getConnectionStatus());
    onToast(res.message, res.ok ? 'info' : 'amber');
  };

  const handleApproveAll = () => {
    setProposals((prev) =>
      prev.map((p) => ({
        ...p,
        status: 'approved',
        selected: true,
        approvedBy: actorName,
        approvedAt: new Date().toISOString(),
      }))
    );
  };

  const handleRejectAll = () => {
    setProposals((prev) =>
      prev.map((p) => ({
        ...p,
        status: 'rejected',
        selected: false,
      }))
    );
  };

  const handleApproveOne = (id: string) => {
    setProposals((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, status: 'approved', selected: true, approvedBy: actorName, approvedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const handleRejectOne = (id: string) => {
    setProposals((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: 'rejected', selected: false } : p))
    );
  };

  const handleToggleSelect = (id: string) => {
    setProposals((prev) =>
      prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p))
    );
  };

  const handleSaveEdit = (id: string) => {
    setProposals((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, editedContent: editingDraft, status: 'awaiting-approval' }
          : p
      )
    );
    setEditingId(null);
    setEditingDraft('');
  };

  const handlePublishUpdates = async () => {
    if (!linkedDoc) return;
    setPanelError(null);
    setIsSyncing(true);
    try {
      const res = await googleDocumentSyncService.applyApprovedChanges({
        linkedDocument: { ...linkedDoc, updateMode, sectionMapping },
        meeting,
        proposals,
        approverUid: actorUid,
        approverName: actorName,
        humanConfirmed: confirmPublishChecked,
      });
      setLinkedDoc(res.updatedDocument);
      setProposals(res.updatedProposals);
      setSyncEvents(documentSyncRepository.listSyncEvents(res.updatedDocument.id));
      setConfirmPublishChecked(false);

      if (res.conflict) {
        setPanelError(res.error || 'Revision conflict detected. Reload document before retrying.');
        onToast('Revision conflict blocked overwrite.', 'amber');
      } else if (!res.success) {
        setPanelError(res.error || 'Document update failed.');
        onToast(res.error || 'Document update failed.', 'error');
      } else if (res.duplicateSkipped) {
        onToast('Duplicate sync prevented by idempotency key.', 'info');
      } else if (linkedDoc.provider === 'local-demo') {
        onToast('Local Demo revision updated (no external Google Doc modified).', 'info');
      } else {
        onToast(
          res.syncEvent.verificationStatus === 'verified'
            ? 'Google document updated & verified!'
            : 'Google document updated (verify read-back).',
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document update failed.';
      setPanelError(msg);
      onToast(msg, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDownloadLinkedSnapshot = async () => {
    if (!linkedDoc) return;
    const text =
      linkedDoc.liveTextContent ||
      (linkedDoc.sections || [])
        .map((s) => `${s.heading}\n${s.contentPreview}`)
        .join('\n\n') ||
      `Connected document: ${linkedDoc.name}`;
    try {
      const out = await downloadDocumentTextAsDocx(linkedDoc.name, text);
      onToast(`Downloaded ${out.fileName} snapshot`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to export DOCX copy.', 'error');
    }
  };

  return (
    <section
      aria-label="Linked Google Docs and Drive DOCX Documentation"
      className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4 text-xs"
    >
      {/* Header & OAuth Status */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3EFE8] pb-3">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Link2 className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h2 className="type-section-title text-[#18181b] text-balance">
              Linked Documentation — Google Docs &amp; Drive DOCX
            </h2>
            <span
              className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${
                oauthStatus?.configured
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {oauthStatus?.configured
                ? `Google API Ready${oauthStatus.accountHint ? ` (${oauthStatus.accountHint})` : ''}`
                : 'OAuth Not Configured • Local Demo Available'}
            </span>
          </div>
          <p className="text-[#52525b] text-pretty">
            Connect a native Google Doc or Google Drive Word `.docx` file, review evidence-backed before/after diffs, and publish only human-approved updates with revision conflict protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMappingEditor((v) => !v)}
            className="btn-secondary-dark text-xs py-1.5 px-3"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Section Mapping</span>
          </button>
          {oauthStatus?.configured && (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 font-semibold text-[#3f3f46] hover:border-rose-300 hover:text-rose-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Disconnect Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Connect Document URL Row */}
      <div className="flex flex-col lg:flex-row gap-2.5">
        <div className="flex-1">
          <label htmlFor="google-doc-url-input" className="sr-only">
            Paste Google Docs or Google Drive DOCX URL
          </label>
          <input
            id="google-doc-url-input"
            type="url"
            value={docUrlInput}
            onChange={(e) => setDocUrlInput(e.target.value)}
            placeholder="https://docs.google.com/document/d/<id>/edit or https://drive.google.com/file/d/<id>/view"
            className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-2 font-mono text-xs text-[#18181b] focus:bg-white focus:border-[#FF6039] focus:outline-none"
          />
        </div>

        <select
          aria-label="Document update mode"
          value={updateMode}
          onChange={(e) => setUpdateMode(e.target.value as DocumentUpdateMode)}
          className="rounded-lg border border-[#E4DDD2] bg-white px-3 py-2 text-xs text-[#18181b]"
        >
          <option value="append-meeting-update">Append Meeting Update</option>
          <option value="update-existing-sections">Update Existing Sections</option>
        </select>

        <button
          type="button"
          disabled={isConnecting || !docUrlInput.trim()}
          onClick={() => void handleConnect(false)}
          className="btn-primary-orange text-xs px-4 py-2 disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
        >
          {isConnecting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Connecting...</span>
            </>
          ) : (
            <span>Connect Document</span>
          )}
        </button>

        <button
          type="button"
          disabled={isConnecting}
          onClick={() => void handleConnect(true)}
          className="btn-secondary-dark text-xs px-3.5 py-2 shrink-0"
        >
          <span>Try Local Demo Mode</span>
        </button>
      </div>

      {/* Configurable Section Mapping Table */}
      {showMappingEditor && (
        <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 space-y-2.5">
          <div className="font-semibold text-[#18181b]">
            Meeting Outcome → Document Section Mapping
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {sectionMapping.map((entry, idx) => (
              <div key={entry.category} className="flex items-center justify-between gap-2 bg-white border border-[#EBE5DC] rounded-lg px-3 py-1.5">
                <span className="font-medium text-[#18181b]">{entry.label}</span>
                <input
                  type="text"
                  aria-label={`Target section for ${entry.label}`}
                  value={entry.targetSection}
                  onChange={(e) => {
                    const next = [...sectionMapping];
                    next[idx] = { ...entry, targetSection: e.target.value };
                    setSectionMapping(next);
                  }}
                  className="w-44 rounded border border-[#E4DDD2] px-2 py-1 text-[11px] font-mono text-[#18181b]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {panelError && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{panelError}</span>
        </div>
      )}

      {/* Connected Document Metadata Panel */}
      {linkedDoc && (
        <div className="space-y-4">
          <div
            data-testid="linked-google-doc-metadata"
            className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-sm text-[#18181b]">{linkedDoc.name}</strong>
                <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-[#E4DDD2] text-[#3f3f46]">
                  {linkedDoc.provider === 'google-docs'
                    ? 'Native Google Doc'
                    : linkedDoc.provider === 'google-drive-docx'
                    ? 'Word DOCX in Drive'
                    : 'LOCAL DEMO ONLY — no external file edited'}
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-[#E4DDD2]">
                  Permission: {linkedDoc.permissionStatus}
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-[#E4DDD2]">
                  Status: {linkedDoc.syncStatus}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[#52525b] flex flex-wrap gap-3 tabular-nums">
                <span>Rev: {linkedDoc.lastKnownRevision}</span>
                {linkedDoc.ownerName && <span>Owner: {linkedDoc.ownerName}</span>}
                {linkedDoc.lastModifiedTime && <span>Modified: {linkedDoc.lastModifiedTime}</span>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {linkedDoc.documentUrl && linkedDoc.documentUrl !== '#local-demo' && (
                <a
                  href={linkedDoc.documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-white px-3 py-1.5 font-semibold text-[#C2410C] hover:border-[#FF6039]"
                >
                  <span>Open Original</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleDownloadLinkedSnapshot()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer"
              >
                <Download className="h-3 w-3 text-[#C2410C]" aria-hidden="true" />
                <span>Download .docx</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleConnect(
                    linkedDoc.provider === 'local-demo',
                    linkedDoc.documentUrl !== '#local-demo' ? linkedDoc.documentUrl : undefined
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1.5 font-semibold text-[#3f3f46] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Live Rendered Preview of Connected Google Doc / Drive DOCX */}
          <div
            data-testid="live-google-doc-preview"
            className="rounded-xl border border-[#EBE5DC] bg-[#F3EFE8]/60 overflow-hidden"
          >
            <div className="border-b border-[#EBE5DC] bg-[#FAF7F2] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#18181b]">
                <FileText className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                <span>Live Preview — {linkedDoc.name}</span>
                {linkedDoc.syncStatus === 'published' && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200">
                    Updated Live
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px] text-[#52525b] tabular-nums">
                Rev: {linkedDoc.lastKnownRevision}
              </span>
            </div>
            <div className="p-4 max-h-72 overflow-auto">
              <div className="mx-auto max-w-3xl rounded-lg border border-[#E4DDD2] bg-white p-5 shadow-xs space-y-2 text-xs leading-relaxed text-[#18181b]">
                {(linkedDoc.liveTextContent || '').trim() ? (
                  (linkedDoc.liveTextContent || '')
                    .split(/\r?\n/)
                    .filter((line) => line.trim().length > 0)
                    .map((line, i) => {
                      const trimmed = line.trim();
                      const isHeading =
                        /^(MEETING UPDATE|[1-9]\.\s|Meeting Updates|Architecture Overview|Decisions|Action Items|Executive Summary|Next Steps|Open Questions|Security|Requirements|Confirmed Decisions)/i.test(
                          trimmed
                        );
                      const isSyncedHighlight =
                        trimmed.includes(meeting.meetingCode) ||
                        trimmed.startsWith('MEETING UPDATE') ||
                        trimmed.includes('Approved by');
                      return (
                        <p
                          key={i}
                          className={
                            isHeading
                              ? 'pt-2 font-sans text-sm font-bold text-[#18181b] border-b border-[#F3EFE8] pb-1'
                              : isSyncedHighlight
                                ? 'rounded bg-emerald-50/70 border-l-2 border-emerald-600 pl-2.5 py-1 text-emerald-950 font-medium'
                                : 'text-[#27272A]'
                          }
                        >
                          {trimmed}
                        </p>
                      );
                    })
                ) : (
                  <p className="italic text-[#52525b]">
                    This document is currently blank. Approve &amp; publish updates below to populate and preview live updates here.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Proposals Review Toolbar */}
          {proposals.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="type-card-title text-[#18181b]">
                  Proposed Document Updates ({proposals.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApproveAll}
                    className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900 cursor-pointer"
                  >
                    Approve All
                  </button>
                  <button
                    type="button"
                    onClick={handleRejectAll}
                    className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-900 cursor-pointer"
                  >
                    Reject All
                  </button>
                </div>
              </div>

              <div className="space-y-3 max-h-[520px] overflow-auto pr-1">
                {proposals.map((prop) => {
                  const finalText = prop.editedContent ?? prop.proposedContent;
                  const diffLines = computeLineDiff(prop.originalContent, finalText);
                  const isEditing = editingId === prop.id;
                  const firstRef = prop.evidenceRefs[0];

                  const handleDownloadLinkedSnapshot = async () => {
    if (!linkedDoc) return;
    const text =
      linkedDoc.liveTextContent ||
      (linkedDoc.sections || [])
        .map((s) => `${s.heading}\n${s.contentPreview}`)
        .join('\n\n') ||
      `Connected document: ${linkedDoc.name}`;
    try {
      const out = await downloadDocumentTextAsDocx(linkedDoc.name, text);
      onToast(`Downloaded ${out.fileName} snapshot`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to export DOCX copy.', 'error');
    }
  };

  return (
                    <article
                      key={prop.id}
                      className={`rounded-xl border p-4 space-y-2.5 ${
                        prop.status === 'approved'
                          ? 'border-emerald-300 bg-emerald-50/30'
                          : prop.status === 'rejected'
                          ? 'border-[#EBE5DC] bg-[#FAF7F2] opacity-75'
                          : 'border-[#EBE5DC] bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prop.selected}
                            onChange={() => handleToggleSelect(prop.id)}
                            className="mt-0.5 accent-[#FF6039]"
                          />
                          <div>
                            <div className="font-semibold text-[#18181b]">{prop.title}</div>
                            <div className="text-[11px] text-[#52525b] flex flex-wrap gap-2 mt-0.5">
                              <span>Section: <strong className="text-[#C2410C]">{prop.targetSection}</strong></span>
                              <span>• {prop.category.replace(/_/g, ' ')}</span>
                              <span>• Status: <strong>{prop.outcomeStatus}</strong></span>
                            </div>
                          </div>
                        </label>

                        <span className="font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2]">
                          {prop.status}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            aria-label={`Edit proposal ${prop.title}`}
                            value={editingDraft}
                            onChange={(e) => setEditingDraft(e.target.value)}
                            className="w-full rounded-lg border border-[#E4DDD2] bg-white p-2 font-mono text-[11px] text-[#18181b]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(prop.id)}
                              className="btn-primary-orange text-[11px] py-1 px-3"
                            >
                              Save Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="btn-secondary-dark text-[11px] py-1 px-3"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-2.5 font-mono text-[11px] space-y-0.5 max-h-36 overflow-auto">
                          {diffLines.map((line, idx) => (
                            <div
                              key={idx}
                              className={
                                line.type === 'added'
                                  ? 'bg-emerald-50 text-emerald-950 px-1 rounded'
                                  : line.type === 'removed'
                                  ? 'bg-rose-50 text-rose-900 line-through px-1 rounded'
                                  : 'text-[#3f3f46] px-1'
                              }
                            >
                              {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                              {line.text}
                            </div>
                          ))}
                        </div>
                      )}

                      {prop.uncertaintyNote && (
                        <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1">
                          {prop.uncertaintyNote}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                        <div className="text-[#52525b]">
                          {firstRef?.segmentId && firstRef.segmentId !== 'meeting-record' ? (
                            <button
                              type="button"
                              onClick={() => onJumpToSegment(firstRef.segmentId)}
                              className="font-mono text-[#C2410C] hover:underline cursor-pointer"
                            >
                              [{firstRef.timestamp}] {firstRef.speaker || 'Transcript'} — Jump to source
                            </button>
                          ) : (
                            <span className="font-mono">Source: {prop.meetingCode}</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(prop.id);
                              setEditingDraft(finalText);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#E4DDD2] bg-white px-2 py-1 text-[#3f3f46] cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApproveOne(prop.id)}
                            className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 font-semibold text-emerald-900 cursor-pointer"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectOne(prop.id)}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 font-semibold text-rose-900 cursor-pointer"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Final Human-Confirmed Publish Action */}
              <div className="rounded-xl border border-[#E4DDD2] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-start gap-2 cursor-pointer max-w-xl">
                  <input
                    type="checkbox"
                    checked={confirmPublishChecked}
                    onChange={(e) => setConfirmPublishChecked(e.target.checked)}
                    className="mt-0.5 accent-[#FF6039]"
                  />
                  <span className="text-[#18181b]">
                    I confirm publishing <strong>{approvedSelectedCount}</strong> approved update(s) to{' '}
                    <strong>{linkedDoc.name}</strong>
                    {linkedDoc.provider === 'local-demo' ? ' (Local Demo simulation only).' : ' via Google Workspace API.'}
                  </span>
                </label>

                <button
                  type="button"
                  disabled={isSyncing || approvedSelectedCount === 0 || !confirmPublishChecked}
                  onClick={() => void handlePublishUpdates()}
                  className="btn-primary-orange text-xs px-4 py-2 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isSyncing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Updating Document...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve &amp; Update Document</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Immutable Sync History */}
          {syncEvents.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#F3EFE8]">
              <h4 className="font-semibold text-[#18181b] inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                <span>External Document Sync History ({syncEvents.length})</span>
              </h4>
              <ul className="space-y-1.5 max-h-40 overflow-auto">
                {syncEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-1.5 font-mono text-[11px]"
                  >
                    <span className="flex items-center gap-2">
                      {ev.verificationStatus === 'verified' ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#52525b]" aria-hidden="true" />
                      )}
                      <span>
                        <strong>{ev.status}</strong> ({ev.verificationStatus}) •{' '}
                        {ev.externalRevisionBefore} → {ev.externalRevisionAfter || 'unchanged'}
                      </span>
                    </span>
                    <span className="text-[#52525b] tabular-nums">{ev.createdAt}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
