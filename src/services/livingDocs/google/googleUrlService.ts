// Strict Google Docs & Google Drive URL parser and MIME detector.
// Rejects arbitrary/untrusted hosts, unsafe protocols, and malformed file IDs.
// Note: URL validity NEVER implies access permission — Drive API verifies access separately.

import {
  DOCX_MIME_TYPE,
  ExternalDocumentProviderKind,
  GOOGLE_DOCS_MIME_TYPE,
} from '../../../types/googleLivingDocs';

const ALLOWED_GOOGLE_DOC_HOSTS = new Set([
  'docs.google.com',
  'drive.google.com',
]);

const SAFE_FILE_ID_PATTERN = /^[A-Za-z0-9_-]{10,128}$/;

export interface ParsedGoogleDocumentUrl {
  valid: boolean;
  fileId: string;
  hintKind: 'google-docs' | 'google-drive' | null;
  canonicalUrl: string | null;
  rawUrl: string;
  error?: string;
}

export function parseGoogleDocumentUrl(rawInput: string): ParsedGoogleDocumentUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      fileId: '',
      hintKind: null,
      canonicalUrl: null,
      rawUrl: rawInput,
      error: 'Paste a Google Docs or Google Drive document URL.',
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return {
      valid: false,
      fileId: '',
      hintKind: null,
      canonicalUrl: null,
      rawUrl: rawInput,
      error: 'Malformed URL. Use https://docs.google.com/document/d/<id>/edit or https://drive.google.com/file/d/<id>/view.',
    };
  }

  if (url.protocol !== 'https:') {
    return {
      valid: false,
      fileId: '',
      hintKind: null,
      canonicalUrl: null,
      rawUrl: rawInput,
      error: 'Blocked unsafe protocol. Only https:// Google Docs and Drive URLs are allowed.',
    };
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_GOOGLE_DOC_HOSTS.has(host)) {
    return {
      valid: false,
      fileId: '',
      hintKind: null,
      canonicalUrl: null,
      rawUrl: rawInput,
      error: `Untrusted host "${host}". Only docs.google.com and drive.google.com are permitted.`,
    };
  }

  const path = url.pathname;
  let fileId = '';
  let hintKind: ParsedGoogleDocumentUrl['hintKind'] = null;

  if (host === 'docs.google.com') {
    // Supported: /document/d/{id}/... or /document/u/0/d/{id}/...
    const match = path.match(/^\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    if (!match) {
      return {
        valid: false,
        fileId: '',
        hintKind: null,
        canonicalUrl: null,
        rawUrl: rawInput,
        error: 'Unsupported docs.google.com path. Expected /document/d/{documentId}/edit.',
      };
    }
    fileId = match[1];
    hintKind = 'google-docs';
  } else {
    // Supported on drive.google.com:
    // - /file/d/{id}/view
    // - /file/u/0/d/{id}/view
    // - /open?id={id}
    // - /uc?id={id}
    const fileMatch = path.match(/^\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    if (fileMatch) {
      fileId = fileMatch[1];
      hintKind = 'google-drive';
    } else if (path === '/open' || path === '/uc') {
      const idParam = url.searchParams.get('id')?.trim() || '';
      if (!idParam) {
        return {
          valid: false,
          fileId: '',
          hintKind: null,
          canonicalUrl: null,
          rawUrl: rawInput,
          error: 'Google Drive URL is missing the id query parameter.',
        };
      }
      fileId = idParam;
      hintKind = 'google-drive';
    } else {
      return {
        valid: false,
        fileId: '',
        hintKind: null,
        canonicalUrl: null,
        rawUrl: rawInput,
        error: 'Unsupported drive.google.com path. Expected /file/d/{fileId}/view or /open?id={fileId}.',
      };
    }
  }

  if (!SAFE_FILE_ID_PATTERN.test(fileId)) {
    return {
      valid: false,
      fileId: '',
      hintKind: null,
      canonicalUrl: null,
      rawUrl: rawInput,
      error: 'Invalid Google document/file ID format.',
    };
  }

  const canonicalUrl =
    hintKind === 'google-docs'
      ? `https://docs.google.com/document/d/${fileId}/edit`
      : `https://drive.google.com/file/d/${fileId}/view`;

  return {
    valid: true,
    fileId,
    hintKind,
    canonicalUrl,
    rawUrl: rawInput,
  };
}

export function detectProviderFromMimeType(
  mimeType: string
): { provider: ExternalDocumentProviderKind | 'unsupported'; label: string } {
  const clean = mimeType.trim().toLowerCase();
  if (clean === GOOGLE_DOCS_MIME_TYPE) {
    return { provider: 'google-docs', label: 'Native Google Doc' };
  }
  if (clean === DOCX_MIME_TYPE) {
    return { provider: 'google-drive-docx', label: 'Word DOCX in Google Drive' };
  }
  return {
    provider: 'unsupported',
    label: `Unsupported MIME type (${mimeType || 'unknown'})`,
  };
}

export function buildDocumentIdempotencyKey(
  projectId: string,
  meetingId: string,
  documentId: string,
  approvalRevision: number
): string {
  return `${projectId}::${meetingId}::${documentId}::rev-${approvalRevision}`;
}
