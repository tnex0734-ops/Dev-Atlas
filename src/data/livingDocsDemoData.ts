// Deterministic DEMO DATA fixture for MTG-SIGN-024 (Authentication & Session Architecture Sync)
// and helper to load the included Signals_Lab_Engineering_Handbook_v1.docx baseline.

import { ProjectMeeting, TranscriptSegment } from '../types';
import {
  TranscriptEvidenceRef,
  DocumentPatchOperation,
  DocumentProposalKind,
} from '../types/livingDocs';

export const DEMO_HANDBOOK_DOC_ID = 'DOC-SIGNALS-HANDBOOK';
export const DEMO_HANDBOOK_FILENAME = 'Signals_Lab_Engineering_Handbook_v1.docx';
export const DEMO_HANDBOOK_PUBLIC_PATH = '/demo/living-docs/Signals_Lab_Engineering_Handbook_v1.docx';
export const DEMO_LIVING_DOCS_MEETING_ID = 'MTG-SIGN-024';

export interface SeededOutcomeProposalBlueprint {
  id: string;
  kind: DocumentProposalKind;
  title: string;
  rationale: string;
  targetHeading: string;
  operation: DocumentPatchOperation;
  expectedCurrentText?: string;
  proposedText: string;
  evidence: TranscriptEvidenceRef[];
  syncId: string;
}

