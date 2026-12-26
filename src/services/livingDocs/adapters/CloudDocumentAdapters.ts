// Cloud Document Storage Adapter Interfaces & Honest Readiness Probes.
// Firebase Storage and Microsoft Graph (OneDrive/SharePoint) remain explicitly disabled
// unless provisioned and authenticated; local IndexedDB mode never pretends cloud sync succeeded.

import { DocumentStorageAdapter, DocumentStorageMode, LivingDocument } from '../../../types/livingDocs';
import { storage } from '../../firebase/config';

export interface CloudStorageStatus {
  provider: 'firebase-storage' | 'microsoft-graph';
  label: string;
  configured: boolean;
  connected: boolean;
  detail: string;
}

export class FirebaseStorageDocumentAdapter implements DocumentStorageAdapter {
  readonly mode: DocumentStorageMode = 'firebase-storage';

  getStatus(): CloudStorageStatus {
    const bucket = storage?.app?.options?.storageBucket;
    return {
      provider: 'firebase-storage',
      label: bucket ? 'Firebase Storage (Bucket unverified — local demo active)' : 'Firebase Storage not configured',
      configured: false,
      connected: false,
      detail:
        'Local IndexedDB storage is active. Provision and verify a Firebase Storage bucket before enabling cloud DOCX revisions.',
    };
  }

  async read(): Promise<Blob> {
    throw new Error('Firebase Storage adapter is not configured in this environment.');
  }

  async writeNewRevision(): Promise<void> {
    throw new Error('Firebase Storage adapter is not configured in this environment.');
  }

  async getCurrentMetadata(): Promise<LivingDocument | null> {
    return null;
  }
}

export interface MicrosoftGraphSessionConfig {
  accessToken?: string;
  driveId?: string;
  itemId?: string;
  eTag?: string;
}

export class MicrosoftGraphDocumentAdapter implements DocumentStorageAdapter {
  readonly mode: DocumentStorageMode = 'microsoft-graph';
  private config: MicrosoftGraphSessionConfig;

  constructor(config: MicrosoftGraphSessionConfig = {}) {
    this.config = config;
  }

  getStatus(): CloudStorageStatus {
    const hasSession = Boolean(this.config.accessToken && this.config.driveId && this.config.itemId);
    return {
      provider: 'microsoft-graph',
      label: hasSession ? 'Connected OneDrive document' : 'Microsoft 365 / OneDrive: Not connected',
      configured: hasSession,
      connected: hasSession,
      detail: hasSession
        ? `Delegated Files.ReadWrite target item ${this.config.itemId}`
        : 'Connect Microsoft 365 delegated OAuth (Files.ReadWrite) on a server/auth handler to enable direct DriveItem sync with If-Match eTag protection.',
    };
  }

  async read(): Promise<Blob> {
    if (!this.config.accessToken || !this.config.driveId || !this.config.itemId) {
      throw new Error('Microsoft Graph / OneDrive is not connected.');
    }
    const resp = await fetch(
      `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(this.config.driveId)}/items/${encodeURIComponent(this.config.itemId)}/content`,
      {
        headers: { Authorization: `Bearer ${this.config.accessToken}` },
      }
    );
    if (!resp.ok) {
      throw new Error(`OneDrive read failed (HTTP ${resp.status}).`);
    }
    const nextETag = resp.headers.get('ETag');
    if (nextETag) this.config.eTag = nextETag;
    return await resp.blob();
  }

  async writeNewRevision(_documentId: string, _revision: number, blob: Blob): Promise<void> {
    if (!this.config.accessToken || !this.config.driveId || !this.config.itemId) {
      throw new Error('Microsoft Graph / OneDrive is not connected.');
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.accessToken}`,
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    if (this.config.eTag) {
      headers['If-Match'] = this.config.eTag;
    }

    const resp = await fetch(
      `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(this.config.driveId)}/items/${encodeURIComponent(this.config.itemId)}/content`,
      {
        method: 'PUT',
        headers,
        body: blob,
      }
    );

    if (resp.status === 412) {
      throw new Error(
        '412 Precondition Failed: Cloud OneDrive document changed externally (eTag mismatch). Refresh and re-review before saving.'
      );
    }
    if (!resp.ok) {
      throw new Error(`OneDrive update failed (HTTP ${resp.status}).`);
    }
  }

  async getCurrentMetadata(): Promise<LivingDocument | null> {
    return null;
  }
}

export function getCloudAdaptersStatus(): CloudStorageStatus[] {
  return [
    new FirebaseStorageDocumentAdapter().getStatus(),
    new MicrosoftGraphDocumentAdapter().getStatus(),
  ];
}
