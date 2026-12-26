// Domain contracts for DevAtlas Living Docs
// Ties meeting outcomes, transcript evidence, human approvals, and actual versioned DOCX updates together.

export type DocumentStorageMode =
  | 'indexeddb-local-demo'
  | 'filesystem-handle'
  | 'microsoft-graph'
  | 'firebase-storage';

export type DocumentProposalKind =
  | 'confirmed_decision'
  | 'requirement'
  | 'technical_change'
  | 'operational_update'
  | 'meeting_record'
  | 'action_item'
  | 'unresolved_question';

export type DocumentProposalStatus =
  | 'draft'
  | 'needs_review'
  | 'approved'
  | 'rejected'
  | 'stale'
  | 'synced'
  | 'sync_failed';

export type DocumentPatchOperation =
  | 'append_after_heading'
  | 'replace_anchored_paragraph'
  | 'append_meeting_record';

export interface TranscriptEvidenceRef {
  segmentId: string;
  speaker: string;
  timestamp: string;
  quote: string;
}

export interface DocxAnchorInfo {
  id: string;
  kind: 'bookmark' | 'content-control' | 'heading';
  label: string;
  normalizedLabel: string;
  level?: number;
  paragraphIndex: number;
  isUnique: boolean;
  sampleParagraphText?: string;
  sampleParagraphHash?: string;
}

export interface DocxInspectionResult {
  valid: boolean;
  fileName: string;
  byteSize: number;
  sha256: string;
  partNames: string[];
  anchors: DocxAnchorInfo[];
  headings: DocxAnchorInfo[];
  documentText: string;
  warnings: string[];
  error?: string;
}

export interface LivingDocument {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  storageMode: DocumentStorageMode;
  currentRevision: number;
  currentSha256: string;
  byteSize: number;
  createdAt: string;
  updatedAt: string;
  linkedMeetingIds: string[];
  anchors?: DocxAnchorInfo[];
  documentKind?: 'meeting-report' | 'existing-handbook';
  sourceFingerprint?: string;
  isDemoData?: boolean;
  cloud?: {
    provider: 'microsoft-graph';
    driveId: string;
    itemId: string;
    webUrl?: string;
    eTag: string;
  };
}

export interface DocumentChangeProposal {
  id: string;
  projectId: string;
  meetingId: string;
  meetingCode: string;
  documentId: string;
  documentFileName: string;
  kind: DocumentProposalKind;
  title: string;
  rationale: string;
  targetHeading: string;
  targetAnchorId?: string;
  operation: DocumentPatchOperation;
  expectedDocumentRevision: number;
  expectedDocumentSha256: string;
  expectedCurrentText?: string;
  expectedParagraphHash?: string;
  proposedText: string;
  editedText?: string;
  selectedForSync?: boolean;
  evidence: TranscriptEvidenceRef[];
  evidenceState: 'supported' | 'partially_supported' | 'conflicting' | 'no_evidence';
  conflictNote?: string;
  status: DocumentProposalStatus;
  reviewedBy?: string;
  reviewerRole?: string;
  reviewedAt?: string;
  reviewerNote?: string;
  syncId: string;
}

export interface DocumentRevision {
  id: string;
  documentId: string;
  revision: number;
  sha256: string;
  byteSize: number;
  blobKey: string;
  sourceMeetingId?: string;
  sourceMeetingCode?: string;
  proposalIds: string[];
  approvedBy: string;
  reviewerRole?: string;
  approvedAt: string;
  storageMode: DocumentStorageMode;
  status: 'current' | 'superseded';
  summaryNote?: string;
}

export interface DocumentAuditEvent {
  id: string;
  projectId: string;
  documentId: string;
  meetingId: string;
  proposalId: string;
  actorUserId: string;
  actorRole?: string;
  action:
    | 'document_linked'
    | 'proposal_edited'
    | 'proposal_approved'
    | 'proposal_rejected'
    | 'document_synced'
    | 'revision_restored'
    | 'sync_conflict'
    | 'sync_failed';
  timestamp: string;
  beforeSha256?: string;
  afterSha256?: string;
  revision?: number;
  detail?: string;
}

export interface DocxPatchOperationInput {
  proposalId: string;
  meetingCode: string;
  meetingTitle?: string;
  meetingDate?: string;
  reviewerName: string;
  reviewerRole: string;
  targetHeading: string;
  targetAnchorId?: string;
  operation: DocumentPatchOperation;
  expectedCurrentText?: string;
  expectedParagraphHash?: string;
  finalText: string;
  syncId: string;
  allowCreateUpdatesSection?: boolean;
}

export interface DocxPatchResult {
  blob: Blob;
  bytes: Uint8Array;
  sha256: string;
  byteSize: number;
  insertedText: string[];
  appliedProposalIds: string[];
  skippedSyncIds: string[];
  sourceRevision: number;
  idempotencyMarkers: string[];
}

export type SyncStage =
  | 'idle'
  | 'validating-source'
  | 'applying-changes'
  | 'verifying-package'
  | 'saving-revision'
  | 'refreshing-preview'
  | 'completed'
  | 'failed'
  | 'conflict';

export interface DocumentStorageAdapter {
  readonly mode: DocumentStorageMode;
  read(documentId: string, revision?: number): Promise<Blob>;
  writeNewRevision(documentId: string, revision: number, blob: Blob, sha256: string): Promise<void>;
  getCurrentMetadata(documentId: string): Promise<LivingDocument | null>;
}
