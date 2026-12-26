// IndexedDB persistence adapter for DevAtlas Living Docs.
// Stores actual immutable DOCX binaries per revision alongside document metadata,
// revisions, proposals, and audit events. Never puts DOCX bytes in localStorage.

import {
  DocumentAuditEvent,
  DocumentChangeProposal,
  DocumentRevision,
  LivingDocument,
} from '../../../types/livingDocs';
import { DOCX_MIME, toUint8Array, uint8ArrayToBlob } from '../docxBinaryUtils';

const DB_NAME = 'devatlas-living-docs-v1';
const DB_VERSION = 1;

const STORE_DOCUMENTS = 'livingDocuments';
const STORE_BLOBS = 'documentBlobs';
const STORE_REVISIONS = 'documentRevisions';
const STORE_PROPOSALS = 'documentProposals';
const STORE_AUDIT = 'documentAuditEvents';

interface StoredBlobRecord {
  blobKey: string;
  documentId: string;
  revision: number;
  mimeType: string;
  byteSize: number;
  sha256: string;
  bytes: ArrayBuffer;
  createdAt: string;
}

export interface LivingDocsBackendAdapter {
  saveDocument(doc: LivingDocument): Promise<void>;
  getDocument(documentId: string): Promise<LivingDocument | null>;
  listDocumentsByProject(projectId: string): Promise<LivingDocument[]>;
  saveBlob(documentId: string, revision: number, blob: Blob, sha256: string): Promise<string>;
  getBlob(documentId: string, revision: number): Promise<Blob | null>;
  saveRevision(rev: DocumentRevision): Promise<void>;
  listRevisions(documentId: string): Promise<DocumentRevision[]>;
  saveProposal(proposal: DocumentChangeProposal): Promise<void>;
  listProposalsForMeeting(meetingId: string): Promise<DocumentChangeProposal[]>;
  listProposalsForDocument(documentId: string): Promise<DocumentChangeProposal[]>;
  appendAuditEvent(event: DocumentAuditEvent): Promise<void>;
  listAuditEvents(documentId: string): Promise<DocumentAuditEvent[]>;
  clearAll(): Promise<void>;
}

function createMemoryAdapter(): LivingDocsBackendAdapter {
  const docs = new Map<string, LivingDocument>();
  const blobs = new Map<string, { bytes: Uint8Array; mimeType: string }>();
  const revisions = new Map<string, DocumentRevision>();
  const proposals = new Map<string, DocumentChangeProposal>();
  const audits = new Map<string, DocumentAuditEvent>();

  return {
    async saveDocument(doc) {
      docs.set(doc.id, { ...doc });
    },
    async getDocument(documentId) {
      const found = docs.get(documentId);
      return found ? { ...found } : null;
    },
    async listDocumentsByProject(projectId) {
      return Array.from(docs.values()).filter((d) => d.projectId === projectId);
    },
    async saveBlob(documentId, revision, blob) {
      const blobKey = `${documentId}:v${revision}`;
      const bytes = await toUint8Array(blob);
      blobs.set(blobKey, { bytes, mimeType: blob.type || DOCX_MIME });
      return blobKey;
    },
    async getBlob(documentId, revision) {
      const entry = blobs.get(`${documentId}:v${revision}`);
      if (!entry) return null;
      return uint8ArrayToBlob(entry.bytes, entry.mimeType);
    },
    async saveRevision(rev) {
      revisions.set(rev.id, { ...rev });
    },
    async listRevisions(documentId) {
      return Array.from(revisions.values())
        .filter((r) => r.documentId === documentId)
        .sort((a, b) => b.revision - a.revision);
    },
    async saveProposal(proposal) {
      proposals.set(proposal.id, { ...proposal });
    },
    async listProposalsForMeeting(meetingId) {
      return Array.from(proposals.values()).filter((p) => p.meetingId === meetingId);
    },
    async listProposalsForDocument(documentId) {
      return Array.from(proposals.values()).filter((p) => p.documentId === documentId);
    },
    async appendAuditEvent(event) {
      audits.set(event.id, { ...event });
    },
    async listAuditEvents(documentId) {
      return Array.from(audits.values())
        .filter((e) => e.documentId === documentId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    },
    async clearAll() {
      docs.clear();
      blobs.clear();
      revisions.clear();
      proposals.clear();
      audits.clear();
    },
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openLivingDocsDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DOCUMENTS)) {
        db.createObjectStore(STORE_DOCUMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'blobKey' });
      }
      if (!db.objectStoreNames.contains(STORE_REVISIONS)) {
        db.createObjectStore(STORE_REVISIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PROPOSALS)) {
        db.createObjectStore(STORE_PROPOSALS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIT)) {
        db.createObjectStore(STORE_AUDIT, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB database'));
    };
  });

  return dbPromise;
}

function runIdbRequest<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openLivingDocsDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error(`IndexedDB request failed in ${storeName}`));
      })
  );
}

