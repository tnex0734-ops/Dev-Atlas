// Builds strict, data-backed "Needs attention" card models for the 6 specialist roles.
// Never invents counts, owners, due dates, severities, or progress percentages.

import {
  BugItem,
  ContextBlock,
  DesignReviewThread,
  DesignValidationSession,
  DevTask,
  FeedbackItem,
  FigmaFrameSpec,
  IncidentItem,
  MaintenanceTask,
  NavSection,
  ProblemCluster,
  ProductRequirement,
  ProjectDecision,
  ProjectMeeting,
  QATestCase,
  ReleaseItem,
  ReleaseReadinessCheck,
  RoleType,
  SandboxBuild,
  SecondBrainNote,
  SecurityFinding,
  SprintFeature,
  UXFinding,
} from '../types';

export type SpecialistRoleType = Exclude<RoleType, 'all' | 'hr'>;

export type ActionVisualAssetKey =
  | 'product-feedback-flow'
  | 'design-validation-pins'
  | 'developer-dependency-map'
  | 'qa-test-matrix'
  | 'operations-incident-timeline'
  | 'memory-provenance-lineage';

export interface NeedsAttentionItem {
  id: string;
  code?: string;
  title: string;
  reason: string;
  severity?: 'critical' | 'high' | 'medium' | 'low';
  statusLabel?: string;
  owner?: string;
  date?: string;
  targetSection: NavSection;
}

export interface RoleActionCardModel {
  role: SpecialistRoleType;
  title: string;
  explanation: string;
  primaryCtaLabel: string;
  primaryCtaSection: NavSection;
  visualAsset: ActionVisualAssetKey;
  visualTitle: string;
  items: NeedsAttentionItem[];
  emptyHeadline: string;
  emptyDescription: string;
  emptyActionLabel: string;
  emptyActionSection: NavSection;
}

export interface ActionCenterProjectState {
  feedback: FeedbackItem[];
  problemClusters: ProblemCluster[];
  prds: ProductRequirement[];
  validationSessions: DesignValidationSession[];
  uxFindings: UXFinding[];
  designReviews: DesignReviewThread[];
  figmaSpecs: FigmaFrameSpec[];
  devTasks: DevTask[];
  sprintFeatures: SprintFeature[];
  sandboxBuilds: SandboxBuild[];
  decisions: ProjectDecision[];
  qaTestCases: QATestCase[];
  bugs: BugItem[];
  securityFindings: SecurityFinding[];
  readinessChecks: ReleaseReadinessCheck[];
  incidents: IncidentItem[];
  releases: ReleaseItem[];
  maintenanceTasks: MaintenanceTask[];
  secondBrainNotes: SecondBrainNote[];
  meetings: ProjectMeeting[];
  contextBlocks: ContextBlock[];
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  P0: 0,
  high: 1,
  P1: 1,
  medium: 2,
  P2: 2,
  low: 3,
};

function sortBySeverity<T extends { severity?: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => (SEVERITY_ORDER[a.severity || ''] ?? 99) - (SEVERITY_ORDER[b.severity || ''] ?? 99)
  );
}

