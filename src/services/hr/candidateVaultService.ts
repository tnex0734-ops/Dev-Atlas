// Private per-candidate Document Vault service.
// Demo mode holds binary payloads in isolated memory/IndexedDB only (NEVER localStorage or public/).
// Live Firebase Storage remains disabled unless explicitly provisioned & backend-verified.

import {
  CandidateUploadInvite,
  CandidateVaultDocument,
  HRAuditEvent,
} from '../../types/expansionTypes';
import { EXPANSION_FEATURE_FLAGS } from '../../config/featureFlags';
import { computeSha256 } from '../livingDocs/docxBinaryUtils';
import { validateResumeBinarySignature } from './resumeInjectionDetector';

const MAX_VAULT_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_PREFIXES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/png',
  'image/jpeg',
];

export const HR_PRIVACY_GOVERNANCE_NOTICE =
  'Purpose limitation: candidate documents are collected solely for hiring assessment and onboarding verification. Default demo retention: 180 days or upon verified deletion request. Obtain qualified India DPDP legal counsel review before live production processing.';

const inMemoryVaultBlobs = new Map<string, Blob>();

export function createCandidateUploadInvite(options: {
  candidateId: string;
  tenantId: string;
  docType: string;
  createdBy: string;
  ttlMinutes?: number;
}): CandidateUploadInvite {
  const ttlMs = (options.ttlMinutes ?? 60 * 24) * 60 * 1000;
  const randomSuffix = Math.random().toString(36).slice(2, 10).toUpperCase();
  return {
    token: `inv-${options.candidateId.toLowerCase()}-${randomSuffix}`,
    candidateId: options.candidateId,
    tenantId: options.tenantId,
    docType: options.docType,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
    used: false,
    createdBy: options.createdBy,
  };
}

export function validateUploadInvite(
  invite: CandidateUploadInvite | undefined,
  candidateId: string,
  tenantId: string,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string } {
  if (!invite) {
    return { valid: false, reason: 'Upload invitation token not found.' };
  }
  if (invite.candidateId !== candidateId || invite.tenantId !== tenantId) {
    return {
      valid: false,
      reason: 'Access denied: upload token belongs to a different candidate or tenant scope.',
    };
  }
  if (invite.used) {
    return { valid: false, reason: 'Upload token has already been used.' };
  }
  if (Date.parse(invite.expiresAt) <= nowMs) {
    return { valid: false, reason: 'Upload invitation token has expired. Issue a new expiring request.' };
  }
  return { valid: true };
}

