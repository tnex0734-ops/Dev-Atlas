// Fictional, clearly labelled DEMO DATA adapted from data/meeting_demo_transcripts.json.
// Provides six role-relevant meetings across Product, Design, Developer, QA, Operations, and Memory.
// Every transcript segment preserves explicit speaker, role, timestamp, topic, stance, and provenance.

import {
  MeetingActionItem,
  MeetingDecisionItem,
  MeetingIntelligenceReport,
  MeetingParticipant,
  MeetingTopicSummary,
  MeetingType,
  ProjectMeeting,
  RoleType,
  SpeakerContributionSummary,
  TranscriptSegment,
} from '../types';
import { normalizeTimestamp } from '../services/meetingIntelligenceService';

export interface DemoMeetingProject {
  id: string;
  name: string;
  description: string;
  isDemoData: true;
}

export interface DemoSpeakerRef {
  id: string;
  name: string;
  role: string;
  affiliation: string;
}

export const DEMO_MEETING_PROJECTS: DemoMeetingProject[] = [
  {
    id: 'demo-proj-onboarding',
    name: 'Signals Lab Core Platform (DEMO)',
    description: 'Fictional demo project used to illustrate role-filtered Meeting Intelligence workflows.',
    isDemoData: true,
  },
];

export const MEETING_SPEAKERS: Record<string, DemoSpeakerRef> = {
  'Maya Rao': { id: 'spk-pm-maya', name: 'Maya Rao', role: 'Product Manager', affiliation: 'Product' },
  'Isha Menon': { id: 'spk-des-isha', name: 'Isha Menon', role: 'Product Designer', affiliation: 'Design' },
  'Arjun Nair': { id: 'spk-dev-arjun', name: 'Arjun Nair', role: 'Engineering Lead', affiliation: 'Engineering' },
  'Rohan Iyer': { id: 'spk-dev-rohan', name: 'Rohan Iyer', role: 'Backend Engineer', affiliation: 'Engineering' },
  'Neha Kapoor': { id: 'spk-qa-neha', name: 'Neha Kapoor', role: 'QA Lead', affiliation: 'Quality' },
  'Farid Khan': { id: 'spk-sec-farid', name: 'Farid Khan', role: 'Security Engineer', affiliation: 'Security' },
  'Kavya Das': { id: 'spk-research-kavya', name: 'Kavya Das', role: 'UX Researcher', affiliation: 'Design' },
  'Vikram Sen': { id: 'spk-ops-vikram', name: 'Vikram Sen', role: 'SRE', affiliation: 'Operations' },
  'Sana Verma': { id: 'spk-mem-sana', name: 'Sana Verma', role: 'Memory Curator', affiliation: 'Memory' },
};

interface RawDemoSegmentInput {
  id: string;
  time: string;
  speakerId: string;
  topic: string;
  stance: string;
  text: string;
}

interface RawDemoMeetingInput {
  id: string;
  title: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  type: string;
  meetingType: MeetingType;
  roleTag: RoleType;
  roles: RoleType[];
  projectOrTeam: string;
  participants: Array<{ id: string; name: string; role: string }>;
  segments: RawDemoSegmentInput[];
  decision: {
    id: string;
    status: 'Decided' | 'Deferred' | 'No Decision';
    title: string;
    description: string;
    rationale: string;
    sourceSegmentIds: string[];
  };
  secondaryDecisions?: Array<{
    id: string;
    status: 'Decided' | 'Deferred' | 'No Decision';
    title: string;
    description: string;
    rationale: string;
    sourceSegmentIds: string[];
  }>;
  outcomes: {
    agreedPoints: string[];
    concernsRaised: string[];
    resolvedDisagreements: string[];
    unresolvedQuestions: string[];
  };
  actions: Array<{
    id: string;
    description: string;
    owner?: string;
    dueDate?: string;
    status: string;
    sourceSegmentIds: string[];
  }>;
}

