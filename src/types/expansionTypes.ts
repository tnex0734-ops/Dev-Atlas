// Domain contracts for DevAtlas Multi-Domain Intelligence Expansion:
// Design Review Studio, Product Feedback & Competitor Intel, HR Intake, Fair ATS, Prompt-Injection Defence, Vault & Email.

export type DesignReviewDecisionStatus = 'approved' | 'changes-requested' | 'pending' | 'needs-review';
export type ReviewViewportPreset = 'desktop' | 'tablet' | 'mobile';
export type DesignProductionMode = 'connected-route' | 'captured-build' | 'demo-fixture';
export type FigmaAccessState =
  | 'public-embed'
  | 'private-access-required'
  | 'fixture-only'
  | 'missing-node-id'
  | 'invalid-url'
  | 'unavailable';

export interface ParsedFigmaUrl {
  valid: boolean;
  fileType: 'design' | 'file' | 'proto' | 'board' | null;
  fileKey: string;
  fileName: string;
  nodeId?: string; // hyphen-separated for Figma Embed 2.0 (e.g. "5-3")
  restNodeId?: string; // colon-separated for Figma REST API (e.g. "5:3")
  versionId?: string;
  embedUrl: string | null;
  rawUrl: string;
  accessNotice?: string;
  error?: string;
}

export interface ProductionDiscrepancy {
  id: string;
  title: string;
  detail: string;
  severity: 'minor' | 'major' | 'blocker';
}

export interface ProductionPreviewMapping {
  id: string;
  title: string;
  route: string;
  figmaFileKeys: string[];
  nodeIds: string[]; // supports hyphen or colon matching normalized
  mode: DesignProductionMode;
  label: string;
  viewport: { width: number; height: number };
  discrepancies: ProductionDiscrepancy[];
  fixtureComponentKey: 'spotify-mix-mobile' | 'candidate-workspace' | 'streamflow-checkout' | 'generic-route';
}

export interface DesignReviewPin {
  id: string;
  reviewId: string;
  nodeId?: string;
  x: number; // normalized 0..1 relative to content box
  y: number; // normalized 0..1 relative to content box
  viewport: ReviewViewportPreset;
  comment: string;
  severity: 'minor' | 'major' | 'blocker';
  status: 'open' | 'resolved';
  author: string;
  timestamp: string;
  commentOrigin: 'devatless-only' | 'figma-posted';
  linkedTaskId?: string;
}

export interface DesignReviewAuditEvent {
  id: string;
  sessionId: string;
  action: 'approved' | 'changes-requested' | 'pin-added' | 'pin-resolved' | 'link-changed' | 'screenshot-fallback';
  figmaFileKey: string;
  nodeId?: string;
  figmaVersion?: string;
  productionMode: DesignProductionMode;
  productionRoute: string;
  reviewer: string;
  reason?: string;
  timestamp: string;
}

// ── PM Product Feedback & Competitor Intelligence ──

export type FeedbackSourceKind =
  | 'csv-upload'
  | 'csv-demo-fixture'
  | 'app-store-connect'
  | 'google-play-api'
  | 'public-rss'
  | 'reddit-restricted';

export interface FeedbackImportRecord {
  id: string;
  source: string;
  sourceKind: FeedbackSourceKind;
  sourceUrl?: string;
  createdAt: string;
  fetchedAt: string;
  appVersion: string;
  text: string;
  rating?: number;
  language: string;
  contentHash: string;
  expectedDemoTopic?: string;
  aiSuggestedTopic: string;
  humanTopicOverride?: string;
  aiSuggestedSentiment: 'positive' | 'neutral' | 'negative';
  humanSentimentOverride?: 'positive' | 'neutral' | 'negative';
  isDuplicate?: boolean;
  duplicateOfId?: string;
  isSyntheticDemo: boolean;
}

export interface DerivedFeedbackCluster {
  id: string;
  topic: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  avgRating: number | null;
  ratingCount: number;
  records: FeedbackImportRecord[];
  promotedPrdCode?: string;
}

export type CompetitorClaimState = 'confirmed' | 'inferred' | 'uncertain';

export interface CompetitorSourceEntry {
  sourceId: string;
  kind: 'official-changelog' | 'official-release-page' | 'rss-atom' | 'github-releases';
  url: string;
  label: string;
  status: 'source-backed-demo-fixture' | 'live-fetched' | 'configured-idle' | 'paused' | 'rate-limited' | 'error';
  lastCheckedAt?: string;
  robotsPolicyNote: string;
  paused?: boolean;
}

export interface CompetitorUpdateEvent {
  eventId: string;
  competitorId: string;
  competitorName: string;
  publishedAt: string | null;
  capturedAt: string;
  category: string;
  title: string;
  classification: CompetitorClaimState;
  evidenceExcerpt: string;
  previousSnapshotExcerpt?: string;
  currentSnapshotExcerpt?: string;
  contentHash: string;
  sourceUrl: string;
  sourceTitle: string;
  interpretation: string;
  interpretationLabel: string;
  confidence: 'high' | 'medium' | 'low';
  reviewState: 'unreviewed' | 'reviewed' | 'linked-to-insight' | 'dismissed';
  fixtureOnly: boolean;
  linkedInsightId?: string;
  linkedPrdCode?: string;
}

