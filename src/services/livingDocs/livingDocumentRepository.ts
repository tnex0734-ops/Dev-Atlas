// Living Document Repository: coordinates IndexedDB document metadata, binary Blobs,
// immutable revision history, linked meetings, proposals, and audit logs.

import { ProjectMeeting } from '../../types';
import {
  DocumentAuditEvent,
  DocumentChangeProposal,
  DocumentRevision,
  LivingDocument,
} from '../../types/livingDocs';
import {
  DEMO_HANDBOOK_DOC_ID,
  DEMO_HANDBOOK_FILENAME,
  DEMO_HANDBOOK_PUBLIC_PATH,
  DEMO_LIVING_DOCS_MEETING_ID,
} from '../../data/livingDocsDemoData';
import { DOCX_MIME, sanitizeDocxFileName } from './docxBinaryUtils';
import { inspectDocxPackage } from './docxInspectionService';
import {
  computeMeetingDocumentFingerprint,
  generateMeetingDocxPackage,
} from './docxGeneratorService';
import { getLivingDocsStorage } from './adapters/IndexedDbDocumentStorage';

export function getAutoMeetingDocId(meetingId: string): string {
  return `DOC-MTG-${meetingId}`;
}

export const livingDocumentRepository = {
  async listDocumentsForProject(projectId: string): Promise<LivingDocument[]> {
    return getLivingDocsStorage().listDocumentsByProject(projectId);
  },

  async getDocument(documentId: string): Promise<LivingDocument | null> {
    return getLivingDocsStorage().getDocument(documentId);
  },

  async getDocumentBlob(documentId: string, revision?: number): Promise<Blob | null> {
    const doc = await this.getDocument(documentId);
    const targetRev = revision ?? doc?.currentRevision;
    if (!targetRev) return null;
    return getLivingDocsStorage().getBlob(documentId, targetRev);
  },

  async listRevisions(documentId: string): Promise<DocumentRevision[]> {
    return getLivingDocsStorage().listRevisions(documentId);
  },

  async listAuditEvents(documentId: string): Promise<DocumentAuditEvent[]> {
    return getLivingDocsStorage().listAuditEvents(documentId);
  },

  async saveProposal(proposal: DocumentChangeProposal): Promise<void> {
    await getLivingDocsStorage().saveProposal(proposal);
  },

  async listProposalsForMeeting(meetingId: string): Promise<DocumentChangeProposal[]> {
    return getLivingDocsStorage().listProposalsForMeeting(meetingId);
  },

  async appendAuditEvent(event: DocumentAuditEvent): Promise<void> {
    await getLivingDocsStorage().appendAuditEvent(event);
  },

  async importDocxFile(options: {
    projectId: string;
    file: File | Blob;
    fileName: string;
    documentId?: string;
    linkedMeetingId?: string;
    importedBy: string;
    importedRole: string;
    isDemoData?: boolean;
  }): Promise<{ document: LivingDocument; warnings: string[] }> {
    const safeName = sanitizeDocxFileName(options.fileName);
    const inspection = await inspectDocxPackage(options.file, safeName);
    if (!inspection.valid) {
      throw new Error(inspection.error || 'Selected DOCX file failed validation.');
    }

    const storage = getLivingDocsStorage();
    const documentId =
      options.documentId ||
      `DOC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const now = new Date().toISOString();
    const linkedMeetingIds = options.linkedMeetingId ? [options.linkedMeetingId] : [];

    // Save v1 Blob first before publishing document metadata
    const blobKey = await storage.saveBlob(documentId, 1, options.file, inspection.sha256);

    const rev1: DocumentRevision = {
      id: `${documentId}:rev:1`,
      documentId,
      revision: 1,
      sha256: inspection.sha256,
      byteSize: inspection.byteSize,
      blobKey,
      sourceMeetingId: options.linkedMeetingId,
      proposalIds: [],
      approvedBy: options.importedBy,
      reviewerRole: options.importedRole,
      approvedAt: now,
      storageMode: 'indexeddb-local-demo',
      status: 'current',
      summaryNote: options.isDemoData ? 'Baseline demo handbook imported (v1)' : 'Initial DOCX imported (v1)',
    };
    await storage.saveRevision(rev1);

    const docRecord: LivingDocument = {
      id: documentId,
      projectId: options.projectId,
      fileName: safeName,
      mimeType: DOCX_MIME,
      storageMode: 'indexeddb-local-demo',
      currentRevision: 1,
      currentSha256: inspection.sha256,
      byteSize: inspection.byteSize,
      createdAt: now,
      updatedAt: now,
      linkedMeetingIds,
      anchors: inspection.anchors,
      documentKind: 'existing-handbook',
      isDemoData: options.isDemoData,
    };
    await storage.saveDocument(docRecord);

    await storage.appendAuditEvent({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: options.projectId,
      documentId,
      meetingId: options.linkedMeetingId || '',
      proposalId: '',
      actorUserId: options.importedBy,
      actorRole: options.importedRole,
      action: 'document_linked',
      timestamp: now,
      afterSha256: inspection.sha256,
      revision: 1,
      detail: `Linked ${safeName} (v1, ${inspection.byteSize} bytes) to local IndexedDB store.`,
    });

    return { document: docRecord, warnings: inspection.warnings };
  },

  async ensureDemoHandbookLinked(options: {
    projectId: string;
    meetingId: string;
    actorUserId: string;
    actorRole: string;
    seedBlob?: Blob;
  }): Promise<LivingDocument> {
    const storage = getLivingDocsStorage();
    const existing = await storage.getDocument(DEMO_HANDBOOK_DOC_ID);
    if (existing) {
      if (!existing.linkedMeetingIds.includes(options.meetingId)) {
        const updated: LivingDocument = {
          ...existing,
          linkedMeetingIds: [...existing.linkedMeetingIds, options.meetingId],
        };
        await storage.saveDocument(updated);
        return updated;
      }
      return existing;
    }

    let blob = options.seedBlob;
    if (!blob) {
      if (typeof fetch === 'undefined') {
        throw new Error('Cannot fetch demo handbook without fetch or an explicit seed Blob.');
      }
      const resp = await fetch(DEMO_HANDBOOK_PUBLIC_PATH);
      if (!resp.ok) {
        throw new Error(
          `Failed to load demo handbook from ${DEMO_HANDBOOK_PUBLIC_PATH} (HTTP ${resp.status}).`
        );
      }
      const ab = await resp.arrayBuffer();
      blob = new Blob([ab], { type: DOCX_MIME });
    }

    const { document } = await this.importDocxFile({
      projectId: options.projectId,
      file: blob,
      fileName: DEMO_HANDBOOK_FILENAME,
      documentId: DEMO_HANDBOOK_DOC_ID,
      linkedMeetingId: options.meetingId || DEMO_LIVING_DOCS_MEETING_ID,
      importedBy: options.actorUserId,
      importedRole: options.actorRole,
      isDemoData: true,
    });

    return document;
  },

  async linkMeetingToDocument(documentId: string, meetingId: string): Promise<LivingDocument | null> {
    const doc = await this.getDocument(documentId);
    if (!doc) return null;
    if (doc.linkedMeetingIds.includes(meetingId)) return doc;
    const updated: LivingDocument = {
      ...doc,
      linkedMeetingIds: [...doc.linkedMeetingIds, meetingId],
      updatedAt: new Date().toISOString(),
    };
    await getLivingDocsStorage().saveDocument(updated);
    return updated;
  },

  async ensureMeetingReportDocumentSynced(options: {
    projectId: string;
    meeting: ProjectMeeting;
    actorUserId: string;
    actorRole: string;
  }): Promise<{
    document: LivingDocument;
    blob: Blob;
    updated: boolean;
    revisionCreated?: number;
  }> {
    const storage = getLivingDocsStorage();
    const docId = getAutoMeetingDocId(options.meeting.id);
    const fingerprint = computeMeetingDocumentFingerprint(options.meeting);
    const existing = await storage.getDocument(docId);

    if (existing && existing.sourceFingerprint === fingerprint) {
      const existingBlob = await storage.getBlob(docId, existing.currentRevision);
      if (existingBlob) {
        return { document: existing, blob: existingBlob, updated: false };
      }
    }

    const pkg = await generateMeetingDocxPackage(options.meeting);
    const inspection = await inspectDocxPackage(pkg.bytes, pkg.fileName);
    if (!inspection.valid) {
      throw new Error(inspection.error || 'Generated meeting DOCX failed validation.');
    }

    const now = new Date().toISOString();
    const nextRevNum = existing ? existing.currentRevision + 1 : 1;
    const blobKey = await storage.saveBlob(docId, nextRevNum, pkg.blob, pkg.sha256);

    if (existing) {
      const prevRevs = await storage.listRevisions(docId);
      for (const r of prevRevs) {
        if (r.status === 'current') {
          await storage.saveRevision({ ...r, status: 'superseded' });
        }
      }
    }

    const newRev: DocumentRevision = {
      id: `${docId}:rev:${nextRevNum}`,
      documentId: docId,
      revision: nextRevNum,
      sha256: pkg.sha256,
      byteSize: pkg.byteSize,
      blobKey,
      sourceMeetingId: options.meeting.id,
      sourceMeetingCode: options.meeting.meetingCode,
      proposalIds: [],
      approvedBy: options.actorUserId || 'Meeting Intelligence',
      reviewerRole: options.actorRole,
      approvedAt: now,
      storageMode: 'indexeddb-local-demo',
      status: 'current',
      summaryNote:
        nextRevNum === 1
          ? `Generated formatted Meeting Intelligence DOCX (v1)`
          : `Live-updated from latest edits in ${options.meeting.meetingCode} (v${nextRevNum})`,
    };
    await storage.saveRevision(newRev);

    const updatedDoc: LivingDocument = {
      id: docId,
      projectId: existing?.projectId || options.projectId,
      fileName: pkg.fileName,
      mimeType: DOCX_MIME,
      storageMode: 'indexeddb-local-demo',
      currentRevision: nextRevNum,
      currentSha256: pkg.sha256,
      byteSize: pkg.byteSize,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      linkedMeetingIds: existing?.linkedMeetingIds.includes(options.meeting.id)
        ? existing.linkedMeetingIds
        : [...(existing?.linkedMeetingIds || []), options.meeting.id],
      anchors: inspection.anchors,
      documentKind: 'meeting-report',
      sourceFingerprint: fingerprint,
      isDemoData: Boolean(options.meeting.isDemoData),
    };
    await storage.saveDocument(updatedDoc);

    await storage.appendAuditEvent({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: updatedDoc.projectId,
      documentId: docId,
      meetingId: options.meeting.id,
      proposalId: '',
      actorUserId: options.actorUserId || 'Meeting Intelligence',
      actorRole: options.actorRole,
      action: existing ? 'document_synced' : 'document_linked',
      timestamp: now,
      beforeSha256: existing?.currentSha256,
      afterSha256: pkg.sha256,
      revision: nextRevNum,
      detail: existing
        ? `Live-updated ${pkg.fileName} to v${nextRevNum} after meeting changes.`
        : `Created documented Word report ${pkg.fileName} (v1) from ${options.meeting.meetingCode}.`,
    });

    return {
      document: updatedDoc,
      blob: pkg.blob,
      updated: true,
      revisionCreated: nextRevNum,
    };
  },

  async syncAutoMeetingDocxIfExists(options: {
    projectId: string;
    meeting: ProjectMeeting;
    actorUserId: string;
    actorRole: string;
  }): Promise<boolean> {
    const existing = await getLivingDocsStorage().getDocument(
      getAutoMeetingDocId(options.meeting.id)
    );
    if (!existing) return false;
    const res = await this.ensureMeetingReportDocumentSynced(options);
    return res.updated;
  },
};
