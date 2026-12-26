// DocumentProvider adapters:
// 1. GoogleDocsProvider      -> native Google Docs API via server proxy (/api/docs/google/*)
// 2. GoogleDriveDocxProvider -> Word DOCX in Google Drive via JSZip OOXML patch + Drive PATCH
// 3. LocalDemoDocumentProvider -> explicit local-only demo fallback (never fakes cloud writes)

import {
  DOCX_MIME_TYPE,
  DocumentProvider,
  DocumentReadResult,
  DocumentWriteRequest,
  DocumentWriteResult,
  GOOGLE_DOCS_MIME_TYPE,
  RemoteDocumentMetadata,
} from '../../../types/googleLivingDocs';
import { inspectDocxPackage } from '../docxInspectionService';
import { patchDocxPackage } from '../docxPatchService';
import {
  buildGoogleDocsBatchUpdate,
  extractGoogleDocSections,
  GoogleDocsApiDocument,
} from './googleDocsBatchBuilder';
import { normalizeHeadingName } from './documentSectionMapper';

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function fetchJsonChecked<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, init);
  const ct = resp.headers?.get?.('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(
      `Backend endpoint ${url} is unavailable on this host (returned non-JSON). Use npm run dev or deploy backend functions.`
    );
  }
  const data = await resp.json();
  if (!resp.ok) {
    const err = new Error(data.error || `Request failed with HTTP ${resp.status}`) as Error & {
      status?: number;
      conflict?: boolean;
    };
    err.status = resp.status;
    err.conflict = Boolean(data.conflict || resp.status === 409 || resp.status === 412);
    throw err;
  }
  return data as T;
}

export class GoogleDocsProvider implements DocumentProvider {
  readonly kind = 'google-docs' as const;

  async getMetadata(fileId: string, documentUrl: string): Promise<RemoteDocumentMetadata> {
    return await fetchJsonChecked<RemoteDocumentMetadata>('/api/docs/google/metadata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, documentUrl }),
    });
  }

  async readDocument(fileId: string): Promise<DocumentReadResult> {
    const raw = await fetchJsonChecked<{
      revisionId: string;
      mimeType: string;
      docJson?: GoogleDocsApiDocument;
    }>('/api/docs/google/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, expectedMimeType: GOOGLE_DOCS_MIME_TYPE }),
    });
    const parsed = extractGoogleDocSections(raw.docJson || {});
    return {
      revisionId: raw.revisionId,
      mimeType: raw.mimeType || GOOGLE_DOCS_MIME_TYPE,
      textContent: parsed.textContent,
      sections: parsed.sections,
      rawDocJson: (raw.docJson || {}) as Record<string, unknown>,
    };
  }

  async applyApprovedUpdates(request: DocumentWriteRequest): Promise<DocumentWriteResult> {
    if (!request.humanConfirmed) {
      return {
        success: false,
        verified: false,
        verificationSummary: 'Blocked: explicit human approval required.',
        error: 'Explicit human approval is required before updating Google Docs.',
      };
    }

    // 1. Re-fetch current Google Doc state & revision for atomic writeControl
    const latest = await this.readDocument(request.linkedDocument.externalFileId);
    if (request.expectedRevision && latest.revisionId !== request.expectedRevision) {
      return {
        success: false,
        conflict: true,
        verified: false,
        verificationSummary: `Conflict: document changed from revision ${request.expectedRevision} to ${latest.revisionId}.`,
        error:
          'External edit detected in Google Docs since proposals were prepared. Reload and re-review before applying.',
      };
    }

    const batchPayload = buildGoogleDocsBatchUpdate({
      doc: (latest.rawDocJson || {}) as GoogleDocsApiDocument,
      requiredRevisionId: latest.revisionId,
      updateMode: request.linkedDocument.updateMode,
      approvedProposals: request.proposals,
      formattedMeetingUpdate: request.formattedUpdateText,
    });

    try {
      const res = await fetchJsonChecked<{
        success: boolean;
        conflict?: boolean;
        newRevisionId?: string;
        verified: boolean;
        verificationSummary: string;
        providerResponseSummary?: string;
        updatedDocJson?: GoogleDocsApiDocument;
        updatedTextContent?: string;
        error?: string;
      }>('/api/docs/google/update-docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: request.linkedDocument.externalFileId,
          idempotencyKey: request.idempotencyKey,
          humanConfirmed: true,
          batchPayload,
          verificationTokenText: request.meetingCode,
        }),
      });
      const parsedUpdated = res.updatedDocJson
        ? extractGoogleDocSections(res.updatedDocJson)
        : undefined;
      return {
        ...res,
        updatedTextContent: parsedUpdated?.textContent || res.updatedTextContent,
        updatedSections: parsedUpdated?.sections,
      };
    } catch (err) {
      const e = err as Error & { conflict?: boolean };
      return {
        success: false,
        conflict: Boolean(e.conflict),
        verified: false,
        verificationSummary: e.conflict
          ? 'Google Docs writeControl rejected stale revision.'
          : 'Google Docs update failed.',
        error: e.message,
      };
    }
  }
}

