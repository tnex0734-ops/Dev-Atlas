// End-to-end orchestration for Linking Google Docs / Drive DOCX to meetings,
// preparing grounded proposals, enforcing human approval, idempotency, conflict checks,
// and recording immutable DocumentSyncEvents.

import { ProjectMeeting } from '../../../types';
import {
  DocumentSyncEvent,
  DocumentUpdateMode,
  DocumentUpdateProposal,
  LinkedDocument,
  SectionMappingEntry,
} from '../../../types/googleLivingDocs';
import {
  buildDocumentIdempotencyKey,
  detectProviderFromMimeType,
  parseGoogleDocumentUrl,
} from './googleUrlService';
import {
  buildProposalsFromOutcomes,
  DEFAULT_SECTION_MAPPING,
  extractStructuredOutcomes,
  formatStructuredMeetingUpdate,
} from './documentSectionMapper';
import { createDocumentProvider } from './documentProviders';
import { documentSyncRepository } from './documentSyncRepository';

export const googleDocumentSyncService = {
  async connectGoogleDocument(options: {
    projectId: string;
    meeting: ProjectMeeting;
    url: string;
    actorUid: string;
    actorName: string;
    connectedAccountHint?: string;
    updateMode?: DocumentUpdateMode;
    sectionMapping?: SectionMappingEntry[];
    useLocalDemo?: boolean;
  }): Promise<{
    linkedDocument: LinkedDocument;
    proposals: DocumentUpdateProposal[];
  }> {
    const updateMode = options.updateMode || 'append-meeting-update';
    const sectionMapping = options.sectionMapping || DEFAULT_SECTION_MAPPING;

    if (options.useLocalDemo) {
      const provider = createDocumentProvider('local-demo');
      const meta = await provider.getMetadata('DEMO-SIGNALS-HANDBOOK', options.url || '#local-demo');
      const readRes = await provider.readDocument(meta.fileId);
      const now = new Date().toISOString();

      const linkedDocument: LinkedDocument = {
        id: `ldoc-demo-${options.meeting.id}`,
        projectId: options.projectId,
        meetingId: options.meeting.id,
        provider: 'local-demo',
        externalFileId: meta.fileId,
        name: meta.name,
        mimeType: meta.mimeType,
        documentUrl: meta.webViewLink,
        ownerName: meta.ownerName,
        connectedAccountHint: 'Local Demo Mode (no Google OAuth required)',
        permissionStatus: 'local-demo',
        sectionMapping,
        updateMode,
        lastKnownRevision: readRes.revisionId,
        lastModifiedTime: meta.modifiedTime,
        syncStatus: 'awaiting-approval',
        sections: readRes.sections,
        liveTextContent: readRes.textContent,
        createdBy: options.actorName,
        createdAt: now,
        updatedAt: now,
      };
      documentSyncRepository.saveLinkedDocument(linkedDocument);

      const outcomes = extractStructuredOutcomes(options.meeting);
      const proposals = buildProposalsFromOutcomes({
        linkedDocumentId: linkedDocument.id,
        meeting: options.meeting,
        outcomes,
        sectionMapping,
        existingSections: readRes.sections,
        baseRevision: readRes.revisionId,
        approvalRevision: 1,
      });

      return { linkedDocument, proposals };
    }

    // Real Google Docs / Drive DOCX connection path
    const parsed = parseGoogleDocumentUrl(options.url);
    if (!parsed.valid || !parsed.canonicalUrl) {
      throw new Error(parsed.error || 'Invalid Google Docs or Google Drive URL.');
    }

    const hintProvider = createDocumentProvider(
      parsed.hintKind === 'google-drive' ? 'google-drive-docx' : 'google-docs'
    );
    const meta = await hintProvider.getMetadata(parsed.fileId, parsed.canonicalUrl);
    const detected = detectProviderFromMimeType(meta.mimeType);
    if (detected.provider === 'unsupported') {
      throw new Error(
        `Unsupported Drive file type: ${meta.mimeType}. Only native Google Docs and Word .docx files are supported.`
      );
    }

    const realProvider = createDocumentProvider(detected.provider);
    const readRes = await realProvider.readDocument(parsed.fileId);
    const now = new Date().toISOString();

    const linkedDocument: LinkedDocument = {
      id: `ldoc-${detected.provider}-${parsed.fileId}`,
      projectId: options.projectId,
      meetingId: options.meeting.id,
      provider: detected.provider,
      externalFileId: parsed.fileId,
      name: meta.name,
      mimeType: meta.mimeType,
      documentUrl: meta.webViewLink || parsed.canonicalUrl,
      ownerName: meta.ownerName,
      ownerEmail: meta.ownerEmail,
      connectedAccountHint: options.connectedAccountHint,
      permissionStatus: meta.permissionStatus,
      sectionMapping,
      updateMode,
      lastKnownRevision: readRes.revisionId,
      lastModifiedTime: meta.modifiedTime,
      eTag: readRes.eTag || meta.eTag,
      syncStatus: meta.canEdit ? 'awaiting-approval' : 'prepared',
      sections: readRes.sections,
      liveTextContent: readRes.textContent,
      createdBy: options.actorName,
      createdAt: now,
      updatedAt: now,
    };
    documentSyncRepository.saveLinkedDocument(linkedDocument);

    const outcomes = extractStructuredOutcomes(options.meeting);
    const proposals = buildProposalsFromOutcomes({
      linkedDocumentId: linkedDocument.id,
      meeting: options.meeting,
      outcomes,
      sectionMapping,
      existingSections: readRes.sections,
      baseRevision: readRes.revisionId,
      approvalRevision: 1,
    });

    return { linkedDocument, proposals };
  },

  async applyApprovedChanges(options: {
    linkedDocument: LinkedDocument;
    meeting: ProjectMeeting;
    proposals: DocumentUpdateProposal[];
    approverUid: string;
    approverName: string;
    humanConfirmed: boolean;
  }): Promise<{
    success: boolean;
    conflict?: boolean;
    duplicateSkipped?: boolean;
    updatedDocument: LinkedDocument;
    syncEvent: DocumentSyncEvent;
    updatedProposals: DocumentUpdateProposal[];
    error?: string;
  }> {
    const approvedSelected = options.proposals.filter(
      (p) => p.status === 'approved' && p.selected
    );
    if (approvedSelected.length === 0) {
      throw new Error('Approve and select at least one change before updating the document.');
    }

    const approvalRevision = Math.max(...approvedSelected.map((p) => p.approvalRevision || 1));
    const idempotencyKey = buildDocumentIdempotencyKey(
      options.linkedDocument.projectId,
      options.meeting.id,
      options.linkedDocument.id,
      approvalRevision
    );

    // Idempotency guard: block duplicate updates on retry
    if (documentSyncRepository.hasAppliedIdempotencyKey(idempotencyKey)) {
      const skipEvent: DocumentSyncEvent = {
        id: `dsync-${Date.now()}`,
        projectId: options.linkedDocument.projectId,
        meetingId: options.meeting.id,
        linkedDocumentId: options.linkedDocument.id,
        proposalId: approvedSelected.map((p) => p.id).join(','),
        idempotencyKey,
        actorUid: options.approverUid,
        actorName: options.approverName,
        provider: options.linkedDocument.provider,
        externalRevisionBefore: options.linkedDocument.lastKnownRevision,
        externalRevisionAfter: options.linkedDocument.lastKnownRevision,
        verificationStatus: 'verified',
        providerResponseSummary: 'Duplicate sync prevented by idempotency key.',
        status: 'published',
        createdAt: new Date().toISOString(),
      };
      documentSyncRepository.appendSyncEvent(skipEvent);
      return {
        success: true,
        duplicateSkipped: true,
        updatedDocument: options.linkedDocument,
        syncEvent: skipEvent,
        updatedProposals: options.proposals,
      };
    }

    const formattedUpdateText = formatStructuredMeetingUpdate({
      meetingCode: options.meeting.meetingCode,
      meetingTitle: options.meeting.title,
      meetingDate: options.meeting.date,
      approverName: options.approverName,
      approvedProposals: approvedSelected,
      idempotencyKey,
    });

    const provider = createDocumentProvider(options.linkedDocument.provider);
    const writeRes = await provider.applyApprovedUpdates({
      linkedDocument: options.linkedDocument,
      proposals: approvedSelected,
      meetingTitle: options.meeting.title,
      meetingCode: options.meeting.meetingCode,
      meetingDate: options.meeting.date,
      approverName: options.approverName,
      approverUid: options.approverUid,
      idempotencyKey,
      expectedRevision: options.linkedDocument.lastKnownRevision,
      formattedUpdateText,
      humanConfirmed: options.humanConfirmed,
    });

    const now = new Date().toISOString();
    const nextStatus = writeRes.conflict
      ? 'conflict'
      : writeRes.success
      ? 'published'
      : 'failed';

    const syncEvent: DocumentSyncEvent = {
      id: `dsync-${Date.now()}`,
      projectId: options.linkedDocument.projectId,
      meetingId: options.meeting.id,
      linkedDocumentId: options.linkedDocument.id,
      proposalId: approvedSelected.map((p) => p.id).join(','),
      idempotencyKey,
      actorUid: options.approverUid,
      actorName: options.approverName,
      provider: options.linkedDocument.provider,
      externalRevisionBefore: options.linkedDocument.lastKnownRevision,
      externalRevisionAfter: writeRes.newRevisionId,
      providerResponseSummary: writeRes.verificationSummary,
      verificationStatus:
        options.linkedDocument.provider === 'local-demo'
          ? 'not-applicable-demo'
          : writeRes.verified
          ? 'verified'
          : writeRes.success
          ? 'unverified'
          : 'failed',
      status: nextStatus,
      error: writeRes.error,
      createdAt: now,
    };
    documentSyncRepository.appendSyncEvent(syncEvent);

    const updatedDocument: LinkedDocument = {
      ...options.linkedDocument,
      lastKnownRevision: writeRes.newRevisionId || options.linkedDocument.lastKnownRevision,
      syncStatus: nextStatus,
      sections: writeRes.updatedSections || options.linkedDocument.sections,
      liveTextContent: writeRes.updatedTextContent || options.linkedDocument.liveTextContent,
      updatedAt: now,
    };
    documentSyncRepository.saveLinkedDocument(updatedDocument);

    const appliedIds = new Set(approvedSelected.map((p) => p.id));
    const updatedProposals = options.proposals.map((p) =>
      appliedIds.has(p.id)
        ? {
            ...p,
            status: writeRes.conflict
              ? ('conflict' as const)
              : writeRes.success
              ? ('published' as const)
              : ('failed' as const),
            selected: writeRes.success ? false : p.selected,
            baseRevision: writeRes.newRevisionId || p.baseRevision,
            approvedBy: options.approverName,
            approvedAt: now,
          }
        : p
    );

    return {
      success: writeRes.success,
      conflict: writeRes.conflict,
      updatedDocument,
      syncEvent,
      updatedProposals,
      error: writeRes.error,
    };
  },
};