export function buildRoleNeedsAttentionData(
  role: SpecialistRoleType,
  state: ActionCenterProjectState
): RoleActionCardModel {
  switch (role) {
    case 'pm': {
      const items: NeedsAttentionItem[] = [];

      // 1. Open critical/high problem clusters needing promotion or review
      sortBySeverity(
        (state.problemClusters || []).filter((c) => c.status !== 'resolved')
      ).forEach((cluster) => {
        items.push({
          id: `pm-cluster-${cluster.id}`,
          title: cluster.title,
          reason: `${cluster.userCount} user report(s) in ${cluster.productArea} (${cluster.status})`,
          severity: cluster.severity,
          statusLabel: cluster.status,
          owner: cluster.owner || undefined,
          date: cluster.latestOccurrence || undefined,
          targetSection: 'user-issues',
        });
      });

      // 2. Negative feedback not yet resolved/linked cleanly
      (state.feedback || [])
        .filter((f) => f.sentiment === 'negative')
        .slice(0, 2)
        .forEach((fb) => {
          items.push({
            id: `pm-fb-${fb.id}`,
            title: fb.aiKeyTakeaway || fb.comment.slice(0, 72),
            reason: `From ${fb.source} (${fb.platform})`,
            severity: fb.severity,
            statusLabel: fb.productArea || 'Feedback triage',
            date: fb.date || undefined,
            targetSection: 'feedback',
          });
        });

      // 3. Requirements in Discovery or Ready for QA
      (state.prds || [])
        .filter((p) => p.stage === 'Discovery' || p.stage === 'Ready for QA')
        .forEach((prd) => {
          items.push({
            id: `pm-prd-${prd.id}`,
            code: prd.reqCode,
            title: prd.title,
            reason: `Requirement currently in stage: ${prd.stage}`,
            severity: prd.priority === 'P0' ? 'critical' : prd.priority === 'P1' ? 'high' : 'medium',
            statusLabel: prd.stage,
            owner: prd.leadPM || undefined,
            date: prd.lastUpdated || undefined,
            targetSection: 'requirements',
          });
        });

      return {
        role: 'pm',
        title: 'Product decisions & feedback awaiting triage',
        explanation:
          'High-signal customer feedback, unresolved problem clusters, and requirements waiting for a product call.',
        primaryCtaLabel: 'Review feedback',
        primaryCtaSection: 'feedback',
        visualAsset: 'product-feedback-flow',
        visualTitle: 'Feedback signals flowing into problem clusters and requirements',
        items: sortBySeverity(items).slice(0, 3),
        emptyHeadline: 'No urgent product triage items',
        emptyDescription:
          'All tracked feedback clusters and active PRDs are up to date. Review recent roadmap milestones or meeting outcomes.',
        emptyActionLabel: 'Review roadmap',
        emptyActionSection: 'roadmap',
      };
    }

    case 'designer': {
      const items: NeedsAttentionItem[] = [];

      // 1. Validation sessions with unresolved visual discrepancy pins
      (state.validationSessions || []).forEach((session) => {
        const unresolvedPins = session.annotations.filter((a) => !a.resolved);
        if (unresolvedPins.length > 0 || session.status !== 'Approved') {
          items.push({
            id: `des-val-${session.id}`,
            title: session.screenName || session.featureTitle,
            reason:
              unresolvedPins.length > 0
                ? `${unresolvedPins.length} unresolved spec discrepancy pin(s) vs Figma`
                : `Validation status: ${session.status}`,
            severity: unresolvedPins.length >= 2 ? 'high' : 'medium',
            statusLabel: session.status,
            owner: session.designer || undefined,
            date: session.history[0]?.date || undefined,
            targetSection: 'validation',
          });
        }
      });

      // 2. Open design reviews awaiting sign-off
      (state.designReviews || [])
        .filter((rev) => rev.status !== 'Resolved')
        .forEach((rev) => {
          items.push({
            id: `des-rev-${rev.id}`,
            title: rev.component || rev.title,
            reason: rev.comments[0]?.text || `Design review status: ${rev.status}`,
            severity: 'medium',
            statusLabel: rev.status,
            owner: rev.author || undefined,
            date: rev.lastActivity || undefined,
            targetSection: 'reviews',
          });
        });

      // 3. UX usability findings
      (state.uxFindings || [])
        .filter((u) => u.severity === 'Critical Blocker' || u.severity === 'High Friction')
        .forEach((u) => {
          items.push({
            id: `des-ux-${u.id}`,
            code: u.findingCode,
            title: u.title,
            reason: `${u.affectedFlow}: ${u.recommendedFix}`,
            severity: u.severity === 'Critical Blocker' ? 'critical' : 'high',
            statusLabel: u.severity,
            targetSection: 'findings',
          });
        });

      return {
        role: 'designer',
        title: 'Design alignment & validation pins',
        explanation:
          'Figma-to-live UI discrepancies, open component reviews, and usability findings waiting for design sign-off.',
        primaryCtaLabel: 'Open validation',
        primaryCtaSection: 'validation',
        visualAsset: 'design-validation-pins',
        visualTitle: 'Design validation frame with discrepancy pins',
        items: sortBySeverity(items).slice(0, 3),
        emptyHeadline: 'Design parity checks are clear',
        emptyDescription:
          'All tracked Figma frames match live components and no open usability findings require immediate action.',
        emptyActionLabel: 'Browse design specs',
        emptyActionSection: 'figma',
      };
    }

    case 'dev': {
      const items: NeedsAttentionItem[] = [];

      // 1. Failing sandbox builds
      (state.sandboxBuilds || [])
        .filter((b) => b.status === 'Failed')
        .forEach((b) => {
          items.push({
            id: `dev-build-${b.id}`,
            code: b.buildNumber,
            title: `Build ${b.branch} failed`,
            reason: `Triggered on commit ${b.commitHash}`,
            severity: 'critical',
            statusLabel: b.status,
            date: b.timestamp || undefined,
            targetSection: 'builds',
          });
        });

      // 2. Open P0 / active engineering tasks
      (state.devTasks || [])
        .filter((t) => t.status !== 'done')
        .sort(
          (a, b) => (SEVERITY_ORDER[a.priority] ?? 99) - (SEVERITY_ORDER[b.priority] ?? 99)
        )
        .forEach((t) => {
          items.push({
            id: `dev-task-${t.id}`,
            code: t.taskCode,
            title: t.title,
            reason: t.relatedDecisionCode
              ? `Governed by ${t.relatedDecisionCode} (${t.status})`
              : `Status: ${t.status} • ${t.requirementTitle}`,
            severity: t.priority === 'P0' ? 'critical' : t.priority === 'P1' ? 'high' : 'medium',
            statusLabel: `${t.priority} · ${t.status}`,
            owner: t.assignee?.name || undefined,
            targetSection: 'tasks',
          });
        });

      // 3. Proposed architectural decisions needing review
      (state.decisions || [])
        .filter((d) => d.status === 'proposed')
        .forEach((d) => {
          items.push({
            id: `dev-dec-${d.id}`,
            code: d.decisionCode,
            title: d.title,
            reason: 'Proposed ADR awaiting architectural confirmation',
            severity: 'medium',
            statusLabel: 'Proposed ADR',
            date: d.date || undefined,
            targetSection: 'decisions',
          });
        });

      return {
        role: 'dev',
        title: 'Engineering tasks, builds & impact checks',
        explanation:
          'Active priority work, failing sandbox builds, and architectural decisions tied to downstream modules.',
        primaryCtaLabel: 'Review engineering work',
        primaryCtaSection: 'tasks',
        visualAsset: 'developer-dependency-map',
        visualTitle: 'Code dependency graph highlighting impacted path',
        items: items.slice(0, 3),
        emptyHeadline: 'No urgent engineering blockers',
        emptyDescription:
          'Builds are passing and no incomplete priority tasks require attention. Explore the codebase graph to inspect impact paths.',
        emptyActionLabel: 'Inspect knowledge graph',
        emptyActionSection: 'knowledge-graph',
      };
    }

    case 'qa': {
      const items: NeedsAttentionItem[] = [];

      // 1. Failing QA acceptance tests
      (state.qaTestCases || [])
        .filter((tc) => tc.status === 'Failed')
        .forEach((tc) => {
          items.push({
            id: `qa-tc-${tc.id}`,
            code: tc.testCode,
            title: tc.title,
            reason: tc.errorMessage || `Failing ${tc.type} test case`,
            severity: 'critical',
            statusLabel: 'Failed',
            owner: tc.assignedQA || undefined,
            date: tc.lastRun || undefined,
            targetSection: 'qa-status',
          });
        });

      // 2. Unmitigated critical/high security findings
      sortBySeverity(
        (state.securityFindings || []).filter(
          (f) => f.status !== 'verified-fixed' && f.status !== 'accepted-risk'
        )
      ).forEach((sec) => {
        items.push({
          id: `qa-sec-${sec.id}`,
          code: sec.findingCode,
          title: sec.title,
          reason: `${sec.category} on ${sec.affectedTarget}`,
          severity: sec.severity === 'info' ? 'low' : sec.severity,
          statusLabel: sec.status,
          owner: sec.assignedTo || undefined,
          date: sec.discoveredAt || undefined,
          targetSection: 'security',
        });
      });

      // 3. Open defects in Bug Tracker
      (state.bugs || [])
        .filter((b) => b.status !== 'Verified Resolved')
        .forEach((bug) => {
          items.push({
            id: `qa-bug-${bug.id}`,
            code: bug.bugCode,
            title: bug.title,
            reason: `${bug.relatedFeature} (${bug.status})`,
            severity: bug.severity.includes('P0') ? 'critical' : bug.severity.includes('P1') ? 'high' : 'medium',
            statusLabel: bug.severity,
            owner: bug.assignee || undefined,
            date: bug.detectedAt || undefined,
            targetSection: 'bugs',
          });
        });

      return {
        role: 'qa',
        title: 'Verification & security gate queue',
        explanation:
          'Failing automated tests, open security findings awaiting retest, and active release-blocking defects.',
        primaryCtaLabel: 'Open QA queue',
        primaryCtaSection: 'qa-status',
        visualAsset: 'qa-test-matrix',
        visualTitle: 'Test matrix showing failing check routed to verification',
        items: sortBySeverity(items).slice(0, 3),
        emptyHeadline: 'All verification gates are passing',
        emptyDescription:
          'No failing QA test cases, unverified security findings, or unresolved defects are currently open.',
        emptyActionLabel: 'Inspect release readiness',
        emptyActionSection: 'release-readiness',
      };
    }

    case 'ops': {
      const items: NeedsAttentionItem[] = [];

      // 1. Active incidents
      (state.incidents || [])
        .filter((inc) => inc.status !== 'Resolved')
        .forEach((inc) => {
          items.push({
            id: `ops-inc-${inc.id}`,
            code: inc.incidentCode,
            title: inc.title,
            reason: `Status: ${inc.status} • Affected users: ${inc.affectedUsersCount}`,
            severity: inc.severity === 'P0 - Outage' ? 'critical' : inc.severity === 'P1 - High Degradation' ? 'high' : 'medium',
            statusLabel: inc.severity,
            date: inc.startedAt || undefined,
            targetSection: 'engineering-intel',
          });
        });

      // 2. Staging / hotfix releases
      (state.releases || [])
        .filter((rel) => rel.status !== 'Production Live')
        .forEach((rel) => {
          items.push({
            id: `ops-rel-${rel.id}`,
            code: rel.version,
            title: `Release ${rel.version} (${rel.status})`,
            reason: `${rel.releaseName} awaiting production verification`,
            severity: rel.status === 'Hotfix Pending' ? 'critical' : 'medium',
            statusLabel: rel.status,
            date: rel.deployedAt || undefined,
            targetSection: 'releases',
          });
        });

      // 3. Pending maintenance / runbooks
      (state.maintenanceTasks || [])
        .filter((m) => m.status !== 'Completed')
        .forEach((m) => {
          items.push({
            id: `ops-maint-${m.id}`,
            title: m.title,
            reason: `${m.category} scheduled ${m.nextRun} (${m.status})`,
            severity: m.status === 'Running' ? 'high' : 'low',
            statusLabel: m.status,
            owner: m.responsibleEngineer || undefined,
            date: m.nextRun || undefined,
            targetSection: 'maintenance',
          });
        });

      // 4. Unverified security/bug items surfaced in Engineering Intelligence
      (state.securityFindings || [])
        .filter((f) => f.status !== 'verified-fixed' && f.status !== 'accepted-risk')
        .slice(0, 1)
        .forEach((f) => {
          items.push({
            id: `ops-sec-${f.id}`,
            code: f.findingCode,
            title: f.title,
            reason: `Security remediation awaiting retest verification (${f.affectedTarget})`,
            severity: f.severity === 'info' ? 'low' : f.severity,
            statusLabel: f.status,
            owner: f.assignedTo || undefined,
            targetSection: 'engineering-intel',
          });
        });

      return {
        role: 'ops',
        title: 'Operational incidents & rollout checks',
        explanation:
          'Active incidents, staging releases requiring post-deploy verification, and upcoming maintenance runbooks.',
        primaryCtaLabel: 'Review incidents',
        primaryCtaSection: 'engineering-intel',
        visualAsset: 'operations-incident-timeline',
        visualTitle: 'Incident lifecycle timeline from alert to runbook verification',
        items: sortBySeverity(items).slice(0, 3),
        emptyHeadline: 'Operations timeline is clear',
        emptyDescription:
          'No active production incidents or unverified rollouts detected. Check system telemetry or postmortem history.',
        emptyActionLabel: 'Check product health',
        emptyActionSection: 'product-health',
      };
    }

    case 'memory': {
      const items: NeedsAttentionItem[] = [];

      // 1. Decisions missing source meeting link or in proposed state
      (state.decisions || [])
        .filter((d) => d.status === 'proposed' || !d.relatedMeetingId)
        .forEach((d) => {
          items.push({
            id: `mem-dec-${d.id}`,
            code: d.decisionCode,
            title: d.title,
            reason:
              d.status === 'proposed'
                ? 'Proposed decision awaiting final status confirmation'
                : 'Decision lacks linked source meeting provenance',
            severity: d.status === 'proposed' ? 'high' : 'medium',
            statusLabel: d.status || 'Needs link',
            date: d.date || undefined,
            targetSection: 'decisions',
          });
        });

      // 2. Meetings needing human review
      (state.meetings || [])
        .filter(
          (m) =>
            m.processingStatus === 'Needs Review' || m.processingStatus === 'Pending Analysis'
        )
        .forEach((m) => {
          items.push({
            id: `mem-mtg-${m.id}`,
            code: m.meetingCode,
            title: m.title,
            reason: `Meeting status: ${m.processingStatus} (${m.decisions.length} decision entries)`,
            severity: 'medium',
            statusLabel: m.processingStatus,
            date: m.date || undefined,
            targetSection: 'meetings',
          });
        });

      // 3. Unrefined Second Brain notes
      (state.secondBrainNotes || [])
        .filter((n) => !n.isRefined)
        .forEach((n) => {
          items.push({
            id: `mem-note-${n.id}`,
            title: n.title,
            reason: 'Unrefined scratchpad note awaiting synthesis into durable project context',
            severity: 'low',
            statusLabel: 'Draft note',
            date: n.updatedAt || undefined,
            targetSection: 'notes',
          });
        });

      return {
        role: 'memory',
        title: 'Provenance links & decisions to review',
        explanation:
          'Decisions missing source lineage, meetings awaiting review, and scratchpad notes ready for preservation.',
        primaryCtaLabel: 'Review project memory',
        primaryCtaSection: 'project-memory',
        visualAsset: 'memory-provenance-lineage',
        visualTitle: 'Source discussions and records connected to decision lineage',
        items: sortBySeverity(items).slice(0, 3),
        emptyHeadline: 'Project memory lineage is linked',
        emptyDescription:
          'All tracked decisions carry provenance and pending notes are refined. Review recent meetings or context invariants.',
        emptyActionLabel: 'Browse decisions log',
        emptyActionSection: 'decisions',
      };
    }
  }
}