export interface CompetitorWatchlistItem {
  id: string;
  name: string;
  category: string;
  following: boolean;
  digestFrequency: 'daily' | 'weekly' | 'manual';
  sources: CompetitorSourceEntry[];
  events: CompetitorUpdateEvent[];
}

// ── HR Workspace, Intake, Fair ATS, Prompt Injection, Document Vault, Email ──

export type HRCapability =
  | 'hr.jobs.read'
  | 'hr.jobs.manage'
  | 'hr.candidates.read'
  | 'hr.candidates.manage'
  | 'hr.documents.read'
  | 'hr.documents.request'
  | 'hr.documents.upload'
  | 'hr.documents.delete'
  | 'hr.email.draft'
  | 'hr.email.send'
  | 'hr.audit.read';

export type CandidateLifecycleStage =
  | 'Application received'
  | 'Missing information'
  | 'In review'
  | 'Interview'
  | 'Reference / verification'
  | 'Offer'
  | 'Joined / Closed';

export interface HRJobCriterion {
  id: string;
  label: string;
  type: 'must-have' | 'preferred';
  weight: number;
  description: string;
  keywords: string[];
}

export interface HRJobRequisition {
  id: string;
  title: string;
  department: string;
  criteriaVersion: string;
  criteria: HRJobCriterion[];
  requiredDocuments: string[];
  policyNote: string;
  isDemoData: boolean;
}

export interface CandidateChecklistItem {
  docType: string;
  label: string;
  required: boolean;
  status: 'Complete' | 'Missing' | 'Needs review' | 'Not requested';
  requestedAt?: string;
}

export interface HRCandidateRecord {
  candidateId: string;
  tenantId: string;
  name: string;
  email: string;
  jobId: string;
  source: string;
  sourceResponseId?: string;
  submittedAt: string;
  stage: CandidateLifecycleStage;
  shortlistDecision?: 'pending' | 'shortlisted' | 'not-shortlisted';
  status: 'needs-review' | 'incomplete' | 'ready-for-human-review' | 'in-review';
  missingFields: string[];
  missingDocuments: string[];
  checklist: CandidateChecklistItem[];
  answers: Record<string, string>;
  resumeFile?: string;
  resumeText?: string;
  hrNotes: Array<{ id: string; author: string; timestamp: string; text: string }>;
  demoOnly: boolean;
}

export type ATSEvidenceState =
  | 'found'
  | 'partial'
  | 'not-found-in-submitted-material'
  | 'human-review-needed';

export interface CriterionEvidenceResult {
  criterionId: string;
  criterionLabel: string;
  criterionType: 'must-have' | 'preferred';
  state: ATSEvidenceState;
  excerpt?: string;
  location?: string;
  extractedFact: string;
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
  humanOverrideState?: ATSEvidenceState;
  humanOverrideNote?: string;
}

export interface CandidateFitAssessment {
  candidateId: string;
  jobId: string;
  criteriaVersion: string;
  evaluatedAt: string;
  summaryBucket:
    | 'Meets configured must-haves — HR review'
    | 'Some criteria need verification'
    | 'Information incomplete';
  results: CriterionEvidenceResult[];
  excludedAttributesNotice: string;
  sanitizedSchemaVersion: string;
}

export type InjectionDisposition =
  | 'needs-review'
  | 'confirmed-indicator'
  | 'false-positive'
  | 'resolved';

export type InjectionRiskLevel = 'none' | 'low' | 'medium' | 'high';

export interface ResumeSecurityFinding {
  id: string;
  candidateId: string;
  fileName: string;
  riskLevel: InjectionRiskLevel;
  indicators: string[];
  hiddenContentSignals: string[];
  exactExcerpt: string;
  location: string;
  detectionMethod: string;
  detectorVersion: string;
  uncertaintyNote: string;
  disposition: InjectionDisposition;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote?: string;
  // Strictly isolated from CandidateFitAssessment!
}

export interface CandidateVaultDocument {
  id: string;
  candidateId: string;
  tenantId: string;
  docType: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  version: number;
  scanStatus: 'pending' | 'clean-static-check' | 'quarantined' | 'failed';
  storageMode: 'demo-local-only' | 'firebase-storage-private';
  uploadedAt: string;
  uploadedBy: string;
  demoOnly: boolean;
}

export interface CandidateUploadInvite {
  token: string;
  candidateId: string;
  tenantId: string;
  docType: string;
  expiresAt: string;
  used: boolean;
  createdBy: string;
}

export interface CandidateEmailMessage {
  id: string;
  batchId: string;
  candidateId: string;
  candidateName: string;
  toEmail: string;
  templateId: string;
  isRejectionTemplate: boolean;
  subject: string;
  body: string;
  idempotencyKey: string;
  status: 'draft' | 'approved' | 'queued' | 'sent' | 'failed' | 'cancelled';
  provider: 'simulated-demo-outbox' | 'gmail-api' | 'microsoft-graph';
  providerMessageId?: string;
  error?: string;
  updatedAt: string;
}

export interface HRAuditEvent {
  id: string;
  tenantId: string;
  actor: string;
  actorRole: string;
  category: 'intake' | 'vault' | 'ats-fit' | 'security-scan' | 'email' | 'privacy';
  action: string;
  targetId?: string;
  detail: string;
  timestamp: string;
}
