// Typed domain contracts for Devatless Google Docs & Google Drive DOCX Living Documentation sync.
// Extends (without breaking) existing src/types/livingDocs.ts contracts.

export const GOOGLE_DOCS_MIME_TYPE = 'application/vnd.google-apps.document';
export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type ExternalDocumentProviderKind =
  | 'google-docs'
  | 'google-drive-docx'
  | 'local-demo';

export type DocumentUpdateMode = 'append-meeting-update' | 'update-existing-sections';

export type MeetingOutcomeCategory =
  | 'executive_summary'
  | 'confirmed_decision'
  | 'architecture_change'
  | 'new_requirement'
  | 'action_item'
  | 'api_change'
  | 'security_discussion'
  | 'incident_fix'
  | 'unresolved_question'
  | 'future_commitment';

export type MeetingOutcomeStatus =
  | 'confirmed'
  | 'proposed'
  | 'deferred'
  | 'rejected'
  | 'unresolved';

export type SyncLifecycleStatus =
  | 'prepared'
  | 'awaiting-approval'
  | 'approved'
  | 'syncing'
  | 'published'
  | 'failed'
  | 'conflict'
  | 'rolled-back';

export interface SectionMappingEntry {
  category: MeetingOutcomeCategory;
  label: string;
  targetSection: string;
}

export interface GoogleDocSection {
  heading: string;
  normalizedHeading: string;
  level: number;
  startIndex: number;
  endIndex: number;
  contentPreview: string;
}

export interface LinkedDocument {
  id: string;
  projectId: string;
  meetingId: string;
  provider: ExternalDocumentProviderKind;
  externalFileId: string;
  name: string;
  mimeType: string;
  documentUrl: string;
  ownerName?: string;
  ownerEmail?: string;
  connectedAccountHint?: string;
  permissionStatus: 'can-edit' | 'view-only' | 'denied' | 'unknown' | 'local-demo';
  connectionId?: string;
  sectionMapping: SectionMappingEntry[];
  updateMode: DocumentUpdateMode;
  lastKnownRevision: string;
  lastModifiedTime?: string;
  eTag?: string;
  syncStatus: SyncLifecycleStatus;
  sections?: GoogleDocSection[];
  liveTextContent?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingOutcome {
  id: string;
  meetingId: string;
  category: MeetingOutcomeCategory;
  title: string;
  content: string;
  status: MeetingOutcomeStatus;
  sourceEvidence: string;
  segmentId?: string;
  speakerId?: string;
  speakerName?: string;
  timestamp?: string;
  confidenceState: 'supported' | 'partially_supported' | 'needs_clarification' | 'conflicting';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface DocumentUpdateProposal {
  id: string;
  linkedDocumentId: string;
  meetingId: string;
  meetingCode: string;
  category: MeetingOutcomeCategory;
  title: string;
  rationale: string;
  targetSection: string;
  operation: 'append_after_heading' | 'create_section' | 'append_meeting_update';
  originalContent: string;
  proposedContent: string;
  editedContent?: string;
  originalContentHash: string;
  baseRevision: string;
  evidenceRefs: Array<{
    segmentId: string;
    speaker?: string;
    timestamp: string;
    quote: string;
  }>;
  uncertaintyNote?: string;
  outcomeStatus: MeetingOutcomeStatus;
  status: 'awaiting-approval' | 'approved' | 'rejected' | 'published' | 'conflict' | 'failed';
  selected: boolean;
  approvedBy?: string;
  approvedAt?: string;
  approvalRevision: number;
}

export interface DocumentSyncEvent {
  id: string;
  projectId: string;
  meetingId: string;
  linkedDocumentId: string;
  proposalId: string;
  idempotencyKey: string;
  actorUid: string;
  actorName?: string;
  provider: ExternalDocumentProviderKind;
  externalRevisionBefore: string;
  externalRevisionAfter?: string;
  providerResponseSummary?: string;
  verificationStatus: 'verified' | 'unverified' | 'not-applicable-demo' | 'failed';
  status: SyncLifecycleStatus;
  error?: string;
  createdAt: string;
}

export interface GoogleOAuthStatus {
  configured: boolean;
  connected: boolean;
  provider: 'google-workspace-api' | 'unconfigured';
  accountHint: string | null;
  autoRefreshEnabled: boolean;
  scopes: string[];
  reason: string;
}

export interface RemoteDocumentMetadata {
  fileId: string;
  name: string;
  mimeType: string;
  provider: ExternalDocumentProviderKind;
  webViewLink: string;
  ownerName?: string;
  ownerEmail?: string;
  modifiedTime?: string;
  headRevisionId?: string;
  eTag?: string;
  canEdit: boolean;
  permissionStatus: 'can-edit' | 'view-only' | 'denied' | 'unknown';
}

export interface DocumentReadResult {
  revisionId: string;
  eTag?: string;
  mimeType: string;
  textContent: string;
  sections: GoogleDocSection[];
  rawDocJson?: Record<string, unknown>;
  binaryBase64?: string;
}

export interface DocumentWriteRequest {
  linkedDocument: LinkedDocument;
  proposals: DocumentUpdateProposal[];
  meetingTitle: string;
  meetingCode: string;
  meetingDate: string;
  approverName: string;
  approverUid: string;
  idempotencyKey: string;
  expectedRevision: string;
  formattedUpdateText: string;
  humanConfirmed: boolean;
}

export interface DocumentWriteResult {
  success: boolean;
  conflict?: boolean;
  newRevisionId?: string;
  verified: boolean;
  verificationSummary: string;
  providerResponseSummary?: string;
  updatedTextContent?: string;
  updatedSections?: GoogleDocSection[];
  error?: string;
}

export interface DocumentProvider {
  readonly kind: ExternalDocumentProviderKind;
  getMetadata(fileId: string, documentUrl: string): Promise<RemoteDocumentMetadata>;
  readDocument(fileId: string): Promise<DocumentReadResult>;
  applyApprovedUpdates(request: DocumentWriteRequest): Promise<DocumentWriteResult>;
}
