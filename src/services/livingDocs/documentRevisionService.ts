// Manages immutable DOCX revisions, rollback-by-new-revision restore, and browser file downloads.

import {
  DocumentAuditEvent,
  DocumentRevision,
  LivingDocument,
} from '../../types/livingDocs';
import { buildRevisionDownloadName } from './docxBinaryUtils';
import { inspectDocxPackage } from './docxInspectionService';
import { verifyDocxBlobRenderable } from './docxPreviewService';
import { getLivingDocsStorage } from './adapters/IndexedDbDocumentStorage';

export const documentRevisionService = {
  async downloadRevision(documentId: string, revisionNumber?: number): Promise<void> {
    const storage = getLivingDocsStorage();
    const doc = await storage.getDocument(documentId);
    if (!doc) throw new Error('Document record not found.');
    const rev = revisionNumber ?? doc.currentRevision;
    const blob = await storage.getBlob(documentId, rev);
    if (!blob) throw new Error(`DOCX binary for revision v${rev} is unavailable.`);

    const downloadName = buildRevisionDownloadName(doc.fileName, rev);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async saveDownloadedToDiskHandle(documentId: string, revisionNumber?: number): Promise<boolean> {
    const picker = (window as unknown as {
      showSaveFilePicker?: (opts: unknown) => Promise<{
        createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
      }>;
    }).showSaveFilePicker;
    if (typeof picker !== 'function') return false;

    const storage = getLivingDocsStorage();
    const doc = await storage.getDocument(documentId);
    if (!doc) throw new Error('Document record not found.');
    const rev = revisionNumber ?? doc.currentRevision;
    const blob = await storage.getBlob(documentId, rev);
    if (!blob) throw new Error(`Revision v${rev} not found.`);

    const handle = await picker({
      suggestedName: buildRevisionDownloadName(doc.fileName, rev),
      types: [
        {
          description: 'Word Document (.docx)',
          accept: {
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
          },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  },

  async restoreRevisionAsNewVersion(options: {
    documentId: string;
    targetRevision: number;
    reviewerName: string;
    reviewerRole: string;
  }): Promise<{ document: LivingDocument; newRevision: DocumentRevision; restoredBlob: Blob }> {
    const storage = getLivingDocsStorage();
    const doc = await storage.getDocument(options.documentId);
    if (!doc) {
      throw new Error(`Document ${options.documentId} was not found.`);
    }

    const oldBlob = await storage.getBlob(options.documentId, options.targetRevision);
    if (!oldBlob) {
      throw new Error(`Revision v${options.targetRevision} binary could not be loaded.`);
    }

    const inspection = await inspectDocxPackage(oldBlob, doc.fileName);
    if (!inspection.valid) {
      throw new Error(inspection.error || 'Cannot restore invalid DOCX revision.');
    }

    await verifyDocxBlobRenderable(oldBlob);

    const existingRevisions = await storage.listRevisions(options.documentId);
    const nextRevNum = doc.currentRevision + 1;
    const now = new Date().toISOString();

    // Immutable write: save restored Blob under nextRevNum FIRST
    const blobKey = await storage.saveBlob(
      options.documentId,
      nextRevNum,
      oldBlob,
      inspection.sha256
    );

    // Mark prior current revisions superseded without deleting them
    for (const prev of existingRevisions) {
      if (prev.status === 'current') {
        await storage.saveRevision({ ...prev, status: 'superseded' });
      }
    }

    const newRev: DocumentRevision = {
      id: `${options.documentId}:rev:${nextRevNum}`,
      documentId: options.documentId,
      revision: nextRevNum,
      sha256: inspection.sha256,
      byteSize: inspection.byteSize,
      blobKey,
      proposalIds: [],
      approvedBy: options.reviewerName,
      reviewerRole: options.reviewerRole,
      approvedAt: now,
      storageMode: doc.storageMode,
      status: 'current',
      summaryNote: `Restored from revision v${options.targetRevision} as v${nextRevNum}`,
    };
    await storage.saveRevision(newRev);

    const updatedDoc: LivingDocument = {
      ...doc,
      currentRevision: nextRevNum,
      currentSha256: inspection.sha256,
      byteSize: inspection.byteSize,
      updatedAt: now,
      anchors: inspection.anchors,
    };
    await storage.saveDocument(updatedDoc);

    const audit: DocumentAuditEvent = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: doc.projectId,
      documentId: doc.id,
      meetingId: '',
      proposalId: '',
      actorUserId: options.reviewerName,
      actorRole: options.reviewerRole,
      action: 'revision_restored',
      timestamp: now,
      beforeSha256: doc.currentSha256,
      afterSha256: inspection.sha256,
      revision: nextRevNum,
      detail: `Restored content from v${options.targetRevision} into immutable revision v${nextRevNum}.`,
    };
    await storage.appendAuditEvent(audit);

    return { document: updatedDoc, newRevision: newRev, restoredBlob: oldBlob };
  },
};
