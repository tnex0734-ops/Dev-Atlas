import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileText,
  ListChecks,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { ProjectMeeting, RoleType } from '../../../types';
import {
  DocumentAuditEvent,
  DocumentChangeProposal,
  DocumentRevision,
  LivingDocument,
  SyncStage,
} from '../../../types/livingDocs';
import {
  DEMO_HANDBOOK_DOC_ID,
  DEMO_LIVING_DOCS_MEETING_ID,
} from '../../../data/livingDocsDemoData';
import { livingDocumentRepository } from '../../../services/livingDocs/livingDocumentRepository';
import { validateDocxFileMetadata } from '../../../services/livingDocs/docxInspectionService';
import {
  canApproveProposal,
  extractProposalsFromMeeting,
} from '../../../services/livingDocs/meetingOutcomeProposalService';
import { computeMeetingDocumentFingerprint } from '../../../services/livingDocs/docxGeneratorService';
import {
  authorizeDocumentationReviewer,
  documentSyncService,
} from '../../../services/livingDocs/documentSyncService';
import { documentRevisionService } from '../../../services/livingDocs/documentRevisionService';
import { Modal } from '../../common/Modal';
import { DocxPreviewPanel } from './DocxPreviewPanel';
import { ProposalReviewCard } from './ProposalReviewCard';
import { DocumentRevisionHistory } from './DocumentRevisionHistory';
import { GoogleDocsLinkPanel } from './GoogleDocsLinkPanel';

interface DocumentationUpdatesPanelProps {
  meeting: ProjectMeeting;
  projectId: string;
  reviewerUserId: string;
  reviewerName: string;
  reviewerRole: RoleType;
  isProjectMember: boolean;
  isDemoSession?: boolean;
  onJumpToSegment: (segmentId: string) => void;
  onToast: (
    text: string,
    type?: 'success' | 'info' | 'error' | 'amber',
    action?: { label: string; onClick: () => void }
  ) => void;
}

const SYNC_STAGE_LABELS: Record<SyncStage, string> = {
  idle: 'Ready for human review',
  'validating-source': '1/5 Validating source checksum & permissions...',
  'applying-changes': '2/5 Patching word/document.xml nodes...',
  'verifying-package': '3/5 Verifying updated DOCX ZIP & preview...',
  'saving-revision': '4/5 Saving immutable IndexedDB revision...',
  'refreshing-preview': '5/5 Refreshing live preview from new Blob...',
  completed: 'DOCX updated cleanly',
  failed: 'DOCX update failed — prior revision untouched',
  conflict: 'Revision conflict blocked stale write',
};