const DEMO_SEGMENTS: TranscriptSegment[] = [
  {
    id: 'seg-001',
    speakerId: 'maya-rao',
    speakerName: 'Maya Rao',
    speakerRole: 'Product Manager',
    speakerAffiliation: 'Product',
    timestamp: '09:31',
    timestampSeconds: 571,
    topic: 'Session Lifetime Baseline',
    stance: 'problem',
    content:
      'We should review the current session behaviour. Support has seen users remain signed in on shared machines longer than they expect. We need a clear policy, not just a UI change.',
    isHighlighted: true,
    highlightReason: 'Concern',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-002',
    speakerId: 'arjun-mehta',
    speakerName: 'Arjun Mehta',
    speakerRole: 'Engineering Lead',
    speakerAffiliation: 'Engineering',
    timestamp: '09:33',
    timestampSeconds: 573,
    topic: 'Session Lifetime Baseline',
    stance: 'analysis',
    content:
      'Today the handbook describes short-lived access tokens and a refresh session that can remain active for up to thirty days. We do not currently document refresh-token rotation or token reuse detection.',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-003',
    speakerId: 'vikram-shah',
    speakerName: 'Vikram Shah',
    speakerRole: 'QA Engineer',
    speakerAffiliation: 'Quality',
    timestamp: '09:35',
    timestampSeconds: 575,
    topic: 'QA Coverage Gaps',
    stance: 'concern',
    content:
      'The main gap is test coverage. We need to test refresh-token reuse, session expiry, revocation and the case where a user signs out from one device while another session exists.',
    isHighlighted: true,
    highlightReason: 'Concern',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-004',
    speakerId: 'leena-das',
    speakerName: 'Leena Das',
    speakerRole: 'UX Designer',
    speakerAffiliation: 'Design',
    timestamp: '09:37',
    timestampSeconds: 577,
    topic: 'Re-authentication UX',
    stance: 'suggestion',
    content:
      'When the session expires, the user should see a clear re-authentication message that preserves the page they were working on where possible. We should not silently discard a form.',
    isHighlighted: true,
    highlightReason: 'Proposal',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-005',
    speakerId: 'arjun-mehta',
    speakerName: 'Arjun Mehta',
    speakerRole: 'Engineering Lead',
    speakerAffiliation: 'Engineering',
    timestamp: '09:40',
    timestampSeconds: 580,
    topic: 'Authentication & Session Policy',
    stance: 'proposal',
    content:
      'My proposal is a fifteen-minute access-token lifetime, rotating refresh tokens, and reuse detection that revokes the active token family. We should also end inactive sessions after seven days. That gives us a consistent security baseline.',
    isHighlighted: true,
    highlightReason: 'Proposal',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-006',
    speakerId: 'maya-rao',
    speakerName: 'Maya Rao',
    speakerRole: 'Product Manager',
    speakerAffiliation: 'Product',
    timestamp: '09:43',
    timestampSeconds: 583,
    topic: 'Authentication & Session Policy',
    stance: 'decision',
    content:
      "I support that direction. Let's record it as the selected policy, provided Security reviews the revocation behaviour before release.",
    isHighlighted: true,
    highlightReason: 'Decision',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-007',
    speakerId: 'vikram-shah',
    speakerName: 'Vikram Shah',
    speakerRole: 'QA Engineer',
    speakerAffiliation: 'Quality',
    timestamp: '09:45',
    timestampSeconds: 585,
    topic: 'QA Coverage & Security Gate',
    stance: 'action-item',
    content:
      'I can add automated cases for token reuse, revoked token families, seven-day inactivity and the re-authentication flow. I will keep the security review as a release dependency.',
    isHighlighted: true,
    highlightReason: 'Action Item',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-008',
    speakerId: 'leena-das',
    speakerName: 'Leena Das',
    speakerRole: 'UX Designer',
    speakerAffiliation: 'Design',
    timestamp: '09:48',
    timestampSeconds: 588,
    topic: 'Re-authentication UX',
    stance: 'action-item',
    content:
      'I will update the expired-session and re-authentication states in the design spec so the implementation has the expected behaviour.',
    isHighlighted: true,
    highlightReason: 'Action Item',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-009',
    speakerId: 'arjun-mehta',
    speakerName: 'Arjun Mehta',
    speakerRole: 'Engineering Lead',
    speakerAffiliation: 'Engineering',
    timestamp: '09:51',
    timestampSeconds: 591,
    topic: 'Authentication Service Changes',
    stance: 'action-item',
    content:
      'I will update the authentication service and its tests, then attach the implementation PR to the architecture decision.',
    isHighlighted: true,
    highlightReason: 'Action Item',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-010',
    speakerId: 'maya-rao',
    speakerName: 'Maya Rao',
    speakerRole: 'Product Manager',
    speakerAffiliation: 'Product',
    timestamp: '09:54',
    timestampSeconds: 594,
    topic: 'Authentication & Session Policy',
    stance: 'decision',
    content:
      'The policy is agreed for implementation. The Security review is still pending, so it must remain a release gate rather than being marked completed.',
    isHighlighted: true,
    highlightReason: 'Decision',
    speakerConfidence: 'explicit',
  },
  {
    id: 'seg-011',
    speakerId: 'vikram-shah',
    speakerName: 'Vikram Shah',
    speakerRole: 'QA Engineer',
    speakerAffiliation: 'Quality',
    timestamp: '09:57',
    timestampSeconds: 597,
    topic: 'Password Reset Revocation Scope',
    stance: 'unresolved-question',
    content:
      'One open question: should all sessions be revoked after a password reset, or only the current device? I need Security to confirm that before I finalise the test expectation.',
    isHighlighted: true,
    highlightReason: 'Question',
    speakerConfidence: 'explicit',
  },
];

