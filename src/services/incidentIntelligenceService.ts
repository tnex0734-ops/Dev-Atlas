// Incident Intelligence aggregator unifying QA failures, security findings, bugs,
// and runtime incidents into one lifecycle without altering or discarding legacy data.

import {
  BugItem,
  IncidentItem,
  QATestCase,
  SecurityEvidence,
  SecurityFinding,
} from '../types';
import {
  IncidentLifecycleStage,
  IncidentPreventiveAction,
  IncidentRecord,
  IncidentTimelineEntry,
} from '../types/incidentTypes';

function mapSecuritySeverity(sev: SecurityFinding['severity']): IncidentRecord['severity'] {
  return sev === 'info' ? 'low' : sev;
}

function mapBugSeverity(sev: BugItem['severity']): IncidentRecord['severity'] {
  if (sev.includes('P0')) return 'critical';
  if (sev.includes('P1')) return 'high';
  if (sev.includes('P2')) return 'medium';
  return 'low';
}

function mapIncidentSeverity(sev: IncidentItem['severity']): IncidentRecord['severity'] {
  if (sev.startsWith('P0')) return 'critical';
  if (sev.startsWith('P1')) return 'high';
  return 'medium';
}

function mapSecurityStage(status: SecurityFinding['status']): IncidentLifecycleStage {
  switch (status) {
    case 'verified-fixed':
    case 'accepted-risk':
      return 'resolved';
    case 'ready-for-retest':
      return 'awaiting-retest';
    case 'fix-in-progress':
      return 'remediating';
    case 'triaged':
      return 'investigating';
    case 'open':
    default:
      return 'signal';
  }
}

export interface IncidentHumanOverride {
  confirmedRootCause?: {
    summary: string;
    verifiedBy: string;
    verifiedAt: string;
  };
  preventiveActions?: IncidentPreventiveAction[];
  retestNote?: string;
}