export class GoogleDriveDocxProvider implements DocumentProvider {
  readonly kind = 'google-drive-docx' as const;

  async getMetadata(fileId: string, documentUrl: string): Promise<RemoteDocumentMetadata> {
    return await fetchJsonChecked<RemoteDocumentMetadata>('/api/docs/google/metadata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, documentUrl }),
    });
  }

  async readDocument(fileId: string): Promise<DocumentReadResult> {
    const raw = await fetchJsonChecked<{
      revisionId: string;
      eTag?: string;
      mimeType: string;
      binaryBase64: string;
      fileName?: string;
    }>('/api/docs/google/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, expectedMimeType: DOCX_MIME_TYPE }),
    });

    const bytes = base64ToBytes(raw.binaryBase64);
    const blob = new Blob([bytes.slice().buffer as ArrayBuffer], { type: DOCX_MIME_TYPE });
    const inspected = await inspectDocxPackage(blob, raw.fileName || 'drive-document.docx');
    if (!inspected.valid) {
      throw new Error(inspected.error || 'Downloaded Drive DOCX package failed OOXML validation.');
    }

    return {
      revisionId: raw.revisionId || inspected.sha256,
      eTag: raw.eTag,
      mimeType: DOCX_MIME_TYPE,
      textContent: inspected.documentText,
      sections: inspected.headings.map((h) => ({
        heading: h.label,
        normalizedHeading: normalizeHeadingName(h.label),
        level: h.level || 2,
        startIndex: h.paragraphIndex,
        endIndex: h.paragraphIndex + 1,
        contentPreview: h.sampleParagraphText || '',
      })),
      binaryBase64: raw.binaryBase64,
    };
  }

  async applyApprovedUpdates(request: DocumentWriteRequest): Promise<DocumentWriteResult> {
    if (!request.humanConfirmed) {
      return {
        success: false,
        verified: false,
        verificationSummary: 'Blocked: explicit human approval required.',
        error: 'Explicit human approval is required before updating the Drive DOCX file.',
      };
    }

    // 1. Download current DOCX binary and check revision before patching
    const current = await this.readDocument(request.linkedDocument.externalFileId);
    if (request.expectedRevision && current.revisionId !== request.expectedRevision) {
      return {
        success: false,
        conflict: true,
        verified: false,
        verificationSummary: `Conflict: Drive DOCX changed from revision ${request.expectedRevision} to ${current.revisionId}.`,
        error:
          'External edit detected in Google Drive DOCX since proposals were prepared. Reload and re-review before uploading.',
      };
    }
    if (!current.binaryBase64) {
      return {
        success: false,
        verified: false,
        verificationSummary: 'Drive DOCX binary unavailable.',
        error: 'Could not download source DOCX binary from Google Drive.',
      };
    }

    const sourceBytes = base64ToBytes(current.binaryBase64);
    const sourceBlob = new Blob([sourceBytes.slice().buffer as ArrayBuffer], { type: DOCX_MIME_TYPE });

    // 2. Patch OOXML via existing JSZip namespace-safe docxPatchService (preserves styles, images, tables, headers/footers)
    const patched = await patchDocxPackage(
      sourceBlob,
      1,
      request.proposals.map((p) => ({
        proposalId: p.id,
        meetingCode: request.meetingCode,
        meetingTitle: request.meetingTitle,
        meetingDate: request.meetingDate,
        reviewerName: request.approverName,
        reviewerRole: 'Reviewer',
        targetHeading:
          request.linkedDocument.updateMode === 'append-meeting-update'
            ? 'Meeting Updates'
            : p.targetSection,
        operation:
          request.linkedDocument.updateMode === 'append-meeting-update'
            ? 'append_meeting_record'
            : 'append_after_heading',
        finalText: (p.editedContent ?? p.proposedContent).trim(),
        syncId: `${request.idempotencyKey}:${p.id}`,
        allowCreateUpdatesSection: true,
      }))
    );

    if (patched.appliedProposalIds.length === 0 && patched.skippedSyncIds.length > 0) {
      return {
        success: true,
        newRevisionId: current.revisionId,
        verified: true,
        verificationSummary: 'Idempotent check: updates already exist in Drive DOCX (0 duplicates added).',
      };
    }

    // 3. Re-inspect modified DOCX before uploading
    const rechecked = await inspectDocxPackage(patched.blob, request.linkedDocument.name);
    if (!rechecked.valid) {
      return {
        success: false,
        verified: false,
        verificationSummary: 'Post-patch OOXML validation failed — upload aborted.',
        error: rechecked.error || 'Patched DOCX failed validation; original Drive file untouched.',
      };
    }

    try {
      const updatedBase64 = bytesToBase64(patched.bytes);
      const res = await fetchJsonChecked<{
        success: boolean;
        conflict?: boolean;
        newRevisionId?: string;
        verified: boolean;
        verificationSummary: string;
        providerResponseSummary?: string;
        error?: string;
      }>('/api/docs/google/update-docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: request.linkedDocument.externalFileId,
          idempotencyKey: request.idempotencyKey,
          expectedRevisionId: current.revisionId,
          expectedETag: current.eTag,
          binaryBase64: updatedBase64,
          humanConfirmed: true,
          verificationTokenText: request.meetingCode,
        }),
      });
      return {
        ...res,
        updatedTextContent: rechecked.documentText,
        updatedSections: rechecked.headings.map((h) => ({
          heading: h.label,
          normalizedHeading: normalizeHeadingName(h.label),
          level: h.level || 2,
          startIndex: h.paragraphIndex,
          endIndex: h.paragraphIndex + 1,
          contentPreview: h.sampleParagraphText || '',
        })),
      };
    } catch (err) {
      const e = err as Error & { conflict?: boolean };
      return {
        success: false,
        conflict: Boolean(e.conflict),
        verified: false,
        verificationSummary: e.conflict
          ? 'Drive revision conflict prevented stale DOCX upload.'
          : 'Drive DOCX upload failed.',
        error: e.message,
      };
    }
  }
}