export const MTG_SIGN_024_PROPOSAL_BLUEPRINTS: SeededOutcomeProposalBlueprint[] = [
  {
    id: 'PROP-MTG024-AUTH-POLICY',
    kind: 'confirmed_decision',
    title: 'Adopt refresh-token rotation and a seven-day inactivity timeout',
    rationale:
      'The team wants to reduce exposure from long-lived sessions and explicitly cover refresh-token reuse and revocation.',
    targetHeading: '3. Authentication and session policy',
    operation: 'replace_anchored_paragraph',
    expectedCurrentText:
      'Current baseline: access tokens are short-lived. Refresh sessions may remain active for up to 30 days. The client should return users to a sign-in flow when a session expires. This baseline does not currently specify refresh-token rotation or reuse detection.',
    proposedText:
      "Approved for implementation (Security review remains a release gate): access tokens expire after 15 minutes; refresh tokens rotate on use; reuse of a rotated refresh token revokes the active token family; and inactive sessions expire after seven days. The client should show a clear re-authentication prompt and preserve the user's current page where possible. QA must verify token reuse, token-family revocation, inactivity expiry and the re-authentication flow before release.",
    evidence: [
      {
        segmentId: 'seg-005',
        speaker: 'Arjun Mehta',
        timestamp: '09:40',
        quote:
          'My proposal is a fifteen-minute access-token lifetime, rotating refresh tokens, and reuse detection that revokes the active token family. We should also end inactive sessions after seven days.',
      },
      {
        segmentId: 'seg-006',
        speaker: 'Maya Rao',
        timestamp: '09:43',
        quote:
          "I support that direction. Let's record it as the selected policy, provided Security reviews the revocation behaviour before release.",
      },
      {
        segmentId: 'seg-010',
        speaker: 'Maya Rao',
        timestamp: '09:54',
        quote:
          'The policy is agreed for implementation. The Security review is still pending, so it must remain a release gate rather than being marked completed.',
      },
    ],
    syncId: 'sync-mtg024-auth-policy',
  },
  {
    id: 'PROP-MTG024-MEETING-RECORD',
    kind: 'meeting_record',
    title: 'Record the meeting outcome and follow-ups',
    rationale:
      'Add a dated meeting update with the confirmed policy, QA and design actions, and the outstanding Security dependency.',
    targetHeading: '7. Meeting updates',
    operation: 'append_after_heading',
    proposedText:
      'MTG-SIGN-024 — Authentication & Session Architecture Sync (23 December 2026). Confirmed for implementation: 15-minute access tokens, rotating refresh tokens, token-family revocation on reuse, and seven-day inactivity expiry. Follow-ups: Arjun Mehta to update the authentication service and tests; Vikram Shah to add QA coverage; Leena Das to update re-authentication UX. Security review remains a release dependency. Open question: password-reset session revocation scope requires Security confirmation.',
    evidence: [
      {
        segmentId: 'seg-007',
        speaker: 'Vikram Shah',
        timestamp: '09:45',
        quote:
          'I can add automated cases for token reuse, revoked token families, seven-day inactivity and the re-authentication flow. I will keep the security review as a release dependency.',
      },
      {
        segmentId: 'seg-008',
        speaker: 'Leena Das',
        timestamp: '09:48',
        quote:
          'I will update the expired-session and re-authentication states in the design spec so the implementation has the expected behaviour.',
      },
      {
        segmentId: 'seg-009',
        speaker: 'Arjun Mehta',
        timestamp: '09:51',
        quote:
          'I will update the authentication service and its tests, then attach the implementation PR to the architecture decision.',
      },
      {
        segmentId: 'seg-011',
        speaker: 'Vikram Shah',
        timestamp: '09:57',
        quote:
          'One open question: should all sessions be revoked after a password reset, or only the current device? I need Security to confirm that before I finalise the test expectation.',
      },
    ],
    syncId: 'sync-mtg024-meeting-record',
  },
];

