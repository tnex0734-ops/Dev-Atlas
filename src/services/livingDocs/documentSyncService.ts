// Orchestrates human-approved meeting outcomes -> real, validated, versioned DOCX update.
// Enforces the exact 13-step safety pipeline from MASTER_PROMPT_ANTIGRAVITY.md Section 4.

import { RoleType } from '../../types';
import {
  DocumentAuditEvent,
  DocumentChangeProposal,
  DocumentRevision,
  LivingDocument,
  SyncStage,
} from '../../types/livingDocs';
import { getLivingDocsStorage } from './adapters/IndexedDbDocumentStorage';
import { inspectDocxPackage } from './docxInspectionService';
import { patchDocxPackage } from './docxPatchService';
import { verifyDocxBlobRenderable } from './docxPreviewService';
import { canApproveProposal } from './meetingOutcomeProposalService';

export interface SyncApprovedProposalsRequest {
  projectId: string;
  meetingId: string;
  meetingCode: string;
  meetingTitle?: string;
  meetingDate?: string;
  documentId: string;
  proposals: DocumentChangeProposal[];
  reviewerUserId: string;
  reviewerName: string;
  reviewerRole: RoleType;
  isProjectMember: boolean;
  onStageChange?: (stage: SyncStage, message: string) => void;
  allowCreateUpdatesSection?: boolean;
}

export interface SyncApprovedProposalsResult {
  success: boolean;
  conflict?: boolean;
  document: LivingDocument;
  newRevision?: DocumentRevision;
  updatedBlob?: Blob;
  updatedProposals: DocumentChangeProposal[];
  appliedCount: number;
  skippedIdempotentCount: number;
  error?: string;
}

const PERMITTED_APPROVAL_ROLES: RoleType[] = ['all', 'pm', 'dev', 'designer', 'qa', 'ops', 'memory'];

export function authorizeDocumentationReviewer(options: {
  reviewerUserId?: string | null;
  reviewerRole: RoleType;
  isProjectMember: boolean;
}): { authorized: boolean; reason?: string } {
  if (!options.reviewerUserId) {
    return { authorized: false, reason: 'Sign in with an authenticated workspace profile to approve DOCX changes.' };
  }
  if (!options.isProjectMember) {
    return { authorized: false, reason: 'You do not have project membership permission to modify this document.' };
  }
  if (!PERMITTED_APPROVAL_ROLES.includes(options.reviewerRole)) {
    return { authorized: false, reason: 'Your current project role cannot approve official documentation updates.' };
  }
  return { authorized: true };
}

