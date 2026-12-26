// Metadata-only local repository for Linked Google Documents & immutable DocumentSyncEvents.
// Security rule: NEVER stores OAuth tokens, client secrets, or full document binary/text contents.

import {
  DocumentSyncEvent,
  LinkedDocument,
} from '../../../types/googleLivingDocs';

const LINKED_DOCS_KEY = 'devatlas_linked_google_docs_v1';
const SYNC_EVENTS_KEY = 'devatlas_doc_sync_events_v1';

function safeReadArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function safeWriteArray<T>(key: string, items: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues safely
  }
}

export const documentSyncRepository = {
  listLinkedDocuments(projectId: string, meetingId?: string): LinkedDocument[] {
    const all = safeReadArray<LinkedDocument>(LINKED_DOCS_KEY);
    return all.filter(
      (d) => d.projectId === projectId && (!meetingId || d.meetingId === meetingId)
    );
  },

  saveLinkedDocument(doc: LinkedDocument): void {
    const all = safeReadArray<LinkedDocument>(LINKED_DOCS_KEY);
    // Strip heavy/raw content before persisting metadata only
    const cleanDoc: LinkedDocument = {
      ...doc,
      sections: (doc.sections || []).map((s) => ({
        ...s,
        contentPreview: s.contentPreview.slice(0, 240),
      })),
    };
    const idx = all.findIndex((d) => d.id === doc.id);
    if (idx >= 0) all[idx] = cleanDoc;
    else all.unshift(cleanDoc);
    safeWriteArray(LINKED_DOCS_KEY, all);
  },

  removeLinkedDocument(projectId: string, docId: string): void {
    const all = safeReadArray<LinkedDocument>(LINKED_DOCS_KEY);
    safeWriteArray(
      LINKED_DOCS_KEY,
      all.filter((d) => !(d.projectId === projectId && d.id === docId))
    );
  },

  listSyncEvents(linkedDocumentId?: string): DocumentSyncEvent[] {
    const all = safeReadArray<DocumentSyncEvent>(SYNC_EVENTS_KEY);
    return linkedDocumentId ? all.filter((e) => e.linkedDocumentId === linkedDocumentId) : all;
  },

  hasAppliedIdempotencyKey(idempotencyKey: string): boolean {
    const all = safeReadArray<DocumentSyncEvent>(SYNC_EVENTS_KEY);
    return all.some(
      (e) =>
        e.idempotencyKey === idempotencyKey &&
        (e.status === 'published' || e.verificationStatus === 'verified')
    );
  },

  appendSyncEvent(event: DocumentSyncEvent): void {
    const all = safeReadArray<DocumentSyncEvent>(SYNC_EVENTS_KEY);
    all.unshift(event);
    safeWriteArray(SYNC_EVENTS_KEY, all.slice(0, 200));
  },
};