function buildRoleDemoMeeting(input: RawDemoMeetingInput): ProjectMeeting {
  const speakerLookup = new Map<string, { name: string; role: string }>();
  input.participants.forEach((p) => speakerLookup.set(p.id, { name: p.name, role: p.role }));

  const segments: TranscriptSegment[] = input.segments.map((seg) => {
    const spk = speakerLookup.get(seg.speakerId);
    const parsedTime = normalizeTimestamp(seg.time);
    const isDecision = /decision|agreement/i.test(seg.stance) || /decision/i.test(seg.topic);
    const isProposal = /proposal|suggestion/i.test(seg.stance);
    const isConcern = /concern/i.test(seg.stance);
    const isQuestion = /question/i.test(seg.stance);

    const linkedInsightIds: string[] = [];
    if (input.decision.sourceSegmentIds.includes(seg.id)) {
      linkedInsightIds.push(input.decision.id);
    }
    input.secondaryDecisions?.forEach((sd) => {
      if (sd.sourceSegmentIds.includes(seg.id)) linkedInsightIds.push(sd.id);
    });
    input.actions.forEach((act) => {
      if (act.sourceSegmentIds.includes(seg.id)) linkedInsightIds.push(act.id);
    });

    return {
      id: seg.id,
      speakerId: seg.speakerId,
      speakerName: spk?.name || 'Unknown Speaker',
      speakerRole: spk?.role,
      timestamp: parsedTime.isValid ? parsedTime.label : seg.time,
      timestampSeconds: parsedTime.seconds,
      topic: seg.topic,
      stance: seg.stance,
      content: seg.text,
      isHighlighted: isDecision || isProposal || isConcern || isQuestion || linkedInsightIds.length > 0,
      highlightReason: isDecision
        ? 'Decision'
        : isProposal
        ? 'Proposal'
        : isConcern
        ? 'Concern'
        : isQuestion
        ? 'Question'
        : undefined,
      speakerConfidence: spk ? 'explicit' : 'unknown',
      linkedInsightIds,
    };
  });

  const rawTranscriptText = segments
    .map((s) => `${s.timestamp} — ${s.speakerName}${s.speakerRole ? ` (${s.speakerRole})` : ''}\n"${s.content}"`)
    .join('\n\n');

  // Build topic groups preserving verbatim topic names from segments
  const topicGroupsMap = new Map<string, TranscriptSegment[]>();
  segments.forEach((seg) => {
    const key = seg.topic || 'Discussion';
    if (!topicGroupsMap.has(key)) topicGroupsMap.set(key, []);
    topicGroupsMap.get(key)!.push(seg);
  });

  const topics: MeetingTopicSummary[] = Array.from(topicGroupsMap.entries()).map(([topic, segs], idx) => ({
    id: `${input.id}-topic-${idx + 1}`,
    topic,
    summary: segs.map((s) => `${s.speakerName}: ${s.content}`).join(' '),
    keyDevelopments: segs.filter((s) => s.stance === 'Context').map((s) => s.content),
    problemsRaised: segs.filter((s) => s.stance === 'Concern').map((s) => s.content),
    proposedSolutions: segs.filter((s) => /proposal|suggestion/i.test(s.stance || '')).map((s) => s.content),
    differentOpinions: [],
    agreements: segs.filter((s) => s.stance === 'Agreement').map((s) => s.content),
    disagreements: [],
    outcome: segs[segs.length - 1]?.content || 'Reviewed by team.',
    speakers: Array.from(new Set(segs.map((s) => s.speakerName))),
    startTimestamp: segs[0]?.timestamp,
    endTimestamp: segs[segs.length - 1]?.timestamp,
    sourceSegmentIds: segs.map((s) => s.id),
  }));

  // Map primary and optional secondary decisions with strict Decided / Deferred / No Decision clarity
  const mapOutcomeToStatus = (
    state: 'Decided' | 'Deferred' | 'No Decision'
  ): MeetingDecisionItem['decisionStatus'] => {
    if (state === 'Decided') return 'confirmed';
    if (state === 'Deferred') return 'proposed';
    return 'unresolved';
  };

  const decisions: MeetingDecisionItem[] = [
    {
      id: input.decision.id,
      title: input.decision.title,
      text: input.decision.description,
      whySelected: input.decision.rationale,
      supportingDiscussion: input.outcomes.agreedPoints.join(' '),
      peopleInvolved: input.participants.map((p) => p.name),
      timestamp: segments.find((s) => input.decision.sourceSegmentIds.includes(s.id))?.timestamp,
      sourceSegmentIds: input.decision.sourceSegmentIds,
      decisionStatus: mapOutcomeToStatus(input.decision.status),
      outcomeState: input.decision.status,
      type: input.roleTag === 'dev' || input.roleTag === 'qa' || input.roleTag === 'ops' ? 'technical' : 'verbal',
    },
    ...(input.secondaryDecisions || []).map((sd) => ({
      id: sd.id,
      title: sd.title,
      text: sd.description,
      whySelected: sd.rationale,
      peopleInvolved: input.participants.map((p) => p.name),
      timestamp: segments.find((s) => sd.sourceSegmentIds.includes(s.id))?.timestamp,
      sourceSegmentIds: sd.sourceSegmentIds,
      decisionStatus: mapOutcomeToStatus(sd.status),
      outcomeState: sd.status,
      type: 'verbal' as const,
    })),
  ];

  // Map action items cleanly preserving Unassigned / Not specified honesty
  const actionItems: MeetingActionItem[] = input.actions.map((act) => {
    const ownerClean = act.owner?.trim() || 'Unassigned';
    const hasOwner = ownerClean !== 'Unassigned';
    const matchedSeg = segments.find((s) => act.sourceSegmentIds.includes(s.id));
    return {
      id: act.id,
      text: act.description,
      owner: ownerClean,
      ownerExplicit: hasOwner,
      role: input.participants.find((p) => p.name === ownerClean)?.role,
      dueDate: act.dueDate?.trim() || undefined,
      category: hasOwner ? 'assigned' : 'unassigned',
      status: act.status.toLowerCase() === 'done' ? 'done' : 'open',
      done: act.status.toLowerCase() === 'done',
      timestamp: matchedSeg?.timestamp,
      sourceSegmentIds: act.sourceSegmentIds,
      evidenceQuote: matchedSeg?.content,
    };
  });

  // Grounded speaker contributions strictly from segments
  const totalWords = segments.reduce((sum, s) => sum + s.content.split(/\s+/).filter(Boolean).length, 0) || 1;
  const speakerContributions: SpeakerContributionSummary[] = input.participants.map((p) => {
    const spkSegs = segments.filter((s) => s.speakerId === p.id);
    const words = spkSegs.reduce((sum, s) => sum + s.content.split(/\s+/).filter(Boolean).length, 0);
    const accepted = actionItems.filter((a) => a.owner === p.name).map((a) => a.text);
    return {
      speakerId: p.id,
      speakerName: p.name,
      speakerRole: p.role,
      segmentCount: spkSegs.length,
      wordCount: words,
      sharePercent: Math.round((words / totalWords) * 100),
      discussed: spkSegs.map((s) => `${s.topic ? `[${s.topic}] ` : ''}${s.content}`),
      suggestions: spkSegs.filter((s) => /proposal|suggestion/i.test(s.stance || '')).map((s) => s.content),
      concerns: spkSegs.filter((s) => s.stance === 'Concern').map((s) => s.content),
      supportedDecisions: spkSegs.filter((s) => s.stance === 'Agreement').map((s) => s.content),
      acceptedResponsibilities: accepted,
      sourceSegmentIds: spkSegs.map((s) => s.id),
      timestamps: spkSegs.map((s) => s.timestamp),
    };
  });

  const report: MeetingIntelligenceReport = {
    generatedAt: `${input.date}T${input.startTime}:00.000Z`,
    executionMode: 'deterministic-local',
    providerLabel: 'DevAtlas Sample Transcript (Structured Local Parse)',
    externalTransferPerformed: false,
    pipelineStages: [
      { stage: '1. Role-Focused Sample Normalization', status: 'completed', detail: `${segments.length} timestamped segments normalized with speaker/topic/stance metadata.` },
      { stage: '2. Decision & Outcome Separation', status: 'completed', detail: `${decisions.length} decision/deferred/open entries grounded to segment IDs.` },
      { stage: '3. Action Ownership Audit', status: 'completed', detail: `${actionItems.length} action item(s) verified against speaker commitments.` },
    ],
    warnings: [],
    evidenceStatus: 'sufficient',
    executiveSummary: {
      purpose: `${input.title} (${input.type}) — ${input.projectOrTeam}.`,
      whatWasDiscussed: `Topics covered: ${Array.from(topicGroupsMap.keys()).join(', ')}.`,
      majorOutcomes: [input.decision.description, ...input.outcomes.agreedPoints],
      purposeAchieved: input.decision.status === 'Decided' ? 'yes' : 'partially',
      purposeNote: input.decision.rationale,
      overviewParagraph: `${input.decision.title}: ${input.decision.description} ${input.outcomes.agreedPoints[0] || ''}`.trim(),
    },
    whatHappened: {
      overview: input.decision.rationale,
      topics,
      problemsRaised: input.outcomes.concernsRaised,
      proposedSolutions: segments.filter((s) => /proposal|suggestion/i.test(s.stance || '')).map((s) => s.content),
      differentOpinions: [],
      agreements: input.outcomes.agreedPoints,
      disagreements: input.outcomes.resolvedDisagreements,
      finalOutcomes: [input.decision.description, ...input.outcomes.agreedPoints],
    },
    speakerContributions,
    unresolvedItems: input.outcomes.unresolvedQuestions.map((q, idx) => ({
      id: `${input.id}-unres-${idx + 1}`,
      kind: 'question',
      text: q,
      sourceSegmentIds: [segments[segments.length - 1]?.id].filter(Boolean),
    })),
    risksAndBlockers: input.outcomes.concernsRaised.map((c, idx) => ({
      id: `${input.id}-risk-${idx + 1}`,
      kind: 'risk',
      text: c,
      sourceSegmentIds: segments.filter((s) => s.stance === 'Concern').map((s) => s.id),
    })),
    nextSteps: actionItems.map((a) => ({
      id: `step-${a.id}`,
      text: a.text,
      kind: 'confirmed-commitment',
      owner: a.owner,
      dueDate: a.dueDate,
      timestamp: a.timestamp,
      sourceSegmentIds: a.sourceSegmentIds || [],
    })),
  };

  const attendees: MeetingParticipant[] = input.participants.map((p) => ({
    name: p.name,
    role: p.role,
    speakerId: p.id,
    affiliation: MEETING_SPEAKERS[p.name]?.affiliation,
  }));

  return {
    id: input.id,
    meetingCode: input.id,
    title: input.title,
    date: input.date,
    time: input.startTime,
    description: `${input.type} — DEMO DATA fictional sample meeting.`,
    durationMinutes: input.durationMinutes,
    meetingType: input.meetingType,
    projectOrTeam: input.projectOrTeam,
    attendees,
    summary: report.executiveSummary.overviewParagraph,
    discussionPoints: topics.map((t) => ({
      topic: t.topic,
      summary: t.summary,
      speaker: t.speakers[0],
      timestamp: t.startTimestamp,
      sourceSegmentIds: t.sourceSegmentIds,
    })),
    decisions,
    actionItems,
    unresolvedQuestions: input.outcomes.unresolvedQuestions,
    status: actionItems.some((a) => !a.done) ? 'Action Required' : 'Completed',
    processingStatus: 'Analyzed',
    roleTag: input.roleTag,
    roles: input.roles,
    relatedFeature: input.projectOrTeam,
    outcomes: input.outcomes,
    transcriptSource: {
      inputMethod: 'demo',
      platform: 'DEMO DATA Transcript',
      importedAt: `${input.date}T${input.startTime}:00.000Z`,
      rawText: rawTranscriptText,
      speakerLabelsRetained: true,
      diarizationAvailable: false,
      audioTranscriptionNote:
        'DEMO DATA — fictional pre-seeded transcript for demonstration. Live audio/video transcription is not active.',
    },
    transcriptSegments: segments,
    intelligenceReport: report,
    isDemoData: true,
    demoLabel: 'DEMO DATA',
    provenanceLabel: 'DEMO DATA — fictional sample meeting',
  };
}