export async function validateAndUploadSyntheticVaultDoc(options: {
  candidateId: string;
  tenantId: string;
  docType: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  uploadedBy: string;
  existingDocs: CandidateVaultDocument[];
  invite?: CandidateUploadInvite;
  mode?: 'hr-demo' | 'live-production';
}): Promise<{
  document?: CandidateVaultDocument;
  auditEvent: HRAuditEvent;
  error?: string;
}> {
  const targetMode = options.mode || 'hr-demo';
  if (targetMode === 'live-production' && !EXPANSION_FEATURE_FLAGS.candidateVault.productionStorageEnabled) {
    return {
      error:
        'Live candidate document upload is disabled: Firebase Storage private signed-URL backend is not provisioned. Switch to Demo mode (synthetic documents only).',
      auditEvent: {
        id: `hr-aud-${Date.now()}`,
        tenantId: options.tenantId,
        actor: options.uploadedBy,
        actorRole: 'hr',
        category: 'vault',
        action: 'vault_upload_blocked',
        targetId: options.candidateId,
        detail: `Blocked live vault upload (${options.fileName}): production storage unprovisioned.`,
        timestamp: new Date().toISOString(),
      },
    };
  }

  if (options.invite) {
    const tokenCheck = validateUploadInvite(options.invite, options.candidateId, options.tenantId);
    if (!tokenCheck.valid) {
      return {
        error: tokenCheck.reason,
        auditEvent: {
          id: `hr-aud-${Date.now()}`,
          tenantId: options.tenantId,
          actor: options.uploadedBy,
          actorRole: 'hr',
          category: 'vault',
          action: 'vault_invite_denied',
          targetId: options.candidateId,
          detail: tokenCheck.reason || 'Invalid token',
          timestamp: new Date().toISOString(),
        },
      };
    }
  }

  if (options.bytes.byteLength <= 0 || options.bytes.byteLength > MAX_VAULT_BYTES) {
    return {
      error: 'File must be between 1 byte and 10 MB.',
      auditEvent: {
        id: `hr-aud-${Date.now()}`,
        tenantId: options.tenantId,
        actor: options.uploadedBy,
        actorRole: 'hr',
        category: 'vault',
        action: 'vault_validation_failed',
        targetId: options.candidateId,
        detail: `Rejected ${options.fileName}: invalid byte size (${options.bytes.byteLength}).`,
        timestamp: new Date().toISOString(),
      },
    };
  }

  const lower = options.fileName.toLowerCase();
  const isImage =
    (lower.endsWith('.png') && options.bytes[0] === 0x89 && options.bytes[1] === 0x50) ||
    ((lower.endsWith('.jpg') || lower.endsWith('.jpeg')) &&
      options.bytes[0] === 0xff &&
      options.bytes[1] === 0xd8);

  if (!isImage) {
    const sigCheck = validateResumeBinarySignature(options.fileName, options.bytes);
    if (!sigCheck.valid) {
      return {
        error: sigCheck.reason || 'File quarantined: failed extension/magic-bytes check.',
        auditEvent: {
          id: `hr-aud-${Date.now()}`,
          tenantId: options.tenantId,
          actor: options.uploadedBy,
          actorRole: 'hr',
          category: 'vault',
          action: 'vault_quarantined',
          targetId: options.candidateId,
          detail: `Quarantined ${options.fileName}: ${sigCheck.reason}`,
          timestamp: new Date().toISOString(),
        },
      };
    }
  }

  if (
    options.mimeType &&
    !ALLOWED_MIME_PREFIXES.some((m) => options.mimeType.toLowerCase().includes(m))
  ) {
    return {
      error: `Disallowed MIME type "${options.mimeType}".`,
      auditEvent: {
        id: `hr-aud-${Date.now()}`,
        tenantId: options.tenantId,
        actor: options.uploadedBy,
        actorRole: 'hr',
        category: 'vault',
        action: 'vault_quarantined',
        targetId: options.candidateId,
        detail: `Rejected disallowed MIME type "${options.mimeType}" on ${options.fileName}.`,
        timestamp: new Date().toISOString(),
      },
    };
  }

  const sameTypeDocs = options.existingDocs.filter(
    (d) => d.candidateId === options.candidateId && d.docType === options.docType
  );
  const nextVersion = sameTypeDocs.reduce((max, d) => Math.max(max, d.version), 0) + 1;
  const sha256 = await computeSha256(options.bytes);
  const docId = `VAULT-${options.candidateId}-${options.docType}-v${nextVersion}-${Date.now().toString(36)}`;

  const bufferCopy = new Uint8Array(options.bytes.byteLength);
  bufferCopy.set(options.bytes);
  inMemoryVaultBlobs.set(docId, new Blob([bufferCopy.buffer], { type: options.mimeType || 'application/octet-stream' }));

  const record: CandidateVaultDocument = {
    id: docId,
    candidateId: options.candidateId,
    tenantId: options.tenantId,
    docType: options.docType,
    fileName: options.fileName.replace(/[/\\?%*:|"<>]/g, '_'),
    mimeType: options.mimeType || 'application/octet-stream',
    byteSize: options.bytes.byteLength,
    sha256,
    version: nextVersion,
    scanStatus: 'clean-static-check',
    storageMode: 'demo-local-only',
    uploadedAt: new Date().toISOString(),
    uploadedBy: options.uploadedBy,
    demoOnly: true,
  };

  return {
    document: record,
    auditEvent: {
      id: `hr-aud-${Date.now()}`,
      tenantId: options.tenantId,
      actor: options.uploadedBy,
      actorRole: 'hr',
      category: 'vault',
      action: 'vault_document_uploaded',
      targetId: options.candidateId,
      detail: `Uploaded ${record.fileName} (${record.docType}, v${record.version}) to isolated demo vault.`,
      timestamp: record.uploadedAt,
    },
  };
}

export function getDemoVaultBlob(docId: string): Blob | null {
  return inMemoryVaultBlobs.get(docId) || null;
}