export function buildUnifiedIncidents(params: {
  incidents: IncidentItem[];
  securityFindings: SecurityFinding[];
  securityEvidence: SecurityEvidence[];
  bugs: BugItem[];
  qaTestCases: QATestCase[];
  overrides?: Record<string, IncidentHumanOverride>;
}): IncidentRecord[] {
  const records: IncidentRecord[] = [];
  const overrides = params.overrides || {};

  // 1. Runtime & Operational Incidents
  for (const inc of params.incidents) {
    const id = `inc-ops-${inc.id}`;
    const ov = overrides[id];
    const stage: IncidentLifecycleStage =
      inc.status === 'Resolved'
        ? 'resolved'
        : inc.status === 'Mitigated'
        ? 'awaiting-retest'
        : 'investigating';

    const timeline: IncidentTimelineEntry[] = [
      {
        id: `${id}-tl-1`,
        timestamp: inc.startedAt,
        kind: 'signal',
        title: `Incident reported (${inc.severity})`,
        detail: `${inc.affectedUsersCount.toLocaleString()} affected user(s) reported.`,
      },
    ];
    if (inc.resolvedAt) {
      timeline.push({
        id: `${id}-tl-2`,
        timestamp: inc.resolvedAt,
        kind: 'retest',
        title: 'Incident resolved',
        detail: inc.rootCause,
      });
    }

    records.push({
      id,
      code: inc.incidentCode,
      title: inc.title,
      description: inc.rootCause,
      category: 'Runtime',
      sourceType: 'incident',
      sourceId: inc.id,
      severity: mapIncidentSeverity(inc.severity),
      affectedArea: 'Production Service',
      affectedUsersCount: inc.affectedUsersCount,
      firstObserved: inc.startedAt,
      lastObserved: inc.resolvedAt,
      stage,
      rawStatus: inc.status,
      confirmedRootCause:
        ov?.confirmedRootCause ||
        (inc.status === 'Resolved'
          ? {
              summary: inc.rootCause,
              verifiedBy: 'Operations SRE Record',
              verifiedAt: inc.resolvedAt || inc.startedAt,
            }
          : undefined),
      suspectedCauseHypothesis:
        inc.status !== 'Resolved'
          ? {
              summary: inc.rootCause,
              confidenceNote: 'Initial investigation note — awaiting human verification.',
              supportingEvidence: [`${inc.affectedUsersCount} affected user(s) observed.`],
              counterEvidence: [],
            }
          : undefined,
      verification: {
        retestStatus: inc.status === 'Resolved' ? 'passed' : 'not-run',
        verifiedAt: inc.resolvedAt,
      },
      preventiveActions: ov?.preventiveActions || [
        {
          id: `${id}-prev-1`,
          kind: 'runbook',
          text: 'Document post-incident mitigation and alert threshold in maintenance runbook.',
          done: inc.status === 'Resolved',
        },
      ],
      timeline,
      evidenceLinks: [
        { label: 'Production Incidents Log', section: 'incidents', entityId: inc.id },
        ...(inc.linkedClusterId
          ? [{ label: 'Related Problem Cluster', section: 'bugs' as const }]
          : []),
      ],
      isDemoData: true,
    });
  }

  // 2. Security Findings
  for (const f of params.securityFindings) {
    const id = `inc-sec-${f.id}`;
    const ov = overrides[id];
    const evidenceItems = params.securityEvidence.filter((e) => e.findingId === f.id);
    const stage = mapSecurityStage(f.status);

    const timeline: IncidentTimelineEntry[] = [
      {
        id: `${id}-tl-1`,
        timestamp: f.discoveredAt,
        kind: 'signal',
        title: `Security finding logged (${f.category})`,
        detail: `${f.affectedTarget}${f.affectedFile ? ` — ${f.affectedFile}${f.affectedLine ? `:${f.affectedLine}` : ''}` : ''}`,
      },
      ...evidenceItems.map((ev) => ({
        id: `${id}-ev-${ev.id}`,
        timestamp: ev.capturedAt,
        kind: 'evidence' as const,
        title: `${ev.title} (${ev.source})`,
        detail: ev.content.slice(0, 180),
      })),
    ];

    if (f.verifiedAt) {
      timeline.push({
        id: `${id}-tl-ver`,
        timestamp: f.verifiedAt,
        kind: 'retest',
        title: `Verification completed (${f.status})`,
        detail: ov?.retestNote || 'Retest passed against updated target.',
      });
    }

    records.push({
      id,
      code: f.findingCode,
      title: f.title,
      description: f.description,
      category: 'Security',
      sourceType: 'security',
      sourceId: f.id,
      severity: mapSecuritySeverity(f.severity),
      affectedArea: f.affectedFile || f.affectedEndpoint || f.affectedTarget,
      firstObserved: f.discoveredAt,
      lastObserved: f.verifiedAt || f.fixedAt,
      stage,
      rawStatus: f.status,
      suspectedCauseHypothesis: {
        summary: f.impact,
        confidenceNote: `Confidence: ${f.confidence}${f.cwe ? ` • ${f.cwe}` : ''}`,
        supportingEvidence: evidenceItems.map((e) => `${e.title}: ${e.content.slice(0, 120)}`),
        counterEvidence: [],
      },
      confirmedRootCause: ov?.confirmedRootCause,
      remediation: {
        steps: f.remediation,
        owner: f.assignedTo,
        status:
          f.status === 'verified-fixed'
            ? 'applied'
            : f.status === 'fix-in-progress' || f.status === 'ready-for-retest'
            ? 'in-progress'
            : 'pending',
        linkedTaskCode: f.relatedTaskId,
      },
      verification: {
        retestStatus: f.status === 'verified-fixed' ? 'passed' : 'not-run',
        verifiedAt: f.verifiedAt,
        evidenceNote: ov?.retestNote,
      },
      preventiveActions: ov?.preventiveActions || [
        {
          id: `${id}-prev-1`,
          kind: 'guardrail',
          text: f.remediation,
          owner: f.assignedTo,
          done: f.status === 'verified-fixed',
          linkedTaskCode: f.relatedTaskId,
        },
      ],
      timeline,
      evidenceLinks: [
        { label: 'Security Center', section: 'security', entityId: f.id },
        ...(f.relatedTaskId ? [{ label: `Task ${f.relatedTaskId}`, section: 'tasks' as const }] : []),
      ],
      isDemoData: true,
    });
  }

  // 3. Bug Tracker Defects
  for (const bug of params.bugs) {
    const id = `inc-bug-${bug.id}`;
    const ov = overrides[id];
    const stage: IncidentLifecycleStage =
      bug.status === 'Verified Resolved'
        ? 'resolved'
        : bug.status === 'Fix in PR'
        ? 'awaiting-retest'
        : bug.status === 'Triaged'
        ? 'investigating'
        : 'signal';

    records.push({
      id,
      code: bug.bugCode,
      title: bug.title,
      description: `Defect in ${bug.relatedFeature} (origin version ${bug.originVersion})${
        bug.isFigmaMismatch ? ' — flagged as Figma design mismatch' : ''
      }.`,
      category: 'QA',
      sourceType: 'bug',
      sourceId: bug.id,
      severity: mapBugSeverity(bug.severity),
      affectedArea: bug.relatedFeature,
      firstObserved: bug.detectedAt,
      stage,
      rawStatus: bug.status,
      suspectedCauseHypothesis: {
        summary: `Defect observed on ${bug.originVersion} in ${bug.relatedFeature}. Needs human root-cause verification.`,
        confidenceNote: 'Derived from bug ticket metadata.',
        supportingEvidence: [`Reported by ${bug.reporter}`],
        counterEvidence: [],
      },
      confirmedRootCause: ov?.confirmedRootCause,
      remediation: {
        steps:
          bug.status === 'Fix in PR'
            ? 'Fix submitted in PR; awaiting QA verification.'
            : 'Assign and implement defect fix.',
        owner: bug.assignee,
        status:
          bug.status === 'Verified Resolved'
            ? 'applied'
            : bug.status === 'Fix in PR'
            ? 'in-progress'
            : 'pending',
      },
      verification: {
        retestStatus: bug.status === 'Verified Resolved' ? 'passed' : 'not-run',
      },
      preventiveActions: ov?.preventiveActions || [
        {
          id: `${id}-prev-1`,
          kind: 'regression-test',
          text: `Add regression assertion covering "${bug.title}" in ${bug.relatedFeature}.`,
          owner: bug.assignee,
          done: bug.status === 'Verified Resolved',
        },
      ],
      timeline: [
        {
          id: `${id}-tl-1`,
          timestamp: bug.detectedAt,
          kind: 'signal',
          title: `Bug ${bug.bugCode} logged (${bug.severity})`,
          detail: `Reporter: ${bug.reporter} • Assignee: ${bug.assignee}`,
        },
      ],
      evidenceLinks: [{ label: 'Bug Tracker', section: 'bugs', entityId: bug.id }],
      isDemoData: true,
    });
  }

  // 4. Failing / Blocked QA Test Cases
  for (const tc of params.qaTestCases.filter((t) => t.status === 'Failed' || t.status === 'Blocked')) {
    const id = `inc-qa-${tc.id}`;
    const ov = overrides[id];

    records.push({
      id,
      code: tc.testCode,
      title: `${tc.status} Test: ${tc.title}`,
      description: tc.errorMessage || `${tc.type} mapped to ${tc.requirementCode} is ${tc.status}.`,
      category: 'QA',
      sourceType: 'qa-test',
      sourceId: tc.id,
      severity: tc.status === 'Failed' ? 'high' : 'medium',
      affectedArea: tc.requirementCode,
      firstObserved: tc.lastRun,
      stage: 'signal',
      rawStatus: tc.status,
      suspectedCauseHypothesis: {
        summary: tc.errorMessage || 'Test failure awaiting root-cause triage.',
        confidenceNote: `Observed in ${tc.type} (${tc.durationMs}ms).`,
        supportingEvidence: tc.errorMessage ? [tc.errorMessage] : [],
        counterEvidence: [],
      },
      confirmedRootCause: ov?.confirmedRootCause,
      remediation: {
        steps: 'Investigate failing test assertion and fix underlying regression or test fixture.',
        owner: tc.assignedQA,
        status: 'pending',
      },
      verification: {
        retestStatus: tc.status === 'Failed' ? 'failed' : 'not-run',
        verifiedAt: tc.lastRun,
      },
      preventiveActions: ov?.preventiveActions || [
        {
          id: `${id}-prev-1`,
          kind: 'regression-test',
          text: `Re-run ${tc.testCode} in CI gate once remediation is applied.`,
          owner: tc.assignedQA,
          done: false,
        },
      ],
      timeline: [
        {
          id: `${id}-tl-1`,
          timestamp: tc.lastRun,
          kind: 'signal',
          title: `${tc.testCode} ${tc.status}`,
          detail: tc.errorMessage || `${tc.type} assigned to ${tc.assignedQA}.`,
        },
      ],
      evidenceLinks: [
        { label: 'Acceptance Test Matrix', section: 'qa-status', entityId: tc.id },
        { label: 'Release Readiness', section: 'release-readiness' },
      ],
      isDemoData: true,
    });
  }

  return records;
}

/**
 * Purely data-backed actionable counts — zero invented MTTR or risk scores.
 */
export function computeActionableIncidentStats(records: IncidentRecord[]) {
  const open = records.filter((r) => r.stage !== 'resolved');
  const lackingConfirmedCause = open.filter((r) => !r.confirmedRootCause);
  const lackingRetest = open.filter(
    (r) => r.verification?.retestStatus !== 'passed'
  );
  const openPreventionCount = records.reduce(
    (sum, r) => sum + r.preventiveActions.filter((p: IncidentPreventiveAction) => !p.done).length,
    0
  );

  // Detect recurring affected areas (>1 record on the same affected area)
  const areaCounts = new Map<string, number>();
  records.forEach((r) => {
    const key = r.affectedArea.trim();
    if (key) areaCounts.set(key, (areaCounts.get(key) || 0) + 1);
  });
  const recurringAreas = Array.from(areaCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([area, count]) => ({ area, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: records.length,
    openCount: open.length,
    lackingConfirmedCauseCount: lackingConfirmedCause.length,
    lackingRetestCount: lackingRetest.length,
    openPreventionCount,
    recurringAreas,
  };
}