export function buildDemoLivingDocsMeeting(): ProjectMeeting {
  const rawTranscript = DEMO_SEGMENTS.map(
    (s) => `${s.timestamp} — ${s.speakerName} (${s.speakerRole})\n"${s.content}"`
  ).join('\n\n');

  const summary =
    'The team agreed on a stronger authentication session policy: 15-minute access tokens, rotating refresh tokens, reuse detection that revokes the active token family, and a seven-day inactivity timeout. QA and design follow-ups were assigned. Security review and the password-reset session scope remain open dependencies.';

  return {
    id: DEMO_LIVING_DOCS_MEETING_ID,
    meetingCode: 'MTG-SIGN-024',
    title: 'Authentication & Session Architecture Sync',
    date: 'Dec 23, 2026',
    time: '09:30 AM',
    description:
      'Review long-lived refresh token exposure, define session rotation and inactivity policy, assign engineering/QA/UX updates, and prepare Signals Lab Engineering Handbook updates for human approval.',
    durationMinutes: 18,
    meetingType: 'Architecture Review',
    projectOrTeam: 'Signals Lab Core Platform',
    workspaceId: 'ws-signals-flagship',
    attendees: [
      { name: 'Maya Rao', role: 'Product Manager', affiliation: 'Product', speakerId: 'maya-rao' },
      { name: 'Arjun Mehta', role: 'Engineering Lead', affiliation: 'Engineering', speakerId: 'arjun-mehta' },
      { name: 'Leena Das', role: 'UX Designer', affiliation: 'Design', speakerId: 'leena-das' },
      { name: 'Vikram Shah', role: 'QA Engineer', affiliation: 'Quality', speakerId: 'vikram-shah' },
    ],
    summary,
    discussionPoints: [
      {
        topic: 'Session Lifetime Baseline & Refresh Rotation',
        summary:
          'Agreed to move from 30-day undocumented refresh sessions to 15-minute access tokens, rotating refresh tokens, reuse detection revoking the active token family, and 7-day inactivity timeout.',
        speaker: 'Arjun Mehta',
        timestamp: '09:40',
        sourceSegmentIds: ['seg-001', 'seg-002', 'seg-005', 'seg-006'],
      },
      {
        topic: 'Re-Authentication UX & QA Verification Matrix',
        summary:
          'Clients must display a clear re-authentication prompt preserving form state where possible; QA will cover token reuse, family revocation, inactivity expiry, and multi-device logout.',
        speaker: 'Leena Das & Vikram Shah',
        timestamp: '09:45',
        sourceSegmentIds: ['seg-003', 'seg-004', 'seg-007', 'seg-008'],
      },
      {
        topic: 'Pending Security Review & Password-Reset Scope',
        summary:
          'Security review stays a release gate; whether password reset revokes all sessions or only current device remains unresolved pending Security confirmation.',
        speaker: 'Vikram Shah',
        timestamp: '09:57',
        sourceSegmentIds: ['seg-010', 'seg-011'],
      },
    ],
    decisions: [
      {
        id: 'dec-mtg024-session-policy',
        title: 'Adopt refresh-token rotation and a seven-day inactivity timeout',
        text: 'Access tokens expire after 15 minutes. Refresh tokens rotate on use. Reuse of a rotated refresh token revokes the active token family. Inactive sessions expire after seven days. Security review remains a release gate.',
        whySelected:
          'Reduces exposure on shared machines and addresses refresh-token reuse and revocation.',
        peopleInvolved: ['Maya Rao', 'Arjun Mehta', 'Vikram Shah', 'Leena Das'],
        timestamp: '09:54',
        sourceSegmentIds: ['seg-005', 'seg-006', 'seg-010'],
        decisionStatus: 'confirmed',
        outcomeState: 'Decided',
        type: 'technical',
        evidenceQuote:
          'The policy is agreed for implementation. The Security review is still pending, so it must remain a release gate rather than being marked completed.',
      },
      {
        id: 'dec-mtg024-pwd-reset-open',
        title: 'Password-reset session revocation scope',
        text: 'Open question: should a password reset revoke all sessions or only the current device? Pending Security confirmation.',
        timestamp: '09:57',
        sourceSegmentIds: ['seg-011'],
        decisionStatus: 'unresolved',
        outcomeState: 'No Decision',
        type: 'technical',
        evidenceQuote:
          'One open question: should all sessions be revoked after a password reset, or only the current device? I need Security to confirm that before I finalise the test expectation.',
      },
    ],
    actionItems: [
      {
        id: 'ACT-MTG024-ENG',
        text: 'Update the authentication service for rotating refresh tokens and token-family reuse detection.',
        owner: 'Arjun Mehta',
        ownerExplicit: true,
        role: 'Engineering Lead',
        category: 'assigned',
        status: 'open',
        done: false,
        timestamp: '09:51',
        sourceSegmentIds: ['seg-009'],
        evidenceQuote:
          'I will update the authentication service and its tests, then attach the implementation PR to the architecture decision.',
      },
      {
        id: 'ACT-MTG024-QA',
        text: 'Add automated tests for token reuse, token-family revocation, seven-day inactivity and re-authentication.',
        owner: 'Vikram Shah',
        ownerExplicit: true,
        role: 'QA Engineer',
        category: 'assigned',
        status: 'open',
        done: false,
        timestamp: '09:45',
        sourceSegmentIds: ['seg-007'],
        evidenceQuote:
          'I can add automated cases for token reuse, revoked token families, seven-day inactivity and the re-authentication flow.',
      },
      {
        id: 'ACT-MTG024-UX',
        text: 'Update the expired-session and re-authentication design states.',
        owner: 'Leena Das',
        ownerExplicit: true,
        role: 'UX Designer',
        category: 'assigned',
        status: 'open',
        done: false,
        timestamp: '09:48',
        sourceSegmentIds: ['seg-008'],
        evidenceQuote:
          'I will update the expired-session and re-authentication states in the design spec so the implementation has the expected behaviour.',
      },
    ],
    unresolvedQuestions: [
      'Should a password reset revoke all sessions or only the current device? (Owner: Pending Security confirmation, 09:57)',
      'Security must review token-family revocation before release. (Release dependency, 09:43 / 09:54)',
    ],
    status: 'Action Required',
    processingStatus: 'Analyzed',
    roleTag: 'dev',
    roles: ['all', 'pm', 'designer', 'dev', 'qa', 'memory'],
    relatedFeature: 'Authentication & Session Security',
    outcomes: {
      agreedPoints: [
        '15-minute access-token lifetime and rotating refresh tokens.',
        'Reuse detection revoking the active token family.',
        '7-day inactivity expiry and clear re-authentication prompt.',
        'Security review kept as an explicit release gate.',
      ],
      concernsRaised: [
        'Users remaining signed in on shared machines (Maya Rao, 09:31).',
        'Missing test coverage for token reuse and multi-device signout (Vikram Shah, 09:35).',
      ],
      resolvedDisagreements: [],
      unresolvedQuestions: [
        'Should a password reset revoke all sessions or only the current device?',
        'Security must review token-family revocation before release.',
      ],
    },
    transcriptSource: {
      inputMethod: 'demo',
      platform: 'Deterministic Demo Fixture',
      importedAt: '2026-12-23T10:00:00.000Z',
      rawText: rawTranscript,
      speakerLabelsRetained: true,
      diarizationAvailable: false,
      audioTranscriptionNote:
        'DEMO DATA deterministic fixture transcript. Live audio transcription and live LLM inference are not claimed.',
    },
    transcriptSegments: DEMO_SEGMENTS,
    intelligenceReport: {
      generatedAt: '2026-12-23T10:00:00.000Z',
      executionMode: 'deterministic-local',
      providerLabel: 'Deterministic Demo Fixture (MTG-SIGN-024)',
      externalTransferPerformed: false,
      evidenceStatus: 'sufficient',
      warnings: [
        'Security review remains an open release dependency and is excluded from completed approval status.',
        'Password-reset revocation scope remains unresolved (09:57) and cannot be written as settled policy.',
      ],
      pipelineStages: [
        { stage: '1. Normalize Transcript', status: 'completed', detail: '11 segments loaded from fixture' },
        { stage: '2. Attribute Speakers', status: 'completed', detail: '4 explicit participants preserved' },
        { stage: '3. Extract Decisions & Proposals', status: 'completed', detail: '2 Living Docs proposals prepared for review' },
        { stage: '4. Ground Evidence & Unresolved', status: 'completed', detail: '2 open dependencies kept separate from settled policy' },
      ],
      executiveSummary: {
        purpose: 'Align on authentication session lifetimes, refresh-token rotation, reuse detection, and QA/UX follow-ups.',
        whatWasDiscussed:
          'Shared-machine session exposure, 30-day baseline gaps, 15-minute access tokens, token-family revocation, re-authentication UX preservation, and pending Security review.',
        majorOutcomes: [
          'Confirmed 15-minute access tokens, rotating refresh tokens, reuse detection, and 7-day inactivity timeout.',
          'Assigned implementation (Arjun), QA automation (Vikram), and expired-session UX specs (Leena).',
          'Retained Security review as release gate and flagged password-reset session scope as unresolved.',
        ],
        purposeAchieved: 'yes',
        purposeNote: 'Confirmed authentication policy ready for Living Docs review and DOCX update.',
        overviewParagraph: summary,
      },
      whatHappened: {
        overview: summary,
        topics: [
          {
            id: 'top-auth-policy',
            topic: 'Authentication & Session Policy',
            summary:
              'Evaluated 30-day refresh session baseline and agreed on 15m access tokens, rotation, family revocation, and 7-day inactivity expiry.',
            keyDevelopments: ['Proposed and supported 15m access + 7d inactivity baseline.'],
            problemsRaised: ['Shared machines stay signed in too long; no token reuse detection documented.'],
            proposedSolutions: ['Rotate refresh tokens on use and revoke token family on reuse.'],
            differentOpinions: [],
            agreements: ['Approved for implementation with Security review release gate.'],
            disagreements: [],
            outcome: 'Prepared Documentation Update PROP-MTG024-AUTH-POLICY for human approval.',
            speakers: ['Maya Rao', 'Arjun Mehta'],
            startTimestamp: '09:31',
            endTimestamp: '09:54',
            sourceSegmentIds: ['seg-001', 'seg-002', 'seg-005', 'seg-006', 'seg-010'],
          },
          {
            id: 'top-qa-ux',
            topic: 'QA Coverage, UX Spec & Open Security Questions',
            summary:
              'Scoped QA automation and form-preserving re-auth states; flagged password-reset revocation scope for Security.',
            keyDevelopments: ['Arjun, Vikram, and Leena accepted concrete implementation tasks.'],
            problemsRaised: ['Form state loss risk on expiry; password-reset revocation scope undecided.'],
            proposedSolutions: ['Preserve page on expired session prompt; await Security guidance on password reset.'],
            differentOpinions: [],
            agreements: ['Record meeting outcomes and open dependencies under Section 7. Meeting updates.'],
            disagreements: [],
            outcome: 'Prepared PROP-MTG024-MEETING-RECORD; open question retained unapproved.',
            speakers: ['Vikram Shah', 'Leena Das', 'Arjun Mehta'],
            startTimestamp: '09:35',
            endTimestamp: '09:57',
            sourceSegmentIds: ['seg-003', 'seg-004', 'seg-007', 'seg-008', 'seg-009', 'seg-011'],
          },
        ],
        problemsRaised: [
          'Refresh sessions active up to 30 days on shared machines without documented rotation or reuse detection.',
        ],
        proposedSolutions: [
          '15-minute access tokens, rotating refresh tokens, token-family revocation, 7-day inactivity timeout, clear re-auth prompt.',
        ],
        differentOpinions: [],
        agreements: [
          'Adopt policy for implementation while keeping Security review as a mandatory release gate.',
        ],
        disagreements: [],
        finalOutcomes: [
          'Two Living Docs proposals queued for human approval on Signals_Lab_Engineering_Handbook_v1.docx.',
        ],
      },
      speakerContributions: [
        {
          speakerId: 'maya-rao',
          speakerName: 'Maya Rao',
          speakerRole: 'Product Manager',
          segmentCount: 3,
          wordCount: 83,
          sharePercent: 26,
          discussed: ['Shared machine exposure and policy expectations.'],
          suggestions: [],
          concerns: ['Need formal policy beyond UI adjustments (09:31).'],
          supportedDecisions: ['Recorded 15m/7d policy with Security review release gate (09:43, 09:54).'],
          acceptedResponsibilities: [],
          sourceSegmentIds: ['seg-001', 'seg-006', 'seg-010'],
          timestamps: ['09:31', '09:43', '09:54'],
        },
        {
          speakerId: 'arjun-mehta',
          speakerName: 'Arjun Mehta',
          speakerRole: 'Engineering Lead',
          segmentCount: 3,
          wordCount: 88,
          sharePercent: 28,
          discussed: ['30-day handbook baseline vs token rotation & family revocation.'],
          suggestions: ['15-minute access tokens, rotating refresh tokens, reuse revocation, 7-day inactivity (09:40).'],
          concerns: [],
          supportedDecisions: [],
          acceptedResponsibilities: ['Update auth service & tests and link PR to ADR (09:51).'],
          sourceSegmentIds: ['seg-002', 'seg-005', 'seg-009'],
          timestamps: ['09:33', '09:40', '09:51'],
        },
        {
          speakerId: 'leena-das',
          speakerName: 'Leena Das',
          speakerRole: 'UX Designer',
          segmentCount: 2,
          wordCount: 54,
          sharePercent: 17,
          discussed: ['Session expiry re-authentication experience.'],
          suggestions: ['Clear re-authentication message preserving current form/page (09:37).'],
          concerns: ['Avoid silently discarding user forms on session expiry.'],
          supportedDecisions: [],
          acceptedResponsibilities: ['Update expired-session and re-auth states in design spec (09:48).'],
          sourceSegmentIds: ['seg-004', 'seg-008'],
          timestamps: ['09:37', '09:48'],
        },
        {
          speakerId: 'vikram-shah',
          speakerName: 'Vikram Shah',
          speakerRole: 'QA Engineer',
          segmentCount: 3,
          wordCount: 92,
          sharePercent: 29,
          discussed: ['QA test coverage gaps and multi-device session revocation.'],
          suggestions: [],
          concerns: ['Missing coverage for reuse/expiry/revocation; unclear password-reset session scope (09:35, 09:57).'],
          supportedDecisions: [],
          acceptedResponsibilities: ['Add automated QA tests and retain Security review dependency (09:45).'],
          sourceSegmentIds: ['seg-003', 'seg-007', 'seg-011'],
          timestamps: ['09:35', '09:45', '09:57'],
        },
      ],
      unresolvedItems: [
        {
          id: 'OPEN-MTG024-PASSWORD-RESET',
          kind: 'question',
          text: 'Should a password reset revoke all sessions or only the current device?',
          raisedBy: 'Vikram Shah',
          timestamp: '09:57',
          sourceSegmentIds: ['seg-011'],
        },
      ],
      risksAndBlockers: [
        {
          id: 'OPEN-MTG024-SECURITY-REVIEW',
          kind: 'pending-approval',
          text: 'Security must review token-family revocation before release.',
          raisedBy: 'Maya Rao / Vikram Shah',
          timestamp: '09:43',
          sourceSegmentIds: ['seg-006', 'seg-007', 'seg-010'],
        },
      ],
      nextSteps: [
        {
          id: 'ns-eng-024',
          text: 'Update authentication service for rotating refresh tokens and token-family reuse detection.',
          kind: 'confirmed-commitment',
          owner: 'Arjun Mehta',
          timestamp: '09:51',
          sourceSegmentIds: ['seg-009'],
        },
        {
          id: 'ns-qa-024',
          text: 'Add automated QA cases for token reuse, family revocation, 7-day inactivity, and re-authentication.',
          kind: 'confirmed-commitment',
          owner: 'Vikram Shah',
          timestamp: '09:45',
          sourceSegmentIds: ['seg-007'],
        },
        {
          id: 'ns-ux-024',
          text: 'Update expired-session and re-authentication states in design spec.',
          kind: 'confirmed-commitment',
          owner: 'Leena Das',
          timestamp: '09:48',
          sourceSegmentIds: ['seg-008'],
        },
      ],
    },
    isDemoData: true,
    demoLabel: 'DEMO DATA',
    provenanceLabel: 'DEMO DATA — deterministic Living Docs walkthrough',
  };
}