export const DocumentationUpdatesPanel: React.FC<DocumentationUpdatesPanelProps> = ({
  meeting,
  projectId,
  reviewerUserId,
  reviewerName,
  reviewerRole,
  isProjectMember,
  isDemoSession = false,
  onJumpToSegment,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [projectDocs, setProjectDocs] = useState<LivingDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<LivingDocument | null>(null);
  const [activeBlob, setActiveBlob] = useState<Blob | null>(null);
  const [revisions, setRevisions] = useState<DocumentRevision[]>([]);
  const [auditEvents, setAuditEvents] = useState<DocumentAuditEvent[]>([]);
  const [proposals, setProposals] = useState<DocumentChangeProposal[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<boolean>(false);

  const [syncStage, setSyncStage] = useState<SyncStage>('idle');
  const [syncStatusDetail, setSyncStatusDetail] = useState<string>('');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [allowCreateUpdatesSection, setAllowCreateUpdatesSection] = useState<boolean>(false);
  const [previewRefreshKey, setPreviewRefreshKey] = useState<number>(0);
  const [expandPreview, setExpandPreview] = useState<boolean>(false);
  const [liveUpdateNotice, setLiveUpdateNotice] = useState<string | null>(null);
  const lastFingerprintRef = useRef<string>('');
  const lastMeetingIdRef = useRef<string>(meeting.id);
  const selectedDocIdRef = useRef<string | undefined>(undefined);

  const meetingFingerprint = useMemo(
    () => computeMeetingDocumentFingerprint(meeting),
    [meeting]
  );

  const authCheck = useMemo(
    () =>
      authorizeDocumentationReviewer({
        reviewerUserId,
        reviewerRole,
        isProjectMember,
      }),
    [reviewerUserId, reviewerRole, isProjectMember]
  );

  const loadDocumentState = useCallback(
    async (preferredDocId?: string, regenerateIfEmpty = true) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        if (lastMeetingIdRef.current !== meeting.id) {
          lastMeetingIdRef.current = meeting.id;
          lastFingerprintRef.current = '';
          selectedDocIdRef.current = undefined;
        }
        const effectivePreferredId = preferredDocId ?? selectedDocIdRef.current;

        const isSeededHandbookMeeting =
          meeting.id === DEMO_LIVING_DOCS_MEETING_ID ||
          meeting.meetingCode === 'MTG-SIGN-024';

        // Ensure MTG-SIGN-024 automatically seeds/links Signals_Lab_Engineering_Handbook_v1.docx
        let seededDemoDoc: LivingDocument | null = null;
        if (isSeededHandbookMeeting) {
          seededDemoDoc = await livingDocumentRepository.ensureDemoHandbookLinked({
            projectId,
            meetingId: meeting.id,
            actorUserId: reviewerUserId || 'demo-local-reviewer',
            actorRole: reviewerRole,
          });
        }

        const allDocs = await livingDocumentRepository.listDocumentsForProject(projectId);
        let targetDoc =
          (effectivePreferredId ? allDocs.find((d) => d.id === effectivePreferredId) : undefined) ||
          seededDemoDoc ||
          allDocs.find(
            (d) => d.linkedMeetingIds.includes(meeting.id) && d.documentKind !== 'meeting-report'
          ) ||
          allDocs.find(
            (d) =>
              d.documentKind === 'existing-handbook' &&
              !d.isDemoData &&
              d.id !== DEMO_HANDBOOK_DOC_ID
          ) ||
          allDocs.find((d) => d.id === `DOC-MTG-${meeting.id}`) ||
          allDocs.find((d) => d.linkedMeetingIds.includes(meeting.id)) ||
          null;

        // If no existing document is linked for a regular/newly created meeting,
        // automatically create & keep its documented Meeting Intelligence .docx synced live.
        let initialSyncedBlob: Blob | null = null;
        if (!targetDoc && !isSeededHandbookMeeting && !preferredDocId) {
          const synced = await livingDocumentRepository.ensureMeetingReportDocumentSynced({
            projectId,
            meeting,
            actorUserId: reviewerName || reviewerUserId || 'Meeting Intelligence',
            actorRole: reviewerRole,
          });
          targetDoc = synced.document;
          initialSyncedBlob = synced.blob;
        } else if (
          targetDoc &&
          (targetDoc.documentKind === 'meeting-report' || targetDoc.id.startsWith('DOC-MTG-'))
        ) {
          const synced = await livingDocumentRepository.ensureMeetingReportDocumentSynced({
            projectId,
            meeting,
            actorUserId: reviewerName || reviewerUserId || 'Meeting Intelligence',
            actorRole: reviewerRole,
          });
          targetDoc = synced.document;
          initialSyncedBlob = synced.blob;
          if (synced.updated && synced.revisionCreated && synced.revisionCreated > 1) {
            setLiveUpdateNotice(
              `Auto-updated ${targetDoc.fileName} to v${synced.revisionCreated} from latest meeting edits.`
            );
          }
        } else if (targetDoc && !targetDoc.linkedMeetingIds.includes(meeting.id)) {
          await livingDocumentRepository.linkMeetingToDocument(targetDoc.id, meeting.id);
        }

        const refreshedDocs = await livingDocumentRepository.listDocumentsForProject(projectId);
        setProjectDocs(refreshedDocs);

        if (!targetDoc) {
          setActiveDoc(null);
          setActiveBlob(null);
          setRevisions([]);
          setAuditEvents([]);
          setProposals([]);
          setIsLoading(false);
          return;
        }

        const [blob, revs, events, existingMeetingProps] = await Promise.all([
          initialSyncedBlob
            ? Promise.resolve(initialSyncedBlob)
            : livingDocumentRepository.getDocumentBlob(targetDoc.id, targetDoc.currentRevision),
          livingDocumentRepository.listRevisions(targetDoc.id),
          livingDocumentRepository.listAuditEvents(targetDoc.id),
          livingDocumentRepository.listProposalsForMeeting(meeting.id),
        ]);

        let docProposals = existingMeetingProps.filter((p) => p.documentId === targetDoc.id);
        const fingerprintChanged =
          Boolean(lastFingerprintRef.current) && lastFingerprintRef.current !== meetingFingerprint;
        lastFingerprintRef.current = meetingFingerprint;

        if (docProposals.length === 0 && regenerateIfEmpty) {
          docProposals = extractProposalsFromMeeting(meeting, targetDoc, projectId);
          for (const prop of docProposals) {
            await livingDocumentRepository.saveProposal(prop);
          }
        } else if (fingerprintChanged && targetDoc.documentKind !== 'meeting-report' && !isSeededHandbookMeeting) {
          const fresh = extractProposalsFromMeeting(meeting, targetDoc, projectId);
          const byId = new Map(docProposals.map((p) => [p.id, p]));
          const merged = fresh.map((nextP) => {
            const prev = byId.get(nextP.id);
            if (!prev) return nextP;
            if (prev.status === 'synced' && prev.syncId === nextP.syncId) return prev;
            if (prev.editedText !== undefined) return { ...nextP, editedText: prev.editedText };
            if (prev.status === 'rejected' && prev.syncId === nextP.syncId) return prev;
            return nextP;
          });
          for (const prop of merged) {
            await livingDocumentRepository.saveProposal(prop);
          }
          docProposals = merged;
          setLiveUpdateNotice(
            `Detected updates in ${meeting.meetingCode}. Review & apply changes below to patch ${targetDoc.fileName}.`
          );
        }

        // For custom user-uploaded existing documents, safely allow creating "Meeting Updates" heading if missing
        if (!targetDoc.isDemoData && targetDoc.documentKind !== 'meeting-report') {
          setAllowCreateUpdatesSection(true);
        }

        selectedDocIdRef.current = targetDoc.id;
        setActiveDoc(targetDoc);
        setActiveBlob(blob);
        setRevisions(revs);
        setAuditEvents(events);
        setProposals(docProposals);
        setPreviewRefreshKey((k) => k + 1);
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load Living Docs workspace state.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [meeting, meetingFingerprint, projectId, reviewerName, reviewerUserId, reviewerRole]
  );

  useEffect(() => {
    void loadDocumentState();
  }, [loadDocumentState]);

  const handleGenerateMeetingDocx = async () => {
    setUploadError(null);
    setSyncError(null);
    setSyncConflict(false);
    try {
      const synced = await livingDocumentRepository.ensureMeetingReportDocumentSynced({
        projectId,
        meeting,
        actorUserId: reviewerName || reviewerUserId || 'Meeting Intelligence',
        actorRole: reviewerRole,
      });
      await loadDocumentState(synced.document.id, true);
      onToast(
        `${synced.document.fileName} (v${synced.document.currentRevision}) ready in live preview.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate Meeting DOCX.';
      setSyncError(msg);
      onToast(msg, 'error');
    }
  };

  const handleLoadDemoHandbook = async () => {
    setUploadError(null);
    setSyncError(null);
    try {
      const doc = await livingDocumentRepository.ensureDemoHandbookLinked({
        projectId,
        meetingId: meeting.id,
        actorUserId: reviewerUserId || 'demo-local-reviewer',
        actorRole: reviewerRole,
      });
      await loadDocumentState(doc.id, true);
      onToast(`Linked ${doc.fileName} (v${doc.currentRevision})`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load demo DOCX.';
      setUploadError(msg);
      onToast(msg, 'error');
    }
  };

  const handleImportDocxFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError(null);
    setSyncError(null);
    setSyncConflict(false);

    const quickCheck = validateDocxFileMetadata(file.name, file.size);
    if (quickCheck) {
      setUploadError(quickCheck);
      onToast(quickCheck, 'error');
      return;
    }

    try {
      const { document, warnings } = await livingDocumentRepository.importDocxFile({
        projectId,
        file,
        fileName: file.name,
        linkedMeetingId: meeting.id,
        importedBy: reviewerName || reviewerUserId || 'Workspace Reviewer',
        importedRole: reviewerRole,
        isDemoData: false,
      });

      const freshProposals = extractProposalsFromMeeting(meeting, document, projectId);
      for (const p of freshProposals) {
        await livingDocumentRepository.saveProposal(p);
      }

      await loadDocumentState(document.id, false);
      onToast(
        warnings.length > 0
          ? `Imported ${document.fileName} with warnings (${warnings[0]})`
          : `Imported ${document.fileName} (v1)`,
        warnings.length > 0 ? 'amber' : 'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import DOCX file.';
      setUploadError(msg);
      onToast(msg, 'error');
    }
  };

  const handleSwitchDocument = async (docId: string) => {
    if (!docId || docId === activeDoc?.id) return;
    setUploadError(null);
    setSyncError(null);
    setSyncConflict(false);
    await livingDocumentRepository.linkMeetingToDocument(docId, meeting.id);
    await loadDocumentState(docId, true);
  };

  const handleUpdateProposal = async (
    proposalId: string,
    updates: Partial<DocumentChangeProposal>
  ) => {
    const target = proposals.find((p) => p.id === proposalId);
    if (!target) return;

    const updated: DocumentChangeProposal = { ...target, ...updates };
    const nextList = proposals.map((p) => (p.id === proposalId ? updated : p));
    setProposals(nextList);
    await livingDocumentRepository.saveProposal(updated);

    if (updates.editedText !== undefined && updates.editedText !== target.editedText) {
      await livingDocumentRepository.appendAuditEvent({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId,
        documentId: updated.documentId,
        meetingId: meeting.id,
        proposalId,
        actorUserId: reviewerName || reviewerUserId,
        actorRole: reviewerRole,
        action: 'proposal_edited',
        timestamp: new Date().toISOString(),
        revision: activeDoc?.currentRevision,
        detail: `Edited wording for "${updated.title}".`,
      });
      const events = await livingDocumentRepository.listAuditEvents(updated.documentId);
      setAuditEvents(events);
      onToast('Saved edited Word wording.', 'info');
    }
  };

  const handleApproveProposal = async (proposalId: string) => {
    setUploadError(null);
    const target = proposals.find((p) => p.id === proposalId);
    if (!target) return;
    const gate = canApproveProposal(target);
    if (!gate.allowed) {
      onToast(gate.reason || 'Proposal cannot be approved.', 'amber');
      return;
    }

    const updated: DocumentChangeProposal = {
      ...target,
      status: 'approved',
      selectedForSync: true,
      reviewedBy: reviewerName,
      reviewerRole,
      reviewedAt: new Date().toISOString(),
    };
    setProposals((prev) => prev.map((p) => (p.id === proposalId ? updated : p)));
    await livingDocumentRepository.saveProposal(updated);
    await livingDocumentRepository.appendAuditEvent({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId,
      documentId: updated.documentId,
      meetingId: meeting.id,
      proposalId,
      actorUserId: reviewerName || reviewerUserId,
      actorRole: reviewerRole,
      action: 'proposal_approved',
      timestamp: new Date().toISOString(),
      revision: activeDoc?.currentRevision,
      detail: `Approved "${updated.title}" for DOCX sync.`,
    });
    const events = await livingDocumentRepository.listAuditEvents(updated.documentId);
    setAuditEvents(events);
  };

  const handleRejectProposal = async (proposalId: string) => {
    const target = proposals.find((p) => p.id === proposalId);
    if (!target) return;

    const updated: DocumentChangeProposal = {
      ...target,
      status: 'rejected',
      selectedForSync: false,
      reviewedBy: reviewerName,
      reviewerRole,
      reviewedAt: new Date().toISOString(),
    };
    setProposals((prev) => prev.map((p) => (p.id === proposalId ? updated : p)));
    await livingDocumentRepository.saveProposal(updated);
    await livingDocumentRepository.appendAuditEvent({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId,
      documentId: updated.documentId,
      meetingId: meeting.id,
      proposalId,
      actorUserId: reviewerName || reviewerUserId,
      actorRole: reviewerRole,
      action: 'proposal_rejected',
      timestamp: new Date().toISOString(),
      revision: activeDoc?.currentRevision,
      detail: `Rejected "${updated.title}" — kept in meeting history without writing to DOCX.`,
    });
    const events = await livingDocumentRepository.listAuditEvents(updated.documentId);
    setAuditEvents(events);
    onToast('Rejected proposal (kept in meeting history only).', 'info');
  };

  const handleToggleSelect = async (proposalId: string, selected: boolean) => {
    const target = proposals.find((p) => p.id === proposalId);
    if (!target) return;
    if (selected && !canApproveProposal(target).allowed) return;
    const updated: DocumentChangeProposal = { ...target, selectedForSync: selected };
    setProposals((prev) => prev.map((p) => (p.id === proposalId ? updated : p)));
    await livingDocumentRepository.saveProposal(updated);
  };

  const handleRebaselineProposals = async () => {
    if (!activeDoc) return;
    setSyncError(null);
    setSyncConflict(false);
    const freshDoc = await livingDocumentRepository.getDocument(activeDoc.id);
    if (!freshDoc) return;
    const extracted = extractProposalsFromMeeting(meeting, freshDoc, projectId);
    // Preserve edited text & terminal 'synced' status where applicable, while rebasing unresolved/stale ones
    const byId = new Map(proposals.map((p) => [p.id, p]));
    const rebased: DocumentChangeProposal[] = extracted.map((nextP) => {
      const prev = byId.get(nextP.id);
      if (prev && prev.status === 'synced') {
        return {
          ...prev,
          expectedDocumentRevision: freshDoc.currentRevision,
          expectedDocumentSha256: freshDoc.currentSha256,
        };
      }
      return {
        ...nextP,
        editedText: prev?.editedText,
        selectedForSync: false,
      };
    });
    for (const p of rebased) {
      await livingDocumentRepository.saveProposal(p);
    }
    setActiveDoc(freshDoc);
    setProposals(rebased);
    onToast(`Re-baselined proposals to ${freshDoc.fileName} v${freshDoc.currentRevision}.`, 'info');
  };

  const selectedReadyProposals = useMemo(
    () =>
      proposals.filter(
        (p) =>
          p.selectedForSync === true &&
          p.status !== 'rejected' &&
          p.status !== 'synced' &&
          canApproveProposal(p).allowed
      ),
    [proposals]
  );

  const handleExecuteApprovedSync = async () => {
    if (!activeDoc || selectedReadyProposals.length === 0) return;

    setIsConfirmModalOpen(false);
    setIsSyncing(true);
    setUploadError(null);
    setSyncError(null);
    setSyncConflict(false);

    const now = new Date().toISOString();
    // Mark any selected `needs_review` proposals explicitly confirmed via the modal as `approved`
    const preparedProposals: DocumentChangeProposal[] = proposals.map((p) => {
      if (p.selectedForSync && p.status !== 'rejected' && p.status !== 'synced' && canApproveProposal(p).allowed) {
        return {
          ...p,
          status: 'approved',
          reviewedBy: reviewerName,
          reviewerRole,
          reviewedAt: now,
        };
      }
      return p;
    });

    for (const p of preparedProposals) {
      if (p.selectedForSync) await livingDocumentRepository.saveProposal(p);
    }

    try {
      const result = await documentSyncService.syncApprovedSelectedProposals({
        projectId,
        meetingId: meeting.id,
        meetingCode: meeting.meetingCode,
        meetingTitle: meeting.title,
        meetingDate: meeting.date,
        documentId: activeDoc.id,
        proposals: preparedProposals,
        reviewerUserId,
        reviewerName,
        reviewerRole,
        isProjectMember,
        allowCreateUpdatesSection,
        onStageChange: (stage, detail) => {
          setSyncStage(stage);
          setSyncStatusDetail(detail);
        },
      });

      setProposals(result.updatedProposals);
      setActiveDoc(result.document);

      const [nextRevs, nextEvents, latestBlob] = await Promise.all([
        livingDocumentRepository.listRevisions(result.document.id),
        livingDocumentRepository.listAuditEvents(result.document.id),
        result.updatedBlob
          ? Promise.resolve(result.updatedBlob)
          : livingDocumentRepository.getDocumentBlob(
              result.document.id,
              result.document.currentRevision
            ),
      ]);

      setRevisions(nextRevs);
      setAuditEvents(nextEvents);
      if (latestBlob) {
        setActiveBlob(latestBlob);
        setPreviewRefreshKey((k) => k + 1);
      }

      if (!result.success) {
        setSyncError(result.error || 'DOCX update failed.');
        setSyncConflict(Boolean(result.conflict));
        onToast(result.error || 'DOCX update blocked.', 'error');
      } else {
        onToast(
          result.appliedCount > 0
            ? `Updated ${result.document.fileName} to v${result.document.currentRevision}.`
            : 'Already synced (idempotent check prevented duplicate changes).',
          'success',
          {
            label: `Download v${result.document.currentRevision}`,
            onClick: () => {
              void documentRevisionService.downloadRevision(
                result.document.id,
                result.document.currentRevision
              );
            },
          }
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected sync failure.';
      setSyncStage('failed');
      setSyncError(msg);
      onToast(msg, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRestoreRevision = async (targetRevision: number) => {
    if (!activeDoc) return;
    if (
      !window.confirm(
        `Restore content from v${targetRevision} as immutable revision v${activeDoc.currentRevision + 1}? Existing v${activeDoc.currentRevision} remains saved in history.`
      )
    ) {
      return;
    }

    setIsSyncing(true);
    setSyncError(null);
    setSyncConflict(false);
    try {
      const res = await documentRevisionService.restoreRevisionAsNewVersion({
        documentId: activeDoc.id,
        targetRevision,
        reviewerName,
        reviewerRole,
      });

      const [nextRevs, nextEvents] = await Promise.all([
        livingDocumentRepository.listRevisions(res.document.id),
        livingDocumentRepository.listAuditEvents(res.document.id),
      ]);
      setActiveDoc(res.document);
      setActiveBlob(res.restoredBlob);
      setRevisions(nextRevs);
      setAuditEvents(nextEvents);
      setPreviewRefreshKey((k) => k + 1);
      onToast(
        `Restored v${targetRevision} as current revision v${res.newRevision.revision}.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Restore failed.';
      setSyncError(msg);
      onToast(msg, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const availableHeadings = useMemo(
    () => (activeDoc?.anchors || []).filter((a) => a.kind === 'heading'),
    [activeDoc]
  );

  const hasMissingAnchor = useMemo(
    () =>
      selectedReadyProposals.some(
        (p) =>
          availableHeadings.length > 0 &&
          !availableHeadings.some(
            (h) => h.label.toLowerCase() === p.targetHeading.toLowerCase()
          )
      ),
    [selectedReadyProposals, availableHeadings]
  );

  return (
    <div className="space-y-6">
      {/* Linked Google Docs & Drive DOCX External Synchronization */}
      <GoogleDocsLinkPanel
        meeting={meeting}
        projectId={projectId}
        actorUid={reviewerUserId}
        actorName={reviewerName}
        onJumpToSegment={onJumpToSegment}
        onToast={onToast}
      />

      {/* Top Bar: Document Linking, Import, Reviewer Permission, and Sync Controls */}
      <section
        aria-label="Word Document Control Bar"
        className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              <h2 className="type-section-title text-[#18181b]">
                Living Docs — DOCX Sync &amp; Review
              </h2>
              {isDemoSession && (
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-[#FAF7F2] text-[#3f3f46] border border-[#E4DDD2]">
                  Local browser IndexedDB mode
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#52525b] text-pretty">
              Inspect evidence-backed proposals from{' '}
              <strong className="text-[#18181b]">{meeting.meetingCode}</strong>, edit wording,
              approve only the changes you select, and patch the real `.docx` XML package into a
              new downloadable revision.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx"
              onChange={handleImportDocxFile}
              className="hidden"
              aria-label="Import Word DOCX document"
            />
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary-dark text-xs py-2 px-3 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import .docx</span>
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void handleGenerateMeetingDocx()}
              className="btn-secondary-dark text-xs py-2 px-3 disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
              <span>Generate Meeting .docx</span>
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void handleLoadDemoHandbook()}
              className="btn-secondary-dark text-xs py-2 px-3 disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
              <span>Load Demo Handbook</span>
            </button>
            {activeDoc && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void handleRebaselineProposals()}
                className="btn-secondary-dark text-xs py-2 px-3 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh Proposals</span>
              </button>
            )}
          </div>
        </div>

        {/* Document switcher when project has imported documents */}
        {projectDocs.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3EFE8] text-xs">
            <label htmlFor="living-doc-selector" className="font-semibold text-[#3f3f46]">
              Target Document:
            </label>
            <select
              id="living-doc-selector"
              value={activeDoc?.id || ''}
              onChange={(e) => void handleSwitchDocument(e.target.value)}
              className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            >
              {projectDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fileName} (v{d.currentRevision})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Errors & conflict notices */}
        {liveUpdateNotice && !syncError && !uploadError && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-950"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{liveUpdateNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setLiveUpdateNotice(null)}
              className="text-[11px] font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {(uploadError || loadError || syncError) && (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {syncConflict
                    ? 'Stale Revision Conflict Detected'
                    : uploadError
                    ? 'DOCX Validation Rejected File'
                    : 'DOCX Operation Issue'}
                </p>
                <p className="text-pretty">{uploadError || syncError || loadError}</p>
              </div>
            </div>
            {syncConflict && activeDoc && (
              <button
                type="button"
                onClick={() => void handleRebaselineProposals()}
                className="rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
              >
                Reload Latest &amp; Re-review
              </button>
            )}
          </div>
        )}

        {/* Sync Progress & Action Row */}
        {activeDoc && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] px-4 py-3">
            <div className="space-y-0.5 text-xs">
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 font-semibold text-[#18181b]"
              >
                {isSyncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C2410C]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                )}
                <span>{SYNC_STAGE_LABELS[syncStage]}</span>
              </div>
              <p className="text-[11px] text-[#52525b]">
                {syncStatusDetail ||
                  `${selectedReadyProposals.length} of ${proposals.length} proposal(s) selected for ${activeDoc.fileName} (v${activeDoc.currentRevision}).`}
              </p>
              {!authCheck.authorized && (
                <p className="text-[11px] font-medium text-rose-800">{authCheck.reason}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasMissingAnchor && (
                <label className="flex items-center gap-1.5 text-[11px] text-[#3f3f46] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowCreateUpdatesSection}
                    onChange={(e) => setAllowCreateUpdatesSection(e.target.checked)}
                    className="accent-[#FF6039]"
                  />
                  <span>Create missing “Meeting Updates” heading if needed</span>
                </label>
              )}
              <button
                type="button"
                disabled={
                  isSyncing ||
                  !authCheck.authorized ||
                  selectedReadyProposals.length === 0
                }
                onClick={() => setIsConfirmModalOpen(true)}
                className="btn-primary-orange text-xs py-2 px-4 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Updating DOCX...</span>
                  </>
                ) : (
                  <span>
                    Approve selected &amp; update DOCX ({selectedReadyProposals.length})
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Main Workspace: Review Queue + Live DOCX Preview */}
      <div
        className={`grid grid-cols-1 gap-6 ${
          expandPreview ? 'lg:grid-cols-1' : 'xl:grid-cols-12'
        }`}
      >
        {/* Left: Proposals Review Queue */}
        <div className={expandPreview ? 'space-y-4' : 'xl:col-span-6 space-y-4'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="type-card-title text-[#18181b]">
              Proposed Document Changes ({proposals.length})
            </h3>
            <span className="text-xs text-[#52525b]">
              Human approval required • Unselected by default
            </span>
          </div>

          {proposals.length > 0 ? (
            <div className="space-y-3.5">
              {proposals.map((prop) => (
                <ProposalReviewCard
                  key={prop.id}
                  proposal={prop}
                  availableHeadings={availableHeadings}
                  isBusy={isSyncing}
                  onJumpToSegment={onJumpToSegment}
                  onUpdateProposal={handleUpdateProposal}
                  onApprove={handleApproveProposal}
                  onReject={handleRejectProposal}
                  onToggleSelect={handleToggleSelect}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-[#EBE5DC] bg-white p-6 text-center text-xs text-[#52525b]">
              {activeDoc ? (
                <div className="space-y-2">
                  <p className="font-semibold text-[#18181b]">
                    No eligible documentation proposals generated yet
                  </p>
                  <p className="text-pretty">
                    Confirm decisions or transcript segments in this meeting, then click Refresh
                    Proposals to prepare evidence-backed DOCX changes.
                  </p>
                </div>
              ) : (
                <p>Import a `.docx` document or load the demo handbook to prepare proposals.</p>
              )}
            </div>
          )}

          {/* Unresolved Questions & Separate Action Items (Never silently written as confirmed policy) */}
          <section
            aria-label="Open Questions and Action Items Kept Outside Policy"
            className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-2.5">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#18181b]">
                  Held Outside Approved Policy ({meeting.unresolvedQuestions.length} Open •{' '}
                  {meeting.actionItems.length} Tasks)
                </h3>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                Not auto-written as settled handbook policy
              </span>
            </div>

            {meeting.unresolvedQuestions.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525b]">
                  Unresolved Questions &amp; Release Dependencies
                </div>
                <ul className="space-y-1">
                  {meeting.unresolvedQuestions.map((q, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 rounded-lg bg-[#FAF7F2] px-3 py-2 text-xs text-[#3f3f46]"
                    >
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {meeting.actionItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52525b]">
                  Assigned Follow-Up Action Items (Tracked in Action Items / Tasks)
                </div>
                <ul className="space-y-1">
                  {meeting.actionItems.map((act) => (
                    <li
                      key={act.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-[#FAF7F2] px-3 py-2 text-xs text-[#3f3f46]"
                    >
                      <span>{act.text}</span>
                      <span className="font-semibold text-[#18181b]">
                        {act.owner || 'Unassigned'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Right: Real DOCX Preview */}
        <div className={expandPreview ? 'space-y-3' : 'xl:col-span-6 space-y-3'}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="type-card-title text-[#18181b]">
              Live Word Document Preview (`docx-preview`)
            </h3>
            <button
              type="button"
              onClick={() => setExpandPreview((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4DDD2] bg-white px-2.5 py-1 text-xs font-semibold text-[#3f3f46] hover:border-[#FF6039] cursor-pointer"
              aria-label={expandPreview ? 'Side-by-side layout' : 'Expand preview width'}
            >
              {expandPreview ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Side-by-Side</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Wide Preview</span>
                </>
              )}
            </button>
          </div>

          <DocxPreviewPanel
            document={activeDoc}
            blob={activeBlob}
            refreshKey={previewRefreshKey}
            isLoading={isLoading}
            error={loadError}
            onDownload={async () => {
              if (activeDoc) {
                await documentRevisionService.downloadRevision(
                  activeDoc.id,
                  activeDoc.currentRevision
                );
              }
            }}
            onSaveCopyToDisk={async () => {
              if (activeDoc) {
                await documentRevisionService.saveDownloadedToDiskHandle(
                  activeDoc.id,
                  activeDoc.currentRevision
                );
              }
            }}
            onRefreshPreview={async () => {
              if (!activeDoc) return;
              const freshBlob = await livingDocumentRepository.getDocumentBlob(
                activeDoc.id,
                activeDoc.currentRevision
              );
              setActiveBlob(freshBlob);
              setPreviewRefreshKey((k) => k + 1);
            }}
          />
        </div>
      </div>

      {/* Immutable Revision History & Audit Trail */}
      <DocumentRevisionHistory
        document={activeDoc}
        revisions={revisions}
        auditEvents={auditEvents}
        isBusy={isSyncing}
        onDownloadRevision={async (revNum) => {
          if (activeDoc) {
            await documentRevisionService.downloadRevision(activeDoc.id, revNum);
          }
        }}
        onRestoreRevision={handleRestoreRevision}
      />

      {/* Explicit Confirmation Modal before writing to DOCX */}
      <Modal
        isOpen={isConfirmModalOpen}
        onClose={() => !isSyncing && setIsConfirmModalOpen(false)}
        title="Confirm DOCX Documentation Update"
        subtitle={
          activeDoc
            ? `Target: ${activeDoc.fileName} (v${activeDoc.currentRevision} → v${
                activeDoc.currentRevision + 1
              })`
            : undefined
        }
        maxWidth="2xl"
      >
        <div className="space-y-4 text-xs text-[#3f3f46]">
          <p className="text-pretty">
            Review the exact approved change(s) below. Updating creates a new immutable DOCX binary
            revision in local IndexedDB storage while keeping v{activeDoc?.currentRevision} intact
            for download or restore.
          </p>

          <ul className="space-y-2.5 max-h-[300px] overflow-auto pr-1">
            {selectedReadyProposals.map((p) => (
              <li
                key={p.id}
                className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[#18181b]">{p.title}</strong>
                  <span className="font-mono text-[11px] text-[#C2410C]">
                    Section: {p.targetHeading}
                  </span>
                </div>
                <p className="text-[#3f3f46] text-pretty">
                  {(p.editedText ?? p.proposedText).trim()}
                </p>
              </li>
            ))}
          </ul>

          <div className="pt-3 border-t border-[#EBE5DC] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#52525b]">
              Reviewer: <strong className="text-[#18181b]">{reviewerName}</strong> ({reviewerRole})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="btn-secondary-dark text-xs py-2 px-3"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteApprovedSync()}
                className="btn-primary-orange text-xs py-2 px-4"
              >
                Confirm &amp; Update DOCX Binary
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
