// Canonical Incident Intelligence types connecting QA failures, security findings,
// runtime incidents, bugs, and deployment regressions into one unified lifecycle.

export type IncidentCategory =
  | 'QA'
  | 'Security'
  | 'Runtime'
  | 'Deployment'
  | 'Integration'
  | 'Other';

export type IncidentLifecycleStage =
  | 'signal'
  | 'investigating'
  | 'remediating'
  | 'awaiting-retest'
  | 'verified'
  | 'resolved';

export interface IncidentTimelineEntry {
  id: string;
  timestamp: string;
  kind: 'signal' | 'evidence' | 'hypothesis' | 'root-cause' | 'remediation' | 'retest' | 'prevention';
  title: string;
  detail: string;
  actor?: string;
  isAIHypothesis?: boolean;
}

export interface IncidentPreventiveAction {
  id: string;
  kind: 'regression-test' | 'alert' | 'guardrail' | 'runbook' | 'documentation';
  text: string;
  owner?: string;
  done: boolean;
  linkedTaskCode?: string;
}

export interface IncidentRecord {
  id: string;
  code: string; // INC-*, SEC-*, BUG-*, TC-*
  title: string;
  description: string;
  category: IncidentCategory;
  sourceType: 'incident' | 'security' | 'bug' | 'qa-test';
  sourceId: string;
  severity?: 'critical' | 'high' | 'medium' | 'low';
  affectedArea: string;
  affectedUsersCount?: number;
  firstObserved?: string;
  lastObserved?: string;
  stage: IncidentLifecycleStage;
  rawStatus: string;
  // Separation of AI hypothesis vs Human-verified root cause
  suspectedCauseHypothesis?: {
    summary: string;
    confidenceNote: string;
    supportingEvidence: string[];
    counterEvidence: string[];
  };
  confirmedRootCause?: {
    summary: string;
    verifiedBy: string;
    verifiedAt: string;
  };
  remediation?: {
    steps: string;
    owner?: string;
    status: 'pending' | 'in-progress' | 'applied';
    linkedTaskCode?: string;
  };
  verification?: {
    retestStatus: 'not-run' | 'passed' | 'failed';
    verifiedAt?: string;
    evidenceNote?: string;
  };
  preventiveActions: IncidentPreventiveAction[];
  timeline: IncidentTimelineEntry[];
  evidenceLinks: Array<{
    label: string;
    section: 'security' | 'bugs' | 'qa-status' | 'incidents' | 'tasks' | 'decisions' | 'releases' | 'release-readiness';
    entityId?: string;
  }>;
  relatedMemoryEventId?: string;
  isDemoData?: boolean;
}