function createIndexedDbAdapter(): LivingDocsBackendAdapter {
  const memoryFallback = createMemoryAdapter();

  const withFallback = async <T>(fn: () => Promise<T>, fallbackFn: () => Promise<T>): Promise<T> => {
    if (typeof indexedDB === 'undefined') {
      return fallbackFn();
    }
    try {
      return await fn();
    } catch (err) {
      console.warn('[IndexedDbDocumentStorage] Falling back to session memory store:', err);
      return fallbackFn();
    }
  };

  return {
    saveDocument(doc) {
      return withFallback(
        () => runIdbRequest(STORE_DOCUMENTS, 'readwrite', (s) => s.put(doc)).then(() => undefined),
        () => memoryFallback.saveDocument(doc)
      );
    },
    getDocument(documentId) {
      return withFallback(
        () => runIdbRequest<LivingDocument | undefined>(STORE_DOCUMENTS, 'readonly', (s) => s.get(documentId)).then((r) => r || null),
        () => memoryFallback.getDocument(documentId)
      );
    },
    listDocumentsByProject(projectId) {
      return withFallback(
        () =>
          runIdbRequest<LivingDocument[]>(STORE_DOCUMENTS, 'readonly', (s) => s.getAll()).then((all) =>
            (all || []).filter((d) => d.projectId === projectId)
          ),
        () => memoryFallback.listDocumentsByProject(projectId)
      );
    },
    async saveBlob(documentId, revision, blob, sha256) {
      const bytes = await toUint8Array(blob);
      const blobKey = `${documentId}:v${revision}`;
      const ab = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(ab).set(bytes);
      const record: StoredBlobRecord = {
        blobKey,
        documentId,
        revision,
        mimeType: blob.type || DOCX_MIME,
        byteSize: bytes.byteLength,
        sha256,
        bytes: ab,
        createdAt: new Date().toISOString(),
      };
      await withFallback(
        () => runIdbRequest(STORE_BLOBS, 'readwrite', (s) => s.put(record)).then(() => undefined),
        () => memoryFallback.saveBlob(documentId, revision, blob, sha256).then(() => undefined)
      );
      return blobKey;
    },
    getBlob(documentId, revision) {
      const blobKey = `${documentId}:v${revision}`;
      return withFallback(
        () =>
          runIdbRequest<StoredBlobRecord | undefined>(STORE_BLOBS, 'readonly', (s) => s.get(blobKey)).then((rec) => {
            if (!rec) return null;
            return uint8ArrayToBlob(new Uint8Array(rec.bytes), rec.mimeType || DOCX_MIME);
          }),
        () => memoryFallback.getBlob(documentId, revision)
      );
    },
    saveRevision(rev) {
      return withFallback(
        () => runIdbRequest(STORE_REVISIONS, 'readwrite', (s) => s.put(rev)).then(() => undefined),
        () => memoryFallback.saveRevision(rev)
      );
    },
    listRevisions(documentId) {
      return withFallback(
        () =>
          runIdbRequest<DocumentRevision[]>(STORE_REVISIONS, 'readonly', (s) => s.getAll()).then((all) =>
            (all || [])
              .filter((r) => r.documentId === documentId)
              .sort((a, b) => b.revision - a.revision)
          ),
        () => memoryFallback.listRevisions(documentId)
      );
    },
    saveProposal(proposal) {
      return withFallback(
        () => runIdbRequest(STORE_PROPOSALS, 'readwrite', (s) => s.put(proposal)).then(() => undefined),
        () => memoryFallback.saveProposal(proposal)
      );
    },
    listProposalsForMeeting(meetingId) {
      return withFallback(
        () =>
          runIdbRequest<DocumentChangeProposal[]>(STORE_PROPOSALS, 'readonly', (s) => s.getAll()).then((all) =>
            (all || []).filter((p) => p.meetingId === meetingId)
          ),
        () => memoryFallback.listProposalsForMeeting(meetingId)
      );
    },
    listProposalsForDocument(documentId) {
      return withFallback(
        () =>
          runIdbRequest<DocumentChangeProposal[]>(STORE_PROPOSALS, 'readonly', (s) => s.getAll()).then((all) =>
            (all || []).filter((p) => p.documentId === documentId)
          ),
        () => memoryFallback.listProposalsForDocument(documentId)
      );
    },
    appendAuditEvent(event) {
      return withFallback(
        () => runIdbRequest(STORE_AUDIT, 'readwrite', (s) => s.put(event)).then(() => undefined),
        () => memoryFallback.appendAuditEvent(event)
      );
    },
    listAuditEvents(documentId) {
      return withFallback(
        () =>
          runIdbRequest<DocumentAuditEvent[]>(STORE_AUDIT, 'readonly', (s) => s.getAll()).then((all) =>
            (all || [])
              .filter((e) => e.documentId === documentId)
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          ),
        () => memoryFallback.listAuditEvents(documentId)
      );
    },
    async clearAll() {
      await memoryFallback.clearAll();
      if (typeof indexedDB !== 'undefined') {
        try {
          const db = await openLivingDocsDb();
          await Promise.all(
            [STORE_DOCUMENTS, STORE_BLOBS, STORE_REVISIONS, STORE_PROPOSALS, STORE_AUDIT].map(
              (name) =>
                new Promise<void>((resolve, reject) => {
                  const tx = db.transaction(name, 'readwrite');
                  const req = tx.objectStore(name).clear();
                  req.onsuccess = () => resolve();
                  req.onerror = () => reject(req.error);
                })
            )
          );
        } catch {
          // Ignore IDB reset failure if unavailable
        }
      }
    },
  };
}

let activeStorageBackend: LivingDocsBackendAdapter = createIndexedDbAdapter();

export function getLivingDocsStorage(): LivingDocsBackendAdapter {
  return activeStorageBackend;
}

export function setLivingDocsStorageForTests(customAdapter?: LivingDocsBackendAdapter): void {
  activeStorageBackend = customAdapter || createIndexedDbAdapter();
}

export function createIsolatedMemoryLivingDocsStorage(): LivingDocsBackendAdapter {
  return createMemoryAdapter();
}