export const documentSyncService = {
  async syncApprovedSelectedProposals(
    request: SyncApprovedProposalsRequest
  ): Promise<SyncApprovedProposalsResult> {
    const storage = getLivingDocsStorage();
    const reportStage = (stage: SyncStage, detail: string) => {
      request.onStageChange?.(stage, detail);
    };

    // 1. Confirm reviewer is authenticated and authorized for this project & document
    reportStage('validating-source', 'Verifying reviewer authorization and source DOCX checksum...');
    const authCheck = authorizeDocumentationReviewer({
      reviewerUserId: request.reviewerUserId,
      reviewerRole: request.reviewerRole,
      isProjectMember: request.isProjectMember,
    });
    if (!authCheck.authorized) {
      reportStage('failed', authCheck.reason || 'Unauthorized');
      const existingDoc = await storage.getDocument(request.documentId);
      if (!existingDoc) throw new Error(authCheck.reason || 'Unauthorized');
      return {
        success: false,
        document: existingDoc,
        updatedProposals: request.proposals,
        appliedCount: 0,
        skippedIdempotentCount: 0,
        error: authCheck.reason,
      };
    }

    // 2. Load current document revision & Blob
    const currentDoc = await storage.getDocument(request.documentId);
    if (!currentDoc || currentDoc.projectId !== request.projectId) {
      const msg = 'Linked DOCX document could not be found in this project scope.';
      reportStage('failed', msg);
      throw new Error(msg);
    }

    const sourceBlob = await storage.getBlob(currentDoc.id, currentDoc.currentRevision);
    if (!sourceBlob) {
      const msg = `Binary Blob for revision v${currentDoc.currentRevision} could not be loaded from storage.`;
      reportStage('failed', msg);
      return {
        success: false,
        document: currentDoc,
        updatedProposals: request.proposals,
        appliedCount: 0,
        skippedIdempotentCount: 0,
        error: msg,
      };
    }

    // Filter strictly to proposals BOTH approved AND explicitly selected
    const toApply = request.proposals.filter(
      (p) => p.documentId === currentDoc.id && p.status === 'approved' && p.selectedForSync === true
    );
    if (toApply.length === 0) {
      const msg = 'Select at least one approved proposal before updating the DOCX.';
      reportStage('failed', msg);
      return {
        success: false,
        document: currentDoc,
        updatedProposals: request.proposals,
        appliedCount: 0,
        skippedIdempotentCount: 0,
        error: msg,
      };
    }

    // 3 & 4. Compare current revision and SHA-256 with proposal baselines (block stale writes)
    const staleProposals = toApply.filter(
      (p) =>
        p.expectedDocumentRevision !== currentDoc.currentRevision ||
        p.expectedDocumentSha256 !== currentDoc.currentSha256
    );
    if (staleProposals.length > 0) {
      const now = new Date().toISOString();
      const staleIds = new Set(staleProposals.map((s) => s.id));
      const updatedProposals = request.proposals.map((p) =>
        staleIds.has(p.id) ? { ...p, status: 'stale' as const, selectedForSync: false } : p
      );
      for (const up of updatedProposals) {
        if (staleIds.has(up.id)) await storage.saveProposal(up);
      }

      await storage.appendAuditEvent({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: request.projectId,
        documentId: currentDoc.id,
        meetingId: request.meetingId,
        proposalId: staleProposals[0].id,
        actorUserId: request.reviewerUserId,
        actorRole: request.reviewerRole,
        action: 'sync_conflict',
        timestamp: now,
        beforeSha256: currentDoc.currentSha256,
        revision: currentDoc.currentRevision,
        detail: `Sync blocked: document moved to v${currentDoc.currentRevision} (${currentDoc.currentSha256.slice(0, 10)}...) since proposal baseline.`,
      });

      const msg = `Stale revision detected: ${currentDoc.fileName} is now at revision v${currentDoc.currentRevision}. Refresh proposals and re-review before syncing.`;
      reportStage('conflict', msg);
      return {
        success: false,
        conflict: true,
        document: currentDoc,
        updatedProposals,
        appliedCount: 0,
        skippedIdempotentCount: 0,
        error: msg,
      };
    }

    // 5. Confirm all selected proposals are evidence-supported
    for (const prop of toApply) {
      const gate = canApproveProposal(prop);
      if (!gate.allowed) {
        const msg = gate.reason || `Proposal "${prop.title}" lacks grounded transcript evidence.`;
        reportStage('failed', msg);
        return {
          success: false,
          document: currentDoc,
          updatedProposals: request.proposals,
          appliedCount: 0,
          skippedIdempotentCount: 0,
          error: msg,
        };
      }
    }

    try {
      // 6 & 7. Apply approved changes onto working DOCX Blob & validate ZIP/XML
      reportStage('applying-changes', `Applying ${toApply.length} approved change(s) to working DOCX package...`);
      const patchResult = await patchDocxPackage(
        sourceBlob,
        currentDoc.currentRevision,
        toApply.map((p) => ({
          proposalId: p.id,
          meetingCode: request.meetingCode,
          meetingTitle: request.meetingTitle,
          meetingDate: request.meetingDate,
          reviewerName: request.reviewerName,
          reviewerRole: request.reviewerRole,
          targetHeading: p.targetHeading,
          targetAnchorId: p.targetAnchorId,
          operation: p.operation,
          expectedCurrentText: p.expectedCurrentText,
          expectedParagraphHash: p.expectedParagraphHash,
          finalText: (p.editedText ?? p.proposedText).trim(),
          syncId: p.syncId,
          allowCreateUpdatesSection: request.allowCreateUpdatesSection,
        }))
      );

      // Idempotent short-circuit if every proposal was already synced previously with same syncId
      if (patchResult.appliedProposalIds.length === 0 && patchResult.skippedSyncIds.length > 0) {
        const syncedIds = new Set(toApply.map((p) => p.id));
        const updatedProposals = request.proposals.map((p) =>
          syncedIds.has(p.id) ? { ...p, status: 'synced' as const, selectedForSync: false } : p
        );
        for (const up of updatedProposals) {
          if (syncedIds.has(up.id)) await storage.saveProposal(up);
        }
        reportStage('completed', 'Already synced (idempotent check prevented duplicate entries).');
        return {
          success: true,
          document: currentDoc,
          updatedBlob: sourceBlob,
          updatedProposals,
          appliedCount: 0,
          skippedIdempotentCount: patchResult.skippedSyncIds.length,
        };
      }

      // 8. Validate renderability via docx-preview + inspect new anchors
      reportStage('verifying-package', 'Validating updated ZIP/OOXML structure and preview rendering...');
      await verifyDocxBlobRenderable(patchResult.blob);
      const nextInspection = await inspectDocxPackage(patchResult.blob, currentDoc.fileName);
      if (!nextInspection.valid) {
        throw new Error(nextInspection.error || 'Post-patch DOCX package verification failed.');
      }

      // 9 & 10. Persist immutable new Blob and Revision metadata BEFORE moving currentRevision pointer
      reportStage('saving-revision', 'Saving immutable new DOCX revision to browser IndexedDB...');
      const nextRevisionNumber = currentDoc.currentRevision + 1;
      const now = new Date().toISOString();
      const blobKey = await storage.saveBlob(
        currentDoc.id,
        nextRevisionNumber,
        patchResult.blob,
        patchResult.sha256
      );

      const priorRevisions = await storage.listRevisions(currentDoc.id);
      for (const prev of priorRevisions) {
        if (prev.status === 'current') {
          await storage.saveRevision({ ...prev, status: 'superseded' });
        }
      }

      const newRevision: DocumentRevision = {
        id: `${currentDoc.id}:rev:${nextRevisionNumber}`,
        documentId: currentDoc.id,
        revision: nextRevisionNumber,
        sha256: patchResult.sha256,
        byteSize: patchResult.byteSize,
        blobKey,
        sourceMeetingId: request.meetingId,
        sourceMeetingCode: request.meetingCode,
        proposalIds: patchResult.appliedProposalIds,
        approvedBy: request.reviewerName,
        reviewerRole: request.reviewerRole,
        approvedAt: now,
        storageMode: currentDoc.storageMode,
        status: 'current',
        summaryNote: `${request.meetingCode}: applied ${patchResult.appliedProposalIds.length} approved change(s)`,
      };
      await storage.saveRevision(newRevision);

      // 11. Move current-revision pointer ONLY after immutable Blob & Revision are saved
      reportStage('refreshing-preview', 'Updating current pointer and refreshing live preview from new Blob...');
      const updatedDoc: LivingDocument = {
        ...currentDoc,
        currentRevision: nextRevisionNumber,
        currentSha256: patchResult.sha256,
        byteSize: patchResult.byteSize,
        updatedAt: now,
        anchors: nextInspection.anchors,
        linkedMeetingIds: currentDoc.linkedMeetingIds.includes(request.meetingId)
          ? currentDoc.linkedMeetingIds
          : [...currentDoc.linkedMeetingIds, request.meetingId],
      };
      await storage.saveDocument(updatedDoc);

      const appliedSet = new Set(patchResult.appliedProposalIds);
      const updatedProposals = request.proposals.map((p) => {
        if (appliedSet.has(p.id)) {
          return {
            ...p,
            status: 'synced' as const,
            selectedForSync: false,
            expectedDocumentRevision: nextRevisionNumber,
            expectedDocumentSha256: patchResult.sha256,
          };
        }
        // Keep unapplied proposals cleanly rebased or flagged for user awareness
        return {
          ...p,
          expectedDocumentRevision: nextRevisionNumber,
          expectedDocumentSha256: patchResult.sha256,
        };
      });

      for (const up of updatedProposals) {
        await storage.saveProposal(up);
      }

      const auditEvent: DocumentAuditEvent = {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: request.projectId,
        documentId: currentDoc.id,
        meetingId: request.meetingId,
        proposalId: patchResult.appliedProposalIds.join(','),
        actorUserId: request.reviewerUserId,
        actorRole: request.reviewerRole,
        action: 'document_synced',
        timestamp: now,
        beforeSha256: currentDoc.currentSha256,
        afterSha256: patchResult.sha256,
        revision: nextRevisionNumber,
        detail: `Updated ${currentDoc.fileName} to v${nextRevisionNumber} with ${patchResult.appliedProposalIds.length} approved change(s) from ${request.meetingCode}.`,
      };
      await storage.appendAuditEvent(auditEvent);

      reportStage('completed', `Document updated — Revision v${nextRevisionNumber}`);

      return {
        success: true,
        document: updatedDoc,
        newRevision,
        updatedBlob: patchResult.blob,
        updatedProposals,
        appliedCount: patchResult.appliedProposalIds.length,
        skippedIdempotentCount: patchResult.skippedSyncIds.length,
      };
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : 'DOCX update failed. Previous revision remains intact.';
      const now = new Date().toISOString();

      await storage.appendAuditEvent({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: request.projectId,
        documentId: currentDoc.id,
        meetingId: request.meetingId,
        proposalId: toApply.map((p) => p.id).join(','),
        actorUserId: request.reviewerUserId,
        actorRole: request.reviewerRole,
        action: 'sync_failed',
        timestamp: now,
        beforeSha256: currentDoc.currentSha256,
        revision: currentDoc.currentRevision,
        detail: errorMsg,
      });

      reportStage('failed', errorMsg);

      // Preserve approved proposals ready for retry; DO NOT move currentRevision pointer!
      return {
        success: false,
        document: currentDoc,
        updatedProposals: request.proposals,
        appliedCount: 0,
        skippedIdempotentCount: 0,
        error: errorMsg,
      };
    }
  },
};