export const DEMO_MEETINGS: ProjectMeeting[] = [
  // 1. Product
  buildRoleDemoMeeting({
    id: 'DEMO-MTG-PM-001',
    title: 'Customer Feedback & Onboarding Prioritisation',
    date: 'Dec 18, 2026',
    startTime: '10:00',
    durationMinutes: 32,
    type: 'Product prioritisation',
    meetingType: 'Product Planning',
    roleTag: 'pm',
    roles: ['all', 'pm', 'memory'],
    projectOrTeam: 'Onboarding & Activation (DEMO)',
    participants: [
      { id: 'spk-pm-maya', name: 'Maya Rao', role: 'Product Manager' },
      { id: 'spk-design-isha', name: 'Isha Menon', role: 'Product Designer' },
      { id: 'spk-dev-arjun', name: 'Arjun Nair', role: 'Engineering Lead' },
      { id: 'spk-qa-neha', name: 'Neha Kapoor', role: 'QA Engineer' },
    ],
    segments: [
      { id: 'seg-pm-001', time: '00:00:42', speakerId: 'spk-pm-maya', topic: 'Signal review', stance: 'Context', text: 'We reviewed the latest onboarding feedback. The repeated issue is that new users do not understand which setup steps are mandatory.' },
      { id: 'seg-pm-002', time: '00:03:16', speakerId: 'spk-qa-neha', topic: 'Signal review', stance: 'Concern', text: 'The support notes also show users retrying the same step after a validation message. We should distinguish confusing copy from an actual validation failure.' },
      { id: 'seg-pm-003', time: '00:07:05', speakerId: 'spk-design-isha', topic: 'Proposed direction', stance: 'Proposal', text: 'I propose a shorter guided flow with a visible progress state and inline explanations for optional steps.' },
      { id: 'seg-pm-004', time: '00:10:48', speakerId: 'spk-dev-arjun', topic: 'Feasibility', stance: 'Context', text: 'We can keep the existing setup API. The first iteration is mostly a client-side flow change, but we need to preserve validation and resume behavior.' },
      { id: 'seg-pm-005', time: '00:15:21', speakerId: 'spk-pm-maya', topic: 'Prioritisation', stance: 'Question', text: 'Can we agree to prioritise the guided flow before adding more setup options?' },
      { id: 'seg-pm-006', time: '00:16:10', speakerId: 'spk-dev-arjun', topic: 'Prioritisation', stance: 'Agreement', text: 'Yes. We can ship the shorter flow first, provided the API contract stays unchanged.' },
      { id: 'seg-pm-007', time: '00:20:34', speakerId: 'spk-qa-neha', topic: 'Acceptance criteria', stance: 'Suggestion', text: 'I will add coverage for interrupted setup, invalid input and returning users so the shorter flow does not hide existing errors.' },
      { id: 'seg-pm-008', time: '00:27:11', speakerId: 'spk-pm-maya', topic: 'Decision', stance: 'Agreement', text: 'Decision: prioritise the guided onboarding flow for the next iteration. New setup options are deferred until the current flow is validated.' },
    ],
    decision: {
      id: 'DEMO-DEC-PM-001',
      status: 'Decided',
      title: 'Prioritise guided onboarding flow',
      description: 'Deliver a shorter guided onboarding experience before introducing additional setup options.',
      rationale: 'Repeated feedback indicates confusion around mandatory steps; the first iteration can reuse the current setup API.',
      sourceSegmentIds: ['seg-pm-003', 'seg-pm-004', 'seg-pm-008'],
    },
    secondaryDecisions: [
      {
        id: 'DEMO-DEC-PM-002',
        status: 'Deferred',
        title: 'Defer new optional setup integrations',
        description: 'Hold introducing additional setup options until the shorter guided flow is validated.',
        rationale: 'Explicitly deferred at 00:27:11 to prevent expanding scope prematurely.',
        sourceSegmentIds: ['seg-pm-005', 'seg-pm-008'],
      },
    ],
    outcomes: {
      agreedPoints: ['Keep the current setup API contract.', 'Add progress and inline explanations.'],
      concernsRaised: ['Validation errors must remain understandable.', 'Returning users must be able to resume setup.'],
      resolvedDisagreements: ['The group agreed to defer new setup options.'],
      unresolvedQuestions: ['Which optional steps need explanatory copy?'],
    },
    actions: [
      { id: 'DEMO-ACT-PM-001', description: 'Prepare the guided onboarding flow proposal and acceptance criteria.', owner: 'Isha Menon', dueDate: '2027-01-05', status: 'Open', sourceSegmentIds: ['seg-pm-003', 'seg-pm-008'] },
      { id: 'DEMO-ACT-PM-002', description: 'Add interrupted setup, invalid-input and returning-user test cases.', owner: 'Neha Kapoor', dueDate: '2027-01-07', status: 'Open', sourceSegmentIds: ['seg-pm-007'] },
    ],
  }),

  // 2. Design
  buildRoleDemoMeeting({
    id: 'DEMO-MTG-DES-001',
    title: 'Onboarding Usability Review & Design Validation',
    date: 'Dec 17, 2026',
    startTime: '14:00',
    durationMinutes: 28,
    type: 'Design review',
    meetingType: 'Design Review',
    roleTag: 'designer',
    roles: ['all', 'designer', 'pm'],
    projectOrTeam: 'Account Connection UX (DEMO)',
    participants: [
      { id: 'spk-des-isha', name: 'Isha Menon', role: 'Product Designer' },
      { id: 'spk-pm-maya2', name: 'Maya Rao', role: 'Product Manager' },
      { id: 'spk-dev-arjun2', name: 'Arjun Nair', role: 'Frontend Engineer' },
      { id: 'spk-research-kavya', name: 'Kavya Das', role: 'UX Researcher' },
    ],
    segments: [
      { id: 'seg-des-001', time: '00:00:36', speakerId: 'spk-research-kavya', topic: 'Research findings', stance: 'Context', text: 'In five moderated sessions, participants hesitated at the account connection step because the page did not explain what data would be accessed.' },
      { id: 'seg-des-002', time: '00:04:50', speakerId: 'spk-des-isha', topic: 'Visual hierarchy', stance: 'Proposal', text: 'I want to move the permission explanation above the primary action and separate required from optional connections.' },
      { id: 'seg-des-003', time: '00:08:14', speakerId: 'spk-pm-maya2', topic: 'Scope', stance: 'Question', text: 'Can we keep the first iteration to the connection step rather than redesigning the entire onboarding flow?' },
      { id: 'seg-des-004', time: '00:11:02', speakerId: 'spk-dev-arjun2', topic: 'Implementation', stance: 'Context', text: 'The current component supports the layout change. We need a small API label update only if the permission text changes by provider.' },
      { id: 'seg-des-005', time: '00:14:33', speakerId: 'spk-research-kavya', topic: 'Evidence', stance: 'Concern', text: 'We should not claim the change is validated until we test the revised explanation with participants.' },
      { id: 'seg-des-006', time: '00:18:20', speakerId: 'spk-des-isha', topic: 'Design decision', stance: 'Proposal', text: 'I suggest a two-column layout: permission explanation and data categories on the left, connection action and provider details on the right.' },
      { id: 'seg-des-007', time: '00:22:10', speakerId: 'spk-pm-maya2', topic: 'Decision', stance: 'Agreement', text: 'Agreed. Keep the scope to the connection step and schedule a focused validation after the prototype is updated.' },
      { id: 'seg-des-008', time: '00:25:42', speakerId: 'spk-dev-arjun2', topic: 'Follow-up', stance: 'Agreement', text: 'I will wire the revised component to the existing connection state and share a preview for review.' },
    ],
    decision: {
      id: 'DEMO-DEC-DES-001',
      status: 'Decided',
      title: 'Limit design iteration to the account connection step',
      description: 'Update the permission explanation and hierarchy within the existing connection component.',
      rationale: 'Research indicates confusion at the connection step; keeping scope narrow makes validation more focused.',
      sourceSegmentIds: ['seg-des-001', 'seg-des-006', 'seg-des-007'],
    },
    secondaryDecisions: [
      {
        id: 'DEMO-DEC-DES-002',
        status: 'No Decision',
        title: 'Provider-specific permission copy variants',
        description: 'Open question on whether each OAuth provider requires custom permission wording.',
        rationale: 'Surfaced during scope/implementation check; unresolved pending prototype copy review.',
        sourceSegmentIds: ['seg-des-004'],
      },
    ],
    outcomes: {
      agreedPoints: ['Separate required and optional connections.', 'Explain data access before the primary action.'],
      concernsRaised: ['Do not claim validation before a follow-up test.'],
      resolvedDisagreements: ['The team agreed not to redesign the entire onboarding flow in this iteration.'],
      unresolvedQuestions: ['Does permission copy need provider-specific variants?'],
    },
    actions: [
      { id: 'DEMO-ACT-DES-001', description: 'Update the connection-step prototype and provide a review link.', owner: 'Isha Menon', dueDate: '2027-01-04', status: 'Open', sourceSegmentIds: ['seg-des-006'] },
      { id: 'DEMO-ACT-DES-002', description: 'Validate the revised permission explanation with participants.', owner: 'Kavya Das', dueDate: '2027-01-09', status: 'Open', sourceSegmentIds: ['seg-des-005', 'seg-des-007'] },
    ],
  }),

  // 3. Developer
  buildRoleDemoMeeting({
    id: 'DEMO-MTG-DEV-001',
    title: 'Authentication Module Architecture & Handoff Sync',
    date: 'Dec 16, 2026',
    startTime: '11:00',
    durationMinutes: 35,
    type: 'Architecture sync',
    meetingType: 'Architecture Review',
    roleTag: 'dev',
    roles: ['all', 'dev', 'memory'],
    projectOrTeam: 'Auth Session Engine (DEMO)',
    participants: [
      { id: 'spk-dev-arjun3', name: 'Arjun Nair', role: 'Engineering Lead' },
      { id: 'spk-dev-rohan', name: 'Rohan Iyer', role: 'Backend Engineer' },
      { id: 'spk-qa-neha3', name: 'Neha Kapoor', role: 'QA Engineer' },
      { id: 'spk-ops-vikram', name: 'Vikram Sen', role: 'Platform Engineer' },
    ],
    segments: [
      { id: 'seg-dev-001', time: '00:00:29', speakerId: 'spk-dev-arjun3', topic: 'Current architecture', stance: 'Context', text: 'The authentication module has three consumers. The current token-refresh helper is shared, but retry behavior differs across the consumers.' },
      { id: 'seg-dev-002', time: '00:05:14', speakerId: 'spk-dev-rohan', topic: 'Failure mode', stance: 'Concern', text: "When the refresh endpoint is slow, two consumers can start concurrent refresh attempts and briefly invalidate each other's state." },
      { id: 'seg-dev-003', time: '00:09:47', speakerId: 'spk-ops-vikram', topic: 'System constraints', stance: 'Context', text: 'We should avoid adding a new cache service for this. The existing in-process coordination is enough for the current deployment topology.' },
      { id: 'seg-dev-004', time: '00:14:08', speakerId: 'spk-dev-arjun3', topic: 'Proposed solution', stance: 'Proposal', text: 'Use a single-flight refresh promise per session and let concurrent callers await the same refresh result.' },
      { id: 'seg-dev-005', time: '00:19:32', speakerId: 'spk-qa-neha3', topic: 'Test coverage', stance: 'Suggestion', text: 'Tests should cover simultaneous callers, refresh failure, expired refresh tokens and recovery after a network timeout.' },
      { id: 'seg-dev-006', time: '00:24:51', speakerId: 'spk-dev-rohan', topic: 'Trade-offs', stance: 'Agreement', text: 'The single-flight approach is compatible with the current module and avoids an external dependency. We need to make cleanup behavior explicit.' },
      { id: 'seg-dev-007', time: '00:29:16', speakerId: 'spk-dev-arjun3', topic: 'Decision', stance: 'Agreement', text: 'Decision: implement per-session single-flight refresh coordination and retain the current public helper interface.' },
      { id: 'seg-dev-008', time: '00:32:04', speakerId: 'spk-dev-rohan', topic: 'Handoff', stance: 'Agreement', text: 'I will implement the helper and document the cleanup behavior. Neha will add the concurrency and recovery cases.' },
    ],
    decision: {
      id: 'DEMO-DEC-DEV-001',
      status: 'Decided',
      title: 'Use per-session single-flight token refresh',
      description: 'Coordinate concurrent refresh requests through one shared in-flight promise per session.',
      rationale: 'This addresses overlapping refresh calls without adding a new infrastructure dependency or changing the public helper interface.',
      sourceSegmentIds: ['seg-dev-002', 'seg-dev-004', 'seg-dev-007'],
    },
    outcomes: {
      agreedPoints: ['Preserve the existing helper interface.', 'Avoid an external cache service for this change.'],
      concernsRaised: ['Concurrent callers and cleanup after failure require explicit tests.'],
      resolvedDisagreements: ['The group chose the in-process single-flight approach.'],
      unresolvedQuestions: ['Should telemetry be added for repeated refresh failures in a later iteration?'],
    },
    actions: [
      { id: 'DEMO-ACT-DEV-001', description: 'Implement per-session single-flight refresh coordination and document cleanup behavior.', owner: 'Rohan Iyer', dueDate: '2027-01-06', status: 'Open', sourceSegmentIds: ['seg-dev-004', 'seg-dev-008'] },
      { id: 'DEMO-ACT-DEV-002', description: 'Add concurrency, expiry, timeout and recovery tests.', owner: 'Neha Kapoor', dueDate: '2027-01-08', status: 'Open', sourceSegmentIds: ['seg-dev-005', 'seg-dev-008'] },
    ],
  }),

  // 4. QA & Security
  buildRoleDemoMeeting({
    id: 'DEMO-MTG-QA-001',
    title: 'Release Candidate Test & Security Review',
    date: 'Dec 15, 2026',
    startTime: '15:00',
    durationMinutes: 31,
    type: 'QA and security review',
    meetingType: 'QA & Triage',
    roleTag: 'qa',
    roles: ['all', 'qa', 'ops'],
    projectOrTeam: 'Release Gate & Auth Security (DEMO)',
    participants: [
      { id: 'spk-qa-neha4', name: 'Neha Kapoor', role: 'QA Lead' },
      { id: 'spk-sec-farid', name: 'Farid Khan', role: 'Security Engineer' },
      { id: 'spk-dev-rohan2', name: 'Rohan Iyer', role: 'Backend Engineer' },
      { id: 'spk-pm-maya3', name: 'Maya Rao', role: 'Product Manager' },
    ],
    segments: [
      { id: 'seg-qa-001', time: '00:00:40', speakerId: 'spk-qa-neha4', topic: 'Test status', stance: 'Context', text: 'The main user flows pass. The remaining failure is isolated to a retry path when the access token expires during a long-running request.' },
      { id: 'seg-qa-002', time: '00:04:55', speakerId: 'spk-sec-farid', topic: 'Security review', stance: 'Concern', text: 'The failed retry can leave a stale session indicator visible. We need to verify that the backend still rejects the expired token and that no protected data is returned.' },
      { id: 'seg-qa-003', time: '00:09:12', speakerId: 'spk-dev-rohan2', topic: 'Root cause', stance: 'Context', text: 'The client updates its local session state before the refresh response is validated. I can move that update after the successful response.' },
      { id: 'seg-qa-004', time: '00:13:28', speakerId: 'spk-qa-neha4', topic: 'Reproduction', stance: 'Agreement', text: 'We can reproduce it with a delayed refresh response and a request that completes after the access token expires.' },
      { id: 'seg-qa-005', time: '00:17:43', speakerId: 'spk-sec-farid', topic: 'Release criteria', stance: 'Proposal', text: 'Keep the release gate blocked until the stale-session path is fixed and the authorization behavior is retested.' },
      { id: 'seg-qa-006', time: '00:21:07', speakerId: 'spk-pm-maya3', topic: 'Release decision', stance: 'Question', text: 'Can we ship the other changes while this remains open?' },
      { id: 'seg-qa-007', time: '00:24:32', speakerId: 'spk-qa-neha4', topic: 'Decision', stance: 'Agreement', text: 'Decision: do not mark the candidate ready until the retry fix passes the expired-token and authorization regression tests.' },
      { id: 'seg-qa-008', time: '00:28:16', speakerId: 'spk-dev-rohan2', topic: 'Action', stance: 'Agreement', text: 'I will move the session-state update and ask QA to rerun the focused regression suite.' },
    ],
    decision: {
      id: 'DEMO-DEC-QA-001',
      status: 'Decided',
      title: 'Keep release readiness blocked pending retry-path verification',
      description: 'The release candidate remains blocked until the retry fix passes expired-token and authorization regression tests.',
      rationale: 'The observed stale-session state could mislead users; backend rejection must be verified after the fix.',
      sourceSegmentIds: ['seg-qa-002', 'seg-qa-005', 'seg-qa-007'],
    },
    secondaryDecisions: [
      {
        id: 'DEMO-DEC-QA-002',
        status: 'No Decision',
        title: 'Decouple unrelated changes for partial release',
        description: 'Maya asked at 00:21:07 whether unrelated changes can ship independently after gate checks.',
        rationale: 'Left open pending verification of the expired-token regression fix.',
        sourceSegmentIds: ['seg-qa-006'],
      },
    ],
    outcomes: {
      agreedPoints: ['Fix the ordering of local session state updates.', 'Rerun focused authorization and expiry tests.'],
      concernsRaised: ['A stale client session indicator may misrepresent the true authorization state.'],
      resolvedDisagreements: ['The team agreed the candidate cannot be marked ready before regression evidence.'],
      unresolvedQuestions: ['Can unrelated changes be released separately after the gate is satisfied?'],
    },
    actions: [
      { id: 'DEMO-ACT-QA-001', description: 'Move the local session-state update after successful refresh validation.', owner: 'Rohan Iyer', dueDate: '2027-01-03', status: 'Open', sourceSegmentIds: ['seg-qa-003', 'seg-qa-008'] },
      { id: 'DEMO-ACT-QA-002', description: 'Rerun expired-token and authorization regression cases and record evidence.', owner: 'Neha Kapoor', dueDate: '2027-01-04', status: 'Open', sourceSegmentIds: ['seg-qa-005', 'seg-qa-007'] },
    ],
  }),

  // 5. Operations
  buildRoleDemoMeeting({
    id: 'DEMO-MTG-OPS-001',
    title: 'API Latency Incident Postmortem',
    date: 'Dec 14, 2026',
    startTime: '09:30',
    durationMinutes: 38,
    type: 'Incident postmortem',
    meetingType: 'Incident Postmortem',
    roleTag: 'ops',
    roles: ['all', 'ops', 'qa', 'memory'],
    projectOrTeam: 'Production Reliability (DEMO)',
    participants: [
      { id: 'spk-ops-vikram2', name: 'Vikram Sen', role: 'SRE' },
      { id: 'spk-dev-arjun4', name: 'Arjun Nair', role: 'Engineering Lead' },
      { id: 'spk-qa-neha5', name: 'Neha Kapoor', role: 'QA Engineer' },
      { id: 'spk-pm-maya4', name: 'Maya Rao', role: 'Product Manager' },
    ],
    segments: [
      { id: 'seg-ops-001', time: '00:00:33', speakerId: 'spk-ops-vikram2', topic: 'Impact window', stance: 'Context', text: 'The API latency alert fired during the morning traffic increase. The elevated latency affected several read endpoints; we have not found evidence of data loss.' },
      { id: 'seg-ops-002', time: '00:05:42', speakerId: 'spk-dev-arjun4', topic: 'Technical evidence', stance: 'Context', text: 'The application logs show connection acquisition waiting longer than normal. The database itself remained responsive in the sampled metrics.' },
      { id: 'seg-ops-003', time: '00:10:18', speakerId: 'spk-ops-vikram2', topic: 'Likely cause', stance: 'Proposal', text: 'The current evidence points to connection-pool saturation after a deployment changed worker concurrency. We should verify this against the deployment diff before treating it as confirmed.' },
      { id: 'seg-ops-004', time: '00:15:29', speakerId: 'spk-qa-neha5', topic: 'Detection gap', stance: 'Concern', text: 'Our alert detected latency, but we did not have a separate warning for sustained connection wait time. That delayed narrowing the investigation.' },
      { id: 'seg-ops-005', time: '00:20:06', speakerId: 'spk-dev-arjun4', topic: 'Remediation', stance: 'Suggestion', text: 'We can restore the previous worker concurrency limit first, then load-test a measured increase in a controlled environment.' },
      { id: 'seg-ops-006', time: '00:25:17', speakerId: 'spk-pm-maya4', topic: 'Customer communication', stance: 'Question', text: 'Do we need to notify users who experienced the slower responses?' },
      { id: 'seg-ops-007', time: '00:30:21', speakerId: 'spk-ops-vikram2', topic: 'Decision', stance: 'Agreement', text: 'Decision: restore the previous concurrency setting, add a connection-wait alert and validate any future increase under load before deployment.' },
      { id: 'seg-ops-008', time: '00:34:52', speakerId: 'spk-qa-neha5', topic: 'Follow-up', stance: 'Agreement', text: 'I will add a load-test scenario and verify that the new alert fires before latency reaches the current incident threshold.' },
    ],
    decision: {
      id: 'DEMO-DEC-OPS-001',
      status: 'Decided',
      title: 'Restore concurrency setting and add earlier saturation detection',
      description: 'Restore the prior worker concurrency setting; add connection-wait monitoring and require load validation before future increases.',
      rationale: 'Current evidence suggests connection-pool saturation after a concurrency change, but the deployment diff and load tests must validate the causal link.',
      sourceSegmentIds: ['seg-ops-002', 'seg-ops-003', 'seg-ops-007'],
    },
    secondaryDecisions: [
      {
        id: 'DEMO-DEC-OPS-002',
        status: 'No Decision',
        title: 'Proactive customer notification',
        description: 'Open question on whether affected accounts should receive an advisory.',
        rationale: 'Asked at 00:25:17 without final agreement in the transcript.',
        sourceSegmentIds: ['seg-ops-006'],
      },
    ],
    outcomes: {
      agreedPoints: ['Restore the previous worker concurrency setting.', 'Add an alert for sustained connection wait time.', 'Load-test future concurrency increases before deployment.'],
      concernsRaised: ['The root cause remains a working hypothesis until the deployment change is compared with evidence.'],
      resolvedDisagreements: ['The team agreed on a conservative rollback and improved detection.'],
      unresolvedQuestions: ['Does the customer impact require a proactive notification?'],
    },
    actions: [
      { id: 'DEMO-ACT-OPS-001', description: 'Restore the previous worker concurrency setting and document the change.', owner: 'Vikram Sen', dueDate: '2026-12-19', status: 'Open', sourceSegmentIds: ['seg-ops-005', 'seg-ops-007'] },
      { id: 'DEMO-ACT-OPS-002', description: 'Add a connection-wait alert and load-test the future concurrency change.', owner: 'Neha Kapoor', dueDate: '2027-01-05', status: 'Open', sourceSegmentIds: ['seg-ops-004', 'seg-ops-008'] },
    ],
  }),

  // 6. Memory
  buildRoleDemoMeeting({
    id: 'DEMO-MTG-MEM-001',
    title: 'Project Handover & Knowledge Continuity Review',
    date: 'Dec 12, 2026',
    startTime: '16:00',
    durationMinutes: 30,
    type: 'Knowledge handover',
    meetingType: 'Stakeholder Sync',
    roleTag: 'memory',
    roles: ['all', 'memory', 'dev', 'pm'],
    projectOrTeam: 'Institutional Memory Governance (DEMO)',
    participants: [
      { id: 'spk-mem-sana', name: 'Sana Verma', role: 'Memory Curator' },
      { id: 'spk-dev-arjun5', name: 'Arjun Nair', role: 'Engineering Lead' },
      { id: 'spk-pm-maya5', name: 'Maya Rao', role: 'Product Manager' },
      { id: 'spk-design-isha5', name: 'Isha Menon', role: 'Product Designer' },
    ],
    segments: [
      { id: 'seg-mem-001', time: '00:00:37', speakerId: 'spk-mem-sana', topic: 'Knowledge gaps', stance: 'Context', text: 'The handover review found that several important decisions are documented, but their source discussions and current status are not consistently linked.' },
      { id: 'seg-mem-002', time: '00:04:09', speakerId: 'spk-dev-arjun5', topic: 'Architecture history', stance: 'Concern', text: 'A new engineer could read the current ADR but miss that an earlier approach was superseded after a load test.' },
      { id: 'seg-mem-003', time: '00:08:22', speakerId: 'spk-pm-maya5', topic: 'Product history', stance: 'Suggestion', text: 'We should connect requirement changes to the original feedback cluster, not only the latest PRD.' },
      { id: 'seg-mem-004', time: '00:12:47', speakerId: 'spk-design-isha5', topic: 'Design rationale', stance: 'Context', text: 'Design reviews also need a final status. A comment thread should not look like an approved design decision.' },
      { id: 'seg-mem-005', time: '00:17:03', speakerId: 'spk-mem-sana', topic: 'Proposed memory model', stance: 'Proposal', text: 'I propose a simple provenance rule: every durable decision should include its source, owner, status and the records it affects.' },
      { id: 'seg-mem-006', time: '00:21:16', speakerId: 'spk-dev-arjun5', topic: 'Review process', stance: 'Agreement', text: 'That works if we can mark a decision as superseded and show the replacement without deleting the history.' },
      { id: 'seg-mem-007', time: '00:25:42', speakerId: 'spk-pm-maya5', topic: 'Decision', stance: 'Agreement', text: 'Decision: use a provenance checklist for durable project decisions and preserve superseded records as historical context.' },
      { id: 'seg-mem-008', time: '00:28:11', speakerId: 'spk-mem-sana', topic: 'Follow-up', stance: 'Agreement', text: 'I will create the checklist and identify the most important records missing source links for the next review.' },
    ],
    decision: {
      id: 'DEMO-DEC-MEM-001',
      status: 'Decided',
      title: 'Adopt a provenance checklist for durable decisions',
      description: 'Durable project decisions should capture source, owner, status and affected records; superseded decisions remain visible as history.',
      rationale: 'This reduces handover ambiguity and preserves decision evolution without erasing prior context.',
      sourceSegmentIds: ['seg-mem-005', 'seg-mem-006', 'seg-mem-007'],
    },
    outcomes: {
      agreedPoints: ['Preserve superseded records.', 'Connect decisions to their source discussions and impacted records.'],
      concernsRaised: ['A discussion comment must not be represented as an approved decision.'],
      resolvedDisagreements: ['The group agreed to keep historical decisions visible with explicit supersession status.'],
      unresolvedQuestions: ['Which historical records should be prioritised for provenance remediation?'],
    },
    actions: [
      { id: 'DEMO-ACT-MEM-001', description: 'Create the decision provenance checklist.', owner: 'Sana Verma', dueDate: '2027-01-04', status: 'Open', sourceSegmentIds: ['seg-mem-005', 'seg-mem-008'] },
      { id: 'DEMO-ACT-MEM-002', description: 'Identify high-value decisions missing source links for review.', owner: 'Sana Verma', dueDate: '2027-01-08', status: 'Open', sourceSegmentIds: ['seg-mem-001', 'seg-mem-008'] },
    ],
  }),
];