export class LocalDemoDocumentProvider implements DocumentProvider {
  readonly kind = 'local-demo' as const;
  private demoRevision = 1;

  async getMetadata(fileId: string, documentUrl: string): Promise<RemoteDocumentMetadata> {
    return {
      fileId: fileId || 'DEMO-SIGNALS-HANDBOOK',
      name: 'Signals Lab Engineering Handbook (LOCAL DEMO ONLY)',
      mimeType: GOOGLE_DOCS_MIME_TYPE,
      provider: 'local-demo',
      webViewLink: documentUrl || '#local-demo',
      ownerName: 'Local Browser Demo',
      modifiedTime: new Date().toISOString(),
      headRevisionId: `local-rev-${this.demoRevision}`,
      canEdit: true,
      permissionStatus: 'can-edit',
    };
  }

  async readDocument(): Promise<DocumentReadResult> {
    const sections = [
      {
        heading: 'Architecture Overview',
        normalizedHeading: 'architecture overview',
        level: 2,
        startIndex: 1,
        endIndex: 45,
        contentPreview: 'Signals Lab runs a React SPA with Firebase Auth and Cloud Functions.',
      },
      {
        heading: 'Authentication',
        normalizedHeading: 'authentication',
        level: 2,
        startIndex: 46,
        endIndex: 110,
        contentPreview: 'Short-lived access tokens and 30-day refresh sessions without rotation.',
      },
      {
        heading: 'Security Policies',
        normalizedHeading: 'security policies',
        level: 2,
        startIndex: 111,
        endIndex: 165,
        contentPreview: 'Enforce least-privilege OAuth scopes and server-side token handling.',
      },
      {
        heading: 'Testing Requirements',
        normalizedHeading: 'testing requirements',
        level: 2,
        startIndex: 166,
        endIndex: 225,
        contentPreview: 'Unit and integration tests cover auth flows and regression checks.',
      },
      {
        heading: 'Action Items',
        normalizedHeading: 'action items',
        level: 2,
        startIndex: 226,
        endIndex: 260,
        contentPreview: 'Open action items tracked from engineering syncs.',
      },
      {
        heading: 'Meeting Updates',
        normalizedHeading: 'meeting updates',
        level: 2,
        startIndex: 261,
        endIndex: 280,
        contentPreview: 'Dated meeting updates appended after human approval.',
      },
    ];
    return {
      revisionId: `local-rev-${this.demoRevision}`,
      mimeType: GOOGLE_DOCS_MIME_TYPE,
      textContent: sections.map((s) => `${s.heading}\n${s.contentPreview}`).join('\n\n'),
      sections,
    };
  }

  async applyApprovedUpdates(request: DocumentWriteRequest): Promise<DocumentWriteResult> {
    if (!request.humanConfirmed) {
      return {
        success: false,
        verified: false,
        verificationSummary: 'Human approval required.',
        error: 'Explicit human approval required before applying local demo update.',
      };
    }
    this.demoRevision += 1;
    const baseText = (await this.readDocument()).textContent;
    const combinedPreview = `${baseText}\n\nMeeting Updates\n${request.formattedUpdateText}`;
    return {
      success: true,
      newRevisionId: `local-rev-${this.demoRevision}`,
      verified: false, // Truthful: NOT an external Google Doc verification!
      updatedTextContent: combinedPreview,
      verificationSummary:
        'LOCAL DEMO ONLY — simulated revision incremented in browser memory. No external Google Doc was modified.',
      providerResponseSummary: `LocalDemoDocumentProvider revision local-rev-${this.demoRevision}`,
    };
  }
}

export function createDocumentProvider(
  kind: 'google-docs' | 'google-drive-docx' | 'local-demo'
): DocumentProvider {
  if (kind === 'google-docs') return new GoogleDocsProvider();
  if (kind === 'google-drive-docx') return new GoogleDriveDocxProvider();
  return new LocalDemoDocumentProvider();
}
